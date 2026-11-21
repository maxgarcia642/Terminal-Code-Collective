# Terminal-Code-Collective

A Matrix-themed browser terminal that runs Maximiliano Garcia's Python, Java
and C++ coursework, and code you paste or upload. Python and the C++ collective
run **live in your browser**: the program waits for you to type, Ctrl+C
interrupts it, and nothing is sent to a server. No generative AI is used
anywhere on the site.

- First version (2026, generated with Bolt), preserved:
  <https://garciacode-terminalcollective.bolt.host/>
- The programs it runs: `Original-School-Coding`
- Companion write-up: *Before the Assistant* (`Garcia_Before_the_Assistant.docx`)

## How this README is written

The first version's README described a three-engine failover router that the
code did not contain, called a keyword-scoring language detector "AI-powered",
and advertised 100+ languages while nineteen versions were hard-coded. So this
file follows one rule: **every claim names the file that implements it, or the
test that checks it.** Anything not built is marked `PLANNED`.

## What runs where

| Program | Where it runs | Input | Implemented in |
|---|---|---|---|
| Python collective (27 challenges) | your browser, Pyodide 314 (CPython 3.14) | live | `src/live/python.worker.js` |
| C++ collective (2 tools) | your browser, WebAssembly | live | `src/live/wasi.worker.js`, `public/wasm/` |
| Pasted or uploaded Python | your browser | live | same as above |
| Java collective, other uploads | self-hosted engines | batch | `supabase/functions/`, `backend/` |

**Live** means `input()` and `cin >>` block until you press Enter. Ctrl+C
raises `KeyboardInterrupt`, so the 2018 stopwatch's own handler runs. The story
game's narration is paced one character at a time, as written. The turtle clock
draws in a window that CLOSE dismisses, returning to the menu.

**Batch** means the program gets all of its input up front, because it runs on
a server. Queue each line in the box under the terminal, then press EXECUTE.
Batch needs the engines in `backend/` — see `backend/README.md`. Without them,
the Java tab says so.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173, cross-origin isolated
```

`npm install` is followed by `npm run setup:assets` automatically on `dev` and
`build`: it copies Pyodide into `public/pyodide/` and downloads the three
wheels ANALYZE needs into `public/wheels/`, checking each against a pinned
SHA-256 (`scripts/copy-pyodide.mjs`, `scripts/fetch-wheels.mjs`).

### Deploy to Vercel

Import the repository. `vercel.json` sets the build, the output folder, and the
two headers live mode depends on:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Without them the browser withholds `SharedArrayBuffer`, input cannot block,
and the page says so instead of failing quietly. For batch languages, set
`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (see `.env.example`).

## Tests

```bash
npm test           # strict type-check + 61 unit tests
make e2e           # build, serve, and drive the site in headless Chromium (10 checks)
```

| What is checked | File |
|---|---|
| The WebAssembly C++ is byte-identical to a native build on both tools, and exits cleanly on end of input | `tests/unit/wasi.test.js` |
| The site embeds the canonical coursework exactly, not a rewrite | `tests/unit/codedata.test.js` |
| Router failover, circuit breaker, timeouts, request validation, CORS, rate limit | `tests/unit/router.test.ts` |
| Stdin channel encoding, end of input, interrupt semantics, interruptible sleep | `tests/unit/channel.test.js` |
| Turtle stand-in geometry, text, timers and mainloop | `tests/unit/turtle.test.js` |
| Ruff catches the D2 pattern; the repaired collective is clean | `tests/unit/analysis.test.js` |
| Language list check and runtime installer logic | `tests/unit/scripts.test.js` |
| Live input, Ctrl+C, pacing, turtle, C++ in a worker, ANALYZE without network | `tests/e2e/live.e2e.mjs` |

## ANALYZE

Deterministic feedback only (`src/analysis/`): Ruff 0.17 on Python with rules
E4 E7 E9 F B, and Lizard 1.26.1 cyclomatic complexity for Python, Java, C, C++
and JavaScript. Both run in a worker, with no request beyond this site's own
files. Every line of the report is a rule code or a count. ADR-008 records why
model-based tools were rejected.

## Batch execution

`supabase/functions/code-executor/` is a Hono app with a zod-validated request
schema. It routes to self-hosted Piston first and Judge0 second, each behind
its own circuit breaker (cockatiel): three transport failures open an engine's
circuit for 30 seconds. A program that fails is an answer, not an engine
failure, and never trips a breaker. Output is capped at 256 KB.

`GET /code-executor/runtimes` returns what the engines can run right now. The
site's Language Info panel reads it, and `npm run check-languages` fails when
`src/data/languages.json` claims a language the engines do not have.

No request ever goes to emkc.org. That public Piston endpoint has required a
token since 15 February 2026, and depending on it is what took the first
version offline.

## Layout

```
src/live/           tier 1: stdin channel, Python worker, WASI worker, turtle stand-in
src/analysis/       ANALYZE worker and report formatting
src/terminal.js     xterm.js with a small line editor (echo, Backspace, Enter, ^C, ^D)
src/codeData.js     GENERATED from collectives/ — do not edit
src/data/           the language list the site claims
public/wasm/        the compiled C++ collective and its BUILDINFO.json
supabase/functions/ tier 2: edge function and the shared router
backend/            docker compose for Piston, Judge0, Caddy, Uptime Kuma
scripts/            asset setup, code generation, sync, wasm build, language check
docs/adr/           eight architecture decision records
```

## Not built

- `PLANNED` Tier 3: an interactive terminal on the server for languages that
  cannot run in a browser (ADR-002, ADR-004). Python and C++ no longer need it.
- `PLANNED` Live Java in the browser (TeaVM). Java is batch-only today.
- `PLANNED` clang-tidy, cppcheck and PMD as backend analyzers.
- `PLANNED` Repository import by URL with secret scanning (Gitleaks CLI).
- The turtle stand-in ignores keyboard and mouse events and does not draw the
  turtle's shape. Nothing in the coursework uses either.

## Licenses

MIT — see `LICENSE`. Pyodide (MPL-2.0) is served unmodified. Judge0 (GPL-3.0)
runs as a separate service and is never vendored (ADR-003). The analysis
wheels are MIT, BSD-2-Clause and MPL-2.0.
