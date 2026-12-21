// What this repository gives to whoever deploys it: the hosting headers, the
// proxy in front of the hosted engines, and the script that rebuilds the C++
// collective. None of them runs here (there is no Caddy, no Vercel and, on
// Windows, no bash), so these tests read them for the mistakes they have had.

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { ROOT } from "./_env.js";

const read = (path) => readFileSync(ROOT + path, "utf8");

describe("vercel.json", () => {
  const rules = JSON.parse(read("vercel.json")).headers;
  const cacheControl = rules.flatMap(({ source, headers }) =>
    headers.filter((header) => header.key.toLowerCase() === "cache-control").map((header) => ({ source, value: header.value })),
  );

  it("lets a browser keep a file without asking only where a new version has a new address", () => {
    // Vite names what it builds after its content (/assets/main-a1b2c3.js).
    // Pyodide's files and the C++ program keep their names from one release to
    // the next: kept for a year unasked, half of an old Python could meet half
    // of a new one, and the page could show one C++ source and run another.
    expect(cacheControl.length).toBeGreaterThan(0);
    for (const { source, value } of cacheControl) {
      if (source.startsWith("/assets/")) continue;
      expect(value, source).not.toMatch(/immutable/);
      expect(Number(/max-age=(\d+)/.exec(value)?.[1]), source).toBe(0);
    }
  });

  it("says so for every folder whose files keep their names", () => {
    const covered = (path) => cacheControl.some(({ source }) => new RegExp(`^${source}$`).test(path));
    for (const path of ["/pyodide/pyodide.mjs", "/pyodide/pyodide.asm.wasm", "/wasm/cpp_collective.wasm"]) expect(covered(path), path).toBe(true);
  });
});

describe("backend/Caddyfile", () => {
  /** The file as a tree: { words, block } for each directive, comments left out. */
  function parse(text) {
    const lines = text.split("\n").map((line) => line.replace(/(^|\s)#.*$/, "").trim()).filter(Boolean);
    const block = () => {
      const found = [];
      while (lines.length > 0) {
        const line = lines.shift();
        if (line === "}") return found;
        if (line.endsWith("{")) found.push({ words: line.slice(0, -1).trim(), block: block() });
        else found.push({ words: line, block: [] });
      }
      return found;
    };
    return block();
  }
  const flatten = (directives) => directives.flatMap((directive) => [directive, ...flatten(directive.block)]);
  const [site] = parse(read("backend/Caddyfile"));

  it("asks for the engine key before it passes anything on", () => {
    // Caddy sorts the directives of a site by its own order, in which every
    // handle_path comes before any respond. Only a route keeps the written one.
    const proxies = flatten(site.block).filter(({ words }) => words.startsWith("reverse_proxy"));
    const routes = site.block.filter(({ words }) => words === "route");
    expect(proxies).toHaveLength(2);
    expect(routes).toHaveLength(1);
    const inRoute = flatten(routes[0].block);
    expect(proxies.every((proxy) => inRoute.includes(proxy))).toBe(true);

    const [matcher, refusal, ...rest] = routes[0].block;
    expect(matcher.words).toBe("@nokey not header X-TCC-Key {$ENGINE_KEY}");
    expect(refusal.words).toBe('respond @nokey "forbidden" 403');
    expect(rest.map(({ words }) => words)).toEqual(["handle_path /piston/*", "handle_path /judge0/*", "respond 404"]);
  });

  it("will not start without a key, which would let everybody in", () => {
    expect(read("backend/docker-compose.yml")).toMatch(/ENGINE_KEY: \$\{ENGINE_KEY:\?/);
  });
});

describe("scripts/build-cpp-wasm.sh", () => {
  // Bash on Windows may be WSL's launcher, which needs a Linux to be installed.
  it.skipIf(process.platform === "win32")("takes a file's SHA-256 with sha256sum, or with shasum where there is only that (macOS)", () => {
    const helper = /^sha256\(\) \{\n[\s\S]*?^\}/m.exec(read("scripts/build-cpp-wasm.sh"))[0];
    const run = (setup) => spawnSync("bash", ["-c", `set -euo pipefail\n${setup}\n${helper}\nsha256 the-file`], { encoding: "utf8" });
    const linux = run('sha256sum() { echo "aaa  $1"; }');
    expect([linux.status, linux.stdout.trim()]).toEqual([0, "aaa"]);
    const mac = run('command() { [ "$2" != sha256sum ]; }\nsha256sum() { return 127; }\nshasum() { echo "bbb  $3"; }');
    expect([mac.status, mac.stdout.trim()]).toEqual([0, "bbb"]);
  });
});
