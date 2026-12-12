import { isMessageDraftUrl } from "../../src/lib/message-drafts";
import { captureWorkspace } from "../workspace-session";
import { app, dialog, shell } from "electron";
import { ipcMain } from "../security";
import { eq, getTableColumns } from "drizzle-orm";
import { randomUUID, createHash } from "crypto";
import { z } from "zod";
import fs from "fs";
import path from "path";
import { getActiveProfileId, getDb } from "../db";
import {
  attachments,
  invoicePayments,
  expenses,
  vendorPayouts,
  invoicePdfExports,
  invoices,
  workOrderPdfExports,
  workOrders,
} from "../db/schema";
import { attachmentOwnerSchema, recordId } from "../workflow-validation";
import { getOrCreateSettings } from "./settings";
import type { AttachmentOwner, AttachmentItem } from "../../src/types/workflow";
import { AppError } from "./errors";

import {
  MAX_RECEIPT_BYTES,
  managedAttachmentPath,
  receiptFormat,
  publishManagedAttachment,
  atomicWrite,
} from "../managed-files";
import { reclaimUnreferencedReceipts } from "../receipt-cleanup";
export { managedAttachmentPath } from "../managed-files";

const ownerColumn = (type: AttachmentOwner["type"]) =>
  type === "payment"
    ? attachments.paymentId
    : type === "expense"
      ? attachments.expenseId
      : attachments.payoutId;
function checkOwner(owner: AttachmentOwner) {
  const db = getDb();
  const row =
    owner.type === "payment"
      ? db
          .select()
          .from(invoicePayments)
          .where(eq(invoicePayments.id, owner.id))
          .get()
      : owner.type === "expense"
        ? db.select().from(expenses).where(eq(expenses.id, owner.id)).get()
        : db
            .select()
            .from(vendorPayouts)
            .where(eq(vendorPayouts.id, owner.id))
            .get();
  if (!row)
    throw new AppError(
      "NOT_FOUND",
      "Save the payment, expense or payout before attaching its receipt.",
    );
}
function publicAttachment(
  row: typeof attachments.$inferSelect,
): AttachmentItem {
  const {
    id,
    paymentId,
    expenseId,
    payoutId,
    originalName,
    mimeType,
    sizeBytes,
    createdAt,
  } = row;
  return {
    id,
    paymentId,
    expenseId,
    payoutId,
    originalName,
    mimeType,
    sizeBytes,
    createdAt,
  };
}
export function invoiceReceipts(id: string): Record<string,AttachmentItem[]> {
  const rows=getDb().select(getTableColumns(attachments)).from(attachments)
    .innerJoin(invoicePayments,eq(invoicePayments.id,attachments.paymentId))
    .where(eq(invoicePayments.invoiceId,recordId.parse(id))).all();
  const result: Record<string,AttachmentItem[]> = Object.create(null);
  for (const row of rows) (result[row.paymentId!] ??= []).push(publicAttachment(row));
  return result;
}

export function listAttachments(input: AttachmentOwner): AttachmentItem[] {
  const owner = attachmentOwnerSchema.parse(input);
  checkOwner(owner);
  return getDb()
    .select()
    .from(attachments)
    .where(eq(ownerColumn(owner.type), owner.id))
    .all()
    .map(publicAttachment);
}
// Source paths come only from the native picker; this helper is not exposed to the renderer.
export function copyReceiptBytes(
  input: AttachmentOwner,
  bytes: Buffer,
  originalName: string,
  requestId: string,
) {
  const owner = attachmentOwnerSchema.parse(input);
  recordId.parse(requestId);
  checkOwner(owner);
  const db = getDb();
  const existing = db
    .select()
    .from(attachments)
    .where(eq(attachments.id, requestId))
    .get();
  if (existing) {
    if (
      (owner.type === "payment"
        ? existing.paymentId
        : owner.type === "expense"
          ? existing.expenseId
          : existing.payoutId) !== owner.id
    )
      throw new Error("Receipt request belongs to another record.");
    return publicAttachment(existing);
  }
  if (bytes.length === 0 || bytes.length > MAX_RECEIPT_BYTES)
    throw new Error("Receipt must be smaller than 20 MB.");
  const { extension, mimeType } = receiptFormat(bytes);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const storedName = `${sha256}.${extension}`;
  const { destination, created } = publishManagedAttachment(storedName, bytes);
  const cleanName = path.basename(originalName || "").slice(0, 255) || `receipt.${extension}`;
  try {
    db.insert(attachments)
      .values({
        id: requestId,
        paymentId: owner.type === "payment" ? owner.id : null,
        expenseId: owner.type === "expense" ? owner.id : null,
        payoutId: owner.type === "payout" ? owner.id : null,
        originalName: cleanName,
        storedName,
        mimeType,
        sizeBytes: bytes.length,
        sha256,
        createdAt: new Date().toISOString(),
      })
      .run();
    return publicAttachment(
      db.select().from(attachments).where(eq(attachments.id, requestId)).get()!,
    );
  } catch (error) {
    if (created) fs.rmSync(destination, { force: true });
    throw error;
  }
}

export function copyReceipt(
  input: AttachmentOwner,
  source: string,
  requestId: string,
) {
  const owner = attachmentOwnerSchema.parse(input);
  recordId.parse(requestId);
  checkOwner(owner);
  const db = getDb();
  const existing = db
    .select()
    .from(attachments)
    .where(eq(attachments.id, requestId))
    .get();
  if (existing) {
    if (
      (owner.type === "payment"
        ? existing.paymentId
        : owner.type === "expense"
          ? existing.expenseId
          : existing.payoutId) !== owner.id
    )
      throw new Error("Receipt request belongs to another record.");
    return publicAttachment(existing);
  }
  const stat = fs.statSync(source);
  if (!stat.isFile() || stat.size === 0 || stat.size > MAX_RECEIPT_BYTES)
    throw new Error("Receipt must be a file smaller than 20 MB.");
  const bytes = fs.readFileSync(source);
  return copyReceiptBytes(owner, bytes, path.basename(source), requestId);
}

/** Atomically replaces an existing stored receipt attachment and reclaims any unreferenced blob. */
export function replaceReceiptBytes(
  attachmentId: string,
  bytes: Buffer,
  originalName: string,
): AttachmentItem {
  const id = recordId.parse(attachmentId);
  const db = getDb();
  const existing = db
    .select()
    .from(attachments)
    .where(eq(attachments.id, id))
    .get();
  if (!existing) throw new AppError("NOT_FOUND", "Receipt not found.");
  if (bytes.length === 0 || bytes.length > MAX_RECEIPT_BYTES)
    throw new Error("Receipt must be smaller than 20 MB.");
  const { extension, mimeType } = receiptFormat(bytes);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const storedName = `${sha256}.${extension}`;
  const { destination, created } = publishManagedAttachment(storedName, bytes);
  const cleanName =
    path.basename(originalName || "").slice(0, 255) || `receipt.${extension}`;
  try {
    db.update(attachments)
      .set({
        originalName: cleanName,
        storedName,
        mimeType,
        sizeBytes: bytes.length,
        sha256,
        createdAt: new Date().toISOString(),
      })
      .where(eq(attachments.id, id))
      .run();
  } catch (error) {
    if (created) fs.rmSync(destination, { force: true });
    throw error;
  }
  reclaimUnreferencedReceipts();
  return publicAttachment(
    db.select().from(attachments).where(eq(attachments.id, id)).get()!,
  );
}

/** Replaces an existing stored receipt attachment from a validated disk source path. */
export function replaceReceipt(
  attachmentId: string,
  source: string,
): AttachmentItem {
  recordId.parse(attachmentId);
  const stat = fs.statSync(source);
  if (!stat.isFile() || stat.size === 0 || stat.size > MAX_RECEIPT_BYTES)
    throw new Error("Receipt must be a file smaller than 20 MB.");
  const bytes = fs.readFileSync(source);
  return replaceReceiptBytes(attachmentId, bytes, path.basename(source));
}
export async function openAttachment(id: string) {
  const row = getDb()
    .select()
    .from(attachments)
    .where(eq(attachments.id, recordId.parse(id)))
    .get();
  if (!row) throw new Error("Receipt not found.");
  const file = managedAttachmentPath(row.storedName);
  if (!fs.existsSync(file))
    throw new Error(
      "Receipt file is missing. Restore it from a complete backup.",
    );
  const stat = fs.lstatSync(file);
  if (
    stat.isSymbolicLink() ||
    !stat.isFile() ||
    stat.size <= 0 ||
    stat.size > MAX_RECEIPT_BYTES ||
    stat.size !== row.sizeBytes
  )
    throw new Error("Receipt integrity check failed.");
  if (
    createHash("sha256").update(fs.readFileSync(file)).digest("hex") !==
    row.sha256
  )
    throw new Error("Receipt integrity check failed.");
  const error = await shell.openPath(file);
  if (error) throw new Error(error);
}
export function pdfOutputDirectory() {
  const value =
    getOrCreateSettings().pdfExportDirectory || app.getPath("downloads");
  if (!path.isAbsolute(value))
    throw new Error("Choose an absolute PDF export directory in Settings.");
  if (!fs.existsSync(value))
    throw new Error(
      "PDF export folder is missing. Choose another folder in Settings.",
    );
  const stat = fs.lstatSync(value);
  if (stat.isSymbolicLink() || !stat.isDirectory())
    throw new Error(
      "PDF export folder must be a real directory, not a symbolic link.",
    );
  fs.accessSync(value, fs.constants.W_OK);
  return value;
}
function assertNonSymlinkFile(filePath: string, message: string) {
  const stat = fs.lstatSync(filePath);
  if (stat.isSymbolicLink() || !stat.isFile()) throw new Error(message);
}
function assertPdfFileHeader(filePath: string, message: string) {
  const header = Buffer.alloc(5);
  let handle: number | undefined;
  try {
    handle = fs.openSync(filePath, "r");
    const bytesRead = fs.readSync(handle, header, 0, 5, 0);
    if (bytesRead < 5 || header.toString("ascii") !== "%PDF-") {
      throw new Error(message);
    }
  } finally {
    if (handle !== undefined) fs.closeSync(handle);
  }
}
// The PDF generator calls this in the main process after saving its invoice.
export function saveInvoicePdf(invoiceId: string, bytes: Buffer) {
  const invoice = getDb()
    .select()
    .from(invoices)
    .where(eq(invoices.id, recordId.parse(invoiceId)))
    .get();
  if (!invoice || invoice.trashedAt)
    throw new Error("An active invoice is required to export a PDF.");
  if (bytes.subarray(0, 5).toString() !== "%PDF-")
    throw new Error("Invoice exporter did not produce a PDF.");
  const name = `${invoice.code.replace(/[^a-zA-Z0-9_-]/g, "_")}-${createHash("sha256").update(`${getActiveProfileId()}:${invoiceId}`).digest("hex").slice(0, 12)}.pdf`;
  const filePath = path.join(pdfOutputDirectory(), name);
  if (fs.existsSync(filePath) && fs.lstatSync(filePath).isSymbolicLink())
    throw new Error("Cannot overwrite a symbolic link when exporting PDF.");
  atomicWrite(filePath, bytes);
  getDb()
    .insert(invoicePdfExports)
    .values({ invoiceId, filePath, exportedAt: new Date().toISOString() })
    .onConflictDoUpdate({
      target: invoicePdfExports.invoiceId,
      set: { filePath, exportedAt: new Date().toISOString() },
    })
    .run();
  return filePath;
}

export function saveWorkOrderPdf(workOrderId: string, bytes: Buffer): string {
  if (
    !getDb()
      .select()
      .from(workOrders)
      .where(eq(workOrders.id, recordId.parse(workOrderId)))
      .get()
  )
    throw new Error("Voucher not found.");
  if (bytes.subarray(0, 5).toString() !== "%PDF-")
    throw new Error("Voucher exporter did not produce a PDF.");
  const safeId = workOrderId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(-12);
  const name = `VOUCHER-${safeId}-${createHash("sha256").update(`${getActiveProfileId()}:${workOrderId}`).digest("hex").slice(0, 8)}.pdf`;
  const filePath = path.join(pdfOutputDirectory(), name);
  if (fs.existsSync(filePath) && fs.lstatSync(filePath).isSymbolicLink())
    throw new Error("Cannot overwrite a symbolic link when exporting PDF.");
  atomicWrite(filePath, bytes);
  getDb()
    .insert(workOrderPdfExports)
    .values({ workOrderId, filePath, exportedAt: new Date().toISOString() })
    .onConflictDoUpdate({
      target: workOrderPdfExports.workOrderId,
      set: { filePath, exportedAt: new Date().toISOString() },
    })
    .run();
  return filePath;
}

export async function openWorkOrderPdf(
  id: string,
  reveal = false,
): Promise<void> {
  if (typeof reveal !== "boolean") throw new Error("Invalid reveal option.");
  const filePath = getDb()
    .select()
    .from(workOrderPdfExports)
    .where(eq(workOrderPdfExports.workOrderId, recordId.parse(id)))
    .get()?.filePath;
  if (!filePath) throw new Error("Export the voucher PDF first.");
  if (!fs.existsSync(filePath))
    throw new Error("Voucher PDF file not found. Export it again.");
  assertNonSymlinkFile(filePath, "Invalid voucher PDF file.");
  if (path.extname(filePath).toLowerCase() !== ".pdf")
    throw new Error("Invalid voucher PDF path.");
  assertPdfFileHeader(filePath, "Invalid voucher PDF file.");
  if (reveal) shell.showItemInFolder(filePath);
  else {
    const error = await shell.openPath(filePath);
    if (error) throw new Error(error);
  }
}

export async function openInvoicePdf(invoiceId: string, reveal = false) {
  if (typeof reveal !== "boolean") throw new Error("Invalid reveal option.");
  const record = getDb()
    .select()
    .from(invoicePdfExports)
    .where(eq(invoicePdfExports.invoiceId, recordId.parse(invoiceId)))
    .get();
  if (!record || !fs.existsSync(record.filePath))
    throw new Error("No saved PDF is available. Export this invoice again.");
  assertNonSymlinkFile(record.filePath, "Invalid invoice PDF file.");
  if (path.extname(record.filePath).toLowerCase() !== ".pdf")
    throw new Error("Invalid invoice PDF path.");
  assertPdfFileHeader(record.filePath, "Invalid invoice PDF file.");
  if (reveal) shell.showItemInFolder(record.filePath);
  else {
    const error = await shell.openPath(record.filePath);
    if (error) throw new Error(error);
  }
}
type StagedSelection = {
  sender: Electron.WebContents;
  workspace: ReturnType<typeof captureWorkspace>;
  expires: number;
  source?: string;
  bytes?: Buffer;
  originalName?: string;
};
const selections = new Map<string, StagedSelection>();
const observedSenders = new WeakSet<Electron.WebContents>();
function expireSelectionsOnNavigation(sender: Electron.WebContents) {
  if (observedSenders.has(sender)) return;
  observedSenders.add(sender);
  const revoke = () => {
    for (const [token, selection] of selections)
      if (selection.sender === sender) selections.delete(token);
  };
  sender.on("did-start-navigation", (event) => {
    if (event.isMainFrame) revoke();
  });
  sender.once("destroyed", revoke);
}
function storeReceiptSelection(
  sender: Electron.WebContents,
  workspace: ReturnType<typeof captureWorkspace>,
  entry: Omit<StagedSelection, "sender" | "workspace" | "expires">,
) {
  for (const [id, selection] of selections) {
    if (selection.expires < Date.now()) selections.delete(id);
  }
  if (selections.size >= 64) {
    selections.delete(selections.keys().next().value!);
  }
  const token = randomUUID();
  selections.set(token, {
    sender,
    workspace,
    ...entry,
    expires: Date.now() + 5 * 60 * 1000,
  });
  return token;
}

/**
 * Non-consuming, sender-verified read of a staged receipt capability token for
 * local OCR scanning (so the subsequent attachment save still succeeds).
 */
export function peekStagedAttachmentBytes(
  sender: Electron.WebContents,
  token: string,
): { bytes: Buffer; originalName: string; mimeType: string } {
  const selection = selections.get(token);
  if (
    !selection ||
    selection.sender !== sender ||
    selection.expires < Date.now()
  ) {
    throw new Error(
      "Receipt preview expired. Please re-select the receipt file.",
    );
  }
  if (selection.bytes) {
    const { mimeType } = receiptFormat(selection.bytes);
    return {
      bytes: selection.bytes,
      originalName: selection.originalName || "receipt",
      mimeType,
    };
  }
  if (!selection.source) {
    throw new Error("Staged receipt has no readable source.");
  }
  assertNonSymlinkFile(selection.source, "Receipt cannot be a symbolic link.");
  const bytes = fs.readFileSync(selection.source);
  if (bytes.length === 0 || bytes.length > MAX_RECEIPT_BYTES) {
    throw new Error("Receipt must be smaller than 20 MB.");
  }
  const { mimeType } = receiptFormat(bytes);
  return {
    bytes,
    originalName: path.basename(selection.source),
    mimeType,
  };
}

function stageValidatedReceiptPath(
  sender: Electron.WebContents,
  workspace: ReturnType<typeof captureWorkspace>,
  source: string,
) {
  const stat = fs.lstatSync(source);
  if (
    stat.isSymbolicLink() ||
    !stat.isFile() ||
    stat.size <= 0 ||
    stat.size > MAX_RECEIPT_BYTES
  ) {
    throw new Error("Receipt must be a file smaller than 20 MB.");
  }
  const magic = Buffer.alloc(Math.min(12, stat.size));
  let handle: number | undefined;
  try {
    handle = fs.openSync(source, "r");
    fs.readSync(handle, magic, 0, magic.length, 0);
  } finally {
    if (handle !== undefined) fs.closeSync(handle);
  }
  receiptFormat(magic);
  const token = storeReceiptSelection(sender, workspace, { source });
  // The historical path property now carries an opaque capability, never a disk path.
  return { path: token, name: path.basename(source), size: stat.size };
}

async function selectReceiptFile(event: Electron.IpcMainInvokeEvent) {
  const workspace = captureWorkspace();
  expireSelectionsOnNavigation(event.sender);
  const result = await dialog.showOpenDialog({
    title: "Select receipt",
    properties: ["openFile"],
    filters: [
      { name: "Receipts", extensions: ["pdf", "png", "jpg", "jpeg", "webp"] },
    ],
  });
  workspace.assertCurrent();
  if (result.canceled || !result.filePaths[0]) return null;
  return stageValidatedReceiptPath(event.sender, workspace, result.filePaths[0]);
}

export function stageReceiptFromPath(
  event: Electron.IpcMainInvokeEvent,
  sourcePath: string,
) {
  if (typeof sourcePath !== "string" || !path.isAbsolute(sourcePath)) {
    throw new Error("Invalid receipt file path.");
  }
  const workspace = captureWorkspace();
  expireSelectionsOnNavigation(event.sender);
  return stageValidatedReceiptPath(event.sender, workspace, sourcePath);
}

const droppedReceiptNameSchema = z.string().trim().min(1).max(255);
export function stageReceiptBytes(
  event: Electron.IpcMainInvokeEvent,
  name: string,
  data: Uint8Array | ArrayBuffer,
) {
  const workspace = captureWorkspace();
  expireSelectionsOnNavigation(event.sender);
  const cleanName = path.basename(droppedReceiptNameSchema.parse(name));
  if (!cleanName || cleanName === "." || cleanName === "..") {
    throw new Error("Invalid receipt file name.");
  }
  const bytes =
    data instanceof Uint8Array
      ? Buffer.from(data.buffer, data.byteOffset, data.byteLength)
      : data instanceof ArrayBuffer
        ? Buffer.from(data)
        : null;
  if (!bytes || bytes.length === 0 || bytes.length > MAX_RECEIPT_BYTES) {
    throw new Error("Receipt must be a file smaller than 20 MB.");
  }
  receiptFormat(bytes.subarray(0, Math.min(12, bytes.length)));
  const token = storeReceiptSelection(event.sender, workspace, {
    bytes: Buffer.from(bytes),
    originalName: cleanName,
  });
  return { path: token, name: cleanName, size: bytes.length };
}

export function registerFileHandlers(broadcast: () => void) {
  ipcMain.handle("attachments:invoiceReceipts", (_e, id: string) => invoiceReceipts(id));
  ipcMain.handle("attachments:list", (_e, owner: AttachmentOwner) =>
    listAttachments(owner),
  );
  ipcMain.handle("attachments:open", (_e, id: string) => openAttachment(id));
  ipcMain.handle(
    "attachments:select",
    async (
      event,
      input: AttachmentOwner,
      requestId: string,
      token?: string,
    ) => {
      const workspace = captureWorkspace();
      const owner = attachmentOwnerSchema.parse(input);
      recordId.parse(requestId);
      checkOwner(owner);
      const selected = token ? { path: token } : await selectReceiptFile(event);
      workspace.assertCurrent();
      if (!selected) return null;
      const selection = selections.get(selected.path);
      if (
        !selection ||
        selection.sender !== event.sender ||
        selection.expires < Date.now()
      )
        throw new Error("Select this receipt using the file picker again.");
      selections.delete(selected.path);
      selection.workspace.assertCurrent();
      const receipt = selection.bytes
        ? copyReceiptBytes(
            owner,
            selection.bytes,
            selection.originalName || "receipt",
            requestId,
          )
        : copyReceipt(owner, selection.source!, requestId);
      broadcast();
      return receipt;
    },
  );
  ipcMain.handle(
    "attachments:replace",
    async (event, attachmentIdInput: string, token?: string) => {
      const workspace = captureWorkspace();
      const attachmentId = recordId.parse(attachmentIdInput);
      const existing = getDb()
        .select()
        .from(attachments)
        .where(eq(attachments.id, attachmentId))
        .get();
      if (!existing) throw new AppError("NOT_FOUND", "Receipt not found.");
      const selected = token ? { path: token } : await selectReceiptFile(event);
      workspace.assertCurrent();
      if (!selected) return null;
      const selection = selections.get(selected.path);
      if (
        !selection ||
        selection.sender !== event.sender ||
        selection.expires < Date.now()
      )
        throw new Error("Select this receipt using the file picker again.");
      selections.delete(selected.path);
      selection.workspace.assertCurrent();
      const receipt = selection.bytes
        ? replaceReceiptBytes(
            attachmentId,
            selection.bytes,
            selection.originalName || "receipt",
          )
        : replaceReceipt(attachmentId, selection.source!);
      broadcast();
      return receipt;
    },
  );
  ipcMain.handle("attachments:chooseFile", (event) => selectReceiptFile(event));
  ipcMain.handle("attachments:stageDroppedPath", (event, filePath: string) =>
    stageReceiptFromPath(event, filePath),
  );
  ipcMain.handle(
    "attachments:stageDroppedFile",
    (event, name: string, data: Uint8Array | ArrayBuffer) =>
      stageReceiptBytes(event, name, data),
  );
  ipcMain.handle("files:selectPdfDirectory", async () => {
    const workspace = captureWorkspace();
    const result = await dialog.showOpenDialog({
      title: "Choose invoice PDF folder",
      properties: ["openDirectory", "createDirectory"],
    });
    workspace.assertCurrent();
    if (result.canceled || !result.filePaths[0]) return null;
    fs.accessSync(result.filePaths[0], fs.constants.W_OK);
    return result.filePaths[0];
  });
  ipcMain.handle("files:openDraft", async (_event, link: string) => {
    if (typeof link !== "string" || !isMessageDraftUrl(link))
      throw new Error("Invalid WhatsApp or SMS draft.");
    await shell.openExternal(new URL(link).href);
  });
  ipcMain.handle("files:openInvoicePdf", (_e, id: string, reveal?: boolean) =>
    openInvoicePdf(id, reveal),
  );
}
