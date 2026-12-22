import fs from "node:fs";
import path from "node:path";
import { Worker } from "node:worker_threads";
import { createDecipheriv, scryptSync } from "node:crypto";
import { managedAttachmentPath, MAX_RECEIPT_BYTES } from "./managed-files";
import {
  commitWorkspaceImport,
  exportWorkspace,
  prepareWorkspaceImport,
} from "./backup";
import {
  MAX_ARCHIVE_ATTACHMENT_BYTES,
  MAX_ARCHIVE_ATTACHMENT_FILES,
  MAX_BACKUP_BYTES,
} from "../src/lib/backup-limits";
import type { ExportDataPayload } from "../src/types/settings";

import { MAGIC, SALT_BYTES, TAG_BYTES, receiptRows, frameNonce } from "./backup-format";
import { writeArchive, type ArchiveWriteJob } from "./backup-writer";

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

function captureBackupArchive(filePath: string, passphrase?: string): ArchiveWriteJob {
  const payload = exportWorkspace({ metadataOnly: true });
  return {
    filePath,
    passphrase,
    payload,
    receipts: [...receiptRows(payload).values()].map((row) => ({
      path: managedAttachmentPath(String(row.stored_name)),
      size: Number(row.size_bytes),
      hash: String(row.sha256),
    })),
  };
}

export function writeBackupArchive(filePath: string, passphrase?: string) {
  writeArchive(captureBackupArchive(filePath, passphrase));
}

export async function writeBackupArchiveInBackground(filePath: string, passphrase?: string) {
  const job = captureBackupArchive(filePath, passphrase);
  const workerPath = path.join(__dirname, "backup-writer.js")
    .replace(`${path.sep}app.asar${path.sep}`, `${path.sep}app.asar.unpacked${path.sep}`);
  // Unbundled test environments call the same writer directly.
  if (process.env.VITEST && !fs.existsSync(workerPath)) {
    writeArchive(job);
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const worker = new Worker(workerPath, { workerData: { type: "write-billflow-backup", job }, execArgv: [] });
    worker.once("message", (result: { success: boolean; error?: string }) => {
      if (result.success) resolve();
      else reject(new Error(result.error || "Could not write the backup."));
    });
    worker.once("error", reject);
    worker.once("exit", () => reject(new Error("The backup worker exited before saving.")));
  });
}

type RestoreMode = "replace" | "merge";

export function prepareRestoreBackupArchive(
  filePath: string,
  mode: RestoreMode,
  options: {
    previewMerge?: boolean;
    passphrase?: string;
    recovery?: boolean;
    checkpointAlreadySaved?: boolean;
    maxAttachmentBytes?: number;
    readLegacy?: (bytes: Buffer) => ExportDataPayload;
  } = {},
) {
  const handle = openBackup(filePath);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    fs.closeSync(handle);
  };
  try {
    const stat = fs.fstatSync(handle);
    if (!stat.isFile() || !stat.size) throw new Error("Backup is empty or invalid.");
    if (stat.size < MAGIC.length || !readAt(handle, 0, MAGIC.length).equals(MAGIC)) {
      if (stat.size > MAX_BACKUP_BYTES) throw new Error("Legacy backup exceeds 150 MB.");
      const bytes = readAt(handle, 0, stat.size);
      const payload = options.readLegacy ? options.readLegacy(bytes)
        : JSON.parse(bytes.toString("utf8")) as ExportDataPayload;
      const prepared = prepareWorkspaceImport(payload, mode, {
        previewMerge: options.previewMerge,
      });
      const exportedAt = payload.exportedAt;
      const receiptsCount = payload.files?.length ?? 0;
      return {
        previewResult: { ...prepared.previewResult, exportedAt, receiptsCount },
        commit: (commitOpts?: {
          recovery?: boolean;
          checkpointAlreadySaved?: boolean;
          checkpointPassphrase?: string;
        }) => ({
          ...commitWorkspaceImport(prepared, {
            recovery: commitOpts?.recovery ?? options.recovery,
            checkpointAlreadySaved:
              commitOpts?.checkpointAlreadySaved ?? options.checkpointAlreadySaved,
            checkpointPassphrase:
              commitOpts?.checkpointPassphrase ?? options.passphrase,
          }),
          exportedAt,
          receiptsCount,
        }),
        close,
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
      return {
        size,
        read: () => {
          const bytes = readAt(handle, start, size);
          if (!key) return bytes;
          const decipher = createDecipheriv("aes-256-gcm", key, frameNonce(frameIndex));
          decipher.setAuthTag(readAt(handle, start + size, TAG_BYTES));
          try {
            return Buffer.concat([decipher.update(bytes), decipher.final()]);
          } catch {
            throw new Error("Incorrect passphrase or damaged backup.");
          }
        },
      };
    };

    const payloadFrame = frame(MAX_BACKUP_BYTES);
    const payload = JSON.parse(payloadFrame.read().toString("utf8")) as ExportDataPayload;
    if (!Array.isArray(payload.files) || payload.files.length) throw new Error("Invalid backup header.");
    const receiptNames = [...receiptRows(payload).keys()];
    if (receiptNames.length > MAX_ARCHIVE_ATTACHMENT_FILES) {
      throw new Error("Backup has too many receipt files.");
    }
    const attachmentBudget = options.maxAttachmentBytes ?? MAX_ARCHIVE_ATTACHMENT_BYTES;
    let totalReceiptBytes = 0;
    const readers = new Map(
      receiptNames.map((name) => {
        const part = frame(MAX_RECEIPT_BYTES);
        totalReceiptBytes += part.size;
        if (totalReceiptBytes > attachmentBudget) {
          throw new Error("Backup attachments exceed the 2 GiB archive limit.");
        }
        return [name, part.read] as const;
      }),
    );
    if (position !== stat.size) throw new Error("Backup contains unexpected data.");
    const prepared = prepareWorkspaceImport(payload, mode, {
      previewMerge: options.previewMerge,
      readAttachment: (name) => {
        const read = readers.get(name);
        if (!read) throw new Error("A receipt is missing from the backup.");
        return read();
      },
    });
    const exportedAt = payload.exportedAt;
    const receiptsCount = readers.size;
    return {
      previewResult: { ...prepared.previewResult, exportedAt, receiptsCount },
      commit: (commitOpts?: {
        recovery?: boolean;
        checkpointAlreadySaved?: boolean;
        checkpointPassphrase?: string;
      }) => ({
        ...commitWorkspaceImport(prepared, {
          recovery: commitOpts?.recovery ?? options.recovery,
          checkpointAlreadySaved:
            commitOpts?.checkpointAlreadySaved ?? options.checkpointAlreadySaved,
          checkpointPassphrase:
            commitOpts?.checkpointPassphrase ?? options.passphrase,
        }),
        exportedAt,
        receiptsCount,
      }),
      close,
    };
  } catch (error) {
    close();
    throw error;
  }
}

export function restoreBackupArchive(
  filePath: string,
  mode: RestoreMode,
  options: {
    preview?: boolean;
    passphrase?: string;
    recovery?: boolean;
    checkpointAlreadySaved?: boolean;
    maxAttachmentBytes?: number;
    readLegacy?: (bytes: Buffer) => ExportDataPayload;
  } = {},
) {
  const prepared = prepareRestoreBackupArchive(filePath, mode, {
    ...options,
    previewMerge: Boolean(options.preview && mode === "merge"),
  });
  try {
    if (options.preview) return prepared.previewResult;
    return prepared.commit();
  } finally {
    prepared.close();
  }
}
