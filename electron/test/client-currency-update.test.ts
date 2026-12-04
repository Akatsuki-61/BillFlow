import { trustedEvent } from "./trusted-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { randomUUID } from "crypto";
import { ipcMain } from "electron";
import { closeDatabaseForTesting, initDatabase } from "../db";
import { registerClientHandlers } from "../ipc/clients";
import { createInvoice, getInvoiceWithClient } from "../ipc/invoices";

vi.mock("electron", () => ({
  app: undefined,
  BrowserWindow: undefined,
  ipcMain: { handle: vi.fn() },
  shell: { openPath: vi.fn().mockResolvedValue("") },
}));

let directory: string;

beforeEach(() => {
  closeDatabaseForTesting();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "billflow-client-currency-"));
  initDatabase(path.join(directory, "billflow.db"));
});

afterEach(() => {
  closeDatabaseForTesting();
  vi.clearAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

it("updates client billing currency via clients:update while preserving existing invoice currency", async () => {
  const broadcast = vi.fn();
  registerClientHandlers(broadcast);

  const createHandler = vi
    .mocked(ipcMain.handle)
    .mock.calls.find(([channel]) => channel === "clients:create")![1];
  const updateHandler = vi
    .mocked(ipcMain.handle)
    .mock.calls.find(([channel]) => channel === "clients:update")![1];

  const created = await createHandler(trustedEvent(), {
    name: "Palm Grove Cafe",
    category: "Small Business",
    contactPerson: "Maya Silva",
    email: "billing@palmgrove.example.com",
    currency: "LKR",
    driveUrl: "https://drive.google.com/drive/folders/billflow-qa-palm-grove",
  });
  expect(created.currency).toBe("LKR");

  const existingInvoice = createInvoice({
    requestId: randomUUID(),
    clientId: created.id,
    code: "INV-2026-001",
    currency: "LKR",
    amountCents: 100_000,
    items: [{ description: "Website Build", quantity: 1, unitPriceCents: 100_000 }],
  });

  const switchedToUsd = await updateHandler(trustedEvent(), created.id, {
    currency: "USD",
  });
  expect(switchedToUsd.currency).toBe("USD");
  expect(broadcast).toHaveBeenCalled();

  const preservedInvoice = getInvoiceWithClient(existingInvoice.id);
  expect(preservedInvoice?.currency).toBe("LKR");

  const restoredToLkr = await updateHandler(trustedEvent(), created.id, {
    currency: "LKR",
  });
  expect(restoredToLkr.currency).toBe("LKR");
});
