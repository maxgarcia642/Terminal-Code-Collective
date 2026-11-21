/**
 * js.worker.js — runs JavaScript, and Brainfuck, live in the browser.
 *
 * Input blocks the way it does where each language normally runs:
 *   prompt("…")                     the browser's own input call
 *   readline.question / on("line")  Node's readline (also readline/promises)
 *   process.stdin.on("data")        Node's stream of standard input
 *   fs.readFileSync(0, "utf8")      "read everything", ends at Ctrl+D
 *   ,                               Brainfuck's read-one-byte
 *
 * The program is run as it was written. Node's readline, fs and process do not
 * exist in a browser, so this file supplies small stand-ins for the parts that
 * read and write the terminal; a program that needs anything else from Node
 * says so and belongs on the local runner.
 *
 * One worker per run. STOP terminates the worker.
 */

import { readBlocking } from "./channel.js";

const post = (msg) => self.postMessage(msg);

class ExitRequested extends Error {
  constructor(code) {
    super("process.exit");
    this.code = code;
  }
}
class InterruptRequested extends Error {}

let channel = null;
let finished = false;

function out(text, stream = "stdout") {
  if (text) post({ type: "out", stream, text });
}

function finish(code) {
  if (finished) return;
  finished = true;
  post({ type: "exit", code });
}

/** One line from the viewer without its newline, or null at end of input. */
function readLine() {
  const got = readBlocking(channel, () => post({ type: "stdin-request" }));
  if (got.kind === "line") return got.text.replace(/\r?\n$/, "");
  if (got.kind === "eof") return null;
  throw new InterruptRequested();
}

// ------------------------------------------------------------- formatting
// console.log prints values roughly the way Node does, so a program's output
// looks the same here as in a terminal.

function inspect(value, depth = 0, seen = new Set()) {
  if (typeof value === "string") return depth === 0 ? value : `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
  if (typeof value === "bigint") return `${value}n`;
  if (typeof value === "symbol") return value.toString();
  if (typeof value === "function") return `[Function: ${value.name || "(anonymous)"}]`;
  if (value === null || typeof value !== "object") return String(value);
  if (value instanceof Error) return value.stack || `${value.name}: ${value.message}`;
  if (seen.has(value)) return "[Circular]";
  if (depth > 3) return Array.isArray(value) ? "[Array]" : "[Object]";
  seen.add(value);
  try {
    if (Array.isArray(value)) {
      const items = value.map((v) => inspect(v, depth + 1, seen));
      return items.length ? `[ ${items.join(", ")} ]` : "[]";
    }
    if (value instanceof Map) {
      const items = [...value].map(([k, v]) => `${inspect(k, depth + 1, seen)} => ${inspect(v, depth + 1, seen)}`);
      return `Map(${value.size}) {${items.length ? " " + items.join(", ") + " " : ""}}`;
    }
    if (value instanceof Set) {
      const items = [...value].map((v) => inspect(v, depth + 1, seen));
      return `Set(${value.size}) {${items.length ? " " + items.join(", ") + " " : ""}}`;
    }
    if (value instanceof Date) return value.toISOString();
    if (value instanceof RegExp) return value.toString();
    const name = value.constructor && value.constructor !== Object ? `${value.constructor.name} ` : "";
    const items = Object.keys(value).map((k) => {
      const key = /^[A-Za-z_$][\w$]*$/.test(k) ? k : `'${k}'`;
      return `${key}: ${inspect(value[k], depth + 1, seen)}`;
    });
    return items.length ? `${name}{ ${items.join(", ")} }` : `${name}{}`;
  } finally {
    seen.delete(value);
  }
}

function format(args) {
  if (typeof args[0] === "string" && /%[sdifoOj%]/.test(args[0])) {
    let i = 1;
    const head = args[0].replace(/%([sdifoOj%])/g, (m, c) => {
      if (c === "%") return "%";
      if (i >= args.length) return m;
      const v = args[i++];
      if (c === "s") return typeof v === "string" ? v : inspect(v, 1);
      if (c === "d" || c === "i") return String(c === "i" ? parseInt(v, 10) : Number(v));
      if (c === "f") return String(parseFloat(v));
      if (c === "j") return JSON.stringify(v);
      return inspect(v, 1);
    });
    return [head, ...args.slice(i).map((v) => inspect(v))].join(" ");
  }
  return args.map((v) => inspect(v)).join(" ");
}

// ------------------------------------------------------- keeping it alive
// A Node program ends when nothing is left to do. Here that means: the script
// has returned, no timer is pending, and nothing is still listening for input.

let scriptDone = false;
const handles = new Set();

function settle() {
  if (scriptDone && handles.size === 0) finish(0);
}

function guarded(fn) {
  return (...args) => {
    try {
      return fn(...args);
    } catch (err) {
      fail(err);
      return undefined;
    }
  };
}

function fail(err) {
  if (finished) return;
  if (err instanceof ExitRequested) return finish(err.code);
  if (err instanceof InterruptRequested) {
    out("\n^C  Stopped.\n", "stderr");
    return finish(130);
  }
  out(`\n${err && err.stack ? err.stack : `Uncaught ${inspect(err)}`}\n`, "stderr");
  finish(1);
}

// globalThis rather than self: the unit tests import this file under Node.
const nativeSetTimeout = globalThis.setTimeout.bind(globalThis);
const nativeClearTimeout = globalThis.clearTimeout.bind(globalThis);
const nativeSetInterval = globalThis.setInterval.bind(globalThis);
const nativeClearInterval = globalThis.clearInterval.bind(globalThis);

function installTimers() {
  self.setTimeout = (fn, ms, ...args) => {
    const id = nativeSetTimeout(
      guarded(() => {
        handles.delete(key);
        if (typeof fn === "function") fn(...args);
        settle();
      }),
      ms,
    );
    const key = `t${id}`;
    handles.add(key);
    return id;
  };
  self.clearTimeout = (id) => {
    nativeClearTimeout(id);
    if (handles.delete(`t${id}`)) nativeSetTimeout(settle, 0);
  };
  self.setInterval = (fn, ms, ...args) => {
    const id = nativeSetInterval(
      guarded(() => typeof fn === "function" && fn(...args)),
      ms,
    );
    handles.add(`i${id}`);
    return id;
  };
  self.clearInterval = (id) => {
    nativeClearInterval(id);
    if (handles.delete(`i${id}`)) nativeSetTimeout(settle, 0);
  };
}

/**
 * Deliver stdin a line at a time to whoever is listening. One line per turn of
 * the event loop, so a handler that closes the interface (or adds another
 * listener) takes effect before the next line is read.
 */
function pump(key, wants, deliver, atEnd) {
  if (handles.has(key)) return;
  handles.add(key);
  const step = guarded(() => {
    if (finished) return;
    if (!wants()) {
      handles.delete(key);
      return settle();
    }
    const line = readLine();
    if (line === null) {
      handles.delete(key);
      atEnd();
      return settle();
    }
    deliver(line);
    nativeSetTimeout(step, 0);
  });
  nativeSetTimeout(step, 0);
}

// ------------------------------------------------------------ Node stand-ins

function makeEmitter() {
  const listeners = new Map();
  return {
    listeners,
    on(name, fn) {
      if (!listeners.has(name)) listeners.set(name, []);
      listeners.get(name).push(fn);
    },
    off(name, fn) {
      listeners.set(name, (listeners.get(name) || []).filter((f) => f !== fn && f.original !== fn));
    },
    emit(name, ...args) {
      for (const fn of [...(listeners.get(name) || [])]) fn(...args);
    },
    count: (name) => (listeners.get(name) || []).length,
  };
}

let interfaceCount = 0;

function createInterface(promiseStyle) {
  const events = makeEmitter();
  const key = `rl${interfaceCount++}`;
  let closed = false;
  let paused = false;
  let promptText = "> ";

  const startPump = () =>
    pump(
      key,
      () => !closed && !paused && events.count("line") > 0,
      (line) => events.emit("line", line),
      () => rl.close(),
    );

  const ask = (query) => {
    out(String(query ?? ""));
    const line = readLine();
    if (line === null) rl.close();
    return line;
  };

  const rl = {
    question(query, optionsOrCallback, maybeCallback) {
      if (promiseStyle) return Promise.resolve(ask(query)).then((line) => line ?? "");
      const callback = typeof optionsOrCallback === "function" ? optionsOrCallback : maybeCallback;
      const line = ask(query);
      if (line !== null && typeof callback === "function") callback(line);
      return undefined;
    },
    on(name, fn) {
      events.on(name, fn);
      if (name === "line") startPump();
      return rl;
    },
    once(name, fn) {
      const wrapper = (...args) => {
        events.off(name, wrapper);
        fn(...args);
      };
      wrapper.original = fn;
      return rl.on(name, wrapper);
    },
    off(name, fn) {
      events.off(name, fn);
      return rl;
    },
    setPrompt(text) {
      promptText = String(text);
    },
    getPrompt: () => promptText,
    prompt() {
      out(promptText);
    },
    write(text) {
      out(String(text ?? ""));
    },
    pause() {
      paused = true;
      return rl;
    },
    resume() {
      paused = false;
      if (events.count("line") > 0) startPump();
      return rl;
    },
    close() {
      if (closed) return;
      closed = true;
      events.emit("close");
    },
    [Symbol.asyncIterator]() {
      return {
        next: async () => {
          if (closed) return { done: true, value: undefined };
          const line = readLine();
          if (line === null) {
            rl.close();
            return { done: true, value: undefined };
          }
          return { done: false, value: line };
        },
        return: async () => {
          rl.close();
          return { done: true, value: undefined };
        },
      };
    },
  };
  rl.addListener = rl.on;
  rl.removeListener = rl.off;
  return rl;
}

function makeStdin() {
  const events = makeEmitter();
  let ended = false;
  const start = () =>
    pump(
      "stdin",
      () => !ended && events.count("data") > 0,
      (line) => events.emit("data", line + "\n"),
      () => {
        ended = true;
        events.emit("end");
        events.emit("close");
      },
    );
  const stdin = {
    isTTY: true,
    fd: 0,
    setEncoding() {
      return stdin;
    },
    resume() {
      return stdin;
    },
    pause() {
      return stdin;
    },
    on(name, fn) {
      events.on(name, fn);
      if (name === "data") start();
      return stdin;
    },
    once(name, fn) {
      const wrapper = (...args) => {
        events.off(name, wrapper);
        fn(...args);
      };
      wrapper.original = fn;
      return stdin.on(name, wrapper);
    },
    off(name, fn) {
      events.off(name, fn);
      return stdin;
    },
    [Symbol.asyncIterator]() {
      return {
        next: async () => {
          const line = ended ? null : readLine();
          if (line === null) {
            ended = true;
            return { done: true, value: undefined };
          }
          return { done: false, value: line + "\n" };
        },
      };
    },
  };
  stdin.addListener = stdin.on;
  stdin.removeListener = stdin.off;
  return stdin;
}

function readAllStdin() {
  const lines = [];
  for (;;) {
    const line = readLine();
    if (line === null) break;
    lines.push(line);
  }
  return lines.length ? lines.join("\n") + "\n" : "";
}

const browserOnly = (what) => () => {
  throw new Error(`${what} is not available in the browser. Run this program on the local runner instead.`);
};

function makeModules(process) {
  const readline = { createInterface: () => createInterface(false), promises: { createInterface: () => createInterface(true) } };
  const fs = {
    readFileSync(target, options) {
      if (target === 0 || target === "/dev/stdin") {
        const text = readAllStdin();
        const encoding = typeof options === "string" ? options : options && options.encoding;
        return encoding ? text : { toString: () => text, length: text.length };
      }
      return browserOnly(`fs.readFileSync(${inspect(target, 1)})`)();
    },
    writeSync(fd, text) {
      out(String(text), fd === 2 ? "stderr" : "stdout");
      return String(text).length;
    },
    writeFileSync(target, text) {
      if (target === 1 || target === 2 || target === "/dev/stdout") return void out(String(text), target === 2 ? "stderr" : "stdout");
      return browserOnly(`fs.writeFileSync(${inspect(target, 1)})`)();
    },
    existsSync: () => false,
  };
  const util = { inspect: (v) => inspect(v, 1), format: (...args) => format(args) };
  const table = {
    readline,
    "readline/promises": readline.promises,
    fs,
    process,
    util,
  };
  return (name) => {
    const key = String(name).replace(/^node:/, "");
    if (Object.prototype.hasOwnProperty.call(table, key)) return table[key];
    throw new Error(
      `Cannot load "${name}": only readline, fs, util and process exist in the browser. ` +
        "Run this program on the local runner to use the rest of Node.",
    );
  };
}

/**
 * `import … from "readline"` has no meaning inside a function body, so the few
 * imports this worker can satisfy are rewritten to the equivalent require call.
 * Nothing else in the program is touched.
 */
export function rewriteImports(code) {
  const mod = `(["'])([^"']+)\\1`;
  const quoted = (name) => JSON.stringify(name);
  return code
    .replace(new RegExp(`^([ \\t]*)import\\s+\\*\\s+as\\s+([\\w$]+)\\s+from\\s+${mod}\\s*;?`, "gm"), (_m, pad, name, _q, from) => `${pad}const ${name} = require(${quoted(from)});`)
    .replace(
      new RegExp(`^([ \\t]*)import\\s+([\\w$]+)\\s*,\\s*\\{([^}]*)\\}\\s+from\\s+${mod}\\s*;?`, "gm"),
      (_m, pad, name, names, _q, from) => `${pad}const ${name} = require(${quoted(from)}); const {${names.replace(/\bas\b/g, ":")}} = ${name};`,
    )
    .replace(new RegExp(`^([ \\t]*)import\\s+\\{([^}]*)\\}\\s+from\\s+${mod}\\s*;?`, "gm"), (_m, pad, names, _q, from) => `${pad}const {${names.replace(/\bas\b/g, ":")}} = require(${quoted(from)});`)
    .replace(new RegExp(`^([ \\t]*)import\\s+([\\w$]+)\\s+from\\s+${mod}\\s*;?`, "gm"), (_m, pad, name, _q, from) => `${pad}const ${name} = require(${quoted(from)});`)
    .replace(new RegExp(`^([ \\t]*)import\\s+${mod}\\s*;?`, "gm"), (_m, pad, _q, from) => `${pad}require(${quoted(from)});`);
}

async function runJavaScript(code, filename) {
  installTimers();

  const write = (stream) => (text) => {
    out(String(text), stream);
    return true;
  };
  const process = {
    argv: ["node", filename || "main.js"],
    env: {},
    platform: "browser",
    version: "browser",
    versions: {},
    stdin: makeStdin(),
    stdout: { write: write("stdout"), isTTY: true, columns: 80 },
    stderr: { write: write("stderr"), isTTY: true, columns: 80 },
    exit(code = 0) {
      throw new ExitRequested(Number(code) || 0);
    },
    exitCode: undefined,
    cwd: () => "/",
    on: () => process,
    hrtime: Object.assign(() => [Math.floor(performance.now() / 1000), 0], { bigint: () => BigInt(Math.round(performance.now() * 1e6)) }),
    nextTick: (fn, ...args) => Promise.resolve().then(guarded(() => fn(...args))),
  };
  const require = makeModules(process);

  const line = (stream) => (...args) => out(format(args) + "\n", stream);
  const console = {
    log: line("stdout"),
    info: line("stdout"),
    debug: line("stdout"),
    warn: line("stderr"),
    error: line("stderr"),
    table: (v) => out(inspect(v) + "\n"),
    dir: (v) => out(inspect(v, 1) + "\n"),
    assert: (ok, ...args) => ok || out(`Assertion failed${args.length ? ": " + format(args) : ""}\n`, "stderr"),
    group() {},
    groupEnd() {},
    time() {},
    timeEnd() {},
    trace: line("stderr"),
  };

  Object.assign(self, {
    console,
    process,
    require,
    prompt(message = "") {
      out(String(message));
      return readLine();
    },
    readline: () => readLine(),
    alert(message = "") {
      out(String(message) + "\n");
    },
    confirm(message = "") {
      out(`${message} (y/n) `);
      return /^y/i.test(readLine() ?? "");
    },
    module: { exports: {} },
    exports: {},
    __filename: filename || "main.js",
    __dirname: "/",
  });
  self.addEventListener("unhandledrejection", (event) => {
    event.preventDefault();
    fail(event.reason);
  });

  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  let program;
  try {
    program = new AsyncFunction(`${rewriteImports(code)}\n//# sourceURL=${(filename || "main.js").replace(/[^\w.\-]/g, "_")}`);
  } catch (err) {
    out(`${err.name}: ${err.message}\n`, "stderr");
    return finish(1);
  }
  try {
    await program.call(self);
  } catch (err) {
    return fail(err);
  }
  scriptDone = true;
  if (process.exitCode) return finish(Number(process.exitCode) || 0);
  settle();
}

// ---------------------------------------------------------------- Brainfuck

export function matchBrackets(program) {
  const jump = new Int32Array(program.length);
  const stack = [];
  for (let i = 0; i < program.length; i++) {
    if (program[i] === "[") stack.push(i);
    else if (program[i] === "]") {
      if (!stack.length) throw new SyntaxError(`unmatched ] at character ${i + 1}`);
      const open = stack.pop();
      jump[open] = i;
      jump[i] = open;
    }
  }
  if (stack.length) throw new SyntaxError(`unmatched [ at character ${stack.pop() + 1}`);
  return jump;
}

/**
 * The usual Brainfuck machine: 30,000 wrapping byte cells, a pointer that
 * wraps, and `,` storing 0 at end of input. `read()` returns the next byte or
 * -1; `write(byte)` receives output.
 */
export function runBrainfuck(source, { read, write }) {
  const program = [...source].filter((c) => "+-<>[].,".includes(c));
  const jump = matchBrackets(program);
  const tape = new Uint8Array(30000);
  let ptr = 0;
  for (let pc = 0; pc < program.length; pc++) {
    switch (program[pc]) {
      case "+":
        tape[ptr]++;
        break;
      case "-":
        tape[ptr]--;
        break;
      case ">":
        ptr = ptr === tape.length - 1 ? 0 : ptr + 1;
        break;
      case "<":
        ptr = ptr === 0 ? tape.length - 1 : ptr - 1;
        break;
      case ".":
        write(tape[ptr]);
        break;
      case ",": {
        const byte = read();
        tape[ptr] = byte < 0 ? 0 : byte;
        break;
      }
      case "[":
        if (tape[ptr] === 0) pc = jump[pc];
        break;
      case "]":
        if (tape[ptr] !== 0) pc = jump[pc];
        break;
    }
  }
}

function runBrainfuckLive(code) {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let pending = [];
  let input = [];
  let atEnd = false;
  const flush = () => {
    if (!pending.length) return;
    out(decoder.decode(new Uint8Array(pending), { stream: true }));
    pending = [];
  };
  try {
    runBrainfuck(code, {
      write(byte) {
        pending.push(byte);
        if (byte === 10 || pending.length >= 256) flush();
      },
      read() {
        if (!input.length && !atEnd) {
          flush();
          const line = readLine();
          if (line === null) atEnd = true;
          else input = [...encoder.encode(line + "\n")];
        }
        return input.length ? input.shift() : -1;
      },
    });
    flush();
    finish(0);
  } catch (err) {
    flush();
    fail(err);
  }
}

// ------------------------------------------------------------------ startup

if (typeof self !== "undefined" && typeof self.postMessage === "function" && typeof WorkerGlobalScope !== "undefined") {
  self.onmessage = (e) => {
    const { type, language, code, filename } = e.data;
    if (type !== "run") return;
    channel = e.data.channel;
    post({ type: "ready" });
    if (language === "brainfuck") runBrainfuckLive(code);
    else runJavaScript(code, filename).catch(fail);
  };
}
