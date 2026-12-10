#!/usr/bin/env node
/**
 * fetch-wheels.mjs — download the pure-Python wheels the ANALYZE button needs
 * (lizard and its two dependencies) into public/wheels/, verifying each one
 * against a pinned SHA-256 before writing it. A changed or substituted file
 * fails the build instead of shipping.
 *
 * Skips files that are already present with the right hash, so builds after
 * the first need no network.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
// Names, versions, hashes and licences: lizard MIT · pygments BSD-2-Clause ·
// pathspec MPL-2.0 (unmodified).
import { WHEELS } from "./wheels.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dst = join(root, "public/wheels");

const sha = (buf) => createHash("sha256").update(buf).digest("hex");

async function urlFor(w) {
  // PyPI's JSON API gives the canonical file URL for an exact version.
  const res = await fetch(`https://pypi.org/pypi/${w.name}/${w.version}/json`);
  if (!res.ok) throw new Error(`PyPI lookup for ${w.name} ${w.version} failed: HTTP ${res.status}`);
  const meta = await res.json();
  const entry = meta.urls.find((u) => u.filename === w.file);
  if (!entry) throw new Error(`${w.file} is not listed on PyPI`);
  return entry.url;
}

mkdirSync(dst, { recursive: true });
for (const w of WHEELS) {
  const path = join(dst, w.file);
  if (existsSync(path) && sha(readFileSync(path)) === w.sha256) continue;
  const res = await fetch(await urlFor(w));
  if (!res.ok) throw new Error(`download of ${w.file} failed: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const got = sha(buf);
  if (got !== w.sha256) {
    throw new Error(`${w.file}: SHA-256 mismatch\n  expected ${w.sha256}\n  got      ${got}`);
  }
  writeFileSync(path, buf);
  console.log(`fetched ${w.file} (verified)`);
}
writeFileSync(
  join(dst, "manifest.json"),
  JSON.stringify(
    { wheels: WHEELS.map(({ name, version, file, sha256, license }) => ({ name, version, file, sha256, license })) },
    null,
    2,
  ) + "\n",
);
console.log(`wheels ready in public/wheels/ (${WHEELS.length})`);
