// A run from the moment it is asked for until its folder is gone: what a stop
// or a closing runner does to a program that is still being set up or compiled,
// what a program leaves behind, how much output is kept, and what whoever
// started the runner hears when it cannot clean up.

import { describe, it, expect, vi, afterEach } from "vitest";
import { existsSync, rmSync } from "node:fs";

// Stands in for rm where a test says so.
const folders = vi.hoisted(() => ({ remove: null }));
vi.mock("node:fs/promises", async (original) => {
  const real = await original();
  return { ...real, rm: (...args) => (folders.remove ?? real.rm)(...args) };
});

const { Sessions } = await import("../../runner/sessions.mjs");
const { LANGUAGES } = await import("../../runner/languages.mjs");

// Node runs the tests, so JavaScript is the one language every machine has.
const javascript = LANGUAGES.find((language) => language.id === "javascript");
const FOREVER = "setInterval(() => {}, 1000);\n";
const made = [];

/** The runner's sessions, with JavaScript alone; `compiler` is a program that stands in for a compiler. */
function open(limits = {}, compiler = null) {
  const compiled = (tool, code) => ({ ...javascript.plan(tool, code), compile: { command: process.execPath, args: ["-e", compiler] } });
  const language = compiler ? { ...javascript, plan: compiled } : javascript;
  const reports = [];
  const sessions = new Sessions(new Map([["javascript", { language, tool: { command: process.execPath, version: process.version } }]]), limits, (text) => reports.push(text));
  made.push(sessions);
  const run = async (code, more = {}) => sessions.get((await sessions.start({ language: "javascript", code, ...more })).id);
  return { sessions, reports, run };
}

const exitOf = (session) => session.events.find((event) => event.type === "exit");
const outputOf = (session) => session.events.filter((event) => event.type === "out").map((event) => event.text).join("");
const ended = (session) => expect.poll(() => exitOf(session), { timeout: 10_000 }).toBeTruthy();

afterEach(async () => {
  vi.useRealTimers();
  folders.remove = null;
  for (const sessions of made.splice(0)) {
    const dirs = [...sessions.sessions.values()].map((session) => session.dir);
    await sessions.shutdown();
    for (const dir of dirs) if (dir) rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

describe("a program that is stopped before it has started", () => {
  it("is not started by a runner that closes while its folder is being made, and nothing is started after that", async () => {
    const { sessions, reports } = open();
    const asked = sessions.start({ language: "javascript", code: FOREVER });
    const [session] = sessions.sessions.values(); // known before its folder is there
    expect(session.dir).toBeNull();
    await Promise.all([sessions.shutdown(), asked]);
    expect(session.child).toBeNull();
    expect(exitOf(session)).toMatchObject({ code: 130, text: "the runner is closing" });
    // The folder was made after the stop, and is gone all the same.
    expect(session.dir).toContain("tcc-run-");
    expect(existsSync(session.dir)).toBe(false);
    expect(reports).toEqual([]);
    await expect(sessions.start({ language: "javascript", code: "1;\n" })).rejects.toMatchObject({ status: 503 });
  });

  it("has its time limit counted from the request, not from when its files are written", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { sessions } = open();
    const asked = sessions.start({ language: "javascript", code: FOREVER, seconds: 1 });
    vi.advanceTimersByTime(1000);
    await asked;
    const [session] = sessions.sessions.values();
    expect(session.child).toBeNull();
    expect(exitOf(session)).toMatchObject({ code: 130, text: "stopped after 1 second" });
  });

  it("is not started when it was stopped while it compiled and the compiler finished all the same", async () => {
    const { run } = open({}, "setTimeout(() => {}, 300)");
    const session = await run(FOREVER);
    expect(session.stage).toBe("compiling");
    session.stopReason = "stopped"; // what stop() leaves, with a compiler it did not reach in time
    await ended(session);
    expect(session.child).toBeNull();
    expect(exitOf(session)).toMatchObject({ code: 130, text: "stopped" });
    expect(session.events.map((event) => event.type)).toEqual(["info", "exit"]); // no word of a failed compile
  });
});

describe("a program that ended and left another one running", () => {
  it("is over when STOP is pressed, although its output is still held open", async () => {
    const { sessions, run } = open();
    // On Windows only a detached program outlives the Node that started it.
    const session = await run(`
      const left = require("node:child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 20000)"], {
        stdio: ["ignore", "inherit", "inherit"], cwd: require("node:os").tmpdir(), detached: process.platform === "win32", windowsHide: true,
      });
      left.unref();
      console.log("left " + left.pid);
    `);
    await expect.poll(() => session.child.exitCode, { timeout: 10_000 }).toBe(0);
    await expect.poll(() => outputOf(session), { timeout: 5000 }).toMatch(/left \d+/);
    try {
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(session.stage).toBe("running");
      sessions.kill(session.id);
      expect(exitOf(session)).toMatchObject({ code: 130, text: "stopped" });
      await session.cleared;
      expect(existsSync(session.dir)).toBe(false);
    } finally {
      try {
        process.kill(Number(/left (\d+)/.exec(outputOf(session))[1]));
      } catch {
        /* it ended with the rest of the program's group */
      }
    }
  }, 30_000);
});

describe("the output that is kept", () => {
  it("ends at the limit to the byte, and a program that prints just as much is not stopped", async () => {
    const { run } = open({ maxOutputBytes: 10_000 });
    const over = await run(`process.stdout.write("é".repeat(40_000));\n${FOREVER}`);
    await ended(over);
    expect(outputOf(over)).toBe("é".repeat(5000));
    expect(exitOf(over)).toMatchObject({ code: 130, text: "stopped: more than 10 KB of output" });

    const full = await run('process.stdout.write("x".repeat(10_000));\n');
    await ended(full);
    expect(outputOf(full)).toHaveLength(10_000);
    expect(exitOf(full)).toMatchObject({ code: 0 });
  });
});

describe("what the runner could not clean up", () => {
  it("is reported: a folder that cannot be removed holds the program's source", async () => {
    folders.remove = async () => {
      throw new Error("EBUSY: resource busy or locked");
    };
    const { reports, run } = open();
    const session = await run("1;\n");
    await session.cleared;
    expect(reports).toEqual([`the folder of a program that has ended could not be removed: ${session.dir} (EBUSY: resource busy or locked)`]);
  });

  it("is reported when the runner closes without waiting for it any longer", async () => {
    folders.remove = () => new Promise(() => {}); // held for longer than the runner waits
    const { sessions, reports, run } = open();
    const session = await run("1;\n");
    await ended(session);
    await sessions.shutdown(50);
    expect(reports).toEqual([`closed without waiting longer for a program: JavaScript (Node.js). Its folder may still be there: ${session.dir}`]);
  });
});
