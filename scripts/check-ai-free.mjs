#!/usr/bin/env node
/**
 * check-ai-free.mjs — prove that a Classic build is AI-free (ADR-009,
 * docs/PROJECT-PLAN.md milestone M0).
 *
 *   npm run build:classic && npm run check:ai-free
 *   node scripts/check-ai-free.mjs [--dist <folder>] [--root <folder>] [--json]
 *
 * Reads every file of the build and applies the import rule to the sources
 * (both in scripts/ai-free.mjs), then writes what it found to
 * build-reports/ai-free.json under the root.
 *
 * Exit 0: nothing found. 1: findings, each named with its file. 2: nothing to
 * check (no build, or a build of the full lane), or an option it does not know.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readLane, scanDist, scanSources } from "./ai-free.mjs";

const USAGE = "usage: node scripts/check-ai-free.mjs [--dist <folder>] [--root <folder>] [--json]";

function options(argv) {
  const opts = { root: resolve(dirname(fileURLToPath(import.meta.url)), ".."), dist: null, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--json") opts.json = true;
    else if ((arg === "--dist" || arg === "--root") && argv[i + 1] !== undefined) opts[arg.slice(2)] = resolve(argv[++i]);
    else throw new Error(`check:ai-free: unknown option ${arg}\n${USAGE}`);
  }
  opts.dist ??= join(opts.root, "dist");
  return opts;
}

function main() {
  let opts;
  try {
    opts = options(process.argv.slice(2));
  } catch (err) {
    console.error(err.message);
    return 2;
  }
  const shown = relative(opts.root, opts.dist) || ".";
  const lane = readLane(opts.dist);
  if (lane === null) {
    console.error(`check:ai-free: no build in ${shown} (no index.html). Run npm run build:classic first.`);
    return 2;
  }
  if (lane !== "classic") {
    const what = lane ? `a build of the ${lane} lane` : "a build without a lane mark";
    console.error(`check:ai-free: ${shown} is ${what}, not a Classic build. Run npm run build:classic (VITE_ASSIST=off) first.`);
    return 2;
  }
  const dist = scanDist(opts.dist);
  const sources = scanSources(opts.root);
  const findings = [...dist.findings, ...sources.findings];
  const report = {
    checkedAt: new Date().toISOString(),
    dist: shown,
    lane,
    files: dist.files,
    bytes: dist.bytes,
    sourceFiles: sources.files,
    assistImports: sources.assistImports,
    notes: dist.notes,
    findings,
    result: findings.length ? "FAIL" : "PASS",
  };
  const out = join(opts.root, "build-reports", "ai-free.json");
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(
      `check:ai-free: ${shown} is a Classic build: ${dist.files} files, ${(dist.bytes / 1e6).toFixed(1)} MB read; ` +
        `import rule over ${sources.files} source files`,
    );
    for (const note of dist.notes) console.log(`  note  ${note}`);
    for (const finding of findings) console.log(`  FAIL  ${finding.kind}  ${finding.file}: ${finding.detail}`);
    console.log(
      findings.length
        ? `FAIL: ${findings.length} finding(s). A Classic build may hold no model, inference runtime, provider SDK or completion call.`
        : "PASS: no denylisted package, string or import.",
    );
    console.log(`report: ${relative(opts.root, out)}`);
  }
  return findings.length ? 1 : 0;
}

process.exitCode = main();
