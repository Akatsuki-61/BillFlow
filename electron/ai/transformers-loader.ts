import path from "node:path";

type TransformersModule = typeof import("@huggingface/transformers");

/**
 * Shared ONNX Runtime session options for Electron's Chromium PartitionAlloc.
 * Disabling the CPU memory arena prevents ONNX Runtime's BFCArena from issuing
 * large power-of-two reallocations that can exceed Chromium PartitionAlloc's
 * 2 GiB single-allocation fatal trap on macOS ARM64, and capping thread-pool
 * parallelism lowers native RSS overhead on both macOS and Windows.
 */
export const SAFE_ONNX_SESSION_OPTIONS = {
  enableCpuMemArena: false,
  enableMemPattern: false,
  intraOpNumThreads: 2,
  interOpNumThreads: 1,
  executionMode: "sequential",
} as const;

let cachedModule: Promise<TransformersModule> | null = null;

/**
 * Loads @huggingface/transformers cleanly across CommonJS (tsup dist-electron/main.js)
 * and ESM (Vitest), configuring strictly local-only execution so inference never makes
 * unexpected network requests.
 */
async function loadTransformers(
  localModelRoot: string,
): Promise<TransformersModule> {
  if (!cachedModule) {
    cachedModule = import("@huggingface/transformers");
  }
  const mod = await cachedModule;
  mod.env.allowRemoteModels = false;
  mod.env.allowLocalModels = true;
  mod.env.useBrowserCache = false;
  // Ensure trailing separator so Transformers.js joins repo IDs cleanly on both macOS and Windows
  const normalizedRoot = path.resolve(localModelRoot);
  mod.env.localModelPath = normalizedRoot.endsWith(path.sep)
    ? normalizedRoot
    : `${normalizedRoot}${path.sep}`;
  return mod;
}


// Transformers.js keeps its model root in shared module state. A receipt scan
// and a Smart Capture warm-up must not change it during each other's load.
let nextLoad: Promise<unknown> = Promise.resolve();

export function withLocalTransformers<T>(
  root: string,
  work: (module: TransformersModule) => Promise<T>,
): Promise<T> {
  const loading = nextLoad.catch(() => {}).then(async () => work(await loadTransformers(root)));
  nextLoad = loading;
  return loading;
}
