/**
 * sessions.mjs — one running program per session, with its input left open.
 *
 * A session writes the submitted source to its own temporary folder, compiles
 * it when the language needs that, and starts it with pipes on stdin, stdout
 * and stderr. Output is kept as numbered events that the page reads by long
 * poll; input arrives a line at a time, whenever the viewer types it.
 *
 * This is not a sandbox. The program runs with the rights of whoever started
 * the runner, exactly as if they had run it from their own terminal. What this
 * file does limit is damage by accident: output size, idle time, total time,
 * how many programs run at once, and which environment variables a program
 * inherits (none of the ones that usually hold credentials).
 */

import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { StringDecoder } from "node:string_decoder";
import { createHash, randomBytes } from "node:crypto";
import { LANGUAGES, normalizeLanguage } from "./languages.mjs";

/** The runner's limits when its settings change none (see settings.mjs). */
export const DEFAULT_LIMITS = {
  maxSessions: 4,
  maxSourceBytes: 1_000_000,
  maxOutputBytes: 4_000_000,
  maxStdinBytes: 64 * 1024,
  compileMs: 120_000,
  idleMs: 15 * 60_000,
  wallMs: 60 * 60_000,
  lingerMs: 60_000,
  pollMs: 25_000,
};

// Everything else in the runner's environment is withheld from the program:
// tokens and keys live in variables with other names.
const ENV_KEEP = new Set(
  [
    "PATH", "PATHEXT", "SYSTEMROOT", "SYSTEMDRIVE", "WINDIR", "COMSPEC", "TEMP", "TMP", "TMPDIR", "HOME", "USERPROFILE",
    "HOMEDRIVE", "HOMEPATH", "LOCALAPPDATA", "APPDATA", "PROGRAMDATA", "PROGRAMFILES", "PROGRAMFILES(X86)", "PROGRAMW6432",
    "COMMONPROGRAMFILES", "COMMONPROGRAMFILES(X86)", "COMMONPROGRAMW6432", "JAVA_HOME", "RUSTUP_HOME", "CARGO_HOME",
    "LANG", "LC_ALL", "LC_CTYPE", "TZ", "NUMBER_OF_PROCESSORS", "PROCESSOR_ARCHITECTURE", "OS", "USERNAME", "USER",
    "LOGNAME", "SHELL", "TERM", "USERDOMAIN", "COMPUTERNAME",
  ],
);

export function childEnvironment(source = process.env, extra = {}) {
  const env = {};
  for (const [key, value] of Object.entries(source)) {
    if (ENV_KEEP.has(key.toUpperCase())) env[key] = value;
  }
  return { ...env, ...extra };
}

/** Whether there is no program to stop: none was started, or it has ended. */
const isOver = (child) => !child || !child.pid || child.exitCode !== null || Boolean(child.signalCode);

// For each program that is being stopped on Windows: whether a taskkill is at
// work, which needs a moment, and asking again meanwhile would only start
// another beside it; and the timer of the look that follows it.
const stopping = new WeakMap();
const TASKKILLS = 5;
const LOOK_AGAIN_MS = 1000;

/**
 * Ends a program and everything it started. A taskkill can fail without anyone
 * hearing of it, so a second after each one it is looked whether the program is
 * gone, and up to five are tried in a row. When it is still there after the
 * last, `gaveUp` is told what that one said.
 */
export function killTree(child, gaveUp = () => {}, left = TASKKILLS) {
  if (!child?.pid) return;
  if (process.platform !== "win32") {
    try {
      process.kill(-child.pid, "SIGKILL"); // the group, which outlives a program that left something running
    } catch {
      if (!isOver(child)) child.kill("SIGKILL");
    }
    return;
  }
  if (isOver(child)) return;
  const before = stopping.get(child);
  if (before?.busy) return;
  clearTimeout(before?.look);
  const now = { busy: true, look: null };
  stopping.set(child, now);
  const done = (how) => {
    now.busy = false;
    clearTimeout(now.look);
    now.look = setTimeout(() => {
      if (isOver(child)) return;
      if (left > 1) killTree(child, gaveUp, left - 1);
      else gaveUp(how);
    }, LOOK_AGAIN_MS);
  };
  spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], { windowsHide: true, stdio: "ignore" })
    .on("error", (err) => done(err.message))
    .on("exit", (code) => done(`taskkill ended with code ${code}`));
}

export class SessionError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** A size the way the runner reports it: "4 MB", "50 KB". */
export function formatBytes(bytes) {
  if (bytes >= 1e6) return `${Number((bytes / 1e6).toFixed(1))} MB`;
  return `${Number((bytes / 1e3).toFixed(1))} KB`;
}

/** A time limit the way the runner reports it: "60 minutes", "90 seconds". */
export function formatDuration(ms) {
  const whole = ms >= 60_000 && ms % 60_000 === 0;
  const count = whole ? ms / 60_000 : Number((ms / 1000).toFixed(1));
  return `${count} ${whole ? "minute" : "second"}${count === 1 ? "" : "s"}`;
}

/**
 * How long one run may take, in milliseconds: the runner's own limit, or less
 * when the request asks for less. A limit that is not one is refused, since the
 * program would otherwise run on for an hour while whoever asked thinks it
 * cannot; that goes for null too, which is what JSON makes of NaN.
 */
function runLimit(seconds, wallMs) {
  if (seconds === undefined) return wallMs;
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 86_400) {
    throw new SessionError(422, "A run's time limit is a whole number of seconds, from 1 to 86400.");
  }
  return Math.min(seconds * 1000, wallMs);
}

/**
 * The limits, checked. A limit that is not a positive number would turn a
 * timer into "now" or a cap into "nothing", so it stops the runner instead.
 */
export function checkLimits(limits) {
  const merged = { ...DEFAULT_LIMITS, ...limits };
  for (const [name, value] of Object.entries(merged)) {
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
      throw new RangeError(`The runner's ${name} limit must be a positive number, not ${JSON.stringify(value)}.`);
    }
  }
  if (!Number.isInteger(merged.maxSessions)) throw new RangeError(`The runner's maxSessions limit must be a whole number, not ${merged.maxSessions}.`);
  return merged;
}

export class Sessions {
  /** `report` is told what whoever started the runner should know, a line at a time. */
  constructor(toolchains, limits = {}, report = (text) => console.error(`  runner: ${text}`)) {
    this.toolchains = toolchains;
    this.limits = checkLimits(limits);
    this.report = report;
    this.sessions = new Map();
    this.closing = false;
  }

  get live() {
    return [...this.sessions.values()].filter((s) => s.stage !== "exited").length;
  }

  get(id) {
    const session = this.sessions.get(id);
    if (!session) throw new SessionError(404, "That program is not running here.");
    return session;
  }

  /**
   * Starts a program. `seconds`, when given, stops this one that long after it
   * was asked for, compiling included, whether or not whoever asked is still
   * there to stop it.
   */
  async start({ language, code, seconds }) {
    if (this.closing) throw new SessionError(503, "This runner is closing.");
    const id = normalizeLanguage(language);
    const hit = this.toolchains.get(id);
    if (!hit && this.toolchains.off?.has(id)) {
      const label = LANGUAGES.find((entry) => entry.id === id)?.label ?? id;
      throw new SessionError(422, `${label} is turned off in this runner's settings.`);
    }
    if (!hit) {
      throw new SessionError(422, `No ${language || "such"} toolchain was found on this computer.`);
    }
    if (typeof code !== "string" || code.length === 0) throw new SessionError(422, "There is no source to run.");
    const bytes = Buffer.from(code, "utf8");
    if (bytes.length > this.limits.maxSourceBytes) throw new SessionError(413, "That source file is larger than the runner accepts.");
    const wallMs = runLimit(seconds, this.limits.wallMs);
    if (this.live >= this.limits.maxSessions) {
      throw new SessionError(429, `${this.limits.maxSessions} programs are already running. Stop one first.`);
    }

    const plan = hit.language.plan(hit.tool, code);
    const session = {
      id: randomBytes(12).toString("hex"),
      language: id,
      label: hit.language.label,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      wallMs,
      dir: null,
      stage: "starting",
      child: null,
      events: [],
      nextSeq: 0,
      outputBytes: 0,
      full: false,
      exitCode: null,
      waiters: new Set(),
      pendingInput: [],
      inputEnded: false,
      timers: {},
      startedAt: Date.now(),
    };
    // Resolves when the program has ended and its folder was removed, or could not be.
    session.cleared = new Promise((resolve) => (session.clear = resolve));
    // In the map with its time limit running before anything is awaited: two
    // requests at once cannot both pass the check above, and a runner that is
    // closed now knows of this program.
    this.sessions.set(session.id, session);
    session.timers.wall = setTimeout(() => this.stop(session, `stopped after ${formatDuration(wallMs)}`), wallMs);

    session.prepared = this.prepare(session, plan, bytes);
    try {
      await session.prepared;
    } catch (err) {
      this.finish(session, 1, `could not prepare the program: ${err.message}`);
    }
    // It may have been stopped meanwhile, by its time limit or by a runner that
    // closes. Then nothing is started.
    if (session.stage !== "exited") {
      const env = childEnvironment(process.env, plan.env);
      if (plan.compile) this.compile(session, plan, env);
      else this.run(session, plan, env);
    }
    return this.summary(session);
  }

  async prepare(session, plan, bytes) {
    session.dir = await mkdtemp(join(tmpdir(), "tcc-run-"));
    // The bytes on disk are the bytes that were submitted.
    await writeFile(join(session.dir, plan.file), bytes);
    if (plan.script) await writeFile(join(session.dir, plan.script.name), plan.script.text);
  }

  summary(session) {
    return { id: session.id, language: session.language, label: session.label, sha256: session.sha256, seconds: session.wallMs / 1000 };
  }

  compile(session, plan, env) {
    session.stage = "compiling";
    this.emit(session, "info", `[compiling ${plan.file}]\n`);
    const child = this.spawn(session, plan.compile, env);
    if (!child) return;
    session.child = child;
    let log = "";
    const take = (chunk) => {
      log += chunk.toString("utf8");
      if (log.length > 200_000) log = log.slice(0, 200_000);
    };
    child.stdout.on("data", take);
    child.stderr.on("data", take);
    child.stdin.end();
    const timer = setTimeout(() => {
      log += "\n[the compiler was stopped: it ran too long]";
      this.halt(session);
    }, this.limits.compileMs);
    child.on("close", (code) => {
      clearTimeout(timer);
      session.child = null;
      if (session.stage === "exited") return;
      // Stopped while it compiled. The compiler may have finished all the same,
      // and the program that nobody wants any more must not start.
      if (session.stopReason) return this.finish(session, 130);
      if (code !== 0) {
        this.emit(session, "err", log.trim() ? log.replace(/\r\n/g, "\n") : "the compiler failed without a message\n");
        return this.finish(session, code ?? 1, "compile failed");
      }
      this.run(session, plan, env);
    });
  }

  run(session, plan, env) {
    session.stage = "running";
    const command = plan.run.local ? join(session.dir, plan.run.command) : plan.run.command;
    const child = this.spawn(session, { command, args: plan.run.args, stdin: plan.run.stdin }, env);
    if (!child) return;
    session.child = child;
    const decoders = { out: new StringDecoder("utf8"), err: new StringDecoder("utf8") };
    const take = (type) => (chunk) => {
      // Past the cap nothing more is kept, and the program is being stopped.
      // Each further chunk used to be kept and to ask for the stop again: a
      // program that printed without end started hundreds of taskkills on
      // Windows, which held up the one that was to stop it, and filled the
      // memory the cap is there to protect.
      if (session.full || session.stage === "exited") return;
      const kept = chunk.subarray(0, this.limits.maxOutputBytes - session.outputBytes);
      session.outputBytes += kept.length;
      const text = decoders[type].write(kept);
      if (text) this.emit(session, type, text);
      if (kept.length < chunk.length) {
        session.full = true;
        this.stop(session, `stopped: more than ${formatBytes(this.limits.maxOutputBytes)} of output`);
      }
    };
    child.stdout.on("data", take("out"));
    child.stderr.on("data", take("err"));
    child.stdin.on("error", () => {});
    for (const data of session.pendingInput.splice(0)) child.stdin.write(data);
    if (session.inputEnded) child.stdin.end();
    this.touch(session);
    child.on("close", (code, signal) => {
      if (session.stage === "exited") return;
      this.finish(session, code ?? (signal ? 130 : 1));
    });
  }

  spawn(session, { command, args, stdin = "pipe" }, env) {
    let child;
    try {
      child = spawn(command, args, {
        cwd: session.dir,
        env,
        windowsHide: true,
        stdio: [stdin, "pipe", "pipe"],
        detached: process.platform !== "win32",
      });
    } catch (err) {
      this.finish(session, 127, `could not start ${command}: ${err.message}`);
      return null;
    }
    child.on("error", (err) => this.finish(session, 127, `could not start ${command}: ${err.message}`));
    return child;
  }

  emit(session, type, text) {
    session.events.push({ seq: session.nextSeq++, type, text });
    this.wake(session);
  }

  wake(session) {
    for (const resolve of session.waiters) resolve();
    session.waiters.clear();
  }

  touch(session) {
    clearTimeout(session.timers.idle);
    session.timers.idle = setTimeout(() => this.stop(session, `stopped after ${formatDuration(this.limits.idleMs)} with no input`), this.limits.idleMs);
  }

  /** Ends what runs for a session, compiler or program. When that fails, its terminal says so. */
  halt(session) {
    const { child } = session;
    killTree(child, (why) => {
      if (session.stage === "exited") return;
      this.emit(session, "err", `\n[this program could not be stopped: ${why}. It is process ${child.pid}: end it in the Task Manager]\n`);
    });
  }

  stop(session, reason) {
    if (session.stage === "exited") return;
    session.stopReason ??= reason; // the first reason is the one that stopped it
    this.halt(session);
    // Nothing will report an exit when no program was started, or when it has
    // ended and only something it started still holds its output open.
    if (isOver(session.child)) this.finish(session, 130, reason);
  }

  finish(session, code, note) {
    if (session.stage === "exited") return;
    session.stage = "exited";
    session.exitCode = session.stopReason ? 130 : code;
    clearTimeout(session.timers.idle);
    clearTimeout(session.timers.wall);
    const why = session.stopReason ?? note;
    session.events.push({ seq: session.nextSeq++, type: "exit", code: session.exitCode, ...(why ? { text: why } : {}) });
    this.wake(session);
    // What the program left behind may hold these open, and its output is no longer read.
    session.child?.stdout?.destroy();
    session.child?.stderr?.destroy();
    this.clean(session);
    session.timers.purge = setTimeout(() => this.sessions.delete(session.id), this.limits.lingerMs);
    session.timers.purge.unref?.();
  }

  /**
   * Removes the folder of a program that has ended. Something may hold it for a
   * moment (a virus scanner, or a program this one started), so it is tried for
   * about five seconds; a folder that stays, with the source in it, is reported.
   */
  async clean(session) {
    await session.prepared.catch(() => {}); // until then files are still written there
    if (session.dir) {
      try {
        await rm(session.dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
      } catch (err) {
        this.report(`the folder of a program that has ended could not be removed: ${session.dir} (${err.message})`);
      }
    }
    session.clear();
  }

  /** Events from `from` on. Waits up to pollMs when there are none yet. */
  async read(id, from = 0) {
    const session = this.get(id);
    const pending = () => session.events.filter((e) => e.seq >= from);
    if (!pending().length && session.stage !== "exited") {
      await new Promise((resolve) => {
        const timer = setTimeout(() => {
          session.waiters.delete(done);
          resolve();
        }, this.limits.pollMs);
        const done = () => {
          clearTimeout(timer);
          resolve();
        };
        session.waiters.add(done);
      });
    }
    const events = pending();
    return { events, next: events.length ? events[events.length - 1].seq + 1 : from, done: session.stage === "exited" && events.some((e) => e.type === "exit") };
  }

  write(id, data) {
    const session = this.get(id);
    if (session.stage === "exited") throw new SessionError(409, "That program has already finished.");
    if (typeof data !== "string") throw new SessionError(422, "Input must be text.");
    if (Buffer.byteLength(data, "utf8") > this.limits.maxStdinBytes) throw new SessionError(413, "That line is too long.");
    if (session.inputEnded) throw new SessionError(409, "End of input was already sent.");
    this.touch(session);
    if (session.stage === "running" && session.child) session.child.stdin.write(data);
    else session.pendingInput.push(data);
  }

  end(id) {
    const session = this.get(id);
    if (session.stage === "exited" || session.inputEnded) return;
    session.inputEnded = true;
    if (session.stage === "running" && session.child) session.child.stdin.end();
  }

  kill(id) {
    this.stop(this.get(id), "stopped");
  }

  /**
   * Stops every program and starts no other. Resolves when they have ended and
   * their folders are gone (a runner that closed at once left the source of
   * whatever was running in the temporary folder), or after `patienceMs`, and
   * then reports what it did not wait for.
   */
  async shutdown(patienceMs = 5000) {
    this.closing = true;
    const left = new Set(this.sessions.values());
    const gone = [...left].map((session) => {
      this.stop(session, "the runner is closing");
      clearTimeout(session.timers.purge);
      return session.cleared.then(() => left.delete(session));
    });
    let timer;
    const patience = new Promise((resolve) => (timer = setTimeout(resolve, patienceMs)));
    await Promise.race([Promise.all(gone), patience]);
    clearTimeout(timer);
    for (const { label, child, dir } of left) {
      this.report(`closed without waiting longer for a program: ${label}${isOver(child) ? "" : `, process ${child.pid}`}. Its folder may still be there: ${dir}`);
    }
  }
}
