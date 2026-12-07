/**
 * wasi.worker.js — runs a precompiled WASI program (the C++ collective) with
 * blocking stdin. One worker per run: STOP simply terminates the worker, which
 * is the only reliable way to halt WebAssembly that is busy computing.
 */

import { readBlocking } from "./channel.js";
import { createWasi } from "./wasi.js";

const post = (msg) => self.postMessage(msg);
const encoder = new TextEncoder();

class InterruptRequested extends Error {}

self.onmessage = async (e) => {
  const { type, channel, wasmUrl } = e.data;
  if (type !== "run") return;

  const decoders = { 1: new TextDecoder(), 2: new TextDecoder() };
  const wasi = createWasi({
    readStdin() {
      const got = readBlocking(channel, () => post({ type: "stdin-request" }));
      if (got.kind === "line") return encoder.encode(got.text);
      if (got.kind === "eof") return null;
      // Interrupt while reading: end the run here, like Ctrl+C.
      throw new InterruptRequested();
    },
    write(fd, bytes) {
      const text = decoders[fd].decode(bytes, { stream: true });
      if (text) post({ type: "out", stream: fd === 2 ? "stderr" : "stdout", text });
    },
  });

  let code = 1;
  try {
    const response = await fetch(wasmUrl);
    if (!response.ok) throw new Error(`could not load ${wasmUrl} (HTTP ${response.status})`);
    const { instance } = await WebAssembly.instantiateStreaming(response, wasi.imports);
    post({ type: "ready" });
    code = wasi.start(instance);
  } catch (err) {
    if (err instanceof InterruptRequested) {
      post({ type: "out", stream: "stderr", text: "\n^C  Stopped.\n" });
      code = 130;
    } else {
      post({ type: "out", stream: "stderr", text: `\n[runtime error] ${err && err.message ? err.message : err}\n` });
    }
  }
  post({ type: "exit", code });
};
