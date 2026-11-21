/**
 * python.worker.js — runs Python in the browser with real, blocking input().
 *
 * Pyodide (CPython compiled to WebAssembly, MPL-2.0) is loaded unmodified from
 * this site's own /pyodide/ folder, copied there at build time by
 * scripts/copy-pyodide.mjs. Nothing is fetched from a third-party CDN, so the
 * page keeps working under cross-origin isolation and if a CDN changes terms.
 *
 * The worker stays alive between runs, because loading Pyodide takes a few
 * seconds; each run gets fresh globals, the way `python file.py` would.
 */

import { readBlocking, sleepInterruptible, TURTLE } from "./channel.js";
import turtleShimSource from "./turtle_shim.py?raw";

let pyodide = null;
let ch = null;
let busy = false;

const post = (msg) => self.postMessage(msg);

function makeWriter(stream) {
  const decoder = new TextDecoder();
  return {
    isatty: true,
    write(buffer) {
      const text = decoder.decode(buffer, { stream: true });
      if (text) post({ type: "out", stream, text });
      return buffer.length;
    },
  };
}

function stdinCallback() {
  const got = readBlocking(ch, () => post({ type: "stdin-request" }));
  if (got.kind === "line") return got.text;
  if (got.kind === "eof") return null;
  // Interrupted while waiting for input: raise KeyboardInterrupt right here,
  // the way Ctrl+C does in a real terminal.
  pyodide.checkInterrupt();
  return null;
}

// Runs every program. Prints tracebacks without the runner's own frame, and
// turns SystemExit / KeyboardInterrupt into exit codes like a shell would.
const RUNNER = `
import sys, traceback

def _tcc_run(code, filename):
    g = {"__name__": "__main__", "__file__": filename}
    try:
        exec(compile(code, filename, "exec"), g)
        return 0
    except SystemExit as e:
        c = e.code
        if c is None:
            return 0
        if isinstance(c, int):
            return c
        print(c, file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("\\n^C  Stopped.", file=sys.stderr)
        return 130
    except BaseException as e:
        tb = e.__traceback__.tb_next if e.__traceback__ is not None else None
        traceback.print_exception(type(e), e, tb)
        return 1
    finally:
        try:
            sys.stdout.flush()
            sys.stderr.flush()
        except Exception:
            pass
`;

async function init(channel) {
  ch = channel;
  const { loadPyodide } = await import(/* @vite-ignore */ new URL("/pyodide/pyodide.mjs", self.location.origin).href);
  pyodide = await loadPyodide({ indexURL: "/pyodide/" });

  pyodide.setStdout(makeWriter("stdout"));
  pyodide.setStderr(makeWriter("stderr"));
  pyodide.setStdin({ stdin: stdinCallback, isatty: true });
  pyodide.setInterruptBuffer(ch.irq);

  pyodide.registerJsModule("_tcc", {
    sleep(seconds) {
      sleepInterruptible(ch, Number(seconds) * 1000);
    },
    turtle(json) {
      post({ type: "turtle", cmd: JSON.parse(json) });
    },
    turtle_closed() {
      return Atomics.load(ch.ctrl, TURTLE) === 1;
    },
    turtle_reset_closed() {
      Atomics.store(ch.ctrl, TURTLE, 0);
    },
  });

  // The browser has no tkinter, so the standard turtle can never import.
  // Put a canvas-backed stand-in ahead of the standard library on sys.path.
  pyodide.FS.mkdirTree("/home/pyodide/.tcc");
  pyodide.FS.writeFile("/home/pyodide/.tcc/turtle.py", turtleShimSource);
  pyodide.runPython(`
import sys, time, _tcc
sys.path.insert(0, "/home/pyodide/.tcc")
sys.modules.pop("turtle", None)

def _tcc_sleep(seconds):
    _tcc.sleep(float(seconds))

time.sleep = _tcc_sleep
`);
  pyodide.runPython(RUNNER);

  const version = pyodide.runPython("import sys; sys.version.split()[0]");
  post({ type: "ready", version, pyodide: pyodide.version });
}

function run(code, filename) {
  if (busy) {
    post({ type: "error", message: "A program is already running." });
    return;
  }
  busy = true;
  let exitCode = 1;
  try {
    const runner = pyodide.globals.get("_tcc_run");
    exitCode = runner(code, filename);
    runner.destroy();
  } catch (err) {
    post({ type: "out", stream: "stderr", text: `\n[runner error] ${err && err.message ? err.message : err}\n` });
  } finally {
    busy = false;
    post({ type: "exit", code: exitCode });
  }
}

self.onmessage = async (e) => {
  const msg = e.data;
  try {
    if (msg.type === "init") await init(msg.channel);
    else if (msg.type === "run") run(msg.code, msg.filename || "main.py");
  } catch (err) {
    post({ type: "error", message: err && err.message ? err.message : String(err) });
  }
};
