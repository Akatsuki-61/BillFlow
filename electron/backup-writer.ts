import fs from "node:fs";
import { createCipheriv, createHash, randomBytes, scryptSync } from "node:crypto";
import { parentPort, workerData } from "node:worker_threads";
import { atomicWriteWith } from "./atomic-write";
import { MAGIC, SALT_BYTES, frameNonce } from "./backup-format";
import type { ExportDataPayload } from "../src/types/settings";

export interface ArchiveWriteJob {
  filePath: string;
  passphrase?: string;
  payload: ExportDataPayload;
  receipts: { path: string; size: number; hash: string }[];
}

export function writeArchive({ filePath, passphrase, payload, receipts }: ArchiveWriteJob) {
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
    for (const receipt of receipts) {
      const stat = fs.lstatSync(receipt.path);
      if (!stat.isFile() || stat.size !== receipt.size || stat.size > 20 * 1024 * 1024) {
        throw new Error("A receipt changed during backup. Please try again.");
      }
      const bytes = fs.readFileSync(receipt.path);
      if (bytes.length !== receipt.size || createHash("sha256").update(bytes).digest("hex") !== receipt.hash) {
        throw new Error("A receipt changed during backup. Please try again.");
      }
      writeFrame(bytes);
    }
  });
}

if (parentPort && workerData?.type === "write-billflow-backup") {
  try {
    writeArchive(workerData.job);
    parentPort.postMessage({ success: true });
  } catch (error) {
    parentPort.postMessage({
      success: false,
      error: error instanceof Error ? error.message : "Could not write the backup.",
    });
  }
}
