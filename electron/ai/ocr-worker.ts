import { createRequire } from "node:module";
import { parentPort } from "node:worker_threads";

const load = createRequire(__filename);

try {
  load("tesseract.js/src/worker-script/node/index.js");
} catch {
  // Tesseract's Node wrapper does not handle an uncaught worker startup error.
  // Reply to the initial load job so the UI can recover and offer manual entry.
  parentPort?.once("message", ({ workerId, jobId, action }) => {
    parentPort!.postMessage({
      workerId, jobId, action, status: "reject", data: "Offline scanner failed to start.",
    });
    parentPort!.close();
  });
}
