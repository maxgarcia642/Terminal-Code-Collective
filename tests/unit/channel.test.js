// The shared-memory stdin channel, exercised in one thread. (Blocking across
// threads is covered end to end in the browser.)

import { describe, it, expect } from "vitest";
import {
  createChannel,
  readBlocking,
  resetChannel,
  sleepInterruptible,
  wake,
  writeEOF,
  writeInterrupt,
  writeLine,
  STATE,
  STATE_EMPTY,
  SIGINT,
} from "../../src/live/channel.js";

describe("stdin channel", () => {
  it("delivers a UTF-8 line intact", () => {
    const ch = createChannel();
    writeLine(ch, "héllo, wörld 🐢\n");
    expect(readBlocking(ch)).toEqual({ kind: "line", text: "héllo, wörld 🐢\n" });
    expect(Atomics.load(ch.ctrl, STATE)).toBe(STATE_EMPTY);
  });

  it("delivers end-of-input", () => {
    const ch = createChannel();
    writeEOF(ch);
    expect(readBlocking(ch)).toEqual({ kind: "eof" });
  });

  it("wakes a waiting reader on interrupt", () => {
    const ch = createChannel();
    writeInterrupt(ch, true);
    expect(readBlocking(ch)).toEqual({ kind: "interrupt" });
    expect(Atomics.load(ch.irq, 0)).toBe(SIGINT);
  });

  it("does not leave a stale interrupt for a program that is not reading", () => {
    const ch = createChannel();
    writeInterrupt(ch, false);
    expect(Atomics.load(ch.ctrl, STATE)).toBe(STATE_EMPTY);
    expect(Atomics.load(ch.irq, 0)).toBe(SIGINT); // Python still gets KeyboardInterrupt
  });

  it("reset clears everything from the previous run", () => {
    const ch = createChannel();
    writeInterrupt(ch, true);
    resetChannel(ch);
    expect(Atomics.load(ch.ctrl, STATE)).toBe(STATE_EMPTY);
    expect(Atomics.load(ch.irq, 0)).toBe(0);
  });

  it("sleeps for the requested time", () => {
    const ch = createChannel();
    const t0 = performance.now();
    expect(sleepInterruptible(ch, 60)).toBe(false);
    expect(performance.now() - t0).toBeGreaterThanOrEqual(55);
  });

  it("a wake that arrives before the sleep still counts as a wake", async () => {
    const ch = createChannel();
    const { Worker } = await import("node:worker_threads");
    const w = new Worker(
      `const { workerData } = require("node:worker_threads");
       setTimeout(() => { Atomics.add(workerData, 2, 1); Atomics.notify(workerData, 2); }, 30);`,
      { eval: true, workerData: ch.ctrl },
    );
    const t0 = performance.now();
    expect(sleepInterruptible(ch, 5000)).toBe(true);
    expect(performance.now() - t0).toBeLessThan(2000);
    await w.terminate();
    wake(ch);
  });
});
