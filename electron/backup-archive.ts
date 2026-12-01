import fs from "node:fs";
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { atomicWriteWith, MAX_RECEIPT_BYTES } from "./managed-files";
import { exportWorkspace, importWorkspace, readBackupAttachment } from "./backup";
import { MAX_BACKUP_BYTES } from "../src/lib/backup-limits";
import type { ExportDataPayload } from "../src/types/settings";

const MAGIC = Buffer.from("BILLFLOW-BACKUP-3\n");
const SALT_BYTES = 16;
const TAG_BYTES = 16;
const MAX_FILES = 5000;

function receiptRows(payload: ExportDataPayload) {
  const rows = payload.records?.attachments;
  if (!Array.isArray(rows)) throw new Error("Backup is missing its receipt list.");
  const unique = new Map(rows.map((row) => [String(row.stored_name), row]));
  if (unique.size > MAX_FILES) throw new Error("Backup contains too many receipts.");
  return unique;
}

function frameNonce(index: number) {
  const nonce = Buffer.alloc(12);
  nonce.writeUInt32BE(index, 8);
  return nonce;
}

function openBackup(filePath: string) {
  if (!fs.lstatSync(filePath).isFile()) throw new Error("Backup must be a regular file.");
  return fs.openSync(filePath, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
}

function readAt(handle: number, position: number, size: number) {
  const bytes = Buffer.allocUnsafe(size);
  let read = 0;
  while (read < size) {
    const count = fs.readSync(handle, bytes, read, size - read, position + read);
    if (!count) throw new Error("Backup is incomplete.");
    read += count;
  }
  return bytes;
}

export function writeBackupArchive(filePath: string, passphrase?: string) {
  const payload = exportWorkspace({ metadataOnly: true });
  const salt = randomBytes(SALT_BYTES);
  const key = passphrase === undefined ? null : scryptSync(passphrase, salt, 32);
  atomicWriteWith(filePath, (handle) => {
    fs.writeFileSync(handle, Buffer.concat([MAGIC, Buffer.from([key ? 1 : 0]), salt]));
    let index = 0;
    const writeFrame = (bytes: Buffer) => {
      const size = Buffer.alloc(4);
      size.writeUInt32BE(bytes.length);
      fs.writeFileSync(handle, size);
      if (!key) {
        fs.writeFileSync(handle, bytes);
      } else {
        const cipher = createCipheriv("aes-256-gcm", key, frameNonce(index));
        fs.writeFileSync(handle, cipher.update(bytes));
        fs.writeFileSync(handle, cipher.final());
        fs.writeFileSync(handle, cipher.getAuthTag());
      }
      index++;
    };
    writeFrame(Buffer.from(JSON.stringify(payload), "utf8"));
    for (const row of receiptRows(payload).values()) writeFrame(readBackupAttachment(row));
  });
}

type RestoreMode = "replace" | "merge";

export function restoreBackupArchive(
  filePath: string,
  mode: RestoreMode,
  options: {
    preview?: boolean;
    passphrase?: string;
    recovery?: boolean;
    readLegacy?: (bytes: Buffer) => ExportDataPayload;
  } = {},
) {
  const handle = openBackup(filePath);
  try {
    const stat = fs.fstatSync(handle);
    if (!stat.isFile() || !stat.size) throw new Error("Backup is empty or invalid.");
    if (stat.size < MAGIC.length || !readAt(handle, 0, MAGIC.length).equals(MAGIC)) {
      if (stat.size > MAX_BACKUP_BYTES) throw new Error("Legacy backup exceeds 150 MB.");
      const bytes = readAt(handle, 0, stat.size);
      const payload = options.readLegacy ? options.readLegacy(bytes)
        : JSON.parse(bytes.toString("utf8")) as ExportDataPayload;
      return {
        ...importWorkspace(payload, mode, options.preview, { recovery: options.recovery }),
        exportedAt: payload.exportedAt,
        receiptsCount: payload.files?.length ?? 0,
      };
    }

    const header = readAt(handle, MAGIC.length, 1 + SALT_BYTES);
    const encrypted = header[0] === 1;
    if (header[0] > 1 || encrypted !== (options.passphrase !== undefined)) {
      throw new Error(encrypted ? "A backup passphrase is required." : "This is an unencrypted backup.");
    }
    const key = encrypted ? scryptSync(options.passphrase!, header.subarray(1), 32) : null;
    let position = MAGIC.length + header.length;
    let index = 0;
    const frame = (maxBytes: number) => {
      const size = readAt(handle, position, 4).readUInt32BE();
      position += 4;
      const start = position;
      position += size + (key ? TAG_BYTES : 0);
      if (size === 0 || size > maxBytes || position > stat.size) {
        throw new Error("Invalid or incomplete backup part.");
      }
      const frameIndex = index++;
      return () => {
        const bytes = readAt(handle, start, size);
        if (!key) return bytes;
        const decipher = createDecipheriv("aes-256-gcm", key, frameNonce(frameIndex));
        decipher.setAuthTag(readAt(handle, start + size, TAG_BYTES));
        try {
          return Buffer.concat([decipher.update(bytes), decipher.final()]);
        } catch {
          throw new Error("Incorrect passphrase or damaged backup.");
        }
      };
    };

    const payload = JSON.parse(frame(MAX_BACKUP_BYTES)().toString("utf8")) as ExportDataPayload;
    if (!Array.isArray(payload.files) || payload.files.length) throw new Error("Invalid backup header.");
    const readers = new Map(
      [...receiptRows(payload).keys()].map((name) => [name, frame(MAX_RECEIPT_BYTES)]),
    );
    if (position !== stat.size) throw new Error("Backup contains unexpected data.");
    return {
      ...importWorkspace(payload, mode, options.preview, {
        recovery: options.recovery,
        readAttachment: (name) => {
          const read = readers.get(name);
          if (!read) throw new Error("A receipt is missing from the backup.");
          return read();
        },
      }),
      exportedAt: payload.exportedAt,
      receiptsCount: readers.size,
    };
  } finally {
    fs.closeSync(handle);
  }
}
