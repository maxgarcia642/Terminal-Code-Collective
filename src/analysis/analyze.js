/**
 * analyze.js — page side of the ANALYZE button: starts the analysis worker on
 * first use and formats its report for the terminal.
 */

import { CYAN, DIM, YELLOW } from "../terminal.js";

let worker = null;
let nextId = 1;
const pending = new Map();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL("./analysis.worker.js", import.meta.url), { type: "module" });
    worker.onmessage = (e) => {
      const { id, ok, report, error } = e.data;
      const p = pending.get(id);
      if (!p) return;
      pending.delete(id);
      ok ? p.resolve(report) : p.reject(new Error(error));
    };
  }
  return worker;
}

export function analyze(request) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ id, request });
  });
}

const pad = (s, n) => String(s).padEnd(n);
const lpad = (s, n) => String(s).padStart(n);

/** Turn a report into terminal text. Every line comes from a rule or a count. */
export function formatReport(r) {
  const out = [];
  out.push("");
  out.push(CYAN(`──── ANALYSIS · ${r.filename} (${r.language}) ────`));

  if (r.ruff) {
    out.push("");
    out.push(`Ruff ${r.versions.ruff} · rules E4 E7 E9 F B`);
    if (r.ruff.length === 0) out.push(DIM("  no findings"));
    for (const d of r.ruff) {
      out.push(`  ${YELLOW(pad(d.code ?? "syntax", 6))} line ${lpad(d.line, 4)}  ${d.message}${d.fixable ? DIM("  (auto-fixable)") : ""}`);
    }
    if (r.ruff.length) out.push(DIM(`  ${r.ruff.length} finding(s) · look a code up at docs.astral.sh/ruff/rules`));
  }

  if (r.lizard) {
    out.push("");
    out.push(`Lizard ${r.versions.lizard} · cyclomatic complexity (CCN) per function, flagged above ${r.ccnWarn}`);
    const fns = [...r.lizard].sort((a, b) => b.ccn - a.ccn);
    out.push(DIM(`  ${lpad("CCN", 4)} ${lpad("NLOC", 5)}  ${pad("function", 32)} line`));
    for (const f of fns.slice(0, 12)) {
      const flag = f.ccn > r.ccnWarn ? YELLOW("  ⚠ high") : "";
      out.push(`  ${lpad(f.ccn, 4)} ${lpad(f.nloc, 5)}  ${pad(f.name.slice(0, 32), 32)} ${lpad(f.line, 4)}${flag}`);
    }
    if (fns.length > 12) out.push(DIM(`  … ${fns.length - 12} more function(s)`));
    if (fns.length) {
      const avg = fns.reduce((s, f) => s + f.ccn, 0) / fns.length;
      const high = fns.filter((f) => f.ccn > r.ccnWarn).length;
      out.push(DIM(`  ${fns.length} functions · average CCN ${avg.toFixed(1)} · max ${fns[0].ccn} · ${high} above ${r.ccnWarn}`));
    } else {
      out.push(DIM("  no functions found"));
    }
  }

  if (!r.ruff && !r.lizard) out.push(DIM("  no analyzer available for this language yet"));
  out.push("");
  out.push(DIM("Deterministic report: rules and counts only, no AI involved."));
  out.push("");
  return out.join("\r\n");
}
