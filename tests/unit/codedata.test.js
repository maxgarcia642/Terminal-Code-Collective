// The site must run the canonical coursework, byte for byte. The first version
// ran rewritten copies (a C++ "Scientific Calculator" that was never
// assigned, a different value of pi); this test makes that impossible to miss.

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { posix, win32 } from "node:path";
import { pythonCode, javaCode, cppCode, collectiveManifest } from "../../src/codeData.js";
import { ROOT } from "./_env.js";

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

  // Both files are committed and published. Generated on Windows, they once
  // named the whole folder they were read from, the user's name included.
  it("the generated files name no folder of the machine that made them", () => {
    const source = readFileSync(`${ROOT}src/codeData.js`, "utf8").match(/^\/\/ Source:\s+(.+)$/m)?.[1];
    const { generatedFrom } = JSON.parse(readFileSync(`${ROOT}collectives/MANIFEST.json`, "utf8"));
    for (const shown of [source, generatedFrom]) {
      expect(shown).toBeTruthy();
      expect(win32.isAbsolute(shown) || posix.isAbsolute(shown), shown).toBe(false);
    }
  });
});
