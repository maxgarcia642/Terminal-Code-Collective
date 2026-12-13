import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import { laneOfBuild, lanePlugin } from "./scripts/ai-free.mjs";

// Cross-origin isolation is what makes SharedArrayBuffer available, and
// SharedArrayBuffer is what lets a worker block on input() until you type.
// Production sets the same headers in vercel.json.
const isolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig(({ mode }) => {
  // Two lanes (ADR-009). `npm run build:classic` is mode "classic", whose
  // .env.classic sets VITE_ASSIST=off: the AI-free build, which the plugin
  // guards for the page and for every worker. Any other build is the full site.
  // A VITE_ASSIST from the environment or .env.classic.local would win over
  // .env.classic, so laneOfBuild refuses such a Classic build.
  const lane = laneOfBuild(mode, loadEnv(mode, root, "VITE_"));
  return {
    plugins: [lanePlugin({ lane, root })],
    server: { headers: isolation },
    preview: { headers: isolation },
    worker: { format: "es", plugins: () => [lanePlugin({ lane, root })] },
    build: { target: "es2022", chunkSizeWarningLimit: 1500 },
    optimizeDeps: { exclude: ["pyodide", "@astral-sh/ruff-wasm-web"] },
    test: { include: ["tests/unit/**/*.test.{js,ts}"], environment: "node" },
  };
});
