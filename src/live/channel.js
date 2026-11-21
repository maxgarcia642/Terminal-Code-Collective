/**
 * channel.js — the blocking-stdin channel between the page and a worker.
 *
 * Why this exists: a program that calls input() or `cin >>` expects the call to
 * block until a human types a line. A web worker can block, the page cannot, so
 * the two share a little memory (SharedArrayBuffer) and the worker sleeps on it
 * with Atomics.wait until the page writes a line and wakes it. This is what
 * replaces the old batch model, where every input had to be guessed up front.
 *
 * Requires cross-origin isolation (COOP same-origin + COEP require-corp). The
 * headers are set in vite.config.js for dev/preview and vercel.json in
 * production. Without them SharedArrayBuffer does not exist and the page falls
 * back to batch mode, saying so.
 *
 * Memory layout
 *   ctrl  Int32Array(8) on its own SharedArrayBuffer
 *     [STATE]   what the worker should read next (see STATE_* below)
 *     [LEN]     byte length of the line waiting in `data`
 *     [WAKE]    bumped by the page to cut short a sleep (Stop, close turtle)
 *     [TURTLE]  1 once the viewer closes the turtle window
 *   data  Uint8Array(64 KiB) — one line of UTF-8 at a time
 *   irq   Int32Array(1) — Pyodide's interrupt buffer; 2 means SIGINT
 */

export const STATE = 0;
export const LEN = 1;
export const WAKE = 2;
export const TURTLE = 3;

export const STATE_EMPTY = 0;
export const STATE_LINE = 1;
export const STATE_EOF = 3;
export const STATE_INTERRUPT = 4;

export const DATA_BYTES = 64 * 1024;
export const SIGINT = 2;

export function isolationAvailable() {
  return typeof SharedArrayBuffer !== "undefined" && globalThis.crossOriginIsolated === true;
}

/** Page side: allocate the shared memory handed to a worker at init. */
export function createChannel() {
  return {
    ctrl: new Int32Array(new SharedArrayBuffer(4 * 8)),
    data: new Uint8Array(new SharedArrayBuffer(DATA_BYTES)),
    irq: new Int32Array(new SharedArrayBuffer(4)),
  };
}

const encoder = new TextEncoder();

/**
 * Page side: deliver one line (newline included by the caller) to a waiting
 * worker. Returns false when the line will not fit; the caller truncates.
 */
export function writeLine(ch, text) {
  const bytes = encoder.encode(text);
  const n = Math.min(bytes.length, DATA_BYTES);
  ch.data.set(bytes.subarray(0, n), 0);
  Atomics.store(ch.ctrl, LEN, n);
  Atomics.store(ch.ctrl, STATE, STATE_LINE);
  Atomics.notify(ch.ctrl, STATE);
  return n === bytes.length;
}

export function writeEOF(ch) {
  Atomics.store(ch.ctrl, STATE, STATE_EOF);
  Atomics.notify(ch.ctrl, STATE);
}

/**
 * Page side: ask the worker to stop. Always raises SIGINT and cuts short any
 * sleep. Only when the worker is blocked reading (`readerWaiting`) is the read
 * itself woken — otherwise a program that catches KeyboardInterrupt (the
 * stopwatch does) would find a stale interrupt waiting at its next input().
 */
export function writeInterrupt(ch, readerWaiting) {
  Atomics.store(ch.irq, 0, SIGINT);
  if (readerWaiting) {
    Atomics.store(ch.ctrl, STATE, STATE_INTERRUPT);
    Atomics.notify(ch.ctrl, STATE);
  }
  wake(ch);
}

export function wake(ch) {
  Atomics.add(ch.ctrl, WAKE, 1);
  Atomics.notify(ch.ctrl, WAKE);
}

export function closeTurtle(ch) {
  Atomics.store(ch.ctrl, TURTLE, 1);
  wake(ch);
}

/** Page side: reset between runs so a stale interrupt cannot kill the next one. */
export function resetChannel(ch) {
  Atomics.store(ch.ctrl, STATE, STATE_EMPTY);
  Atomics.store(ch.ctrl, LEN, 0);
  Atomics.store(ch.ctrl, TURTLE, 0);
  Atomics.store(ch.irq, 0, 0);
}

const decoder = new TextDecoder();

/**
 * Worker side: block until the page delivers something.
 * Returns { kind: "line", text } | { kind: "eof" } | { kind: "interrupt" }.
 * `beforeWait` runs once, just before sleeping, so the worker can tell the
 * page it is waiting (the page only delivers on request — see session.js).
 */
export function readBlocking(ch, beforeWait) {
  if (Atomics.load(ch.ctrl, STATE) === STATE_EMPTY) {
    if (beforeWait) beforeWait();
    while (Atomics.load(ch.ctrl, STATE) === STATE_EMPTY) {
      Atomics.wait(ch.ctrl, STATE, STATE_EMPTY);
    }
  }
  const state = Atomics.load(ch.ctrl, STATE);
  let result;
  if (state === STATE_LINE) {
    const n = Atomics.load(ch.ctrl, LEN);
    // slice() copies out of shared memory; TextDecoder refuses shared views.
    result = { kind: "line", text: decoder.decode(ch.data.slice(0, n)) };
  } else if (state === STATE_EOF) {
    result = { kind: "eof" };
  } else {
    result = { kind: "interrupt" };
  }
  Atomics.store(ch.ctrl, STATE, STATE_EMPTY);
  return result;
}

/**
 * Worker side: sleep for `ms`, returning early if the page bumps WAKE.
 * Returns true when it was woken early.
 */
export function sleepInterruptible(ch, ms) {
  const end = performance.now() + Math.max(0, ms);
  const seen = Atomics.load(ch.ctrl, WAKE);
  for (;;) {
    const left = end - performance.now();
    if (left <= 0) return false;
    const r = Atomics.wait(ch.ctrl, WAKE, seen, left);
    if (r !== "timed-out") return true;
  }
}
