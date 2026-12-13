#!/usr/bin/env node
/**
 * check-licences.mjs — check a build's SBOM against the licence allowlist of
 * docs/PROJECT-PLAN.md (milestone M0). The rules are in scripts/licences.mjs.
 *
 *   npm run build:classic && npm run licences
 *   node scripts/check-licences.mjs [--sbom <file>] [--out <file>] [--json]
 *
 * Reads build-reports/sbom.cdx.json (written by scripts/sbom.mjs after every
 * build) and writes the ledger to build-reports/licences.txt.
 *
 * Exit 0: every shipped component is on the allowlist. 1: one or more is not,
 * each named. 2: no SBOM, an SBOM that is not CycloneDX JSON, or an option it
 * does not know.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkSbom, formatLedger } from "./licences.mjs";

const USAGE = "usage: node scripts/check-licences.mjs [--sbom <file>] [--out <file>] [--json]";

function options(argv) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const opts = { root, sbom: join(root, "build-reports", "sbom.cdx.json"), out: null, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--json") opts.json = true;
    else if ((arg === "--sbom" || arg === "--out") && argv[i + 1] !== undefined) opts[arg.slice(2)] = resolve(argv[++i]);
    else throw new Error(`licences: unknown option ${arg}\n${USAGE}`);
  }
  opts.out ??= join(dirname(opts.sbom), "licences.txt");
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
  const shown = (path) => relative(process.cwd(), path) || path;
  if (!existsSync(opts.sbom)) {
    console.error(`licences: no SBOM at ${shown(opts.sbom)}. Run npm run build:classic or npm run sbom first.`);
    return 2;
  }
  let sbom;
  try {
    sbom = JSON.parse(readFileSync(opts.sbom, "utf8"));
  } catch (err) {
    console.error(`licences: ${shown(opts.sbom)} is not JSON: ${err.message}`);
    return 2;
  }
  if (sbom?.bomFormat !== "CycloneDX" || !Array.isArray(sbom.components)) {
    console.error(`licences: ${shown(opts.sbom)} is not a CycloneDX SBOM with components`);
    return 2;
  }
  const result = checkSbom(sbom);
  const ledger = formatLedger(result);
  mkdirSync(dirname(opts.out), { recursive: true });
  writeFileSync(opts.out, ledger);
  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    for (const row of result.problems) console.log(`  FAIL  ${row.name}@${row.version}  ${row.licence}: ${row.reason}`);
    const notes = result.rows.filter((row) => !row.shipped && !row.ok).length;
    console.log(
      result.problems.length
        ? `licences: FAIL, ${result.problems.length} of ${result.shipped} shipped components not on the allowlist`
        : `licences: PASS, all ${result.shipped} shipped components on the allowlist` +
            ` (${result.development} development only${notes ? `, ${notes} of them outside it, not shipped` : ""})`,
    );
    console.log(`ledger: ${shown(opts.out)}`);
  }
  return result.problems.length ? 1 : 0;
}

process.exitCode = main();
