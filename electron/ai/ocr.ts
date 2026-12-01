import fs from "node:fs";
import path from "node:path";
import type { Worker } from "tesseract.js";
import { getBundledTessdataDir, isOcrReady } from "./config";

const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MiB
const SCAN_TIMEOUT_MS = 30_000;
const SCAN_ERROR = "BillFlow could not read this image. Enter the details manually or try another image.";
const IDLE_DISPOSE_MS = 5 * 60 * 1000;

let workerPromise: Promise<Worker> | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;

function toUnpackedPath(resolvedPath: string): string {
  const asarToken = `${path.sep}app.asar${path.sep}`;
  const unpackedToken = `${path.sep}app.asar.unpacked${path.sep}`;
  return resolvedPath.includes(asarToken)
    ? resolvedPath.replace(asarToken, unpackedToken)
    : resolvedPath;
}

function scheduleIdleDispose() {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    idleTimer = null;
    void disposeOcrWorker();
  }, IDLE_DISPOSE_MS);
  idleTimer.unref?.();
}

export async function disposeOcrWorker(): Promise<void> {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  const pending = workerPromise;
  workerPromise = null;
  if (!pending) return;
  try {
    const worker = await pending;
    await worker.terminate();
  } catch {
    // ignore cleanup failure
  }
}

function getOcrWorker(): Promise<Worker> {
  if (!isOcrReady()) {
    throw new Error("The offline scanner is unavailable. Enter the details manually or reinstall BillFlow.");
  }
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker, OEM } = await import("tesseract.js");
      const langPath = getBundledTessdataDir();
      const workerPath = toUnpackedPath(path.join(__dirname, "ocr-worker.js"));
      if (!fs.existsSync(workerPath) && workerPath.includes("app.asar.unpacked")) throw new Error(SCAN_ERROR);
      let rejectSetup: (error: Error) => void = () => {};
      const setupError = new Promise<never>((_, reject) => { rejectSetup = reject; });
      const started = createWorker("eng", OEM.LSTM_ONLY, {
        langPath,
        cachePath: langPath,
        cacheMethod: "readOnly",
        gzip: true,
        ...(fs.existsSync(workerPath) ? { workerPath } : {}),
        errorHandler: () => rejectSetup(new Error(SCAN_ERROR)),
      });
      return Promise.race([started, setupError]);
    })();
  }
  return workerPromise;
}

export function decodeBase64Image(imageBase64: string): Buffer {
  const trimmed = imageBase64.trim();
  const commaIdx = trimmed.indexOf(",");
  const rawBase64 =
    trimmed.startsWith("data:") && commaIdx !== -1
      ? trimmed.slice(commaIdx + 1)
      : trimmed;

  const estimatedBytes = Math.ceil((rawBase64.length * 3) / 4);
  if (estimatedBytes > MAX_IMAGE_BYTES) {
    throw new Error("Screenshot is too large (maximum 15 MB).");
  }

  const buffer = Buffer.from(rawBase64, "base64");
  if (buffer.length < 16) {
    throw new Error("Invalid or empty image data.");
  }

  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8;
  const isWebp =
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP";
  const isBmp = buffer[0] === 0x42 && buffer[1] === 0x4d;
  const isGif = buffer.subarray(0, 3).toString("ascii") === "GIF";

  if (!isPng && !isJpeg && !isWebp && !isBmp && !isGif) {
    throw new Error(
      "Unsupported image format. Please paste a PNG, JPEG, or WebP screenshot.",
    );
  }

  return buffer;
}

export async function runLocalOcr(imageBase64: string): Promise<{
  text: string;
  confidence: number;
}> {
  const buffer = decodeBase64Image(imageBase64);
  const pending = getOcrWorker();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      pending.then((worker) => worker.recognize(buffer)),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error(SCAN_ERROR)), SCAN_TIMEOUT_MS);
      }),
    ]);
    scheduleIdleDispose();
    return {
      text: (result.data.text || "").trim(),
      confidence: Math.max(0, Math.min(1, (result.data.confidence || 0) / 100)),
    };
  } catch {
    if (workerPromise === pending) void disposeOcrWorker();
    throw new Error(SCAN_ERROR);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}
