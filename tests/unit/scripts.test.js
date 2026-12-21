import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { compare } from "../../scripts/check-languages.mjs";
import { compareVersions, parseRuntimes, plan } from "../../scripts/install-runtimes.mjs";
import { PYTHON, PYTHON_STORY } from "../coursework/scripts.mjs";
import { ROOT } from "./_env.js";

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

describe("the coursework matrix", () => {
  it("marks every Python program that draws random numbers, which no other run can be compared with word for word", () => {
    const source = readFileSync(`${ROOT}collectives/garcia_python_collective.py`, "utf8");
    const bodies = [...source.matchAll(/^def challenge(\d+)\(\):\n((?:[ \t].*\n|\n)*)/gm)];
    expect(bodies.map(([, number]) => Number(number))).toEqual(Array.from({ length: 27 }, (_, i) => i + 1));
    const random = bodies.filter(([, , body]) => /\brandom\./.test(body)).map(([, number]) => `python-${number}`);
    expect(random).toContain("python-11");
    // Challenge 27 is played by its own steps and never compared.
    expect(PYTHON.filter((item) => item.random).map((item) => item.id)).toEqual(random.filter((id) => id !== PYTHON_STORY.id));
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
