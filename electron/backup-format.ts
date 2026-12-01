import type { ExportDataPayload } from "../src/types/settings";

export const MAGIC = Buffer.from("BILLFLOW-BACKUP-3\n");
export const SALT_BYTES = 16;
export const TAG_BYTES = 16;
const MAX_FILES = 5000;

export function receiptRows(payload: ExportDataPayload) {
  const rows = payload.records?.attachments;
  if (!Array.isArray(rows)) throw new Error("Backup is missing its receipt list.");
  const unique = new Map(rows.map((row) => [String(row.stored_name), row]));
  if (unique.size > MAX_FILES) throw new Error("Backup contains too many receipts.");
  return unique;
}

export function frameNonce(index: number) {
  const nonce = Buffer.alloc(12);
  nonce.writeUInt32BE(index, 8);
  return nonce;
}
