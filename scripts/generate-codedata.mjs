#!/usr/bin/env node
/**
 * generate-codedata.mjs
 *
 * Generates src/codeData.js from the canonical collectives.
 *
 * WHY THIS EXISTS (ADR-005). The audit found each collective in four places:
 * the canonical file in Original-School-Coding, and a hand-adapted copy embedded
 * in src/codeData.js. Four copies is four places for a fix not to reach — when
 * defect D5 was repaired in the canonical C++ source, the embedded copy still
 * carried the unguarded read. This script makes the embedded copies derived
 * rather than duplicated.
 *
 * WHERE IT READS FROM. Original-School-Coding and Terminal-Code-Collective are
 * separate repositories, so the canonical files are vendored into ./collectives/
 * and this script reads those by default. That vendoring is a real cross-repo
 * boundary, not a detail to hide: run `npm run sync` to refresh it from a
 * sibling checkout, and `npm run check-sync` to detect drift.
 *
 *   node scripts/generate-codedata.mjs
 *   node scripts/generate-codedata.mjs --from ../Original-School-Coding/collectives
 */

import { readFileSync, writeFileSync, statSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, resolve, relative, sep, isAbsolute, basename } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..");

const fromFlag = process.argv.indexOf("--from");
const sourceDir =
  fromFlag !== -1 && process.argv[fromFlag + 1]
    ? resolve(process.argv[fromFlag + 1])
    : join(repoRoot, "collectives");

/**
 * Where the collectives were read from, as the generated files say it:
 * relative to this repository, with forward slashes. Both files are
 * committed and published, so they must not name a folder of the machine
 * that made them. On Windows the old `replace(repoRoot + "/", "./")` matched
 * nothing, and the whole path, user name included, was written.
 */
const relativeSource = relative(repoRoot, sourceDir).split(sep).join("/");
const shownSource = isAbsolute(relativeSource)
  ? basename(sourceDir)
  : relativeSource.startsWith("../")
    ? relativeSource
    : `./${relativeSource}`;

const SOURCES = [
  {
    export: "pythonCode",
    file: "garcia_python_collective.py",
    label: "Python — Haas Hall Academy Bentonville, Fall 2018 (27 challenges)",
  },
  {
    export: "javaCode",
    file: "garcia_java_collective.java",
    label: "Java — AP Computer Science, Spring 2021 (17 projects)",
  },
  {
    export: "cppCode",
    file: "garcia_cpp_collective.cpp",
    label: "C++ — University of Arkansas PF1, Fall 2023 (2 tools)",
  },
];

/**
 * Escape for a JS template literal. The backtick, the backslash and the `${`
 * sequence all have to go or the generated file will not parse — and a
 * dollar-brace inside the Scamazon price strings is exactly the kind of thing
 * that silently corrupts a generated bundle.
 */
const escapeForTemplate = (s) =>
  s.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${");

const banner = `// GENERATED FILE — DO NOT EDIT BY HAND.
//
// Produced by scripts/generate-codedata.mjs from the canonical collectives.
// Hand-editing this file recreates the four-copy drift documented in
// docs/adr/ADR-005-generated-embedded-copies.md: a fix landed in the canonical
// source would not reach the copy the website actually runs.
//
// Regenerate with:  npm run generate
// Source:           ${shownSource}
// Generated:        ${new Date().toISOString()}
`;

let out = banner;
const manifest = [];

for (const src of SOURCES) {
  const path = join(sourceDir, src.file);
  if (!existsSync(path)) {
    console.error(`\nMissing source: ${path}`);
    console.error(
      `Run 'npm run sync' with a sibling Original-School-Coding checkout, ` +
        `or pass --from <dir>.\n`,
    );
    process.exit(1);
  }
  const text = readFileSync(path, "utf8");
  const sha = createHash("sha256").update(text).digest("hex").slice(0, 16);
  manifest.push({
    export: src.export,
    file: src.file,
    sha256: sha,
    lines: text.split("\n").length,
    bytes: statSync(path).size,
  });

  out += `
// ${src.label}
// source: collectives/${src.file}
// sha256: ${sha}
export const ${src.export} = \`${escapeForTemplate(text)}\`;
`;
}

out += `
/** Provenance for every embedded program. Surfaced in the UI so the page can
 *  state which revision it is running rather than asserting it is current. */
export const collectiveManifest = ${JSON.stringify(manifest, null, 2)};
`;

const target = join(repoRoot, "src/codeData.js");
writeFileSync(target, out, "utf8");
writeFileSync(
  join(repoRoot, "collectives/MANIFEST.json"),
  JSON.stringify({ generatedFrom: shownSource, entries: manifest }, null, 2) + "\n",
  "utf8",
);

console.log("wrote src/codeData.js");
for (const m of manifest) {
  console.log(
    `  ${m.export.padEnd(12)} ${m.sha256}  ${String(m.lines).padStart(5)} lines  ${m.bytes} bytes`,
  );
}
