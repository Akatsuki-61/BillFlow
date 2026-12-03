import { trustedEvent } from "./trusted-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { randomUUID } from "crypto";
import { ipcMain } from "electron";
import { decodePDFRawStream, PDFArray, PDFDocument, PDFRawStream } from "pdf-lib";
import { closeDatabaseForTesting, getSqlite, initDatabase } from "../db";
import {
  buildInvoicePdfPayloadAndBuffer,
  createInvoice,
  registerInvoiceHandlers,
} from "../ipc/invoices";
import { updateSettings } from "../ipc/settings";
import { buildInvoiceHtml } from "../pdf-generator";

vi.mock("electron", () => ({
  app: undefined,
  BrowserWindow: undefined,
  ipcMain: { handle: vi.fn() },
}));

let directory: string;
beforeEach(() => {
  closeDatabaseForTesting();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "billflow-pdf-ipc-"));
  initDatabase(path.join(directory, "billflow.db"));
  updateSettings({ pdfExportDirectory: directory });
});
afterEach(() => {
  closeDatabaseForTesting();
  vi.clearAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

const privateNotes = "QA internal estimate";
const privateDeliveryUrl = "https://private-invoice.test/folder";
const privateClientFolder = "https://private-client.test/folder";
const contactPerson = "Sarah Jenkins";
const publicTerms = "Payment via bank transfer";

async function fallbackPdfText(bytes: Buffer) {
  const pdf = await PDFDocument.load(bytes);
  const contents = pdf.getPage(0).node.Contents();
  expect(contents).toBeInstanceOf(PDFArray);
  const array = contents as PDFArray;
  const text: string[] = [];
  for (let index = 0; index < array.size(); index++) {
    const stream = array.lookup(index, PDFRawStream);
    const operators = Buffer.from(decodePDFRawStream(stream).decode()).toString("ascii");
    for (const [, hex] of operators.matchAll(/<([\dA-F]+)> Tj/g))
      text.push(Buffer.from(hex, "hex").toString("ascii"));
  }
  return text.join("\n");
}

it("exports a fallback PDF with the contact person and without private fields", async () => {
  updateSettings({ defaultNotes: publicTerms });
  const invoice = createInvoice({
    requestId: randomUUID(),
    code: "PDF-001",
    currency: "LKR",
    amountCents: 100000,
    notes: privateNotes,
    deliveryUrl: privateDeliveryUrl,
    newClient: {
      name: "Website client",
      contactPerson,
      email: "client@example.com",
      currency: "LKR",
      driveUrl: privateClientFolder,
    },
    items: [
      { description: "AI consulting", quantity: 1, unitPriceCents: 100000 },
    ],
  });
  registerInvoiceHandlers(() => {});
  const handler = vi
    .mocked(ipcMain.handle)
    .mock.calls.find(([channel]) => channel === "invoices:exportPdf")![1];
  const result = await handler(trustedEvent(), invoice.id);
  expect(result).toMatchObject({ success: true, filePath: expect.any(String) });
  const pdfText = await fallbackPdfText(fs.readFileSync(result.filePath));
  expect(pdfText).toContain(contactPerson);
  expect(pdfText).toContain(publicTerms);
  expect(pdfText).not.toContain(privateNotes);
  expect(pdfText).not.toContain("private-invoice.test");
  expect(pdfText).not.toContain("private-client.test");
  expect(invoice.notes).toBe(privateNotes);
  expect(invoice.deliveryUrl).toBe(privateDeliveryUrl);

  // Older records can have only a live client and no snapshot or delivery URL.
  getSqlite().prepare("UPDATE invoices SET client_snapshot = NULL, delivery_url = NULL WHERE id = ?").run(invoice.id);
  const legacy = await buildInvoicePdfPayloadAndBuffer(invoice.id);
  const legacyText = await fallbackPdfText(legacy.pdfBuffer);
  expect(legacyText).toContain(contactPerson);
  expect(legacyText).not.toContain("private-client.test");
});

it("shows the contact person on the unsaved draft PDF without printing draft notes", async () => {
  const { pdfBuffer } = await buildInvoicePdfPayloadAndBuffer("draft-preview", undefined, {
    newClient: { name: "Website client", contactPerson, email: "client@example.com", currency: "USD" },
    currency: "USD",
    amountCents: 10000,
    notes: privateNotes,
    deliveryUrl: privateDeliveryUrl,
  });
  const text = await fallbackPdfText(pdfBuffer);
  expect(text).toContain(contactPerson);
  expect(text).not.toContain(privateNotes);
  expect(text).not.toContain("private-invoice.test");
});

it.each([
  "geometric-teal",
  "executive-wave",
  "scarlet-modern",
  "apex-orange",
  "noir-crimson",
])("renders a public invoice in %s", (template) => {
  const payload = {
    code: "INV-001",
    template,
    issueDate: "2026-11-04",
    currency: "USD",
    status: "UNPAID",
    items: [{ description: "Consulting", quantity: 1, unitPriceCents: 10000 }],
    amountCents: 10000,
    notes: privateNotes,
    deliveryUrl: privateDeliveryUrl,
    publicTerms,
    client: { name: "Website client", contactPerson: "Sarah & Jenkins", driveUrl: privateClientFolder },
    business: { businessName: "Consulting Ltd" },
    paymentUrl: "https://payments.example.com/INV-001",
  };
  const html = buildInvoiceHtml(payload);
  expect(html).toContain("Sarah &amp; Jenkins");
  expect(html).toContain(payload.paymentUrl);
  expect(html).toContain(publicTerms);
  expect(html).not.toContain(privateNotes);
  expect(html).not.toContain(privateDeliveryUrl);
  expect(html).not.toContain(privateClientFolder);
});

it("keeps public scope terms and the proposal link on proposal PDFs", () => {
  const proposalTerms = "Discovery and design included";
  const proposalDeliveryUrl = "https://proposal.example.com/scope";
  const html = buildInvoiceHtml({
    documentKind: "quote",
    code: "QUOTE-001",
    issueDate: "2026-11-04",
    currency: "USD",
    status: "DRAFT",
    items: [],
    amountCents: 10000,
    client: { name: "Website client", contactPerson },
    business: {},
    publicTerms: proposalTerms,
    proposalDeliveryUrl,
  });
  expect(html).toContain(proposalTerms);
  expect(html).toContain(proposalDeliveryUrl);
});

it("renders Geometric Teal, Executive Wave, Scarlet Modern, and Apex Orange templates correctly", () => {
  const payload = {
    code: "INV-2026-001",
    issueDate: "2026-11-04",
    dueDate: "2026-11-18",
    currency: "USD",
    status: "UNPAID",
    amountCents: 150000,
    items: [
      {
        description: "Full-Stack Development",
        quantity: 1,
        unitPriceCents: 150000,
      },
    ],
    client: { name: "Acme Corp", email: "acme@example.com" },
    business: {
      businessName: "Chethaka Lakshitha",
      professionalTitle: "Software Consultant",
    },
  };

  const tealHtml = buildInvoiceHtml({ ...payload, template: "geometric-teal" });
  expect(tealHtml).toContain("top-left-svg");
  expect(tealHtml).toContain("INVOICE");

  const waveHtml = buildInvoiceHtml({ ...payload, template: "executive-wave" });
  expect(waveHtml).toContain("wave-bg-svg");
  expect(waveHtml).toContain("grand-total-banner");
  expect(waveHtml).toContain("th-gold");

  const scarletHtml = buildInvoiceHtml({
    ...payload,
    template: "scarlet-modern",
  });
  expect(scarletHtml).toContain("header-svg");
  expect(scarletHtml).toContain("th-red");
  expect(scarletHtml).toContain("due-amount");

  const orangeHtml = buildInvoiceHtml({ ...payload, template: "apex-orange" });
  expect(orangeHtml).toContain("header-svg");
  expect(orangeHtml).toContain("#F25C05");
  expect(orangeHtml).toContain("table-container");
  expect(orangeHtml).toContain("Terms &amp; Conditions:");
  expect(orangeHtml).toContain("Thank you for your business with us.");

  const noirHtml = buildInvoiceHtml({ ...payload, template: "noir-crimson" });
  expect(noirHtml).toContain("#111215");
  expect(noirHtml).toContain("#D9383A");
  expect(noirHtml).toContain("table-head");
  expect(noirHtml).toContain("Terms &amp; Condition.");
  expect(noirHtml).toContain("footer-bar");
});

it("supports setting defaultInvoiceTemplate in settings", () => {
  const updated = updateSettings({ defaultInvoiceTemplate: "executive-wave" });
  expect(updated.defaultInvoiceTemplate).toBe("executive-wave");
});
