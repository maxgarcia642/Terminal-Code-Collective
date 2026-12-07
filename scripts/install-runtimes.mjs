#!/usr/bin/env node
/**
 * install-runtimes.mjs — install the languages in backend/runtimes.txt on a
 * self-hosted Piston, choosing the newest version Piston offers unless the
 * line pins one ("python=3.12.0").
 *
 *   node scripts/install-runtimes.mjs --piston http://127.0.0.1:2000/api/v2 [--key ENGINE_KEY] [--dry-run]
 */
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

export function parseRuntimes(text) {
  return text
    .split("\n")
    .map((l) => l.replace(/#.*/, "").trim())
    .filter(Boolean)
    .map((l) => {
      const [language, version] = l.split("=").map((s) => s.trim());
      return { language, version: version || null };
    });
}

/** Compare dotted versions numerically: 3.10.0 > 3.9.4. */
export function compareVersions(a, b) {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** Decide what to install from Piston's package list. Pure, so it is tested. */
export function plan(wanted, packages) {
  const actions = [];
  for (const w of wanted) {
    const offered = packages.filter((p) => p.language === w.language);
    if (!offered.length) {
      actions.push({ ...w, action: "missing" });
      continue;
    }
    const pick = w.version
      ? offered.find((p) => p.language_version === w.version)
      : [...offered].sort((a, b) => compareVersions(b.language_version, a.language_version))[0];
    if (!pick) {
      actions.push({ ...w, action: "missing" });
      continue;
    }
    actions.push({ language: w.language, version: pick.language_version, action: pick.installed ? "installed" : "install" });
  }
  return actions;
}

async function main() {
  const arg = (name) => {
    const i = process.argv.indexOf(name);
    return i !== -1 ? process.argv[i + 1] : undefined;
  };
  const base = (arg("--piston") || "http://127.0.0.1:2000/api/v2").replace(/\/$/, "");
  const headers = { "Content-Type": "application/json" };
  if (arg("--key")) headers["X-TCC-Key"] = arg("--key");
  const dry = process.argv.includes("--dry-run");

  const wanted = parseRuntimes(readFileSync(join(root, "backend/runtimes.txt"), "utf8"));
  const res = await fetch(`${base}/packages`, { headers });
  if (!res.ok) throw new Error(`GET ${base}/packages → HTTP ${res.status}`);
  const actions = plan(wanted, await res.json());

  let failed = 0;
  for (const a of actions) {
    if (a.action === "missing") {
      console.log(`  MISSING    ${a.language}${a.version ? "=" + a.version : ""} — Piston does not offer it`);
      failed++;
    } else if (a.action === "installed") {
      console.log(`  ok         ${a.language} ${a.version}`);
    } else if (dry) {
      console.log(`  would add  ${a.language} ${a.version}`);
    } else {
      process.stdout.write(`  installing ${a.language} ${a.version} … `);
      const r = await fetch(`${base}/packages`, {
        method: "POST",
        headers,
        body: JSON.stringify({ language: a.language, version: a.version }),
      });
      console.log(r.ok ? "done" : `HTTP ${r.status}`);
      if (!r.ok) failed++;
    }
  }
  process.exit(failed ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
