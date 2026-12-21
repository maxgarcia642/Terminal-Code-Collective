// Stopping a program. On Windows that is a taskkill, which needs a moment; the
// tests stand in for it, so they say the same on every system.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { EventEmitter } from "node:events";

const started = vi.hoisted(() => []);
vi.mock("node:child_process", async (original) => ({
  ...(await original()),
  spawn: (command, args) => {
    const child = new EventEmitter();
    started.push({ command, args, child });
    return child;
  },
}));

const { killTree } = await import("../../runner/sessions.mjs");
const platform = Object.getOwnPropertyDescriptor(process, "platform");

beforeEach(() => {
  started.length = 0;
  Object.defineProperty(process, "platform", { ...platform, value: "win32" });
});
afterEach(() => Object.defineProperty(process, "platform", platform));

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

  it("leaves a program that has ended, or never started, alone", () => {
    killTree(null);
    killTree({ pid: 4321, exitCode: 0 });
    killTree({ pid: undefined, exitCode: null });
    expect(started).toEqual([]);
  });
});
