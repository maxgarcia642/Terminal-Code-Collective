// The site must run the canonical coursework, byte for byte. The first version
// ran rewritten copies (a C++ "Scientific Calculator" that was never
// assigned, a different value of pi); this test makes that impossible to miss.

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { pythonCode, javaCode, cppCode, collectiveManifest } from "../../src/codeData.js";

const ROOT = new URL("../../", import.meta.url).pathname;
const read = (f) => readFileSync(`${ROOT}collectives/${f}`, "utf8");
const sha = (s) => createHash("sha256").update(s).digest("hex").slice(0, 16);

describe("embedded collectives", () => {
  it.each([
    ["garcia_python_collective.py", () => pythonCode],
    ["garcia_java_collective.java", () => javaCode],
    ["garcia_cpp_collective.cpp", () => cppCode],
  ])("%s is embedded exactly (run npm run generate if this fails)", (file, get) => {
    expect(get()).toBe(read(file));
  });

  it("the manifest hashes match the sources", () => {
    for (const m of collectiveManifest) expect(m.sha256).toBe(sha(read(m.file)));
  });

  it("the C++ embedded is the coursework, not a rewrite", () => {
    expect(cppCode).toContain("floor(M_PI * 100.0) / 100.0");
    expect(cppCode).not.toMatch(/Scientific Calculator/i);
  });
});
