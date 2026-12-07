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

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dst = join(root, "public/wheels");

// Licenses: lizard MIT · pygments BSD-2-Clause · pathspec MPL-2.0 (unmodified).
const WHEELS = [
  {
    name: "lizard",
    version: "1.26.1",
    file: "lizard-1.26.1-py2.py3-none-any.whl",
    sha256: "344e2bfb1b41d31207223ba844fac1f84da80053edf901b3df4ee051b152d0f5",
  },
  {
    name: "pygments",
    version: "2.21.0",
    file: "pygments-2.21.0-py3-none-any.whl",
    sha256: "2363c69b61c4a97c838da3b130dcd6468f4848992b21a82f2a63ec34377137d9",
  },
  {
    name: "pathspec",
    version: "1.1.1",
    file: "pathspec-1.1.1-py3-none-any.whl",
    sha256: "a00ce642f577bf7f473932318056212bc4f8bfdf53128c78bbd5af0b9b20b189",
  },
];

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
  JSON.stringify({ wheels: WHEELS.map(({ name, version, file, sha256 }) => ({ name, version, file, sha256 })) }, null, 2) + "\n",
);
console.log(`wheels ready in public/wheels/ (${WHEELS.length})`);
