import { trustedEvent } from "./trusted-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { createHash, randomUUID } from "crypto";
import { ipcMain, shell } from "electron";
import { decodePDFRawStream, PDFArray, PDFDocument, PDFRawStream } from "pdf-lib";
import { closeDatabaseForTesting, getActiveProfileId, getDb, getSqlite, initDatabase } from "../db";
import { invoicePdfExports } from "../db/schema";
import {
  buildInvoicePdfPayloadAndBuffer,
  createInvoice,
  registerInvoiceHandlers,
} from "../ipc/invoices";
import {
  buildQuotePdfPayload,
  convertQuoteToInvoice,
  createQuote,
  exportQuotePdf,
  openQuotePdf,
  setQuoteStatus,
} from "../ipc/quotes";
import { updateSettings } from "../ipc/settings";
import { buildInvoiceHtml } from "../pdf-generator";

vi.mock("electron", () => ({
  app: undefined,
  BrowserWindow: undefined,
  ipcMain: { handle: vi.fn() },
  shell: { openPath: vi.fn().mockResolvedValue("") },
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

function decodePdfLiteral(literal: string): string {
  return literal.replace(
    /\\([\\()nrtbf]|([0-7]{1,3}))/g,
    (_, escaped: string, octal?: string) => {
      if (octal) {
        const code = parseInt(octal, 8);
        return code === 0x80 ? "€" : String.fromCharCode(code);
      }
      switch (escaped) {
        case "n": return "\n";
        case "r": return "\r";
        case "t": return "\t";
        case "b": return "\b";
        case "f": return "\f";
        default: return escaped;
      }
    },
  );
}

function extractStreamText(stream: PDFRawStream, out: string[]) {
  const operators = Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1");
  for (const [, hex] of operators.matchAll(/<([\dA-F]+)> Tj/g)) {
    out.push(Buffer.from(hex, "hex").toString("ascii"));
  }
  for (const [, lit] of operators.matchAll(/\(((?:\\.|[^\\()])*)\) Tj/g)) {
    out.push(decodePdfLiteral(lit));
  }
}

async function fallbackPdfText(bytes: Buffer) {
  const pdf = await PDFDocument.load(bytes);
  const contents = pdf.getPage(0).node.Contents();
  const text: string[] = [];
  if (contents instanceof PDFArray) {
    for (let index = 0; index < contents.size(); index++) {
      extractStreamText(contents.lookup(index, PDFRawStream), text);
    }
  } else if (contents instanceof PDFRawStream) {
    extractStreamText(contents, text);
  } else {
    throw new Error("Unexpected PDF Contents node type.");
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

it.each(["client", "workspace", "explicit"] as const)(
  "keeps a %s delivery link internal across proposal export and conversion",
  async (source) => {
    const clientName = "Palm Grove Cafe";
    const itemDescription = "Website development";
    const proposalTerms = "Discovery and design included";
    const privateFolder = "https://private-delivery.test/folder";
    if (source === "workspace") updateSettings({ defaultDeliveryUrl: privateFolder });
    const quote = createQuote({
      code: "QT-2026-001",
      issueDate: "2026-11-04",
      currency: "USD",
      items: [{ description: itemDescription, quantity: 2, unitPriceCents: 12500 }],
      amountCents: 23750,
      discountCents: 2500,
      taxCents: 1250,
      notes: proposalTerms,
      deliveryUrl: source === "explicit" ? privateFolder : undefined,
      newClient: {
        name: clientName,
        contactPerson,
        email: "cafe@example.com",
        currency: "USD",
        driveUrl: source === "client" ? privateFolder : undefined,
      },
    });
    expect(quote.deliveryUrl).toBe(privateFolder);

    const publicValues = [
      "PROPOSAL",
      quote.code,
      clientName,
      contactPerson,
      itemDescription,
      "237.50",
      proposalTerms,
    ];
    for (const template of [
      "geometric-teal", "executive-wave", "scarlet-modern", "apex-orange", "noir-crimson",
    ]) {
      const { payload } = buildQuotePdfPayload(quote.id, template);
      expect(JSON.stringify(payload)).not.toContain(privateFolder);
      const html = buildInvoiceHtml(payload);
      for (const value of publicValues) expect(html).toContain(value);
      expect(html).not.toMatch(/private-delivery\.test|Open Delivery Location|Delivery Endpoint/);
    }

    const { filePath } = await exportQuotePdf(quote.id);
    const text = await fallbackPdfText(fs.readFileSync(filePath));
    for (const value of publicValues) expect(text).toContain(value);
    expect(text).not.toMatch(/private-delivery\.test|Open Delivery Location|Delivery Endpoint/);

    const converted = convertQuoteToInvoice({ quoteId: quote.id, status: "UNPAID" });
    expect(converted.quote.deliveryUrl).toBe(privateFolder);
    expect(converted.invoice.deliveryUrl).toBe(privateFolder);
    expect(converted.invoice.items?.[0].description).toBe(itemDescription);
  },
);

it("opens a regenerated managed proposal PDF when a legacy export exists", async () => {
  const quote = createQuote({
    code: "QT-2026-002",
    currency: "USD",
    items: [{ description: "Consulting", quantity: 1, unitPriceCents: 10000 }],
    amountCents: 10000,
    newClient: { name: "Website client", email: "client@example.com", currency: "USD" },
    deliveryUrl: privateClientFolder,
  });
  const oldDigest = createHash("sha256")
    .update(`${getActiveProfileId()}:quote:${quote.id}`)
    .digest("hex")
    .slice(0, 12);
  const oldPath = path.join(directory, `Proposal-${quote.code}-${oldDigest}.pdf`);
  fs.writeFileSync(oldPath, privateClientFolder);

  await expect(openQuotePdf(quote.id)).resolves.toEqual({ success: true });
  const openedPath = vi.mocked(shell.openPath).mock.lastCall?.[0];
  expect(openedPath).toBeDefined();
  expect(openedPath).not.toBe(oldPath);
  const text = await fallbackPdfText(fs.readFileSync(openedPath!));
  expect(text).toContain(quote.code);
  expect(text).not.toContain("private-client.test");
});

it("regenerates a cached proposal PDF after the proposal changes", async () => {
  const quote = createQuote({
    code: "QT-2026-003",
    currency: "USD",
    status: "DRAFT",
    items: [{ description: "Consulting", quantity: 1, unitPriceCents: 10000 }],
    amountCents: 10000,
    newClient: {
      name: "Website client",
      contactPerson,
      email: "client@example.com",
      currency: "USD",
      driveUrl: privateClientFolder,
    },
  });

  await exportQuotePdf(quote.id);
  const firstDigest = createHash("sha256")
    .update(`proposal-pdf-v2:${getActiveProfileId()}:${quote.id}`)
    .digest("hex")
    .slice(0, 12);
  const pdfPath = path.join(directory, `Proposal-${quote.code}-${firstDigest}.pdf`);
  const staleTime = new Date(Date.now() - 60_000);
  fs.utimesSync(pdfPath, staleTime, staleTime);

  const updated = setQuoteStatus(quote.id, "APPROVED");
  expect(updated.status).toBe("APPROVED");

  await expect(openQuotePdf(quote.id)).resolves.toEqual({ success: true });
  const refreshedText = await fallbackPdfText(fs.readFileSync(pdfPath));
  expect(refreshedText).toContain("APPROVED");
  expect(refreshedText).toContain(contactPerson);
  expect(refreshedText).not.toContain("private-client.test");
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

it("does not export a PDF automatically when creating an invoice", async () => {
  const created = createInvoice({
    requestId: randomUUID(),
    code: "NO-AUTO-PDF-001",
    currency: "USD",
    status: "UNPAID",
    amountCents: 25000,
    newClient: {
      name: "Acme Studio",
      contactPerson: "Alex",
      email: "alex@example.com",
      currency: "USD",
    },
    items: [{ description: "Design sprint", quantity: 1, unitPriceCents: 25000 }],
  });

  await new Promise((resolve) => setTimeout(resolve, 150));

  const pdfFiles = fs
    .readdirSync(directory)
    .filter((file) => file.toLowerCase().endsWith(".pdf"));
  expect(pdfFiles).toEqual([]);
  expect(getDb().select().from(invoicePdfExports).all()).toEqual([]);

  registerInvoiceHandlers(() => {});
  const handler = vi
    .mocked(ipcMain.handle)
    .mock.calls.find(([channel]) => channel === "invoices:exportPdf")![1];
  const result = await handler(trustedEvent(), created.id);
  expect(result).toMatchObject({ success: true, filePath: expect.any(String) });
  expect(fs.existsSync(result.filePath)).toBe(true);
});
