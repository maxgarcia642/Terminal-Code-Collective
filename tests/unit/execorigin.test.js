// --allow-exec-origin: another program on this computer (Keystone's chat) may
// run programs here when the person names its origin and carries the pairing
// code over. Nobody else gains anything, and --allow-origin still opens /work
// only.

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import http from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRunner } from "../../runner/server.mjs";
import { Sessions, formatDuration } from "../../runner/sessions.mjs";
import { LANGUAGES } from "../../runner/languages.mjs";

const KEYSTONE = "http://localhost:4173";
const SERVER = fileURLToPath(new URL("../../runner/server.mjs", import.meta.url));
// Node runs the test, so JavaScript is the one language every machine has.
const javascript = LANGUAGES.find((language) => language.id === "javascript");
const toolchains = new Map([["javascript", { language: javascript, tool: { command: process.execPath, version: process.version } }]]);

let runner;
let port;
let workOnly;
let workOnlyPort;

beforeAll(async () => {
  runner = createRunner({ port: 0, toolchains, execOrigins: [KEYSTONE], limits: { pollMs: 2000 } });
  port = await runner.listen();
  workOnly = createRunner({ port: 0, toolchains, allowOrigins: [KEYSTONE] });
  workOnlyPort = await workOnly.listen();
});

afterAll(async () => {
  await runner.close();
  await workOnly.close();
});

function raw({ method = "GET", path = "/exec/languages", headers = {}, body, to = port }) {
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

/** What a page at KEYSTONE sends: its origin, a cross-site fetch, and the pairing code. */
const fromKeystone = (extra = {}) => ({ origin: KEYSTONE, "sec-fetch-site": "cross-site", "x-tcc-token": runner.token, ...extra });
const post = (path, payload) =>
  raw({ method: "POST", path, headers: fromKeystone({ "content-type": "application/json" }), body: JSON.stringify(payload) });

describe("who may run programs from another page", () => {
  it("answers /exec for the origin named with --allow-exec-origin, with headers for exactly that origin", async () => {
    const r = await raw({ headers: fromKeystone() });
    expect(r.status).toBe(200);
    expect(r.headers["access-control-allow-origin"]).toBe(KEYSTONE);
    expect(r.headers.vary).toBe("Origin");
    expect(r.body.languages.find((language) => language.id === "javascript").available).toBe(true);
  });

  it("still needs this launch's token and the loopback Host", async () => {
    const without = await raw({ headers: { origin: KEYSTONE, "sec-fetch-site": "cross-site" } });
    expect(without.status).toBe(401);
    // The named origin may read why it was turned away.
    expect(without.headers["access-control-allow-origin"]).toBe(KEYSTONE);
    expect((await raw({ headers: fromKeystone({ "x-tcc-token": "0".repeat(48) }) })).status).toBe(401);
    expect((await raw({ headers: fromKeystone({ host: `attacker.example:${port}` }) })).status).toBe(403);
  });

  it("refuses every other origin, and sends it no cross-origin header", async () => {
    for (const origin of ["https://attacker.example", "http://localhost:4174", "http://localhost:4173.attacker.example", "null"]) {
      const r = await raw({ headers: fromKeystone({ origin }) });
      expect(r.status, origin).toBe(403);
      expect(r.headers["access-control-allow-origin"], origin).toBeUndefined();
    }
  });

  it("answers a preflight for the named origin only, and never with a wildcard", async () => {
    const ok = await raw({ method: "OPTIONS", path: "/exec/run", headers: { origin: KEYSTONE, "access-control-request-method": "POST" } });
    expect(ok.status).toBe(204);
    expect(ok.headers["access-control-allow-origin"]).toBe(KEYSTONE);
    expect(ok.headers["access-control-allow-headers"]).toContain("x-tcc-token");
    const no = await raw({ method: "OPTIONS", path: "/exec/run", headers: { origin: "https://attacker.example", "access-control-request-method": "POST" } });
    expect(no.status).toBe(403);
    expect(no.headers["access-control-allow-origin"]).toBeUndefined();
    const rebound = await raw({ method: "OPTIONS", path: "/exec/run", headers: { origin: KEYSTONE, host: `attacker.example:${port}` } });
    expect(rebound.status).toBe(403);
    expect(rebound.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("runs a program for the named origin, which reads its output and exit code", async () => {
    const started = await post("/exec/run", { language: "js", code: 'console.log("ran " + 6 * 7);\nconsole.error("a warning");\n' });
    expect(started.status).toBe(200);
    expect(started.headers["access-control-allow-origin"]).toBe(KEYSTONE);
    const id = started.body.id;
    expect((await post(`/exec/run/${id}/eof`, {})).status).toBe(200);
    let out = "";
    let err = "";
    let exit = null;
    let from = 0;
    const deadline = Date.now() + 30_000;
    while (exit === null && Date.now() < deadline) {
      const r = await raw({ path: `/exec/run/${id}/events?from=${from}`, headers: fromKeystone() });
      expect(r.headers["access-control-allow-origin"]).toBe(KEYSTONE);
      from = r.body.next;
      for (const event of r.body.events) {
        if (event.type === "out") out += event.text;
        if (event.type === "err") err += event.text;
        if (event.type === "exit") exit = event.code;
      }
    }
    expect(out.replace(/\r\n/g, "\n")).toBe("ran 42\n");
    expect(err).toContain("a warning");
    expect(exit).toBe(0);
  });

  it("says why a run is turned down, in a way the named origin can read", async () => {
    const r = await post("/exec/run", { language: "cobol", code: "DISPLAY 'HI'." });
    expect(r.status).toBe(422);
    expect(r.headers["access-control-allow-origin"]).toBe(KEYSTONE);
    expect(r.body.error).toMatch(/cobol/);
  });

  it("stops a run after the seconds it asked for, though nobody asks for it again", async () => {
    // Keystone promises the person a time limit. The page that would keep it can be closed meanwhile.
    const started = await post("/exec/run", { language: "js", code: "setInterval(() => {}, 1000);\n", seconds: 1 });
    expect([started.status, started.body.seconds]).toEqual([200, 1]);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    // Asked for its end only: the answer waits for it if stopping took a moment.
    const r = await raw({ path: `/exec/run/${started.body.id}/events?from=0`, headers: fromKeystone() });
    expect(r.body.events.at(-1)).toMatchObject({ type: "exit", code: 130, text: "stopped after 1 second" });
  });

  it("lets a run shorten the runner's own limit, never stretch it", async () => {
    const sessions = new Sessions(toolchains, { wallMs: 1000 });
    try {
      const run = await sessions.start({ language: "js", code: "setInterval(() => {}, 1000);\n", seconds: 600 });
      expect(run.seconds).toBe(1);
      expect((await sessions.read(run.id)).events.at(-1)).toMatchObject({ type: "exit", code: 130, text: "stopped after 1 second" });
    } finally {
      await sessions.shutdown();
    }
    // A run that names no limit has the runner's.
    const plain = await post("/exec/run", { language: "js", code: "1;\n" });
    expect(plain.body.seconds).toBe(3600);
  });

  it("refuses a time limit that is not a whole number of seconds, instead of running without one", async () => {
    // null is what JSON makes of a number that went wrong.
    for (const seconds of [0, -5, 1.5, "60", null, 86_401]) {
      const r = await post("/exec/run", { language: "js", code: "1;\n", seconds });
      expect([r.status, r.body.error], String(seconds)).toEqual([422, "A run's time limit is a whole number of seconds, from 1 to 86400."]);
    }
  });

  it("says a time limit in the words a person would use", () => {
    expect([1000, 1500, 59_000, 60_000, 90_000, 900_000, 3_600_000].map(formatDuration)).toEqual([
      "1 second", "1.5 seconds", "59 seconds", "1 minute", "90 seconds", "15 minutes", "60 minutes",
    ]);
  });

  it("gives an origin named with --allow-origin nothing on /exec", async () => {
    const r = await raw({ to: workOnlyPort, headers: { origin: KEYSTONE, "sec-fetch-site": "cross-site", "x-tcc-token": workOnly.token } });
    expect(r.status).toBe(403);
    expect(r.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("will not start with an exec origin that is more than a scheme and a host", () => {
    const started = spawnSync(process.execPath, [SERVER, "--port", "0", "--allow-exec-origin", "http://localhost:4173/chat"], {
      encoding: "utf8",
      timeout: 10_000,
      windowsHide: true,
    });
    expect(started.status).toBe(2);
    expect(started.stderr).toContain("not an origin");
  });

  it("says at the start who can reach it: its own page only, unless another was named", async () => {
    const folder = mkdtempSync(join(tmpdir(), "tcc-start-"));
    const config = join(folder, "settings.json");
    writeFileSync(config, "{}"); // not the settings of whoever runs this test
    /** What a runner started for real prints, up to its last line. */
    const printed = (...args) =>
      new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [SERVER, "--config", config, "--port", "0", "--languages", "javascript", ...args], { windowsHide: true });
        let text = "";
        const timer = setTimeout(() => child.kill(), 20_000);
        child.stdout.on("data", (chunk) => {
          text += chunk;
          if (text.includes("Press Ctrl+C")) child.kill();
        });
        child.on("error", reject);
        child.on("exit", () => {
          clearTimeout(timer);
          resolve(text);
        });
      });
    try {
      expect(await printed()).toContain("Only this page can reach the runner.");
      const named = await printed("--allow-exec-origin", KEYSTONE);
      expect(named).toContain(`also runs programs for: ${KEYSTONE}`);
      expect(named).toContain("Only this page and the ones named above can reach the runner.");
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  }, 60_000);
});
