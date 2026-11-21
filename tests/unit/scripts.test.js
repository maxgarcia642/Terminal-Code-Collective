import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { compare } from "../../scripts/check-languages.mjs";
import { compareVersions, parseRuntimes, plan } from "../../scripts/install-runtimes.mjs";

const ROOT = new URL("../../", import.meta.url).pathname;

describe("check-languages", () => {
  const runtimes = [
    { language: "python", aliases: ["py"] },
    { language: "c++", aliases: ["cpp", "g++"] },
    { language: "javascript", aliases: ["node-javascript", "js"] },
    { language: "zig", aliases: [] },
  ];

  it("passes when every claimed language is installed, by name or alias", () => {
    expect(compare(["python", "cpp", "javascript"], runtimes)).toMatchObject({ ok: true, missing: [] });
  });

  it("fails and names the language when a claim is untrue", () => {
    const r = compare(["python", "cobol"], runtimes);
    expect(r.ok).toBe(false);
    expect(r.missing).toEqual(["cobol"]);
  });

  it("reports installed languages the site does not advertise", () => {
    expect(compare(["python"], runtimes).unlisted).toEqual(["c++", "javascript", "zig"]);
  });
});

describe("install-runtimes", () => {
  it("parses the runtime list, ignoring comments and blank lines", () => {
    expect(parseRuntimes("# c\npython\n\njava=15.0.2  # pinned\n")).toEqual([
      { language: "python", version: null },
      { language: "java", version: "15.0.2" },
    ]);
  });

  it("compares versions numerically", () => {
    expect(compareVersions("3.10.0", "3.9.4")).toBeGreaterThan(0);
    expect(compareVersions("10.2.0", "10.2.0")).toBe(0);
  });

  it("plans the newest version, honours pins, and flags what Piston lacks", () => {
    const packages = [
      { language: "python", language_version: "3.9.4", installed: false },
      { language: "python", language_version: "3.12.0", installed: false },
      { language: "java", language_version: "15.0.2", installed: true },
    ];
    expect(plan(parseRuntimes("python\njava=15.0.2\ncow\n"), packages)).toEqual([
      { language: "python", version: "3.12.0", action: "install" },
      { language: "java", version: "15.0.2", action: "installed" },
      { language: "cow", version: null, action: "missing" },
    ]);
  });

  it("every Piston package in runtimes.txt is spelled the way Piston names it", () => {
    const names = parseRuntimes(readFileSync(`${ROOT}backend/runtimes.txt`, "utf8")).map((r) => r.language);
    // C and C++ come from Piston's "gcc" package and JavaScript from "node".
    expect(names).toContain("gcc");
    expect(names).toContain("node");
    expect(names).not.toContain("c++");
  });
});
