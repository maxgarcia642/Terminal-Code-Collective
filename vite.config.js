import { defineConfig } from "vite";

// Cross-origin isolation is what makes SharedArrayBuffer available, and
// SharedArrayBuffer is what lets a worker block on input() until you type.
// Production sets the same headers in vercel.json.
const isolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

export default defineConfig({
  server: { headers: isolation },
  preview: { headers: isolation },
  worker: { format: "es" },
  build: { target: "es2022", chunkSizeWarningLimit: 1500 },
  optimizeDeps: { exclude: ["pyodide", "@astral-sh/ruff-wasm-web"] },
  test: { include: ["tests/unit/**/*.test.{js,ts}"], environment: "node" },
});
