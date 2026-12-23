// Workspace mode: who may reach /work, that nothing outside a workspace or in
// its closed parts can be read or written, that an edit is exact, that only
// listed checks run, that every edit can be undone, and that it goes one
// level deep and no further.

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import http from "node:http";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import fsPromises from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRunner } from "../../runner/server.mjs";
import { currentDepth, DEPTH_VARIABLE, findProgram, loadWorkspaces, Workspaces } from "../../runner/workspaces.mjs";

const WINDOWS = process.platform === "win32";
const KEYSTONE = "http://localhost:4173";
const base = mkdtempSync(join(tmpdir(), "tcc-work-"));
const root = join(base, "copy");
const outside = join(base, "outside");
const tools = join(base, "tools");
const configPath = join(base, "workspaces.json");
const git = process.env.TCC_GIT && existsSync(process.env.TCC_GIT) ? { file: process.env.TCC_GIT } : findProgram("git");

let runner;
let port;
let plain;
let plainPort;

function write(rel, text) {
  const file = join(root, ...rel.split("/"));
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, text);
}
const read = (rel) => readFileSync(join(root, ...rel.split("/")), "utf8");
const alive = () => existsSync(join(root, "src", "alive.txt"));
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

beforeAll(async () => {
  mkdirSync(root, { recursive: true });
  mkdirSync(outside, { recursive: true });
  mkdirSync(tools, { recursive: true });
  write("src/a.ts", "const a = 1;\nconst b = 2;\nconst again = a;\n");
  write("src/crlf.txt", "one\r\ntwo\r\nthree\r\n");
  write("src/pass.mjs", `console.log("checked ok, depth " + process.env.${DEPTH_VARIABLE} + ", secret " + process.env.TCC_TEST_SECRET);\n`);
  write("src/fail.mjs", 'console.error("it is wrong");\nprocess.exit(3);\n');
  write("src/colour.mjs", 'console.log("\\u001b[31mred\\u001b[39m, NO_COLOR is " + process.env.NO_COLOR + ", FORCE_COLOR is " + process.env.FORCE_COLOR);\n');
  write("src/slow.mjs", 'import { writeFileSync } from "node:fs";\nsetTimeout(() => writeFileSync(new URL("./alive.txt", import.meta.url), "still running"), 3000);\nsetTimeout(() => {}, 60000);\n');
  write("docs/long.txt", Array.from({ length: 1000 }, (_, i) => `line ${i + 1}`).join("\n") + "\n");
  write("data/blob.bin", Buffer.from([1, 2, 0, 3, 4]));
  write(".env", "TOKEN=never-read-this\n");
  write(".env.local", "TOKEN=never-read-this\n");
  write("keys/server.pem", "never-read-this\n");
  write("node_modules/pkg/index.js", "const a = 1;\n");
  write("dist/out.js", "const a = 1;\n");
  writeFileSync(join(outside, "secret.txt"), "outside the workspace\n");
  if (WINDOWS) writeFileSync(join(tools, "echoit.cmd"), "@echo off\r\necho shim got %1 %2\r\n");
  if (git) {
    for (const args of [["init", "-q"], ["add", "-A"], ["-c", "user.name=test", "-c", "user.email=test@example.invalid", "commit", "-q", "-m", "start"]]) {
      spawnSync(git.file, ["-C", root, ...args], { windowsHide: true });
    }
  }
  // A link out of the workspace, where the platform lets a test make one.
  try {
    symlinkSync(outside, join(root, "src", "way-out"), WINDOWS ? "junction" : "dir");
  } catch {
    /* no rights to make links here: the test that needs it says so */
  }
  writeFileSync(
    configPath,
    JSON.stringify({
      workspaces: [{
        name: "copy",
        root,
        checks: {
          pass: { title: "Passes", command: "node", args: ["src/pass.mjs"] },
          fail: { title: "Fails", command: "node", args: ["src/fail.mjs"] },
          colour: { title: "Prints in colour", command: "node", args: ["src/colour.mjs"] },
          slow: { title: "Never ends", command: "node", args: ["src/slow.mjs"], timeoutSeconds: 1 },
          wait: { title: "Waits to be stopped", command: "node", args: ["src/slow.mjs"], timeoutSeconds: 60 },
          loose: { title: "A loosely written pattern", cwd: "src", command: "node", args: ["{path}"], pathMustMatch: "mjs" },
          one: { title: "One file", cwd: "src", command: "node", args: ["{path}"], pathMustMatch: "^[a-z]+\\.mjs$" },
          ...(WINDOWS ? { shim: { title: "A .cmd shim", cwd: "src", command: "echoit", args: ["alpha", "{path}"], pathMustMatch: "^[a-z]+\\.mjs$" } } : {}),
        },
      }],
    }),
  );
  process.env.TCC_TEST_SECRET = "must-not-reach-the-check";
  if (WINDOWS) process.env.PATH = `${tools};${process.env.PATH}`;
  runner = createRunner({ port: 0, toolchains: new Map(), workspaces: loadWorkspaces(configPath, {}), allowOrigins: [KEYSTONE] });
  port = await runner.listen();
  plain = createRunner({ port: 0, toolchains: new Map() });
  plainPort = await plain.listen();
});

afterAll(async () => {
  await runner.close();
  await plain.close();
  rmSync(base, { recursive: true, force: true });
});

function raw({ method = "GET", path = "/work/info", headers = {}, body, to = port }) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port: to, method, path, headers: { host: `127.0.0.1:${to}`, ...headers } }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        let parsed = null;
        try { parsed = JSON.parse(text); } catch { /* an empty answer */ }
        resolve({ status: res.statusCode, headers: res.headers, body: parsed });
      });
    });
    req.on("error", reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}
const auth = () => ({ "x-tcc-token": runner.token });
const get = (path) => raw({ path, headers: auth() });
const post = (path, payload = {}) => raw({ method: "POST", path, headers: { ...auth(), "content-type": "application/json" }, body: JSON.stringify(payload) });
const file = (path, extra = "") => get(`/work/copy/file?path=${encodeURIComponent(path)}${extra}`);

async function finished(id, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const status = (await get(`/work/copy/check/${id}`)).body;
    if (status.done) return status;
    if (Date.now() > deadline) throw new Error("the check did not finish");
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

describe("who may reach /work", () => {
  it("does not exist on a runner started without --workspaces", async () => {
    const r = await raw({ to: plainPort, headers: { "x-tcc-token": plain.token } });
    expect(r.status).toBe(404);
    expect(plain.work).toBeNull();
  });

  it("needs this launch's token and the loopback Host", async () => {
    expect((await raw({})).status).toBe(401);
    expect((await raw({ headers: { "x-tcc-token": "0".repeat(48) } })).status).toBe(401);
    expect((await raw({ headers: { ...auth(), host: `attacker.example:${port}` } })).status).toBe(403);
    expect((await get("/work/info")).status).toBe(200);
  });

  it("answers the one origin that was named, with headers for exactly that origin", async () => {
    const r = await raw({ headers: { ...auth(), origin: KEYSTONE, "sec-fetch-site": "cross-site" } });
    expect(r.status).toBe(200);
    expect(r.headers["access-control-allow-origin"]).toBe(KEYSTONE);
    expect(r.headers.vary).toBe("Origin");
    expect(r.headers["access-control-allow-credentials"]).toBeUndefined();
    // Named or not, the token is still needed.
    expect((await raw({ headers: { origin: KEYSTONE } })).status).toBe(401);
  });

  it("refuses every other origin, and sends it no cross-origin header", async () => {
    for (const origin of ["https://attacker.example", "http://localhost:4174", "http://localhost:4173.attacker.example", "null"]) {
      const r = await raw({ headers: { ...auth(), origin } });
      expect(r.status, origin).toBe(403);
      expect(r.headers["access-control-allow-origin"], origin).toBeUndefined();
    }
    expect((await raw({ headers: { ...auth(), "sec-fetch-site": "cross-site" } })).status).toBe(403);
  });

  it("answers a preflight for the named origin only, and never with a wildcard", async () => {
    const ok = await raw({ method: "OPTIONS", path: "/work/copy/edit", headers: { origin: KEYSTONE, "access-control-request-method": "POST" } });
    expect(ok.status).toBe(204);
    expect(ok.headers["access-control-allow-origin"]).toBe(KEYSTONE);
    expect(ok.headers["access-control-allow-headers"]).toBe("content-type, x-tcc-token");
    const no = await raw({ method: "OPTIONS", path: "/work/copy/edit", headers: { origin: "https://attacker.example" } });
    expect(no.status).toBe(403);
    expect(no.headers["access-control-allow-origin"]).toBeUndefined();
    const rebound = await raw({ method: "OPTIONS", path: "/work/copy/edit", headers: { origin: KEYSTONE, host: `attacker.example:${port}` } });
    expect(rebound.status).toBe(403);
  });

  it("gives the named origin nothing on /exec", async () => {
    const r = await raw({ path: "/exec/languages", headers: { ...auth(), origin: KEYSTONE } });
    expect(r.status).toBe(403);
    expect(r.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("says what it is, one level down", async () => {
    const info = (await get("/work/info")).body;
    expect(info).toMatchObject({ runner: "terminal-matrix", depth: 1 });
    expect(info.workspaces).toHaveLength(1);
    expect(info.workspaces[0].name).toBe("copy");
    expect(info.workspaces[0].checks.find((check) => check.name === "one")).toEqual({ name: "one", title: "One file", takesPath: true });
    expect(info.workspaces[0].checks.find((check) => check.name === "pass")).toEqual({ name: "pass", title: "Passes", takesPath: false });
  });
});

describe("reading", () => {
  it("lists a folder without its closed parts", async () => {
    const top = (await get("/work/copy/tree")).body;
    const names = top.entries.map((entry) => entry.name);
    expect(names).toEqual(expect.arrayContaining(["data", "docs", "keys", "src"]));
    for (const closed of [".git", ".env", ".env.local", "node_modules", "dist"]) expect(names).not.toContain(closed);
    const keys = (await get("/work/copy/tree?dir=keys")).body;
    expect(keys.entries).toEqual([]);
    expect((await get("/work/copy/tree?dir=src")).body.entries.find((entry) => entry.name === "a.ts")).toMatchObject({ type: "file" });
  });

  it("reads the lines asked for, and no more than 400 at a time", async () => {
    const whole = (await file("src/a.ts")).body;
    expect(whole).toEqual({ path: "src/a.ts", totalLines: 3, from: 1, to: 3, text: "const a = 1;\nconst b = 2;\nconst again = a;" });
    expect((await file("docs/long.txt", "&from=10&to=12")).body).toMatchObject({ totalLines: 1000, from: 10, to: 12, text: "line 10\nline 11\nline 12" });
    expect((await file("docs/long.txt")).body).toMatchObject({ from: 1, to: 200 });
    expect((await file("docs/long.txt", "&from=1&to=1000")).body).toMatchObject({ from: 1, to: 400 });
  });

  it.each([
    ["../outside/secret.txt", 400],
    ["src/../../outside/secret.txt", 400],
    ["/etc/passwd", 400],
    ["C:/Windows/win.ini", 400],
    ["src\\a.ts", 400],
    ["src//a.ts", 400],
    [".env", 403],
    [".env.local", 403],
    ["keys/server.pem", 403],
    ["node_modules/pkg/index.js", 403],
    ["dist/out.js", 403],
    [".git/config", 403],
    ["src/missing.ts", 404],
    ["data/blob.bin", 415],
  ])("refuses to read %s", async (path, status) => {
    expect((await file(path)).status).toBe(status);
  });

  it("refuses a path that leads out of the workspace through a link", async () => {
    if (!existsSync(join(root, "src", "way-out"))) return; // no link could be made on this machine
    expect((await file("src/way-out/secret.txt")).status).toBe(403);
    expect((await get("/work/copy/tree?dir=src/way-out")).status).toBe(403);
    const found = (await post("/work/copy/search", { query: "outside the workspace" })).body;
    expect(found.matches).toEqual([]);
  });

  it("searches text files for a piece of text, whatever its case, and stays out of the closed parts", async () => {
    const found = (await post("/work/copy/search", { query: "CONST A = 1" })).body;
    expect(found).toEqual({ matches: [{ path: "src/a.ts", line: 1, text: "const a = 1;" }], truncated: false });
    expect((await post("/work/copy/search", { query: "never-read-this" })).body.matches).toEqual([]);
    const many = (await post("/work/copy/search", { query: "line", under: "docs", max: 5 })).body;
    expect(many.matches).toHaveLength(5);
    expect(many.truncated).toBe(true);
    expect((await post("/work/copy/search", { query: "  " })).status).toBe(400);
  });
});

describe("one exact edit", () => {
  it("replaces text that occurs exactly once, and can put it back", async () => {
    const done = await post("/work/copy/edit", { path: "src/a.ts", find: "const b = 2;", replace: "const b = 3;\nconst c = 4;" });
    expect(done.body).toEqual({ path: "src/a.ts", changed: true, linesBefore: 3, linesAfter: 4 });
    expect(read("src/a.ts")).toBe("const a = 1;\nconst b = 3;\nconst c = 4;\nconst again = a;\n");
    expect((await post("/work/copy/revert", { path: "src/a.ts" })).body).toEqual({ ok: true, restored: ["src/a.ts"] });
    expect(read("src/a.ts")).toBe("const a = 1;\nconst b = 2;\nconst again = a;\n");
  });

  it("turns down text that is not there, or is there twice, and leaves the file alone", async () => {
    const before = read("src/a.ts");
    const absent = await post("/work/copy/edit", { path: "src/a.ts", find: "const z = 9;", replace: "x" });
    expect(absent.status).toBe(409);
    expect(absent.body.occurrences).toBe(0);
    const twice = await post("/work/copy/edit", { path: "src/a.ts", find: "const a", replace: "x" });
    expect(twice.status).toBe(409);
    expect(twice.body.occurrences).toBe(2);
    expect(read("src/a.ts")).toBe(before);
  });

  it("keeps the file's own line endings", async () => {
    await post("/work/copy/edit", { path: "src/crlf.txt", find: "one\ntwo", replace: "one\n2\ntwo" });
    expect(read("src/crlf.txt")).toBe("one\r\n2\r\ntwo\r\nthree\r\n");
    await post("/work/copy/revert", { path: "src/crlf.txt" });
    expect(read("src/crlf.txt")).toBe("one\r\ntwo\r\nthree\r\n");
  });

  it("undoes one edit at a time for a file, and every edit when asked for all", async () => {
    await post("/work/copy/edit", { path: "src/a.ts", find: "const b = 2;", replace: "const b = 20;" });
    await post("/work/copy/edit", { path: "src/a.ts", find: "const b = 20;", replace: "const b = 200;" });
    await post("/work/copy/edit", { path: "src/new.ts", create: "export {};\n" });
    await post("/work/copy/revert", { path: "src/a.ts" });
    expect(read("src/a.ts")).toContain("const b = 20;");
    const all = (await post("/work/copy/revert", {})).body;
    expect(all.restored.sort()).toEqual(["src/a.ts", "src/new.ts"]);
    expect(read("src/a.ts")).toBe("const a = 1;\nconst b = 2;\nconst again = a;\n");
    expect(existsSync(join(root, "src", "new.ts"))).toBe(false);
    // Nothing is left to undo, and asking again touches nothing.
    expect((await post("/work/copy/revert", {})).body).toEqual({ ok: true, restored: [] });

    // Two edits of one file, then all at once: back to how it was before the first.
    await post("/work/copy/edit", { path: "src/a.ts", find: "const b = 2;", replace: "const b = 20;" });
    await post("/work/copy/edit", { path: "src/a.ts", find: "const b = 20;", replace: "const b = 200;" });
    await post("/work/copy/revert", {});
    expect(read("src/a.ts")).toBe("const a = 1;\nconst b = 2;\nconst again = a;\n");
  });

  it("creates a new file, and never over one that exists", async () => {
    expect((await post("/work/copy/edit", { path: "src/a.ts", create: "gone" })).status).toBe(409);
    expect((await post("/work/copy/edit", { path: "nowhere/x.ts", create: "x" })).status).toBe(404);
    expect((await post("/work/copy/edit", { path: "src/made.ts", create: "export const made = true;\n" })).status).toBe(200);
    expect(read("src/made.ts")).toBe("export const made = true;\n");
    await post("/work/copy/revert", {});
  });

  it("makes a file once when two requests for it arrive together, and tells the other it exists", async () => {
    for (let i = 0; i < 10; i += 1) {
      const path = `src/pair-${i}.ts`;
      const [first, second] = await Promise.all(["first", "second"].map((text) => post("/work/copy/edit", { path, create: `${text}\n` })));
      expect([first.status, second.status].sort(), path).toEqual([200, 409]);
      expect(read(path), path).toBe(first.status === 200 ? "first\n" : "second\n");
    }
    await post("/work/copy/revert", {});
  });

  it("keeps both of two edits of one file that arrive together", async () => {
    const before = read("src/a.ts");
    for (let i = 0; i < 10; i += 1) {
      const answers = await Promise.all([
        post("/work/copy/edit", { path: "src/a.ts", find: "const a = 1;", replace: "const a = 10;" }),
        post("/work/copy/edit", { path: "src/a.ts", find: "const b = 2;", replace: "const b = 20;" }),
      ]);
      expect(answers.map(({ status }) => status)).toEqual([200, 200]);
      expect(read("src/a.ts")).toBe("const a = 10;\nconst b = 20;\nconst again = a;\n");
      await post("/work/copy/revert", {});
      expect(read("src/a.ts")).toBe(before);
    }
  });

  it("does not create a file through a link that leads out of the workspace, even to nothing yet", async () => {
    const link = join(root, "src", "later.ts");
    symlinkSync(join(outside, "later.ts"), link, WINDOWS ? "junction" : "file"); // a junction needs no special rights
    try {
      expect((await post("/work/copy/edit", { path: "src/later.ts", create: "out\n" })).status).toBe(403);
      expect(existsSync(join(outside, "later.ts"))).toBe(false);
    } finally {
      unlinkSync(link);
    }
  });

  it("does not create a file in a closed folder through a link to that folder", async () => {
    for (const folder of ["node_modules", "dist"]) {
      const link = join(root, "src", `to-${folder}`);
      symlinkSync(join(root, folder), link, WINDOWS ? "junction" : "dir");
      try {
        expect((await post("/work/copy/edit", { path: `src/to-${folder}/made.js`, create: "in\n" })).status, folder).toBe(403);
        expect(existsSync(join(root, folder, "made.js")), folder).toBe(false);
      } finally {
        unlinkSync(link);
      }
    }
  });

  it("leaves a file alone that another program makes just before it would be written", async () => {
    const { writeFile } = fsPromises;
    fsPromises.writeFile = (path, ...rest) => {
      writeFileSync(path, "made by another program\n");
      return writeFile(path, ...rest);
    };
    syncBuiltinESMExports();
    try {
      expect((await post("/work/copy/edit", { path: "src/meanwhile.ts", create: "mine\n" })).status).toBe(409);
    } finally {
      fsPromises.writeFile = writeFile;
      syncBuiltinESMExports();
    }
    await post("/work/copy/revert", {}); // it is not this runner's to take back either
    expect(read("src/meanwhile.ts")).toBe("made by another program\n");
    unlinkSync(join(root, "src", "meanwhile.ts"));
  });

  it.each([
    [".env", 403],
    ["node_modules/pkg/index.js", 403],
    [".git/config", 403],
    ["keys/new.key", 403],
    ["../outside/secret.txt", 400],
  ])("refuses to write %s", async (path, status) => {
    expect((await post("/work/copy/edit", { path, find: "a", replace: "b" })).status).toBe(status);
    expect((await post("/work/copy/edit", { path, create: "x" })).status).toBe(status);
  });

  it("asks for an edit to say what it is", async () => {
    expect((await post("/work/copy/edit", { path: "src/a.ts" })).status).toBe(400);
    expect((await post("/work/copy/edit", { path: "src/a.ts", find: "", replace: "x" })).status).toBe(400);
  });
});

describe("checks", () => {
  it("runs a listed check one level down, without the runner's own secrets", async () => {
    const started = await post("/work/copy/check", { check: "pass" });
    expect(started.status).toBe(200);
    const status = await finished(started.body.id);
    expect(status.exitCode).toBe(0);
    expect(status.output).toContain("checked ok, depth 1, secret undefined");
  });

  it("asks a check for plain text, and takes the colour codes out of what it prints anyway", async () => {
    const status = await finished((await post("/work/copy/check", { check: "colour" })).body.id);
    expect(status.output).toContain("red, NO_COLOR is 1, FORCE_COLOR is undefined");
    expect(status.output).not.toContain("\u001b");
  });

  it("reports a check that fails, with what it printed", async () => {
    const status = await finished((await post("/work/copy/check", { check: "fail" })).body.id);
    expect(status.exitCode).toBe(3);
    expect(status.output).toContain("it is wrong");
  });

  it("stops a check that runs past its time, and runs one check at a time", async () => {
    const slow = await post("/work/copy/check", { check: "slow" });
    expect((await post("/work/copy/check", { check: "pass" })).status).toBe(409);
    const status = await finished(slow.body.id);
    expect(status.exitCode).toBeNull();
    expect(status.output).toContain("ran longer than 1 seconds");
    expect((await post("/work/copy/check", { check: "pass" })).status).toBe(200);
    // Stopped means gone: left alone, the script would leave its mark after three seconds.
    await pause(3500);
    expect(alive()).toBe(false);
  }, 20_000);

  it("stops a check on request", async () => {
    await pause(400);
    const waiting = await post("/work/copy/check", { check: "wait" });
    expect(waiting.status).toBe(200);
    expect((await post(`/work/copy/check/${waiting.body.id}/kill`)).status).toBe(200);
    // Its own time limit is a minute away: only the request can have ended it.
    const status = await finished(waiting.body.id, 5000);
    expect(status.exitCode).not.toBe(0);
    await pause(3500);
    expect(alive()).toBe(false);
  }, 20_000);

  it("runs a check on one file only when the path is one the config allows and the file is there", async () => {
    const good = await post("/work/copy/check", { check: "one", path: "pass.mjs" });
    expect(good.status).toBe(200);
    expect((await finished(good.body.id)).output).toContain("checked ok");
    for (const [path, status] of [["../outside/x.mjs", 400], ["pass.mjs;calc", 400], ["PASS.mjs", 400], ["missing.mjs", 404], [undefined, 400]]) {
      expect((await post("/work/copy/check", { check: "one", path })).status, String(path)).toBe(status);
    }
    // A config may be written carelessly ("mjs" matches almost anything): the path is still held to plain characters.
    for (const path of ["pass.mjs&calc.mjs", "pass.mjs calc.mjs", "pass.mjs;x.mjs", "$(pass).mjs", "%PATH%.mjs", "pass.mjs|x.mjs"]) {
      expect((await post("/work/copy/check", { check: "loose", path })).status, path).toBe(400);
    }
    expect((await post("/work/copy/check", { check: "pass", path: "pass.mjs" })).status).toBe(400);
    expect((await post("/work/copy/check", { check: "rm -rf" })).status).toBe(404);
    expect((await post("/work/copy/check", { check: "unknown" })).status).toBe(404);
  });

  it.runIf(WINDOWS)("runs a .cmd shim on Windows with the checked words and nothing else", async () => {
    const started = await post("/work/copy/check", { check: "shim", path: "pass.mjs" });
    expect(started.status).toBe(200);
    const status = await finished(started.body.id);
    expect(status.exitCode).toBe(0);
    expect(status.output).toContain("shim got alpha pass.mjs");
  });
});

describe("what changed", () => {
  it("shows the working copy's diff when it is a git checkout", async () => {
    await post("/work/copy/edit", { path: "src/a.ts", find: "const b = 2;", replace: "const b = 5;" });
    const diff = (await get("/work/copy/diff")).body;
    if (git) {
      expect(diff.git).toBe(true);
      expect(diff.files).toContain("src/a.ts");
      expect(diff.diff).toContain("-const b = 2;");
      expect(diff.diff).toContain("+const b = 5;");
    } else {
      expect(diff).toEqual({ git: false, diff: "", files: [] });
    }
    await post("/work/copy/revert", {});
    if (git) expect((await get("/work/copy/diff")).body.diff).toBe("");
  });
});

describe.runIf(git)("what changed, when the workspace is one folder of a larger checkout", { timeout: 30_000 }, () => {
  const larger = join(base, "larger");
  const put = (rel, text) => {
    const file = join(larger, ...rel.split("/"));
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, text);
  };
  // Together more than the 32,767 characters that Windows takes on one command line.
  const many = Array.from({ length: 230 }, (_, i) => `many/${String(i).padStart(3, "0")}-${"n".repeat(146)}`);
  let work;

  beforeAll(() => {
    put("app/src/a.ts", "const b = 2;\n");
    put("app/docs/old name.txt", "the same words before and after\n");
    put("app/.env.classic", "KEY=before\n");
    put("app/[.]env.classic", "before\n"); // read as a pattern, this name means the closed file above
    put("app/keys/server.pem", "before\n");
    put("app/dist/out.js", "before\n");
    put("other/x.txt", "before\n");
    for (const name of many) put(`app/${name}`, "1\n");
    for (const args of [["init", "-q"], ["add", "-A", "-f"], ["-c", "user.name=test", "-c", "user.email=test@example.invalid", "commit", "-q", "-m", "start"]]) {
      spawnSync(git.file, ["-C", larger, ...args], { windowsHide: true });
    }
    const file = join(base, "larger.json");
    writeFileSync(file, JSON.stringify({ workspaces: [{ name: "app", root: join(larger, "app") }] }));
    work = new Workspaces(loadWorkspaces(file, {}));
  }, 60_000);

  it("names files from the workspace's own folder, and nothing outside it", () => {
    put("app/src/a.ts", "const b = 5;\n");
    put("app/src/new file.ts", "new\n");
    put("other/x.txt", "changed outside\n");
    put("other/new.txt", "new outside\n");
    const found = work.diff("app");
    expect(found.git).toBe(true);
    expect(found.files.sort()).toEqual(["src/a.ts", "src/new file.ts"]);
    expect(found.diff).toContain("-const b = 2;\n+const b = 5;");
    expect(found.diff).toContain("+++ b/src/a.ts");
    expect(found.diff).not.toMatch(/outside|other\//);
  });

  it("leaves out the closed parts, tracked or not, by name and by content", () => {
    for (const rel of [".env.classic", ".env.local", "keys/server.pem", "keys/new.key", "dist/out.js", "node_modules/pkg/index.js"]) put(`app/${rel}`, "never-show-this\n");
    put("app/[.]env.classic", "after\n");
    const found = work.diff("app");
    expect(found.git).toBe(true);
    expect(found.files.sort()).toEqual(["[.]env.classic", "src/a.ts", "src/new file.ts"]);
    expect(found.diff).toContain("+const b = 5;");
    expect(found.diff).not.toMatch(/never-show-this|KEY=before|\.env|server\.pem|out\.js/);
  });

  it("does not name what lies behind a link out of the workspace", () => {
    const link = join(larger, "app", "src", "way-out");
    symlinkSync(outside, link, WINDOWS ? "junction" : "dir"); // git lists a junction's files as if they were here
    try {
      expect(work.diff("app").files.filter((name) => name.startsWith("src/way-out/"))).toEqual([]);
    } finally {
      unlinkSync(link);
    }
  });

  it("gives a moved file by both its names, blanks and letters of any language as they are", () => {
    put("app/docs/neuer Näme.txt", "the same words before and after\n");
    unlinkSync(join(larger, "app", "docs", "old name.txt"));
    const inDocs = (found) => found.files.filter((name) => name.startsWith("docs/")).sort();
    const found = work.diff("app");
    expect(inDocs(found)).toEqual(["docs/neuer Näme.txt", "docs/old name.txt"]);
    expect(found.diff).toContain("-the same words before and after");
    // Once it is staged, git would call it a rename, and give the two names in another shape.
    spawnSync(git.file, ["-C", larger, "add", "-A", "app/docs"], { windowsHide: true });
    expect(inDocs(work.diff("app"))).toEqual(["docs/neuer Näme.txt", "docs/old name.txt"]);
  });

  it("still shows what changed when the names fill more than one command line", () => {
    for (const name of many) put(`app/${name}`, "2\n");
    const found = work.diff("app");
    expect(found.git).toBe(true);
    for (const name of [many[0], many.at(-1)]) expect(found.diff, name).toContain(`+++ b/${name}`);
    expect(found.files).toEqual(expect.arrayContaining(many));
  }, 60_000);
});

describe("the config, and one level only", () => {
  const config = (workspaces) => {
    const file = join(base, `config-${Math.random().toString(16).slice(2)}.json`);
    writeFileSync(file, JSON.stringify({ workspaces }));
    return file;
  };

  it("refuses workspace mode inside a workshop", () => {
    expect(currentDepth({})).toBe(0);
    expect(currentDepth({ [DEPTH_VARIABLE]: "1" })).toBe(1);
    expect(currentDepth({ [DEPTH_VARIABLE]: "one" })).toBe(0);
    let refusal;
    try {
      loadWorkspaces(configPath, { [DEPTH_VARIABLE]: "1" });
    } catch (error) {
      refusal = error;
    }
    expect(refusal?.code).toBe("DEPTH");
    expect(loadWorkspaces(configPath, { [DEPTH_VARIABLE]: "0" }).depth).toBe(0);
  });

  it("refuses a workspaces file that lies in a workspace, by its name or through a link", () => {
    const text = JSON.stringify({ workspaces: [{ name: "a", root }] });
    const within = join(root, "src", "workspaces.json");
    const inward = join(base, "inward"); // from outside to the file in the workspace
    const outward = join(root, "src", "outward"); // from the workspace to one outside
    writeFileSync(within, text);
    writeFileSync(join(outside, "workspaces.json"), text);
    symlinkSync(join(root, "src"), inward, WINDOWS ? "junction" : "dir");
    symlinkSync(outside, outward, WINDOWS ? "junction" : "dir");
    try {
      expect(loadWorkspaces(join(outside, "workspaces.json"), {}).workspaces).toHaveLength(1);
      for (const path of [within, join(inward, "workspaces.json"), join(outward, "workspaces.json")]) {
        expect(() => loadWorkspaces(path, {}), path).toThrow(/the workspaces file lies inside workspace "a", .* Move it out/);
      }
    } finally {
      unlinkSync(inward);
      unlinkSync(outward);
      unlinkSync(within);
      unlinkSync(join(outside, "workspaces.json"));
    }
  });

  it("refuses a workspace that holds the runner's settings file, or the runner itself", () => {
    const file = config([{ name: "a", root }]);
    expect(loadWorkspaces(file, {}, { settingsFiles: [join(outside, "secret.txt")] }).workspaces).toHaveLength(1);
    expect(() => loadWorkspaces(file, {}, { settingsFiles: [join(root, "src", "a.ts")] })).toThrow(/the settings file .*a\.ts lies inside workspace "a"/);
    const project = fileURLToPath(new URL("../../", import.meta.url));
    expect(() => loadWorkspaces(config([{ name: "matrix", root: project }]), {})).toThrow(/the runner itself lies inside workspace "matrix", .* a copy/);
  });

  it("refuses a config whose workspaces lie inside one another or share a name", () => {
    expect(() => loadWorkspaces(config([{ name: "a", root }, { name: "b", root: join(root, "src") }]), {})).toThrow(/inside one another/);
    expect(() => loadWorkspaces(config([{ name: "a", root }, { name: "a", root: outside }]), {})).toThrow(/share a name/);
  });

  it("refuses a check that is more than plain words, or takes a path without saying which", () => {
    const check = (value) => () => loadWorkspaces(config([{ name: "a", root, checks: { c: value } }]), {});
    expect(check({ command: "rm -rf" })).toThrow(/one plain word/);
    expect(check({ command: "node", args: ["a b"] })).toThrow(/plain word/);
    expect(check({ command: "node", args: ["x&calc"] })).toThrow(/plain word/);
    expect(check({ command: "node", args: ["%PATH%"] })).toThrow(/plain word/);
    expect(check({ command: "node", args: ["{path}"] })).toThrow(/pathMustMatch/);
    expect(check({ command: "node", cwd: "../outside" })).toThrow();
    expect(check({ command: "node", cwd: "node_modules" })).toThrow(/cwd/);
    expect(check({ command: "node", timeoutSeconds: 0 })).toThrow(/timeoutSeconds/);
  });

  it("refuses a root that is not the full path of a folder", () => {
    expect(() => loadWorkspaces(config([{ name: "a", root: "relative/path" }]), {})).toThrow(/full path/);
    expect(() => loadWorkspaces(config([{ name: "a", root: join(base, "not-there") }]), {})).toThrow(/full path/);
    expect(() => loadWorkspaces(config([{ name: "bad name", root }]), {})).toThrow(/name/);
    expect(() => loadWorkspaces(config([]), {})).toThrow(/workspaces/);
  });
});
