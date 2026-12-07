# ADR-006 — Live Python in the browser, with input() that blocks

**Status:** Accepted · built · **Date:** 2026-11-17

## Context
The batch model made every Python program guess its input up front. Programs
written for a classroom terminal — a story game paced one character at a time,
a stopwatch stopped with Ctrl+C, a turtle clock — could not run at all.

## Decision
Run Pyodide 314.0.8 (CPython 3.14, MPL-2.0) in a web worker. The worker blocks
on `Atomics.wait` over a SharedArrayBuffer until the page delivers the line the
viewer typed (`src/live/channel.js`). Ctrl+C raises a real `KeyboardInterrupt`
through Pyodide's interrupt buffer, so a program's own `except
KeyboardInterrupt:` runs. `time.sleep` waits for real but wakes early on STOP.
`turtle` is replaced by a canvas-backed stand-in (`src/live/turtle_shim.py`).

Pyodide is served from this site (`scripts/copy-pyodide.mjs`), not a CDN.

## Rejected
- *alexmojaki's sync-message / comsync / pyodide-worker-runner.* The approach is
  the same; the channel here is about 150 lines, tested on its own, and has no
  version coupling to Pyodide releases. Revisit if service-worker fallback
  (for browsers without cross-origin isolation) becomes necessary — that is
  what those libraries add.
- *Loading Pyodide from a CDN.* Under `Cross-Origin-Embedder-Policy:
  require-corp` a CDN script loads only if the CDN opts in, and the site would
  again depend on a service it does not run (see ADR-001).
- *Skulpt for turtle.* A second Python implementation with different semantics
  for one challenge.

## Consequences
- The page must be cross-origin isolated. `vercel.json` and `vite.config.js`
  set COOP/COEP; without them the page says live mode is unavailable.
- First run downloads about 13 MB, cached afterwards.
- The turtle stand-in ignores keyboard and mouse events and does not draw the
  turtle shape. The 2018 turtle clock needs neither.

## Verified by
`tests/e2e/live.e2e.mjs`: blocking input (challenge 4), Ctrl+C caught by the
stopwatch's own handler, live typewriter pacing with Ctrl+C (challenge 27),
the turtle clock drawing and CLOSE returning to the menu.
`tests/unit/channel.test.js`, `tests/unit/turtle.test.js`.
