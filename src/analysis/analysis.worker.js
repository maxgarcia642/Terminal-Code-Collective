/**
 * analysis.worker.js — the ANALYZE button. Deterministic feedback only.
 *
 *   Ruff (MIT, compiled to WebAssembly)      Python lint rules, with rule codes
 *   Lizard (MIT, run under Pyodide)          cyclomatic complexity per function,
 *                                            for Python, Java, C, C++ and JavaScript
 *
 * No model, no inference API, no network beyond this site's own files: the
 * wheels lizard needs are copied into /wheels/ at build time with pinned
 * SHA-256 hashes (scripts/fetch-wheels.mjs). The same input always produces
 * the same report.
 */

import initRuff, { Workspace, PositionEncoding } from "@astral-sh/ruff-wasm-web";

let wheels = null;

// The classic, beginner-relevant rule families: syntax and runtime errors (E9),
// imports (E4), statements (E7), pyflakes (F) and likely bugs (B).
const RUFF_RULES = ["E4", "E7", "E9", "F", "B"];
const CCN_WARN = 10;

let ruff = null;
let pyodide = null;

async function getRuff() {
  if (!ruff) {
    await initRuff();
    ruff = new Workspace({ "line-length": 100, lint: { select: RUFF_RULES } }, PositionEncoding.Utf16);
  }
  return ruff;
}

async function getLizard() {
  if (pyodide) return pyodide;
  const { loadPyodide } = await import(/* @vite-ignore */ new URL("/pyodide/pyodide.mjs", self.location.origin).href);
  const py = await loadPyodide({ indexURL: "/pyodide/" });
  const manifest = await fetch("/wheels/manifest.json");
  if (!manifest.ok) throw new Error("missing /wheels/manifest.json — run npm run setup:assets");
  wheels = await manifest.json();
  for (const w of wheels.wheels) {
    const res = await fetch(`/wheels/${w.file}`);
    if (!res.ok) throw new Error(`missing /wheels/${w.file} — run npm run setup:assets`);
    py.unpackArchive(await res.arrayBuffer(), "wheel");
  }
  py.runPython(`
import lizard

def _tcc_lizard(filename, code):
    info = lizard.analyze_file.analyze_source_code(filename, code)
    return [
        {"name": f.name, "ccn": f.cyclomatic_complexity, "nloc": f.nloc,
         "line": f.start_line, "params": len(f.parameters)}
        for f in info.function_list
    ]
`);
  pyodide = py;
  return py;
}

const EXT = { python: "py", java: "java", cpp: "cpp", "c++": "cpp", c: "c", javascript: "js", typescript: "ts" };

async function analyze({ code, language, filename }) {
  const report = { language, filename, ruff: null, lizard: null, versions: {} };

  if (language === "python") {
    const ws = await getRuff();
    report.versions.ruff = Workspace.version();
    report.ruff = ws.check(code).map((d) => ({
      code: d.code,
      message: d.message,
      line: d.start_location.row,
      column: d.start_location.column,
      fixable: Boolean(d.fix),
    }));
  }

  const ext = EXT[language];
  if (ext) {
    const py = await getLizard();
    report.versions.lizard = wheels.wheels.find((w) => w.name === "lizard")?.version;
    const fn = py.globals.get("_tcc_lizard");
    // Lizard picks its parser from the extension, so name the source after the
    // detected language rather than whatever the uploaded file was called.
    const result = fn(`source.${ext}`, code);
    report.lizard = result.toJs({ dict_converter: Object.fromEntries });
    result.destroy();
    fn.destroy();
  }
  report.ccnWarn = CCN_WARN;
  return report;
}

self.onmessage = async (e) => {
  const { id, request } = e.data;
  try {
    self.postMessage({ id, ok: true, report: await analyze(request) });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err && err.message ? err.message : String(err) });
  }
};
