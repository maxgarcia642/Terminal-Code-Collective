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

/** A runner that notes what reaches it. Its program starts, prints `output` and ends when the test says so. */
function standInRunner(other = {}, output = []) {
  const sent = [];
  let begin;
  let end;
  const over = new Promise((resolve) => (end = resolve));
  const runner = {
    start: () => new Promise((resolve) => (begin = () => resolve({ id: "s1" }))),
    stdin: async (id, data) => void sent.push(["stdin", id, data]),
    eof: async (id) => void sent.push(["eof", id]),
    kill: async () => {},
    async *events() {
      await over;
      for (const text of output) yield { type: "out", text };
      yield { type: "exit", code: 0 };
    },
    ...other,
  };
  return { runner, sent, begin: () => begin(), end };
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
    const { runner, sent, begin, end } = standInRunner();
    const run = session.runRemote(runner, "java", "class Main {}", "Java");
    session.sendLine("typed early");
    session.sendEOF();
    await settle();
    expect(sent).toEqual([]);

    begin();
    await settle();
    expect(sent).toEqual([
      ["stdin", "s1", "typed early\n"],
      ["eof", "s1"],
    ]);
    end();
    expect(await run).toBe(0);
  });
});

describe("what is typed for a program on the local runner", () => {
  it("is sent in order, each line only when the one before it has arrived", async () => {
    const { session } = page();
    const arrive = [];
    const { runner, sent, begin, end } = standInRunner({
      stdin: (id, data) => {
        sent.push(data);
        return new Promise((resolve) => arrive.push(resolve));
      },
      eof: async () => void sent.push("end of input"),
    });
    const run = session.runRemote(runner, "java", "class Main {}", "Java");
    session.sendLine("one"); // while it compiles
    begin();
    await settle();
    session.sendLine("two"); // while "one" is on its way
    session.sendEOF();
    await settle();
    expect(sent).toEqual(["one\n"]);
    arrive.shift()();
    await settle();
    expect(sent).toEqual(["one\n", "two\n"]);
    arrive.shift()();
    await settle();
    expect(sent).toEqual(["one\n", "two\n", "end of input"]);
    end();
    expect(await run).toBe(0);
  });

  it("does not cost the program's output, or what is typed after it, when the runner refuses a line", async () => {
    const { session, written } = page();
    const stdin = async (id, data) => {
      if (data.startsWith("too long")) throw new Error("That line is too long.");
      sent.push(data);
    };
    const { runner, sent, begin, end } = standInRunner({ stdin, eof: async () => void sent.push("end of input") }, ["the program's own words"]);
    const run = session.runRemote(runner, "java", "class Main {}", "Java");
    session.sendLine("too long, typed early");
    session.sendLine("typed right behind it");
    begin();
    await settle();
    expect(written.join("")).toContain("That line is too long.");
    session.sendLine("typed once it was refused");
    session.sendEOF();
    await settle();
    expect(sent).toEqual(["typed right behind it\n", "typed once it was refused\n", "end of input"]);
    end();
    expect(await run).toBe(0);
    expect(written.join("")).toContain("the program's own words");
  });

  it("is not complained about when the program ended while it was on its way", async () => {
    const { session, written } = page();
    const refuse = [];
    const late = () => new Promise((resolve, reject) => refuse.push(() => reject(new Error("That program has already finished."))));
    const { runner, begin, end } = standInRunner({ stdin: late });
    const run = session.runRemote(runner, "java", "class Main {}", "Java");
    begin();
    await settle();
    session.sendLine("too late");
    session.sendLine("and the next one");
    await settle();
    end();
    expect(await run).toBe(0);
    refuse[0]();
    await settle();
    expect(written.join("")).not.toContain("already finished");
    expect(refuse).toHaveLength(1); // the next one was not even sent
  });
});
