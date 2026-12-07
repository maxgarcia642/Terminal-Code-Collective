#!/usr/bin/env node
/**
 * sync.mjs — refresh ./collectives from a canonical Original-School-Coding checkout.
 *
 *   node scripts/sync.mjs --from ../Original-School-Coding/collectives
 *
 * Copies verbatim and reports the SHA of each file so the move is auditable.
 * Always follow with 'npm run generate' — syncing the vendored copies without
 * regenerating src/codeData.js leaves the build running the previous revision,
 * which is the drift this whole mechanism exists to prevent.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..");
const flag = process.argv.indexOf("--from");
const src = flag !== -1 && process.argv[flag + 1]
  ? resolve(process.argv[flag + 1])
  : resolve(repoRoot, "../Original-School-Coding/collectives");

if (!existsSync(src)) {
  console.error(`\nNo such directory: ${src}\nPass --from <dir>.\n`);
  process.exit(1);
}

const FILES = [
  "garcia_python_collective.py",
  "garcia_java_collective.java",
  "garcia_cpp_collective.cpp",
];

console.log(`\nSyncing from ${src}\n`);
for (const f of FILES) {
  const from = join(src, f);
  if (!existsSync(from)) { console.error(`  MISSING  ${f}`); process.exit(1); }
  const text = readFileSync(from, "utf8");
  writeFileSync(join(repoRoot, "collectives", f), text, "utf8");
  const sha = createHash("sha256").update(text).digest("hex").slice(0, 16);
  console.log(`  copied   ${f.padEnd(32)} ${sha}`);
}
console.log("\nNow run: npm run generate\n");
