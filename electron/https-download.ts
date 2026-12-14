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

    const req = https.get(safeUrl, { headers: { "User-Agent": userAgent } }, (res) => {
      if (
        res.statusCode &&
        res.statusCode >= 300 &&
        res.statusCode < 400 &&
        res.headers.location
      ) {
        res.resume();
        const nextUrl = new URL(res.headers.location, safeUrl).toString();
        resolve(streamHttpsFile({ ...options, url: nextUrl }, redirects + 1));
        return;
      }
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(httpError(res.statusCode)));
        return;
      }

      const totalBytes = res.headers["content-length"]
        ? Number.parseInt(res.headers["content-length"], 10)
        : null;

      fs.mkdirSync(path.dirname(destination), { recursive: true });
      const tempPath = `${destination}.tmp-${process.pid}`;
      const out = fs.createWriteStream(tempPath);

      const cleanupTemp = () => {
        try {
          if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
        } catch {
          // ignore
        }
      };

      const fail = (err: Error) => {
        signal.removeEventListener("abort", onAbort);
        out.close(() => {
          cleanupTemp();
          reject(err);
        });
      };

      const onAbort = () => {
        req.destroy();
        fail(new Error("Download canceled."));
      };
      signal.addEventListener("abort", onAbort, { once: true });

      res.on("data", (chunk: Buffer) => onChunk(chunk.length, totalBytes));
      res.pipe(out);

      out.on("finish", () => {
        signal.removeEventListener("abort", onAbort);
        out.close(() => {
          if (signal.aborted) {
            cleanupTemp();
            reject(new Error("Download canceled."));
            return;
          }
          try {
            fs.renameSync(tempPath, destination);
            resolve();
          } catch (err) {
            cleanupTemp();
            reject(err);
          }
        });
      });

      res.on("error", fail);
      out.on("error", fail);
    });

    req.setTimeout(timeoutMs, () => req.destroy(new Error(timeoutError)));
    req.on("error", (err) => {
      reject(signal.aborted ? new Error("Download canceled.") : err);
    });
  });
}
