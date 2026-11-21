#!/usr/bin/env node
/**
 * copy-pyodide.mjs — copy Pyodide's runtime files from node_modules into
 * public/pyodide/ so the site serves Python itself.
 *
 * Self-hosting is required, not a preference: the page runs cross-origin
 * isolated (COEP require-corp) so that SharedArrayBuffer — and with it real,
 * blocking input() — is available. Under that policy a script from a CDN loads
 * only if the CDN opts in, and the site would also depend on that CDN staying
 * up and keeping its terms. The files are ~13 MB and are not committed; they
 * are recreated on every install and build.
 */
import { copyFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "node_modules/pyodide");
const dst = join(root, "public/pyodide");

const FILES = [
  "pyodide.mjs",
  "pyodide.asm.mjs",
  "pyodide.asm.wasm",
  "python_stdlib.zip",
  "pyodide-lock.json",
];

if (!existsSync(src)) {
  console.error("node_modules/pyodide is missing — run npm install first.");
  process.exit(1);
}
mkdirSync(dst, { recursive: true });
for (const f of FILES) copyFileSync(join(src, f), join(dst, f));
const { version } = JSON.parse(readFileSync(join(src, "package.json"), "utf8"));
console.log(`copied Pyodide ${version} (${FILES.length} files) to public/pyodide/`);
