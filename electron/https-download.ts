import { randomUUID } from "node:crypto";
import fs from "node:fs";
import https from "node:https";
import path from "node:path";

export interface HttpsDownloadOptions {
  url: string;
  destination: string;
  signal: AbortSignal;
  userAgent: string;
  validateUrl: (url: string) => string;
  redirectError: string;
  httpError: (statusCode: number | undefined) => string;
  timeoutError: string;
  onChunk: (bytes: number, totalBytes: number | null) => void;
  timeoutMs?: number;
  maxRedirects?: number;
}

export function streamHttpsFile(
  options: HttpsDownloadOptions,
  redirects = 0,
): Promise<void> {
  const {
    url,
    destination,
    signal,
    userAgent,
    validateUrl,
    redirectError,
    httpError,
    timeoutError,
    onChunk,
    timeoutMs = 120_000,
    maxRedirects = 6,
  } = options;

  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error("Download canceled."));
      return;
    }
    if (redirects > maxRedirects) {
      reject(new Error(redirectError));
      return;
    }

    let safeUrl: string;
    try {
      safeUrl = validateUrl(url);
    } catch (err) {
      reject(err);
      return;
    }

    let settled = false;
    let tempPath: string | null = null;
    let out: fs.WriteStream | null = null;
    let activeRes: import("node:http").IncomingMessage | null = null;

    const cleanupTemp = () => {
      if (!tempPath) return;
      try {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
      } catch {
        // ignore
      }
    };

    const fail = (err: unknown) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener("abort", onAbort);
      activeRes?.destroy();
      if (out) {
        const stream = out;
        out = null;
        stream.destroy();
        stream.close(() => {
          cleanupTemp();
          reject(err);
        });
      } else {
        cleanupTemp();
        reject(err);
      }
    };

    const onAbort = () => {
      req.destroy();
      fail(new Error("Download canceled."));
    };

    const req = https.get(safeUrl, { headers: { "User-Agent": userAgent } }, (res) => {
      activeRes = res;
      if (settled || signal.aborted) {
        res.destroy();
        fail(new Error("Download canceled."));
        return;
      }

      if (
        res.statusCode &&
        res.statusCode >= 300 &&
        res.statusCode < 400 &&
        res.headers.location
      ) {
        res.resume();
        signal.removeEventListener("abort", onAbort);
        settled = true;
        let nextUrl: string;
        try {
          nextUrl = new URL(res.headers.location, safeUrl).toString();
        } catch {
          reject(new Error(redirectError));
          return;
        }
        resolve(streamHttpsFile({ ...options, url: nextUrl }, redirects + 1));
        return;
      }

      if (res.statusCode !== 200) {
        res.resume();
        fail(new Error(httpError(res.statusCode)));
        return;
      }

      const totalBytes = res.headers["content-length"]
        ? Number.parseInt(res.headers["content-length"], 10)
        : null;

      try {
        fs.mkdirSync(path.dirname(destination), { recursive: true });
        tempPath = `${destination}.${randomUUID()}.tmp`;
        out = fs.createWriteStream(tempPath, { flags: "wx" });
      } catch (err) {
        res.destroy();
        fail(err);
        return;
      }

      const writeStream = out;
      res.on("data", (chunk: Buffer) => onChunk(chunk.length, totalBytes));
      res.pipe(writeStream);

      writeStream.on("finish", () => {
        if (settled) return;
        signal.removeEventListener("abort", onAbort);
        writeStream.close((closeErr) => {
          out = null;
          if (settled) return;
          if (closeErr) {
            fail(closeErr);
            return;
          }
          if (signal.aborted) {
            fail(new Error("Download canceled."));
            return;
          }
          try {
            try {
              const existingStat = fs.lstatSync(destination);
              if (!existingStat.isFile()) {
                throw new Error("Download destination is not a regular file.");
              }
            } catch (statErr) {
              if ((statErr as NodeJS.ErrnoException)?.code !== "ENOENT") {
                throw statErr;
              }
            }
            fs.renameSync(tempPath!, destination);
            settled = true;
            resolve();
          } catch (err) {
            fail(err);
          }
        });
      });

      res.on("error", fail);
      writeStream.on("error", fail);
    });

    signal.addEventListener("abort", onAbort, { once: true });
    req.setTimeout(timeoutMs, () => req.destroy(new Error(timeoutError)));
    req.on("error", (err) => {
      fail(signal.aborted ? new Error("Download canceled.") : err);
    });
  });
}
