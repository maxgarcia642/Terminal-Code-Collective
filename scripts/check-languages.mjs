#!/usr/bin/env node
/**
 * check-languages.mjs — compare what the site says it can run
 * (src/data/languages.json) with what the engines report they can run.
 *
 * The first version of this site advertised "100+ languages" while its code
 * hard-coded nineteen. This check makes the claim a test: it exits 1 when a
 * language the site lists is not actually installed, and reports languages
 * that are installed but not listed.
 *
 *   node scripts/check-languages.mjs --runtimes https://<project>.supabase.co/functions/v1/code-executor/runtimes [--anon-key KEY]
 *   node scripts/check-languages.mjs --piston http://127.0.0.1:2000/api/v2
 */
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const norm = (s) => s.toLowerCase().trim();

/** Pure comparison, so it is unit-tested. `runtimes` is [{language, aliases?}]. */
export function compare(claimed, runtimes) {
  const available = new Map();
  for (const r of runtimes) {
    for (const name of [r.language, ...(r.aliases ?? [])]) available.set(norm(name), r.language);
  }
  const missing = claimed.filter((c) => !available.has(norm(c)));
  const claimedCanonical = new Set(claimed.filter((c) => available.has(norm(c))).map((c) => available.get(norm(c))));
  const unlisted = [...new Set(runtimes.map((r) => r.language))].filter((l) => !claimedCanonical.has(l)).sort();
  return { ok: missing.length === 0, missing, unlisted, matched: claimed.length - missing.length };
}

async function main() {
  const arg = (name) => {
    const i = process.argv.indexOf(name);
    return i !== -1 ? process.argv[i + 1] : undefined;
  };
  const claimed = JSON.parse(readFileSync(join(root, "src/data/languages.json"), "utf8")).batch.map((l) => l.language);

  let runtimes;
  if (arg("--piston")) {
    const res = await fetch(`${arg("--piston").replace(/\/$/, "")}/runtimes`);
    if (!res.ok) throw new Error(`Piston /runtimes → HTTP ${res.status}`);
    runtimes = await res.json();
  } else if (arg("--runtimes")) {
    const headers = arg("--anon-key") ? { Authorization: `Bearer ${arg("--anon-key")}` } : {};
    const res = await fetch(arg("--runtimes"), { headers });
    if (!res.ok) throw new Error(`${arg("--runtimes")} → HTTP ${res.status}`);
    runtimes = (await res.json()).languages;
  } else {
    console.error("pass --piston <url> or --runtimes <edge function /runtimes url>");
    process.exit(2);
  }

  const r = compare(claimed, runtimes);
  console.log(`\nclaimed ${claimed.length} batch languages · ${r.matched} available`);
  for (const m of r.missing) console.log(`  MISSING   ${m}  (listed in src/data/languages.json, not installed)`);
  if (r.unlisted.length) console.log(`  unlisted  ${r.unlisted.join(", ")}  (installed, not advertised)`);
  console.log(r.ok ? "\nThe site's language list is true.\n" : "\nThe site claims languages it cannot run.\n");
  process.exit(r.ok ? 0 : 1);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
