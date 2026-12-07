#!/usr/bin/env node
/**
 * check-sync.mjs
 *
 * Detects drift between the collectives vendored here and the canonical copies
 * in a sibling Original-School-Coding checkout.
 *
 * This exists because the two repositories are separate and the vendoring is a
 * real seam. The audit's central documentation defect was a claim on one surface
 * that had never been checked against another. A seam nobody checks becomes a
 * seam that silently disagrees, so this makes checking a command rather than a
 * habit.
 *
 *   node scripts/check-sync.mjs
 *   node scripts/check-sync.mjs --against ../Original-School-Coding/collectives
 *
 * Exit 0 = in sync. Exit 1 = drift or missing canonical source.
 */

import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..");

const flag = process.argv.indexOf("--against");
const canonicalDir =
  flag !== -1 && process.argv[flag + 1]
    ? resolve(process.argv[flag + 1])
    : resolve(repoRoot, "../Original-School-Coding/collectives");

const FILES = [
  "garcia_python_collective.py",
  "garcia_java_collective.java",
  "garcia_cpp_collective.cpp",
];

const sha = (p) =>
  createHash("sha256").update(readFileSync(p, "utf8")).digest("hex").slice(0, 16);

if (!existsSync(canonicalDir)) {
  console.log(`\nNo canonical checkout at:\n  ${canonicalDir}\n`);
  console.log(
    "Nothing to compare against. This is not a failure if you are working on\n" +
      "the platform alone — the vendored copies in ./collectives/ are what the\n" +
      "build uses. Pass --against <dir> to point at a checkout.\n",
  );
  process.exit(1);
}

let drift = 0;
console.log(`\nComparing ./collectives against:\n  ${canonicalDir}\n`);

for (const f of FILES) {
  const mine = join(repoRoot, "collectives", f);
  const theirs = join(canonicalDir, f);

  if (!existsSync(theirs)) {
    console.log(`  MISSING  ${f}  (not in canonical checkout)`);
    drift += 1;
    continue;
  }
  const a = sha(mine);
  const b = sha(theirs);
  if (a === b) {
    console.log(`  OK       ${f.padEnd(32)} ${a}`);
  } else {
    console.log(`  DRIFT    ${f.padEnd(32)} vendored ${a} vs canonical ${b}`);
    drift += 1;
  }
}

console.log();
if (drift === 0) {
  console.log("In sync.\n");
  process.exit(0);
}
console.log(
  `${drift} file(s) out of sync. Run:\n` +
    `  npm run sync -- --from ${canonicalDir}\n` +
    `then regenerate with 'npm run generate'.\n`,
);
process.exit(1);
