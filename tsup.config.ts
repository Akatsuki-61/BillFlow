import path from "node:path";
import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    main: "electron/main.ts",
    preload: "electron/preload.ts",
    "recovery-preload": "electron/recovery-preload.ts",
    "backup-writer": "electron/backup-writer.ts",
    "ocr-worker": "electron/ai/ocr-worker.ts",
    "transformers-runtime": "electron/ai/transformers-runtime.ts",
  },
  outDir: "dist-electron",
  format: ["cjs"],
  target: "node22",
  external: [
    "electron",
    "better-sqlite3",
    "tesseract.js",
    "onnxruntime-node",
    "onnxruntime-common",
  ],
  noExternal: [
    /^drizzle-orm(?:\/|$)/,
    /^zod(?:\/|$)/,
    /^@huggingface\/(?:transformers|jinja|tokenizers)(?:\/|$)/,
  ],
  esbuildOptions(options) {
    options.alias = {
      ...options.alias,
      sharp: path.resolve("electron/ai/sharp-stub.ts"),
    };
  },
  clean: true,
  sourcemap: false,
  minify: true,
  dts: false,
});
