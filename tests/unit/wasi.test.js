// Runs the committed WebAssembly build of the C++ collective through the same
// WASI host the browser uses, and checks it against a natively compiled copy.
// If the two ever disagree on the happy path, the browser is not running the
// coursework, it is running something else — which is how the old site ended up
// serving rewritten programs.

import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync, existsSync, mkdtempSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createWasi } from "../../src/live/wasi.js";

const ROOT = new URL("../../", import.meta.url).pathname;
const WASM = join(ROOT, "public/wasm/cpp_collective.wasm");
const SRC = join(ROOT, "collectives/garcia_cpp_collective.cpp");
const BUILDINFO = JSON.parse(readFileSync(join(ROOT, "public/wasm/BUILDINFO.json"), "utf8"));

let module;
beforeAll(async () => {
  module = await WebAssembly.compile(readFileSync(WASM));
});

function runWasm(lines) {
  const queue = [...lines];
  let out = "";
  const dec = new TextDecoder();
  const enc = new TextEncoder();
  const wasi = createWasi({
    readStdin: () => (queue.length ? enc.encode(queue.shift()) : null),
    write: (_fd, bytes) => {
      out += dec.decode(bytes, { stream: true });
    },
  });
  const instance = new WebAssembly.Instance(module, wasi.imports);
  const code = wasi.start(instance);
  return { code, out };
}

const hasGxx = spawnSync("g++", ["--version"]).status === 0;

function runNative(stdin) {
  const dir = mkdtempSync(join(tmpdir(), "tcc-native-"));
  const bin = join(dir, "collective");
  execFileSync("g++", ["-std=c++17", "-O2", "-o", bin, SRC]);
  return execFileSync(bin, { input: stdin }).toString();
}

describe("C++ collective compiled to WebAssembly", () => {
  it("is built from the current source", () => {
    const sha = createHash("sha256").update(readFileSync(SRC)).digest("hex");
    expect(BUILDINFO.source_sha256, "run `npm run build:wasm` after changing the C++ source").toBe(sha);
    const wasmSha = createHash("sha256").update(readFileSync(WASM)).digest("hex");
    expect(BUILDINFO.output_sha256).toBe(wasmSha);
  });

  it("imports only the eight WASI calls the host implements", () => {
    const names = WebAssembly.Module.imports(module).map((i) => `${i.module}.${i.name}`).sort();
    expect(names).toEqual([
      "wasi_snapshot_preview1.environ_get",
      "wasi_snapshot_preview1.environ_sizes_get",
      "wasi_snapshot_preview1.fd_close",
      "wasi_snapshot_preview1.fd_fdstat_get",
      "wasi_snapshot_preview1.fd_read",
      "wasi_snapshot_preview1.fd_seek",
      "wasi_snapshot_preview1.fd_write",
      "wasi_snapshot_preview1.proc_exit",
    ]);
  });

  it.skipIf(!hasGxx)("bike race output is byte-identical to the native build", () => {
    const lines = ["1\n", "42\n", "100\n", "3\n"];
    const wasm = runWasm(lines);
    expect(wasm.code).toBe(0);
    expect(wasm.out).toBe(runNative(lines.join("")));
    expect(wasm.out).toContain("You will need to supply 4 water stations");
  });

  it.skipIf(!hasGxx)("Scamazon cash checkout is byte-identical to the native build", () => {
    const lines = ["2\n", "c\n", "y\n", "cash\n", "20\n", "3\n"];
    const wasm = runWasm(lines);
    expect(wasm.code).toBe(0);
    expect(wasm.out).toBe(runNative(lines.join("")));
    expect(wasm.out).toContain("Ugh Boots");
  });

  it("exits cleanly on end of input instead of looping (defect D5)", () => {
    const { code, out } = runWasm([]);
    expect(code).toBe(0);
    expect(out).toContain("input exhausted");
    expect(out.length).toBeLessThan(2000);
  });

  it("keeps the Flubber fallback for an invalid product ($19.97 before tax)", () => {
    const { out } = runWasm(["2\n", "z\n", "y\n", "card\n", "3\n"]);
    expect(out).toContain("You did not choose a valid option");
    expect(out).toContain("Subtotal: $19.97");
    expect(out).toContain("Your card will be billed $21.87");
  });
});
