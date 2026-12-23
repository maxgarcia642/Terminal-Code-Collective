# ADR-007 — The C++ collective runs as precompiled WebAssembly

**Status:** Accepted · built · **Date:** 2026-11-17

## Context
The two PF1 tools need `cin` that waits for a human. A browser cannot compile
C++ cheaply, but the collective is fixed source, so it can be compiled once.

## Decision
Compile `collectives/garcia_cpp_collective.cpp` to `wasm32-wasi` with zig's
bundled clang, libc++ and wasi-libc (`scripts/build-cpp-wasm.sh`). Run it with
a WASI host of eight functions (`src/live/wasi.js`) whose `fd_read` blocks on
the same shared-memory channel as Python. Commit the 215 KB binary, because the
hosting build has no compiler, and record the source hash beside it.

## Rejected
- *Emscripten with `-sASYNCIFY` and mame/xterm-pty.* Works, but adds a toolchain
  and a JavaScript glue file per build. WASI needs neither.
- *Compiling on the backend for every run.* Needs tier 2 for two fixed programs.

## Consequences
- STOP terminates the worker: WebAssembly that is computing cannot be
  interrupted from outside, and terminating is instant.
- Uploaded C or C++ in the custom tab still runs in batch mode on the backend.
  (Since the local runner came, on 21 November 2026: on the person's own
  computer when the runner is connected, and on a hosted engine only where the
  site has one. `src/runMode.js`.)
- Editing the C++ source without running `npm run build:wasm` fails
  `npm test`, because the recorded hash no longer matches.

## Verified by
`tests/unit/wasi.test.js` runs the committed binary through the WASI host under
Node and checks both tools are byte-identical to a native build.
`tests/e2e/live.e2e.mjs` runs the bike race live and checks Ctrl+D exits
cleanly (defect D5).
