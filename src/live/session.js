/**
 * session.js — runs one live program at a time and wires it to the terminal.
 *
 * Two kinds of live program:
 *   python  Pyodide in a long-lived worker (reused between runs)
 *   wasi    a precompiled WebAssembly binary in a fresh worker per run
 *
 * Input flows one way only: the worker asks ("stdin-request"), the page
 * answers with the next line the viewer typed. Lines typed before the program
 * asks are queued, so fast typists are not ignored.
 */

import {
  createChannel,
  resetChannel,
  writeLine,
  writeEOF,
  writeInterrupt,
  closeTurtle,
  isolationAvailable,
} from "./channel.js";
import { DIM, RED } from "../terminal.js";

const FORCE_STOP_MS = 3000;

export class LiveSession {
  constructor({ terminal, turtle, onStatus }) {
    this.terminal = terminal;
    this.turtle = turtle;
    this.onStatus = onStatus || (() => {});
    this.channel = isolationAvailable() ? createChannel() : null;
    this.python = null; // { worker, ready: Promise, version }
    this.worker = null; // worker of the current run
    this.running = false;
    this.waiting = false;
    this.queue = [];
    this.finish = null;
    this.forceTimer = null;

    terminal.onLine((text) => this.sendLine(text));
    terminal.onEOF(() => this.sendEOF());
    terminal.onInterrupt(() => this.interrupt());
    terminal.onIdleKey(() => terminal.write(DIM("\r\n(nothing is running — press EXECUTE)\r\n")));
  }

  get available() {
    return this.channel !== null;
  }

  // ---------------------------------------------------------------- python
  ensurePython() {
    if (this.python) return this.python.ready;
    const worker = new Worker(new URL("./python.worker.js", import.meta.url), { type: "module" });
    const entry = { worker, version: null };
    entry.ready = new Promise((resolve, reject) => {
      const onMessage = (e) => {
        const m = e.data;
        if (m.type === "ready") {
          entry.version = m.version;
          worker.removeEventListener("message", onMessage);
          resolve(entry);
        } else if (m.type === "error") {
          worker.removeEventListener("message", onMessage);
          reject(new Error(m.message));
        }
      };
      worker.addEventListener("message", onMessage);
      worker.addEventListener("error", (e) => reject(new Error(e.message || "Python worker failed to start")));
    });
    worker.postMessage({ type: "init", channel: this.channel });
    this.python = entry;
    entry.ready.catch(() => {
      if (this.python === entry) this.python = null;
    });
    return entry.ready;
  }

  async runPython(code, filename) {
    this.begin();
    let entry;
    try {
      if (!this.python || !this.python.version) {
        this.onStatus("Loading Python… (first run downloads ~13 MB, then it is cached)");
      }
      entry = await this.ensurePython();
    } catch (err) {
      this.terminal.write(RED(`\r\nCould not start Python: ${err.message}\r\n`));
      return this.end(1);
    }
    this.onStatus(`Live · Python ${entry.version} in your browser`);
    this.worker = entry.worker;
    const done = this.attach(entry.worker);
    entry.worker.postMessage({ type: "run", code, filename });
    return done;
  }

  // ------------------------------------------------------------------ wasi
  runWasi(wasmUrl, label) {
    this.begin();
    const worker = new Worker(new URL("./wasi.worker.js", import.meta.url), { type: "module" });
    this.worker = worker;
    this.onStatus(`Live · ${label} (WebAssembly) in your browser`);
    const done = this.attach(worker, { disposable: true });
    worker.postMessage({ type: "run", channel: this.channel, wasmUrl });
    return done;
  }

  // ---------------------------------------------- javascript and brainfuck
  runScript(language, code, filename, label) {
    this.begin();
    const worker = new Worker(new URL("./js.worker.js", import.meta.url), { type: "module" });
    this.worker = worker;
    this.onStatus(`Live · ${label} in your browser`);
    const done = this.attach(worker, { disposable: true });
    worker.postMessage({ type: "run", channel: this.channel, language, code, filename });
    return done;
  }

  // -------------------------------------------------- the local runner
  /**
   * A real process on this computer, started by runner/server.mjs. It reads its
   * input whenever it likes, so there is no "waiting" signal: each line goes to
   * the process the moment Enter is pressed.
   */
  async runRemote(runner, language, code, label) {
    this.begin();
    const remote = { runner, id: null };
    this.remote = remote;
    this.onStatus(`Live · ${label} on this computer — type when the program asks`);
    let exit = 1;
    try {
      const started = await runner.start(language, code);
      remote.id = started.id;
      for (const line of this.queue.splice(0)) await runner.stdin(remote.id, line);
      if (remote.stopRequested) await runner.kill(remote.id);
      for await (const event of runner.events(remote.id)) {
        if (event.type === "out") this.terminal.write(event.text);
        else if (event.type === "err") this.terminal.write(RED(event.text));
        else if (event.type === "info") this.terminal.write(DIM(event.text));
        else if (event.type === "exit") {
          exit = event.code;
          if (event.text) this.terminal.write(DIM(`\r\n[${event.text}]`));
        }
      }
    } catch (err) {
      this.terminal.write(RED(`\r\n${err.message}\r\n`));
    }
    this.remote = null;
    return this.end(exit);
  }

  // ------------------------------------------------------------- lifecycle
  begin() {
    if (this.running) throw new Error("A program is already running.");
    if (this.channel) resetChannel(this.channel);
    this.queue = [];
    this.waiting = false;
    this.running = true;
    this.turtle.reset();
    this.terminal.setAccepting(true);
    this.terminal.focus();
  }

  attach(worker, { disposable = false } = {}) {
    return new Promise((resolve) => {
      const onMessage = (e) => {
        const m = e.data;
        switch (m.type) {
          case "out":
            this.terminal.write(m.text);
            break;
          case "stdin-request":
            // Asking for input means the program survived any interrupt (the
            // stopwatch catches KeyboardInterrupt and returns to the menu), so a
            // pending forced stop must not fire.
            clearTimeout(this.forceTimer);
            this.forceTimer = null;
            if (this.queue.length) writeLine(this.channel, this.queue.shift());
            else {
              this.waiting = true;
              this.onStatus("Waiting for your input — type in the terminal and press Enter");
            }
            break;
          case "turtle":
            this.turtle.handle(m.cmd);
            break;
          case "error":
            this.terminal.write(RED(`\r\n${m.message}\r\n`));
            break;
          case "exit":
            cleanup();
            if (disposable) worker.terminate();
            resolve(this.end(m.code));
            break;
        }
      };
      const onError = (e) => {
        cleanup();
        this.terminal.write(RED(`\r\n[worker error] ${e.message || "unknown"}\r\n`));
        if (disposable) worker.terminate();
        resolve(this.end(1));
      };
      const cleanup = () => {
        worker.removeEventListener("message", onMessage);
        worker.removeEventListener("error", onError);
        this.finish = null;
      };
      worker.addEventListener("message", onMessage);
      worker.addEventListener("error", onError);
      // Used by a forced stop, when the worker will never say "exit" itself.
      this.finish = (code) => {
        cleanup();
        worker.terminate();
        resolve(this.end(code));
      };
    });
  }

  end(code) {
    clearTimeout(this.forceTimer);
    this.forceTimer = null;
    this.running = false;
    this.waiting = false;
    this.worker = null;
    this.terminal.setAccepting(false);
    this.turtle.hide();
    this.terminal.write(DIM(`\r\n[process exited with code ${code}]\r\n`));
    this.onStatus(code === 0 ? "Finished" : code === 130 ? "Stopped" : `Exited with code ${code}`);
    return code;
  }

  // ----------------------------------------------------------------- input
  sendLine(text) {
    if (!this.running) return;
    const line = text + "\n";
    if (this.remote) {
      if (this.remote.id) this.remote.runner.stdin(this.remote.id, line).catch((err) => this.terminal.write(RED(`\r\n${err.message}\r\n`)));
      else this.queue.push(line); // typed while the program was still compiling
      return;
    }
    if (this.waiting) {
      this.waiting = false;
      writeLine(this.channel, line);
      this.onStatus("Running");
    } else {
      this.queue.push(line);
    }
  }

  sendEOF() {
    if (!this.running) return;
    if (this.remote) {
      if (this.remote.id) this.remote.runner.eof(this.remote.id).catch(() => {});
      return;
    }
    if (this.waiting) {
      this.waiting = false;
      writeEOF(this.channel);
    }
  }

  closeTurtleWindow() {
    if (this.running) closeTurtle(this.channel);
  }

  /** Ctrl+C / STOP. Python gets a KeyboardInterrupt; WebAssembly is halted. */
  interrupt() {
    if (!this.running) return;
    if (this.remote) {
      this.terminal.write("\r\n^C  Stopping…\r\n");
      if (this.remote.id) this.remote.runner.kill(this.remote.id).catch(() => {});
      else this.remote.stopRequested = true;
      return;
    }
    const isPython = this.python && this.worker === this.python.worker;
    if (!isPython) {
      this.terminal.write("\r\n^C  Stopped.\r\n");
      this.finish?.(130);
      return;
    }
    writeInterrupt(this.channel, this.waiting);
    this.waiting = false;
    this.onStatus("Stopping…");
    clearTimeout(this.forceTimer);
    this.forceTimer = setTimeout(() => {
      // The program ignored KeyboardInterrupt (or is stuck in native code).
      this.terminal.write(RED("\r\n[forced stop — Python will reload on the next run]\r\n"));
      this.python = null;
      this.finish?.(130);
    }, FORCE_STOP_MS);
  }
}
