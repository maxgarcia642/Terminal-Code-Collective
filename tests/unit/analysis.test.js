// The ANALYZE button's Python rules, run under Node with the same WebAssembly
// build of Ruff the browser loads. Lizard is covered by the end-to-end test,
// because it only runs inside Pyodide.

import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { initSync, Workspace, PositionEncoding } from "@astral-sh/ruff-wasm-web";

const ROOT = new URL("../../", import.meta.url).pathname;
const RULES = ["E4", "E7", "E9", "F", "B"]; // keep in step with analysis.worker.js
let ws;

beforeAll(() => {
  initSync({ module: readFileSync(`${ROOT}node_modules/@astral-sh/ruff-wasm-web/ruff_wasm_bg.wasm`) });
  ws = new Workspace({ "line-length": 100, lint: { select: RULES } }, PositionEncoding.Utf16);
});

const codes = (src) => ws.check(src).map((d) => d.code);

describe("Ruff rules used by ANALYZE", () => {
  it("the worker and this test select the same rules", () => {
    const worker = readFileSync(`${ROOT}src/analysis/analysis.worker.js`, "utf8");
    expect(worker).toContain(`const RUFF_RULES = ${JSON.stringify(RULES).replace(/,/g, ", ")};`);
  });

  it("would have caught defect D2 (a function redefined over itself)", () => {
    expect(codes(readFileSync(`${ROOT}tests/fixtures/duplicate_def.py`, "utf8"))).toContain("F811");
  });

  it("finds no redefinition in the repaired Python collective", () => {
    const found = codes(readFileSync(`${ROOT}collectives/garcia_python_collective.py`, "utf8"));
    expect(found).not.toContain("F811");
    // B007 was introduced by the stopwatch repair itself and then fixed.
    expect(found).not.toContain("B007");
  });

  it("is deterministic: the same source gives the same report", () => {
    const src = readFileSync(`${ROOT}collectives/garcia_python_collective.py`, "utf8");
    expect(JSON.stringify(ws.check(src))).toBe(JSON.stringify(ws.check(src)));
  });
});
