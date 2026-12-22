// Stopping a program. On Windows that is a taskkill, which needs a moment; the
// tests stand in for it, so they say the same on every system.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";

const started = vi.hoisted(() => []);
vi.mock("node:child_process", async (original) => ({
  ...(await original()),
  spawn: (command, args) => {
    const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), pid: 5000 + started.length, exitCode: null });
    started.push({ command, args, child });
    return child;
  },
}));

const { killTree, Sessions } = await import("../../runner/sessions.mjs");
const { LANGUAGES } = await import("../../runner/languages.mjs");
const platform = Object.getOwnPropertyDescriptor(process, "platform");

beforeEach(() => {
  started.length = 0;
  Object.defineProperty(process, "platform", { ...platform, value: "win32" });
});
afterEach(() => {
  vi.useRealTimers();
  Object.defineProperty(process, "platform", platform);
});

describe("stopping a program on Windows", () => {
  it("starts one taskkill for it, however often it is asked meanwhile", () => {
    const program = { pid: 4321, exitCode: null };
    for (let i = 0; i < 50; i += 1) killTree(program);
    expect(started.map(({ command, args }) => [command, ...args].join(" "))).toEqual(["taskkill /pid 4321 /t /f"]);

    // Another program is not held up by it.
    killTree({ pid: 77, exitCode: null });
    expect(started).toHaveLength(2);
  });

  it("tries again when asked again after one that did not work", () => {
    const program = { pid: 4321, exitCode: null };
    killTree(program);
    started[0].child.emit("exit", 1);
    killTree(program);
    expect(started).toHaveLength(2);
    started[1].child.emit("error", new Error("taskkill could not be started"));
    killTree(program);
    expect(started).toHaveLength(3);
  });

  it("looks after each one whether the program is gone, tries five in a row by itself, and then says that it could not", () => {
    vi.useFakeTimers();
    const program = { pid: 4321, exitCode: null };
    const gaveUp = vi.fn();
    killTree(program, gaveUp);
    for (let tried = 1; tried <= 5; tried += 1) {
      expect(started).toHaveLength(tried);
      expect(gaveUp).not.toHaveBeenCalled();
      started[tried - 1].child.emit("exit", 128);
      vi.advanceTimersByTime(1000);
    }
    expect(started).toHaveLength(5);
    expect(gaveUp.mock.calls).toEqual([["taskkill ended with code 128"]]);
    killTree(program, gaveUp); // asked again, it starts again
    expect(started).toHaveLength(6);
  });

  it("asked again before that look, it does not keep two rows of tries going", () => {
    vi.useFakeTimers();
    const program = { pid: 4321, exitCode: null };
    killTree(program);
    started[0].child.emit("exit", 1);
    vi.advanceTimersByTime(500);
    killTree(program);
    started[1].child.emit("exit", 1);
    vi.advanceTimersByTime(500); // the look after the first one would be now
    expect(started).toHaveLength(2);
    vi.advanceTimersByTime(500); // the one after the second is
    expect(started).toHaveLength(3);
  });

  it("is done when the program is gone, whatever taskkill said", () => {
    vi.useFakeTimers();
    const program = { pid: 4321, exitCode: null };
    const gaveUp = vi.fn();
    killTree(program, gaveUp);
    program.exitCode = 1;
    started[0].child.emit("exit", 128); // it was gone before taskkill came to it
    vi.advanceTimersByTime(60_000);
    expect(started).toHaveLength(1);
    expect(gaveUp).not.toHaveBeenCalled();
  });

  /** A program on a runner whose every taskkill fails: started, stopped by `stop`, and all five tries over. */
  async function unstoppable(stop, compile) {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const node = LANGUAGES.find((entry) => entry.id === "javascript");
    const language = compile ? { ...node, plan: (tool, code) => ({ ...node.plan(tool, code), compile }) } : node;
    const sessions = new Sessions(new Map([["javascript", { language, tool: { command: "node", version: "v24" } }]]), { compileMs: 2000 });
    const { id } = await sessions.start({ language: "javascript", code: "1;\n" });
    stop(sessions, id);
    for (let tried = 1; tried <= 5; tried += 1) {
      started[tried].child.emit("exit", 1);
      vi.advanceTimersByTime(1000);
    }
    return { session: sessions.get(id), program: started[0].child };
  }

  it("says of a compiler too that it is still running after its time was up", async () => {
    const { session, program } = await unstoppable(() => vi.advanceTimersByTime(2000), { command: "javac", args: [] });
    expect(session.stage).toBe("compiling");
    expect(session.events.at(-1)).toMatchObject({ type: "err", text: expect.stringContaining(`It is process ${program.pid}`) });
    program.exitCode = 1;
    program.emit("close", 1);
    expect(session.events.slice(-2)).toMatchObject([{ type: "err", text: expect.stringContaining("it ran too long") }, { type: "exit", code: 1, text: "compile failed" }]);
    await session.cleared;
  });

  it("says in the program's terminal that it is still running, and which process it is", async () => {
    const { session, program } = await unstoppable((sessions, id) => sessions.kill(id));
    expect(session.stage).toBe("running");
    expect(session.events).toMatchObject([{ type: "err", text: expect.stringContaining(`could not be stopped: taskkill ended with code 1. It is process ${program.pid}`) }]);

    program.exitCode = 1; // somebody ended it in the Task Manager
    program.emit("close", 1);
    expect(session.events.at(-1)).toMatchObject({ type: "exit", code: 130, text: "stopped" });
    await session.cleared;
  });

  it("leaves a program that has ended, or never started, alone", () => {
    killTree(null);
    killTree({ pid: 4321, exitCode: 0 });
    killTree({ pid: undefined, exitCode: null });
    expect(started).toEqual([]);
  });
});
