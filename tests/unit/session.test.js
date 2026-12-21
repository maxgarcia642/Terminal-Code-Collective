// The live session: what STOP and Ctrl+D do at the moments a browser check
// cannot time exactly — while Python is still loading, and before a program
// has asked for input. The worker, the shared memory and the terminal are
// stand-ins; the session's own logic is the real thing.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const channel = vi.hoisted(() => ({
  createChannel: vi.fn(() => ({ standIn: true })),
  resetChannel: vi.fn(),
  writeLine: vi.fn(),
  writeEOF: vi.fn(),
  writeInterrupt: vi.fn(),
  closeTurtle: vi.fn(),
  isolationAvailable: () => true,
}));
vi.mock("../../src/live/channel.js", () => channel);
vi.mock("../../src/terminal.js", () => ({ DIM: (text) => text, RED: (text) => text }));

const { LiveSession } = await import("../../src/live/session.js");

class StandInWorker {
  static made = [];

  constructor(url) {
    this.url = String(url);
    this.posted = [];
    this.terminated = false;
    this.listeners = { message: new Set(), error: new Set() };
    StandInWorker.made.push(this);
  }

  addEventListener(type, listener) {
    this.listeners[type].add(listener);
  }

  removeEventListener(type, listener) {
    this.listeners[type].delete(listener);
  }

  postMessage(message) {
    this.posted.push(message);
  }

  terminate() {
    this.terminated = true;
  }

  /** What the real worker would post back to the page. */
  say(data) {
    for (const listener of [...this.listeners.message]) listener({ data });
  }
}

function page() {
  const written = [];
  const statuses = [];
  const terminal = {
    written,
    onLine() {},
    onEOF() {},
    onInterrupt() {},
    onIdleKey() {},
    write: (text) => written.push(text),
    setAccepting() {},
    focus() {},
  };
  const turtle = { reset() {}, hide() {}, handle() {} };
  const session = new LiveSession({ terminal, turtle, onStatus: (text) => statuses.push(text) });
  return { session, written, statuses };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const posted = (worker, type) => worker.posted.filter((message) => message.type === type);

beforeEach(() => {
  StandInWorker.made = [];
  vi.clearAllMocks();
  vi.stubGlobal("Worker", StandInWorker);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("STOP while Python is still loading", () => {
  it("ends the run at once, and the program does not start when the load finishes", async () => {
    const { session, written, statuses } = page();
    const run = session.runPython("print('started anyway')", "main.py");
    const [worker] = StandInWorker.made;
    expect(posted(worker, "init")).toHaveLength(1);

    session.interrupt();
    await settle();
    expect(session.running).toBe(false);
    expect(written.join("")).toContain("^C  Stopped.");
    expect(written.join("")).toContain("[process exited with code 130]");
    expect(statuses.at(-1)).toBe("Stopped");

    worker.say({ type: "ready", version: "3.14.0" });
    await settle();
    expect(posted(worker, "run")).toEqual([]);
    expect(await run).toBe(130);
  });

  it("keeps the Python that was loading: the next run uses it, with no second download", async () => {
    const { session } = page();
    const first = session.runPython("print(1)", "main.py");
    session.interrupt();
    expect(await first).toBe(130);

    // EXECUTE again before the load has finished: it waits for the same load.
    const second = session.runPython("print(2)", "main.py");
    const [worker] = StandInWorker.made;
    worker.say({ type: "ready", version: "3.14.0" });
    await settle();
    expect(StandInWorker.made).toHaveLength(1);
    expect(posted(worker, "run")).toEqual([{ type: "run", code: "print(2)", filename: "main.py" }]);

    worker.say({ type: "exit", code: 0 });
    expect(await second).toBe(0);
  });

  it("a second STOP in the same moment says so once, not twice", async () => {
    const { session, written } = page();
    const run = session.runPython("print(1)", "main.py");
    session.interrupt();
    session.interrupt();
    expect(await run).toBe(130);
    expect(written.join("").split("^C  Stopped.")).toHaveLength(2);
  });

  it("still reports a Python that could not start", async () => {
    const { session, written } = page();
    const run = session.runPython("print(1)", "main.py");
    StandInWorker.made[0].say({ type: "error", message: "the download failed" });
    expect(await run).toBe(1);
    expect(written.join("")).toContain("Could not start Python: the download failed");
    expect(session.cancelLoad).toBeNull();
  });
});

describe("Ctrl+D (end of input) typed before the program asks", () => {
  it("is kept in order behind the lines typed before it", async () => {
    const { session } = page();
    const run = session.runScript("javascript", "/* reads to the end of its input */", "main.js", "JavaScript");
    const worker = StandInWorker.made.at(-1);

    session.sendLine("first");
    session.sendEOF();
    expect(channel.writeLine).not.toHaveBeenCalled();
    expect(channel.writeEOF).not.toHaveBeenCalled();

    worker.say({ type: "stdin-request" });
    expect(channel.writeLine).toHaveBeenCalledTimes(1);
    expect(channel.writeLine.mock.calls[0][1]).toBe("first\n");
    expect(channel.writeEOF).not.toHaveBeenCalled();

    worker.say({ type: "stdin-request" });
    expect(channel.writeEOF).toHaveBeenCalledTimes(1);
    expect(session.waiting).toBe(false);

    worker.say({ type: "exit", code: 0 });
    expect(await run).toBe(0);
  });

  it("goes straight to a program that is already waiting", async () => {
    const { session } = page();
    const run = session.runScript("javascript", "", "main.js", "JavaScript");
    const worker = StandInWorker.made.at(-1);
    worker.say({ type: "stdin-request" });
    expect(session.waiting).toBe(true);
    session.sendEOF();
    expect(channel.writeEOF).toHaveBeenCalledTimes(1);
    worker.say({ type: "exit", code: 0 });
    await run;
  });

  it("reaches a program on the local runner after what was typed while it compiled", async () => {
    const { session } = page();
    const sent = [];
    let started;
    const runner = {
      start: () => new Promise((resolve) => (started = resolve)),
      stdin: async (id, data) => void sent.push(["stdin", id, data]),
      eof: async (id) => void sent.push(["eof", id]),
      kill: async () => {},
      async *events() {
        yield { type: "exit", code: 0 };
      },
    };
    const run = session.runRemote(runner, "java", "class Main {}", "Java");
    session.sendLine("typed early");
    session.sendEOF();
    expect(sent).toEqual([]);

    started({ id: "s1" });
    expect(await run).toBe(0);
    expect(sent).toEqual([
      ["stdin", "s1", "typed early\n"],
      ["eof", "s1"],
    ]);
  });
});
