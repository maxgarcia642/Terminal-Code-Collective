# REPO-INDEX.md · v3

**Open-source reference for rebuilding `maxgarcia642/Terminal-Code-Collective` and `maxgarcia642/Original-School-Coding`. It covers the Classic lane as built, plus the Cursor-class Assist lane and wider language and platform support.**
Companion to *Before the Assistant*, `PROJECT-PLAN.md` and `CURSOR-SUPERPROMPT.txt` v3 · Maximiliano Garcia · 8 December 2026 · supersedes v2 (17 November 2026)

---

## Executive summary

- **577 repositories, every one linked and checked against GitHub on 8 December 2026.**
  - 273 are new in v3: sections 16–25, in Part 2.
  - Stars, licence, archived flag and last push come from the GitHub API, not estimates.
  - 6 paths could not be found. They are listed at the end and are not counted.
- **v2 could not get TCC close to Cursor.** It had nothing for models, agents, MCP, language servers, code search or applying edits, because the product banned AI. v3 splits the product into two lanes:
  - The **Assist lane** is opt-in. It gets 137 repos that use or serve models.
  - The **Classic lane** stays AI-free.
  - Another 136 new repos are deterministic, so they serve both lanes. Examples: language servers, tree-sitter, diff libraries, runtimes and emulators.
- **Build on libraries and protocols, not on a fork of an assistant.** Several well-known open assistants stopped in 2026; see the *What changed* list and the Status column in §16.
  - The base: the Vercel AI SDK, MCP, CodeMirror's LSP client and merge view, tree-sitter, Ollama, llama.cpp, WebLLM, isomorphic-git and jsdiff.
  - OpenCode, Cline, Codex CLI and Goose are designs to study, not code to vendor.
- **Local and cloud models can stand in for each other by design.** Ollama, llama-server, LM Studio and vLLM all expose OpenAI-compatible endpoints, so one adapter covers every local server. The AI SDK covers the cloud providers. WebLLM and Transformers.js run small models in the tab.
- **Security comes first.** On 21 October 2026, LiteLLM 1.107.0 was published to PyPI with Python startup files that stole credentials (Microsoft Security blog, 23 October 2026). The rules that follow:
  - Pin every dependency by hash.
  - Wait 7 days before adopting a new release.
  - Never let a repository's hooks or MCP config run without consent.
- **Licence lanes still decide what ships.** The new repos break down as follows:
  - 240 🟢 permissive;
  - 17 🟡 copyleft, run as a separate process only;
  - 10 🔴 study only;
  - 6 that GitHub could not classify, so their LICENSE files need reading by hand (◇).

## Methodology and limitations

- **Verification.** Each repository was looked up through the GitHub search API (`gh api search/repositories` with `repo:` qualifiers) on 8 December 2026.
  - The lookup returns stars, the licence GitHub detects, the archived flag, the last push and the main language.
  - Per-repository REST and GraphQL calls were not available in this environment. Search returns the same fields.
  - `scripts/verify-index.py`, in the Terminal-Code-Collective repository, re-runs the check; run it each quarter.
- **Discovery.** A December 2026 research pass covered GitHub, vendor docs and changelogs, security advisories, and 2026 coverage of AI coding tools. The v2 sources were kept.
- **Markers.**
  - ✔ means the value came from the GitHub API on 8 December 2026.
  - ◇ means a person needs to check it, because GitHub could not classify the licence or did not return the repository.
- **Status.**
  - Active: pushed in the last 90 days.
  - Slow: pushed in the last year.
  - Dormant: no push for more than a year.
  - Archived: GitHub's read-only flag.

  A push is any commit to any branch, so "Active" is generous.
- **Lane.**
  - Assist: uses or serves a model, and loads only after the user opts in.
  - Both: deterministic, so the Classic lane can use it too.
- **v2 rows.** 314 of 320 single-repo table rows now carry live data. 10 licences were corrected; they are listed under *What changed*. Star counts are point-in-time.

## Legend

| Flag | Meaning |
|---|---|
| 🟢 | Permissive (MIT, BSD, Apache-2.0, ISC, BSL-1.0): safe to vendor into the MIT repos |
| 🟡 | Copyleft (GPL, LGPL, MPL, EPL, EUPL): invoke across a process or network boundary only |
| 🔴 | AGPL, source-available, commercial EULA or no licence: study only, never shipped |
| ⚠ | (v2 rows) ML model at the core: allowed in the Assist lane only, never in the Classic build |
| ✅ | In use in the v3 build (Terminal-Code-Collective 3.0.0 / Original-School-Coding 2.1.0) |

Columns:
- **Stage** (v2 rows): S1 execution · S2 interactive · S3 non-AI feedback · S4 legacy collectives · S5 migration · S6 docs and licence ledger.
- **M** (v3 rows): the milestone that needs the repo. M0 rails · M1 ship v3 · M2 model layer · M3 language intelligence · M4 edit and review · M5 agent · M6 Tab · M7 breadth · M8 context and quality · M9 delivery and truth.

PROJECT-PLAN §5 defines each milestone.

---

# Part 1 · The Classic lane (v2 sections, re-verified)

## Used in the v3 build

| Repo | Role in the build | Licence |
|---|---|---|
| ✅ [pyodide/pyodide](https://github.com/pyodide/pyodide) | Tier 1 Python 3.14, self-hosted from `public/pyodide/` | MPL-2.0 🟡 (unmodified) ✔ |
| ✅ [xtermjs/xterm.js](https://github.com/xtermjs/xterm.js) | The terminal in the hexagon panel, with `@xterm/addon-fit` | MIT 🟢 ✔ |
| ✅ [astral-sh/ruff](https://github.com/astral-sh/ruff) | ANALYZE lint rules, as `@astral-sh/ruff-wasm-web` | MIT 🟢 ✔ |
| ✅ [terryyin/lizard](https://github.com/terryyin/lizard) | ANALYZE complexity, under Pyodide | MIT 🟢 |
| ✅ [pygments/pygments](https://github.com/pygments/pygments) | Lizard dependency, hash-pinned wheel | BSD-2 🟢 ✔ |
| ✅ [cpburnz/python-pathspec](https://github.com/cpburnz/python-pathspec) | Lizard dependency, hash-pinned wheel | MPL-2.0 🟡 (unmodified) ✔ — the pinned 1.1.1 wheel declares MPL-2.0; GitHub now detects MIT for the repository |
| ✅ [connor4312/cockatiel](https://github.com/connor4312/cockatiel) | Circuit breaker and timeout per engine | MIT 🟢 ✔ |
| ✅ [honojs/hono](https://github.com/honojs/hono) | Edge function HTTP app and CORS | MIT 🟢 ✔ |
| ✅ [colinhacks/zod](https://github.com/colinhacks/zod) | Request schema and payload limits | MIT 🟢 ✔ |
| ✅ [engineer-man/piston](https://github.com/engineer-man/piston) | Tier 2 primary engine (`backend/`) | MIT 🟢 ✔ |
| ✅ [judge0/judge0](https://github.com/judge0/judge0) | Tier 2 fallback engine, separate service | GPL-3.0 🟡 ✔ |
| ✅ [caddyserver/caddy](https://github.com/caddyserver/caddy) | TLS and the engine-key gate | Apache-2.0 🟢 ✔ |
| ✅ [louislam/uptime-kuma](https://github.com/louislam/uptime-kuma) | Engine health monitoring | MIT 🟢 ✔ |
| ✅ [ziglang/zig](https://github.com/ziglang/zig) | Compiles the C++ collective to `wasm32-wasi` (installed as the `ziglang` PyPI package); development moved to Codeberg in 2025 ◇ | MIT 🟢 ✔ |
| ✅ [codemirror/dev](https://github.com/codemirror/dev) **(archived)** | Editors (kept from v1). Development moved to [code.haverbeke.berlin](https://code.haverbeke.berlin/codemirror/dev) in April 2026; the GitHub copy is archived and the npm packages are unaffected. | MIT 🟢 |
| ✅ [vitejs/vite](https://github.com/vitejs/vite) · [vitest-dev/vitest](https://github.com/vitest-dev/vitest) | Build and unit tests | MIT 🟢 |
| ✅ [microsoft/playwright](https://github.com/microsoft/playwright) | End-to-end tests in Chromium | Apache-2.0 🟢 ✔ |
| ✅ [bats-core/bats-core](https://github.com/bats-core/bats-core) | The 13-check regression matrix as bats tests | MIT 🟢 ✔ |
| ✅ [supabase/supabase](https://github.com/supabase/supabase) | Edge function host | Apache-2.0 🟢 ✔ |

Considered and replaced by something smaller: alexmojaki's sync-message, comsync and pyodide-worker-runner (a 150-line channel does the same job, ADR-006); Emscripten with mame/xterm-pty (WASI needs no glue, ADR-007); strtok/xterm-readline (a 60-line line editor in `src/terminal.js`).

---

## 1. Self-hostable execution engines

| Repo | What it is | ★ | Lang | Licence | Status | Stage | Why it matters here |
|---|---|---|---|---|---|---|---|
| [engineer-man/piston](https://github.com/engineer-man/piston) | General-purpose engine with per-language packages | 2.8k ✔ | JS/Shell | MIT 🟢 ✔ | Active · last push 2026-07 ✔ | S1 | Primary engine; `/runtimes` drives discovery. Public API whitelist-only since 15 Feb 2026 |
| [judge0/judge0](https://github.com/judge0/judge0) | Rails + isolate sandbox, 60+ languages | 4.5k ✔ | Ruby | GPL-3.0 🟡 ✔ | Slow (v1.13.1, Apr 2024) · last push 2026-12 ✔ | S1 | Fallback over HTTP only; ≥1.13.1 for CVE-2024-28185/-28189/-29021. Batch only |
| [judge0/ide](https://github.com/judge0/ide) | Reference web IDE for the Judge0 API | 1.1k ✔ | JS | MIT ✔ 🟢 | Slow · last push 2026-01 ✔ | S1 | Request/response reference |
| [criyle/go-judge](https://github.com/criyle/go-judge) | Namespaces/cgroups/seccomp sandbox; REST, gRPC, WebSocket | 646 ✔ | Go | MIT 🟢 ✔ | Active (v1.13.3) · last push 2026-11 ✔ | S1 S2 | Best permissive engine with streamed I/O; the replacement if Piston stalls |
| [criyle/go-judge-demo](https://github.com/criyle/go-judge-demo) | Demo judge with WebSocket updates | 28 ✔ | Go/Vue | MIT 🟢 ✔ (v2 said: ) | Slow · last push 2026-10 ✔ | S2 | Tier 3 reference architecture |
| [criyle/go-sandbox](https://github.com/criyle/go-sandbox) | The sandbox library under go-judge | 278 ✔ | Go | MIT ✔ 🟢 | Active · last push 2026-11 ✔ | S1 | Building block for a custom runner |
| [glotcode/glot](https://github.com/glotcode/glot) | glot.io playground index | 1.7k ✔ | — | MIT ◇ 🟢 | Dormant (last push 2024-08) ✔ | S1 S6 | Public API will not survive v2 — history only |
| [glotcode/docker-run](https://github.com/glotcode/docker-run) | One container per run over the Docker socket | 120 ✔ | Rust | MIT ✔ 🟢 | Slow · last push 2026-08 ✔ | S1 | Minimal, readable engine design |
| [nalgeon/codapi](https://github.com/nalgeon/codapi) | Thin sandbox server over Docker/Podman | 2.1k ✔ | Go | Apache-2.0 🟢 ✔ | Active (v0.14.2) · last push 2026-08 ✔ | S1 S6 | Light third engine, or docs "try it" widgets |
| [nalgeon/codapi-js](https://github.com/nalgeon/codapi-js) | Runnable code blocks widget | 620 ✔ | JS | MIT 🟢 ✔ | Active · last push 2026-08 ✔ | S6 | Runnable examples in docs |
| [nalgeon/sandboxes](https://github.com/nalgeon/sandboxes) | Codapi sandbox definitions | 130 ✔ | Dockerfile | Apache-2.0 🟢 ✔ | Active · last push 2026-10 ✔ | S1 | Recipes for niche runtimes |
| [QingdaoU/Judger](https://github.com/QingdaoU/Judger) | Seccomp judging sandbox | 495 ✔ | C | ◇ | Dormant (last push 2024-01) ✔ | S1 | Small reference with limits |
| [QingdaoU/JudgeServer](https://github.com/QingdaoU/JudgeServer) | HTTP wrapper around Judger | 210 ✔ | Python | ◇ | Dormant (last push 2024-04) ✔ | S1 | Judge-server API design |
| [DMOJ/judge-server](https://github.com/DMOJ/judge-server) | DMOJ judge, 60+ languages | 982 ✔ | Python/C++ | AGPL-3.0 ✔ 🔴 | Active · last push 2026-11 ✔ | S1 | Study only: executor flag catalogue |
| [trampgeek/jobe](https://github.com/trampgeek/jobe) | Engine behind Moodle CodeRunner | 141 ✔ | PHP | MIT 🟢 ✔ (v2 said: GPL-3.0) | Active (v2.2.2) · last push 2026-11 ✔ | S1 | Classroom-proven limit settings |
| [TryItOnline/tryitonline](https://github.com/TryItOnline/tryitonline) | TIO backend, 600+ languages | 563 ✔ | Shell | MIT 🟢 ✔ | Dormant (last push 2021-04) ✔ | S1 S6 | Canonical esolang build recipes |
| [attempt-this-online/attempt-this-online](https://github.com/attempt-this-online/attempt-this-online) | TIO successor, includes Vyxal | 75 ✔ | TS | AGPL-3.0 🔴 ✔ | Active · last push 2026-12 ✔ | S1 | Study only |
| [attempt-this-online/languages](https://github.com/attempt-this-online/languages) | ATO language images | 6 ✔ | Dockerfile | Artistic-2.0 🟢 ✔ (v2 said: per file) | Active · last push 2026-04 ✔ | S1 | Esolang recipes after a licence check |
| [dthree/node-piston](https://github.com/dthree/node-piston) | Node client for Piston | 32 ✔ | JS | MIT 🟢 ✔ (v2 said: ) | Dormant (last push 2023-05) ✔ | S1 | Reference client |
| [domjudge/domjudge](https://github.com/domjudge/domjudge) | ICPC contest judge | 929 ✔ | PHP | GPL-2.0 ✔ 🟡 | Active · last push 2026-11 ✔ | S1 | Judgehost isolation and verdicts |

Interactive or streamed I/O: go-judge ✔, Piston `/connect` ◇ (verify on your build), ttyd, gotty, websocketd. Batch only: Judge0, codapi, Jobe, docker-run, JudgeServer.

## 2. Sandboxing and isolation

| Repo | What it is | ★ | Lang | Licence | Status | Stage | Why |
|---|---|---|---|---|---|---|---|
| [ioi/isolate](https://github.com/ioi/isolate) | IOI sandbox used inside Judge0 | 1.5k ✔ | C | GPL-2.0 ◇ 🟡 | Active · last push 2026-10 ✔ | S1 | CPU, wall, memory, pid and output caps; invoke as a binary |
| [google/nsjail](https://github.com/google/nsjail) | Namespaces + seccomp-bpf + cgroups | 4.2k ✔ | C++ | Apache-2.0 ✔ 🟢 | Active · last push 2026-12 ✔ | S1 | No-egress jails for a custom runner |
| [gvisor/gvisor](https://github.com/gvisor/gvisor) | User-space kernel (`runsc`) | 20.3k ✔ | Go | Apache-2.0 ✔ 🟢 | Active · last push 2026-12 ✔ | S1 | Defence in depth under Piston/Judge0 |
| [containers/bubblewrap](https://github.com/containers/bubblewrap) | Unprivileged sandboxing | 9.8k ✔ | C | LGPL-2.0+ ◇ 🟡 | Active · last push 2026-11 ✔ | S1 S3 | Jail for backend linters |
| [google/minijail](https://github.com/google/minijail) | ChromeOS containment | 402 ✔ | C | BSD-3 ✔ 🟢 | Active · last push 2026-12 ✔ | S1 | Alternative jail |
| [firecracker-microvm/firecracker](https://github.com/firecracker-microvm/firecracker) | MicroVM monitor | 38.4k ✔ | Rust | Apache-2.0 ✔ 🟢 | Active · last push 2026-12 ✔ | S1 | Stronger isolation on KVM hosts |
| [kata-containers/kata-containers](https://github.com/kata-containers/kata-containers) | VM-backed containers | 9.3k ✔ | Rust/Go | Apache-2.0 ✔ 🟢 | Active · last push 2026-12 ✔ | S1 | VM-grade OCI isolation |
| [opencontainers/runc](https://github.com/opencontainers/runc) | Reference OCI runtime | 13.6k ✔ | Go | Apache-2.0 ✔ 🟢 | Active · last push 2026-12 ✔ | S1 | Baseline to understand before swapping |
| [containers/crun](https://github.com/containers/crun) | Fast, small OCI runtime | 4.3k ✔ | C | GPL-2.0 (lib LGPL) ✔ 🟡 | Active · last push 2026-12 ✔ | S1 | Lower per-run overhead |
| [podman-container-tools/podman](https://github.com/podman-container-tools/podman) | Rootless container engine | 33.5k ✔ | Go | Apache-2.0 ✔ 🟢 | Active · last push 2026-12 ✔ | S1 | Smaller blast radius |
| [netblue30/firejail](https://github.com/netblue30/firejail) | SUID namespace sandbox | 7.8k ✔ | C | GPL-2.0 ✔ 🟡 | Active · last push 2026-12 ✔ | S1 | Mostly a reference |
| [seccomp/libseccomp](https://github.com/seccomp/libseccomp) | Seccomp filter library | 942 ✔ | C | LGPL-2.1 ✔ 🟡 | Active · last push 2026-11 ✔ | S1 | Custom syscall allowlists |
| `e2b-dev/infra` **(not found on GitHub, 8 Dec 2026)** | Firecracker sandbox infrastructure | n/a ◇ | Go | Apache-2.0 ◇ 🟢 | n/a ◇ | S1 | AI-agent oriented, heavy; study only |
| [vercel/sandbox](https://github.com/vercel/sandbox) | SDK for Vercel Sandbox | 244 ✔ | TS | Apache-2.0 client; runtime 🔴 ✔ | Active · last push 2026-12 ✔ | S1 | Closed, paid, not self-hostable |
| [superradcompany/microsandbox](https://github.com/superradcompany/microsandbox) | Self-hosted microVM sandboxes | 9.4k ✔ | Rust | Apache-2.0 ✔ 🟢 | Active ◇ · last push 2026-12 ✔ | S1 | Verify owner and maturity |
| [moby/moby](https://github.com/moby/moby) | Docker Engine | 72.4k ✔ | Go | Apache-2.0 ✔ 🟢 | Active · last push 2026-12 ✔ | S1 | Host for the engines |

## 3. Browser and WebAssembly execution (tier 1)

| Repo | What it is | ★ | Lang | Licence | Status | Stage | Why |
|---|---|---|---|---|---|---|---|
| ✅ [pyodide/pyodide](https://github.com/pyodide/pyodide) | CPython compiled to WASM | 15.0k ✔ | Python/C/JS | MPL-2.0 ✔ 🟡 | Active · last push 2026-12 ✔ | S2 S4 | Tier 1 Python (used unmodified) |
| [pyscript/pyscript](https://github.com/pyscript/pyscript) | HTML-first Python | 18.7k ✔ | TS/Python | Apache-2.0 ✔ 🟢 | Active · last push 2026-11 ✔ | S2 | Worker + `input()` design reference |
| [jupyterlite/jupyterlite](https://github.com/jupyterlite/jupyterlite) | Jupyter in the browser | 4.9k ✔ | TS | BSD-3 ✔ 🟢 | Active · last push 2026-12 ✔ | S2 | Static-hosted kernels |
| [jupyterlite/pyodide-kernel](https://github.com/jupyterlite/pyodide-kernel) | Pyodide kernel with stdin | 90 ✔ | TS | BSD-3 ✔ 🟢 | Active · last push 2026-12 ✔ | S2 | Worked `input()` example |
| [skulpt/skulpt](https://github.com/skulpt/skulpt) | Python in JS with a canvas turtle | 3.4k ✔ | JS | MIT ◇ 🟢 | Slow · last push 2026-12 ✔ | S4 | Alternative turtle path |
| [brython-dev/brython](https://github.com/brython-dev/brython) | Python 3 in the browser, SVG turtle | 6.6k ✔ | Python/JS | BSD-3 ✔ 🟢 | Active · last push 2026-12 ✔ | S4 | Alternative turtle renderer |
| [StriveMath/p5-python-web](https://github.com/StriveMath/p5-python-web) | p5-style Python drawing | 13 ✔ | JS | Apache-2.0 🟢 ✔ | Dormant (last push 2024-10) ✔ | S4 | Canvas-backed Python graphics |
| [alexmojaki/futurecoder](https://github.com/alexmojaki/futurecoder) | Pyodide course with blocking input | 1.6k ✔ | Python/JS | MIT ✔ 🟢 | Active · last push 2026-05 ✔ | S2 S3 | Closest reference to tier 1 + S3 |
| [alexmojaki/sync-message](https://github.com/alexmojaki/sync-message) | Synchronous worker messages | 15 ✔ | TS | MIT ✔ 🟢 | Dormant (last push 2023-09) ✔ | S2 | Adds a service-worker fallback |
| [alexmojaki/comsync](https://github.com/alexmojaki/comsync) | sync-message + Comlink, interruptible | 11 ✔ | TS | MIT ✔ 🟢 | Dormant (last push 2023-10) ✔ | S2 | Interrupt patterns |
| [alexmojaki/pyodide-worker-runner](https://github.com/alexmojaki/pyodide-worker-runner) | Pyodide worker with patched stdin/sleep | 31 ✔ | TS | MIT ✔ 🟢 | Dormant (last push 2025-07) ✔ | S2 S4 | Drop-in alternative to `src/live/` |
| [alexmojaki/python_runner](https://github.com/alexmojaki/python_runner) | Python-side runner | 8 ✔ | Python | MIT ✔ 🟢 | Dormant (last push 2022-06) ✔ | S2 | Pairs with the above |
| [GoogleChromeLabs/comlink](https://github.com/GoogleChromeLabs/comlink) | Worker RPC | 12.8k ✔ | TS | Apache-2.0 ✔ 🟢 | Slow · last push 2026-11 ✔ | S2 | Worker messaging |
| [gzuidhof/coi-serviceworker](https://github.com/gzuidhof/coi-serviceworker) | COOP/COEP via service worker | 591 ✔ | JS | MIT 🟢 ✔ | Dormant (last push 2023-12) ✔ | S2 S5 | Fallback for hosts without header control |
| `Marukome0743/coi-serviceworker` **(not found on GitHub, 8 Dec 2026)** | Maintained reimplementation | n/a ◇ | TS | ◇ | n/a ◇ | S2 | Newer alternative |
| [emscripten-core/emscripten](https://github.com/emscripten-core/emscripten) | LLVM → WASM toolchain | 27.8k ✔ | C++/Python/JS | MIT/UIUC ◇ 🟢 | Active · last push 2026-12 ✔ | S2 S4 | Alternative to the zig/WASI path |
| [mame/xterm-pty](https://github.com/mame/xterm-pty) | PTY line discipline for xterm.js | 127 ✔ | TS | MIT 🟢 ✔ | Slow · last push 2026-11 ✔ | S2 S4 | Interactive Emscripten programs |
| [compiler-research/xeus-cpp](https://github.com/compiler-research/xeus-cpp) | Clang-Repl C++ kernel, WASM build | 138 ✔ | C++ | BSD-3 ✔ 🟢 | Active · last push 2026-11 ✔ | S2 | In-browser C++ for uploaded code |
| [emscripten-forge/recipes](https://github.com/emscripten-forge/recipes) | WASM package recipes | 86 ✔ | Python/Shell | BSD-3 ✔ 🟢 | Active · last push 2026-12 ✔ | S2 | Prebuilt toolchains |
| [binji/wasm-clang](https://github.com/binji/wasm-clang) | Clang + lld in the browser | 345 ✔ | C++/JS | Apache-2.0 ✔ 🟢 | Dormant (last push 2023-12) ✔ | S2 | Compile uploads client-side (heavy) |
| [jprendes/emception](https://github.com/jprendes/emception) | Emscripten inside the browser | 360 ✔ | C++/JS | ◇ | Dormant (last push 2024-07) ✔ | S2 | Another client-side compile |
| [felixhao28/JSCPP](https://github.com/felixhao28/JSCPP) | C++ subset interpreter in JS | 885 ✔ | JS | MIT ✔ 🟢 | Dormant (last push 2021-05) ✔ | S2 | Lightweight fallback |
| [konsoletyper/teavm](https://github.com/konsoletyper/teavm) | JVM bytecode → JS/WASM | 3.2k ✔ | Java | Apache-2.0 ✔ 🟢 | Active · last push 2026-12 ✔ | S2 S4 | **Next step for live Java** |
| [google/j2cl](https://github.com/google/j2cl) | Java → Closure JS/WASM | 1.4k ✔ | Java | Apache-2.0 ✔ 🟢 | Active · last push 2026-12 ✔ | S4 | Heavier AOT path |
| [plasma-umass/doppio](https://github.com/plasma-umass/doppio) | JVM in TypeScript | 2.2k ✔ | TS | MIT 🟢 ✔ | Dormant (last push 2022-12) ✔ | S2 | Historical reference |
| [leaningtech/cheerp-meta](https://github.com/leaningtech/cheerp-meta) | Cheerp C++ → WASM/JS meta repo | 1.2k ✔ | C++ | Apache-2.0 w/ LLVM exc. ✔ | Slow · last push 2026-12 ✔ | S2 | Usable; not CheerpJ |
| [leaningtech/webvm](https://github.com/leaningtech/webvm) | x86 Linux VM on CheerpX | 17.5k ✔ | JS/Svelte | Repo Apache-2.0; engine 🔴 ✔ | Active · last push 2026-12 ✔ | S2 | Hazardous for hosted use |
| [copy/v86](https://github.com/copy/v86) | x86 emulator booting Linux | 23.8k ✔ | JS/Rust | BSD-2 ✔ 🟢 | Active · last push 2026-11 ✔ | S2 | Fully client-side Linux (slow boot) |
| [container2wasm/container2wasm](https://github.com/container2wasm/container2wasm) | Containers → WASM | 2.8k ✔ | Go | Apache-2.0 🟢 ✔ | Active · last push 2026-12 ✔ | S2 | Niche languages client-side (bundles Bochs, LGPL) |
| [ruby/ruby.wasm](https://github.com/ruby/ruby.wasm) | CRuby on WASI | 880 ✔ | Ruby/C | MIT ✔ 🟢 | Active · last push 2026-12 ✔ | S2 | Tier 1 Ruby |
| [WordPress/wordpress-playground](https://github.com/WordPress/wordpress-playground) | PHP → WASM | 2.0k ✔ | TS | GPL-2.0 ✔ 🟡 | Active · last push 2026-12 ✔ | S2 | Tier 1 PHP, unmodified |
| [r-wasm/webr](https://github.com/r-wasm/webr) | R → WASM | 1.1k ✔ | TS | ◇ (R is GPL) 🟡 | Active · last push 2026-11 ✔ | S2 | Tier 1 R |
| [fengari-lua/fengari](https://github.com/fengari-lua/fengari) | Lua VM in JS | 2.0k ✔ | JS | MIT ✔ 🟢 | Slow · last push 2026-01 ✔ | S2 | Tier 1 Lua |
| [tinygo-org/tinygo](https://github.com/tinygo-org/tinygo) | Go → WASM | 18.2k ✔ | Go | BSD-3 ◇ 🟢 | Active · last push 2026-12 ✔ | S2 | Precompiled Go demos |
| [taybenlor/runno](https://github.com/taybenlor/runno) | WASI binaries in the browser with stdin | 774 ✔ | TS | MIT ✔ 🟢 | Active · last push 2026-10 ✔ | S2 | Ready-made WASI runner |
| [bjorn3/browser_wasi_shim](https://github.com/bjorn3/browser_wasi_shim) | WASI for browsers | 435 ✔ | TS | MIT/Apache-2.0 ✔ 🟢 | Active · last push 2026-02 ✔ | S2 S3 | Fuller WASI than `src/live/wasi.js` |
| [wasmerio/wasmer](https://github.com/wasmerio/wasmer) | WASM runtime | 21.3k ✔ | Rust | MIT ✔ 🟢 | Active · last push 2026-12 ✔ | S1 | Server-side WASI |
| `wasmerio/wasmer-js` **(not found on GitHub, 8 Dec 2026)** | Wasmer SDK for JS | n/a ◇ | TS/Rust | MIT ◇ 🟢 | n/a ◇ | S2 | WAPM packages in the browser |
| [bytecodealliance/wasmtime](https://github.com/bytecodealliance/wasmtime) | WASM runtime with fuel limits | 19.0k ✔ | Rust | Apache-2.0 w/ LLVM exc. ✔ 🟢 | Active · last push 2026-12 ✔ | S1 S3 | Deterministic CPU caps for WASI linters |
| [bytecodealliance/jco](https://github.com/bytecodealliance/jco) | JS toolchain for WASM components | 1.0k ✔ | Rust/JS | Apache-2.0 ✔ 🟢 | Active · last push 2026-12 ✔ | S3 | Component-model tools in JS |
| [codesandbox/sandpack](https://github.com/codesandbox/sandpack) | Live playground components | 6.3k ✔ | TS | Apache-2.0 ✔ 🟢 | Dormant (last push 2025-04) ✔ | S2 | UI reference |
| [stackblitz/webcontainer-core](https://github.com/stackblitz/webcontainer-core) | WebContainers issue tracker | 4.7k ✔ | — | Repo MIT; runtime 🔴 ✔ | Dormant (last push 2025-04) ✔ | — | Commercial use needs a licence. Avoid |
| [petersalomonsen/wasm-git](https://github.com/petersalomonsen/wasm-git) | libgit2 → WASM | 859 ✔ | JS/C | GPL-2.0 w/ linking exc. ◇ 🟡 | Active · last push 2026-10 ✔ | S5 | isomorphic-git is more permissive |

## 4. Interactive terminal and PTY (tier 3)

| Repo | What it is | ★ | Lang | Licence | Status | Stage | Why |
|---|---|---|---|---|---|---|---|
| [microsoft/node-pty](https://github.com/microsoft/node-pty) | `forkpty` for Node | 2.1k ✔ | C++/TS | MIT ◇ 🟢 | Active · last push 2026-12 ✔ | S2 | Tier 3 PTY, inside a jail |
| [replit/ruspty](https://github.com/replit/ruspty) | Rust PTY for Node | 46 ✔ | Rust/TS | ◇ | Active ◇ · last push 2026-12 ✔ | S2 | Alternative to node-pty |
| ✅ [xtermjs/xterm.js](https://github.com/xtermjs/xterm.js) | Browser terminal; addons in the monorepo | 21.4k ✔ | TS | MIT 🟢 ✔ | Active · last push 2026-12 ✔ | S2 | All tiers' front end |
| [wavesoft/local-echo](https://github.com/wavesoft/local-echo) | Local line editing for xterm | 166 ✔ | JS | Apache-2.0 🟢 ✔ (v2 said: ) | Dormant (last push 2023-06) ✔ | S2 | Readline-style editing |
| [strtok/xterm-readline](https://github.com/strtok/xterm-readline) | Readline addon | 31 ✔ | TS | MIT 🟢 ✔ | Active (v1.3.1) · last push 2026-11 ✔ | S2 | History and cursor keys, if wanted |
| [tsl0922/ttyd](https://github.com/tsl0922/ttyd) | Terminal over the web | 12.7k ✔ | C | MIT 🟢 ✔ | Active · last push 2026-11 ✔ | S2 | Simplest tier 3 server |
| [sorenisanerd/gotty](https://github.com/sorenisanerd/gotty) | Maintained GoTTY fork | 2.6k ✔ | Go | MIT 🟢 ✔ | Active (v1.11.0) · last push 2026-12 ✔ | S2 | Go alternative to ttyd |
| [yudai/gotty](https://github.com/yudai/gotty) | Original GoTTY | 19.6k ✔ | Go | MIT ✔ 🟢 | Dormant (last push 2024-08) ✔ | — | Use the fork |
| [butlerx/wetty](https://github.com/butlerx/wetty) | Node web terminal | 5.5k ✔ | TS | MIT ✔ 🟢 | Slow ◇ · last push 2026-12 ✔ | S2 | Node reference |
| [joewalnes/websocketd](https://github.com/joewalnes/websocketd) | Any stdin/stdout program → WebSocket | 17.5k ✔ | Go | BSD-2 ✔ 🟢 | Slow · last push 2026-11 ✔ | S2 S4 | Smallest interactive bridge |
| [ekzhang/sshx](https://github.com/ekzhang/sshx) | Collaborative web terminal | 7.7k ✔ | Rust/Svelte | MIT ✔ 🟢 | Active · last push 2026-09 ✔ | S2 | Multiplexed sessions |
| [jupyter/terminado](https://github.com/jupyter/terminado) | Tornado terminals over WebSocket | 372 ✔ | Python | BSD-2 ✔ 🟢 | Active · last push 2026-11 ✔ | S2 | Python PTY bridge |
| [chromium/hterm](https://github.com/chromium/hterm) | Chromium JS terminal | 348 ✔ | JS | BSD-3-Clause 🟢 ✔ (v2 said: ) | **Archived** (last push 2022-06) ✔ | — | Historical only |
| [linuswillner/react-console-emulator](https://github.com/linuswillner/react-console-emulator) | React fake-shell component | 316 ✔ | JS | MIT 🟢 ✔ | Dormant (last push 2023-05) ✔ | S2 | Optional UI |
| [coder/code-server](https://github.com/coder/code-server) | VS Code in the browser | 80.0k ✔ | TS | MIT ✔ 🟢 | Active · last push 2026-12 ✔ | S2 | Over-scoped auth reference |
| [gitpod-io/openvscode-server](https://github.com/gitpod-io/openvscode-server) | Upstream VS Code server | 6.2k ✔ | TS | MIT ✔ 🟢 | Active · last push 2026-09 ✔ | S2 | Reference |
| [eclipse-theia/theia](https://github.com/eclipse-theia/theia) | IDE framework | 21.8k ✔ | TS | EPL-2.0 ✔ 🟡 | Active · last push 2026-12 ✔ | S2 | Reference |
| [websockets/ws](https://github.com/websockets/ws) | Node WebSocket library | 22.8k ✔ | JS | MIT ✔ 🟢 | Active · last push 2026-12 ✔ | S2 | Tier 3 transport |
| [socketio/socket.io](https://github.com/socketio/socket.io) | Realtime with reconnection | 63.3k ✔ | TS | MIT ✔ 🟢 | Active · last push 2026-12 ✔ | S2 | If reconnection matters |
| [fastify/fastify](https://github.com/fastify/fastify) | Node web framework | 37.5k ✔ | JS | MIT ✔ 🟢 | Active · last push 2026-12 ✔ | S2 | PTY gateway host |
| [sindresorhus/execa](https://github.com/sindresorhus/execa) | Process execution with limits | 7.8k ✔ | JS | MIT ✔ 🟢 | Active · last push 2026-11 ✔ | S3 | Backend linters with caps |

## 5. Terminal look

| Repo | What it is | ★ | Licence | Stage | Why |
|---|---|---|---|---|---|
| [Rezmason/matrix](https://github.com/Rezmason/matrix) | WebGL digital rain | 3.9k ✔ | MIT 🟢 ✔ | S5 | Higher-fidelity rain if wanted |
| [jcubic/jquery.terminal](https://github.com/jcubic/jquery.terminal) | Web terminal library | 3.2k ✔ | MIT ✔ 🟢 | S2 | Alternative UI |
| [ines/termynal](https://github.com/ines/termynal) | Animated terminal for docs | 1.8k ✔ | MIT ✔ 🟢 | S6 | Typewriter demos |
| [Swordfish90/cool-retro-term](https://github.com/Swordfish90/cool-retro-term) | CRT terminal emulator | 26.6k ✔ | GPL-3.0 ◇ 🟡 | — | Study the look only |
| [vercel/hyper](https://github.com/vercel/hyper) **(archived)** | Electron terminal | 44.7k ✔ | MIT ✔ 🟢 | — | Theme ideas |
| [Eugeny/tabby](https://github.com/Eugeny/tabby) | Modern terminal | 75.8k ✔ | MIT ✔ 🟢 | — | UI reference |
| [libretro/glsl-shaders](https://github.com/libretro/glsl-shaders) | CRT shaders | 1.3k ✔ | per shader (often GPL) ◇ 🟡 | S5 | Check each file |
| [asciinema/asciinema-player](https://github.com/asciinema/asciinema-player) | Terminal recording player | 2.9k ✔ | Apache-2.0 ✔ 🟢 | S6 | README demos |
| [charmbracelet/vhs](https://github.com/charmbracelet/vhs) | Scripted terminal GIFs | 21.6k ✔ | MIT ✔ 🟢 | S6 | Reproducible demo GIFs |
| [k4m4/terminals-are-sexy](https://github.com/k4m4/terminals-are-sexy) | Awesome list | 13.2k ✔ | CC0 ✔ | — | Discovery |

## 6. Editors, highlighting and language detection

| Repo | What it is | ★ | Licence | Stage | Why |
|---|---|---|---|---|---|
| ✅ [codemirror/dev](https://github.com/codemirror/dev) **(archived)** | CodeMirror 6. Development moved to [code.haverbeke.berlin](https://code.haverbeke.berlin/codemirror/dev) in April 2026; the GitHub copy is archived and the npm packages are unaffected. | 7.8k ✔ | MIT ◇ 🟢 | S3 | Current editor; `@codemirror/lint` for inline findings |
| [codemirror/legacy-modes](https://github.com/codemirror/legacy-modes) **(archived)** | CM5 modes for CM6. Development moved to code.haverbeke.berlin in April 2026; the GitHub copy is archived. | 107 ✔ | MIT ✔ 🟢 | S3 | Highlighting for niche languages |
| [microsoft/monaco-editor](https://github.com/microsoft/monaco-editor) | VS Code editor | 47.1k ✔ | MIT ✔ 🟢 | — | Heavier alternative |
| [ajaxorg/ace](https://github.com/ajaxorg/ace) | Ace editor | 27.1k ✔ | BSD-3 ◇ 🟢 | — | Alternative |
| [github-linguist/linguist](https://github.com/github-linguist/linguist) | GitHub's detection | 13.8k ✔ | MIT ✔ 🟢 | S3 S6 | Mine `languages.yml`/`heuristics.yml`; skip its Bayes classifier |
| [highlightjs/highlight.js](https://github.com/highlightjs/highlight.js) | Highlighter, rule-based auto-detect | 25.0k ✔ | BSD-3 ✔ 🟢 | S3 | Deterministic fallback detection |
| [shikijs/shiki](https://github.com/shikijs/shiki) | TextMate highlighter | 14.0k ✔ | MIT ✔ 🟢 | S6 | Docs highlighting |
| [PrismJS/prism](https://github.com/PrismJS/prism) | Lightweight highlighter | 13.1k ✔ | MIT ✔ 🟢 | S6 | Alternative |
| [tree-sitter/tree-sitter](https://github.com/tree-sitter/tree-sitter) | Incremental parser, `web-tree-sitter` | 27.8k ✔ | MIT ✔ 🟢 | S3 | Parse-based detection and AST metrics |
| `ts1/lang-detector` **(not found on GitHub, 8 Dec 2026)** | Regex detector | n/a ◇ | MIT ◇ 🟢 | S3 | Baseline heuristics |
| [teknologi-umum/flourite](https://github.com/teknologi-umum/flourite) | Typed fork of lang-detector | 46 ✔ | MIT ✔ 🟢 | S3 | Better-typed heuristics |
| [yoeo/guesslang](https://github.com/yoeo/guesslang) | TensorFlow detector | 915 ✔ | MIT ✔ | — | ⚠ **Rejected** |
| [google/magika](https://github.com/google/magika) | Deep-learning file typing | 18.9k ✔ | Apache-2.0 ✔ | — | ⚠ **Rejected** |

## 7. Non-AI analysis and learner-friendly diagnostics

| Repo | What it is | ★ | Licence | Stage | Why |
|---|---|---|---|---|---|
| ✅ [astral-sh/ruff](https://github.com/astral-sh/ruff) | Python linter, WASM build | 52.0k ✔ | MIT ✔ 🟢 | S3 | ANALYZE (rules E4 E7 E9 F B) |
| [python/mypy](https://github.com/python/mypy) | Type checker | 20.8k ✔ | MIT ◇ 🟢 | S3 | Optional type feedback |
| [microsoft/pyright](https://github.com/microsoft/pyright) | Browser-capable type checker | 15.8k ✔ | MIT ◇ 🟢 | S3 | In-browser types |
| [pylint-dev/pylint](https://github.com/pylint-dev/pylint) | Python linter | 5.8k ✔ | GPL-2.0 ✔ 🟡 | S3 | Subprocess only |
| [PyCQA/bandit](https://github.com/PyCQA/bandit) | Security linter | 8.4k ✔ | Apache-2.0 ✔ 🟢 | S3 | Dangerous patterns |
| [friendly-traceback/friendly-traceback](https://github.com/friendly-traceback/friendly-traceback) | Rule-based traceback explanations | 92 ✔ | MIT ✔ 🟢 | S3 | **Next ANALYZE addition** for runtime errors |
| [alexmojaki/stack_data](https://github.com/alexmojaki/stack_data) | Rich frame extraction | 52 ✔ | MIT ✔ 🟢 | S3 | Precise error locations |
| [alexmojaki/executing](https://github.com/alexmojaki/executing) | Current AST node | 406 ✔ | MIT ✔ 🟢 | S3 | Failing sub-expression |
| [alexmojaki/birdseye](https://github.com/alexmojaki/birdseye) | Expression-value debugger | 1.8k ✔ | MIT ✔ 🟢 | S3 | Debug panel idea |
| [alexmojaki/snoop](https://github.com/alexmojaki/snoop) | Line tracing | 1.5k ✔ | MIT ✔ 🟢 | S3 | "Trace my program" |
| [eslint/eslint](https://github.com/eslint/eslint) | JS linter | 27.7k ✔ | MIT ✔ 🟢 | S3 | User JavaScript |
| [UziTech/eslint-linter-browserify](https://github.com/UziTech/eslint-linter-browserify) | ESLint for browsers | 44 ✔ | MIT ✔ 🟢 | S3 | In-browser JS lint |
| [biomejs/biome](https://github.com/biomejs/biome) | Linter/formatter, WASM | 26.4k ✔ | MIT/Apache-2.0 ✔ 🟢 | S3 | Repo lint |
| [llvm/llvm-project](https://github.com/llvm/llvm-project) | clang-tidy, clang-format | 41.7k ✔ | Apache-2.0 w/ LLVM exc. ◇ 🟢 | S3 | C++ diagnostics on tier 2 |
| [wasm-fmt/clang-format](https://github.com/wasm-fmt/clang-format) | clang-format in WASM | 31 ✔ | MIT 🟢 ✔ (v2 said: ) | S3 | Browser formatting |
| [cppcheck-opensource/cppcheck](https://github.com/cppcheck-opensource/cppcheck) | C/C++ analyzer | 6.8k ✔ | GPL-3.0 ✔ 🟡 | S3 | Subprocess; cin and UB checks |
| [andreasfertig/cppinsights](https://github.com/andreasfertig/cppinsights) | What the compiler generates | 4.7k ✔ | MIT ✔ 🟢 | S3 | Teaching view |
| [google/error-prone](https://github.com/google/error-prone) | Java bug checker | 7.3k ✔ | Apache-2.0 ✔ 🟢 | S3 | Java diagnostics |
| [pmd/pmd](https://github.com/pmd/pmd) | Analyzer + CPD | 5.6k ✔ | BSD-style ◇ 🟢 | S3 | Java rules, duplication |
| [spotbugs/spotbugs](https://github.com/spotbugs/spotbugs) | Bytecode bug finder | 4.0k ✔ | LGPL-2.1 ✔ 🟡 | S3 | Subprocess |
| [checkstyle/checkstyle](https://github.com/checkstyle/checkstyle) | Java style | 9.7k ✔ | LGPL-2.1 ✔ 🟡 | S3 | AP-style feedback |
| [meta/infer](https://github.com/meta/infer) | Java/C analyzer | 15.8k ✔ | MIT ✔ 🟢 | S3 | Deep, heavy |
| [semgrep/semgrep](https://github.com/semgrep/semgrep) | Pattern scanner | 18.3k ✔ | LGPL-2.1 engine ✔ 🟡 | S3 | Own rules; registry rules licensed separately |
| [opengrep/opengrep](https://github.com/opengrep/opengrep) | Community Semgrep fork | 3.5k ✔ | LGPL-2.1 ✔ 🟡 | S3 | Vendor-neutral |
| [ast-grep/ast-grep](https://github.com/ast-grep/ast-grep) | Tree-sitter structural lint | 17.1k ✔ | MIT ✔ 🟢 | S3 | Custom teaching rules |
| [koalaman/shellcheck](https://github.com/koalaman/shellcheck) | Shell linter | 40.4k ✔ | GPL-3.0 ✔ 🟡 | S3 S4 | Lints the regression scripts |
| [golangci/golangci-lint](https://github.com/golangci/golangci-lint) | Go lint aggregator | 19.6k ✔ | GPL-3.0 ✔ 🟡 | S3 | Subprocess |
| [rust-lang/rust-clippy](https://github.com/rust-lang/rust-clippy) | Rust lints | 13.7k ✔ | MIT/Apache-2.0 ✔ 🟢 | S3 | Rust feedback |
| [rubocop/rubocop](https://github.com/rubocop/rubocop) | Ruby linter | 12.9k ✔ | MIT ✔ 🟢 | S3 | Ruby feedback |
| ✅ [terryyin/lizard](https://github.com/terryyin/lizard) | Cyclomatic complexity, 20+ languages | 2.6k ✔ | MIT ◇ 🟢 | S3 | ANALYZE complexity |
| [rubik/radon](https://github.com/rubik/radon) | Python complexity, maintainability | 2.0k ✔ | MIT ✔ 🟢 | S3 | Python metrics |
| [boyter/scc](https://github.com/boyter/scc) | Fast line counter | 8.9k ✔ | MIT/Unlicense ✔ 🟢 | S3 S6 | Repo-import summaries |
| [XAMPPRocky/tokei](https://github.com/XAMPPRocky/tokei) | Line counter | 15.3k ✔ | MIT/Apache-2.0 ◇ 🟢 | S6 | Language table for the count audit |
| [AlDanial/cloc](https://github.com/AlDanial/cloc) | Classic line counter | 23.7k ✔ | GPL-2.0 ✔ 🟡 | S6 | Subprocess |
| [kucherenko/jscpd](https://github.com/kucherenko/jscpd) | Copy-paste detector | 6.7k ✔ | MIT ✔ 🟢 | S3 | Duplication feedback |
| [reviewdog/reviewdog](https://github.com/reviewdog/reviewdog) | Lint output as review comments | 9.8k ✔ | MIT ✔ 🟢 | S3 S6 | CI for both repos |
| [super-linter/super-linter](https://github.com/super-linter/super-linter) | Multi-linter container | 10.7k ✔ | MIT ✔ 🟢 | S6 | Repo CI |
| [oxsecurity/megalinter](https://github.com/oxsecurity/megalinter) | Multi-linter | 2.7k ✔ | AGPL-3.0 ✔ 🔴 | — | CI only, never hosted |
| [compiler-explorer/compiler-explorer](https://github.com/compiler-explorer/compiler-explorer) | Godbolt | 19.2k ✔ | BSD-2 ✔ 🟢 | S1 S3 | Running compilers safely at scale |
| `pgbovine/OnlinePythonTutor` **(not found on GitHub, 8 Dec 2026)** | Execution visualiser | n/a ◇ | ◇ (check terms) | S3 | Visualisation idea |
| [thonny/thonny](https://github.com/thonny/thonny) | Beginner Python IDE | 4.0k ✔ | MIT ✔ 🟢 | S3 | Novice error-assistant rules |

## 8. Online judges, autograders and CS-education platforms

| Repo | ★ | Licence | Stage | Why |
|---|---|---|---|---|
| [DMOJ/online-judge](https://github.com/DMOJ/online-judge) | 1.2k ✔ | AGPL-3.0 ✔ 🔴 | — | Study only |
| [QingdaoU/OnlineJudge](https://github.com/QingdaoU/OnlineJudge) | 6.6k ✔ | MIT 🟢 ✔ | S1 | Permissive judge-server split |
| [cms-dev/cms](https://github.com/cms-dev/cms) | 1.0k ✔ | AGPL-3.0 ✔ 🔴 | — | Study isolate usage |
| [hydro-dev/Hydro](https://github.com/hydro-dev/Hydro) | 7.3k ✔ | AGPL-3.0 ✔ 🔴 | — | go-judge integration reference |
| [Kattis/problemtools](https://github.com/Kattis/problemtools) | 130 ✔ | MIT ✔ 🟢 | S4 | Golden-output package format |
| [PrairieLearn/PrairieLearn](https://github.com/PrairieLearn/PrairieLearn) | 543 ✔ | AGPL-3.0 ◇ 🔴 | — | Grader-container architecture |
| [RunestoneInteractive/rs](https://github.com/RunestoneInteractive/rs) | 72 ✔ | "Other" ✔ | S6 | Interactive textbooks |
| [hedyorg/hedy](https://github.com/hedyorg/hedy) | 1.7k ✔ | EUPL-1.2 ✔ 🟡 | S4 | Skulpt + turtle in production |
| [freeCodeCamp/freeCodeCamp](https://github.com/freeCodeCamp/freeCodeCamp) | 460k ✔ | BSD-3 ✔ 🟢 | S3 | Tests in a worker |
| [exercism/cli](https://github.com/exercism/cli) | 1.5k ✔ | MIT ✔ 🟢 | — | Reference |
| [exercism/python-test-runner](https://github.com/exercism/python-test-runner) | 13 ✔ | AGPL-3.0 ✔ 🔴 | S1 | Results-schema design only |
| [exercism/java-test-runner](https://github.com/exercism/java-test-runner) | 11 ✔ | AGPL-3.0 ✔ 🔴 | — | Study only |
| [exercism/cpp-test-runner](https://github.com/exercism/cpp-test-runner) | 2 ✔ | AGPL-3.0 ✔ 🔴 | — | Study only |
| [trampgeek/moodle-qtype_coderunner](https://github.com/trampgeek/moodle-qtype_coderunner) | 250 ✔ | GPL-2.0 🟡 ✔ (v2 said: GPL-3.0) | S3 | Test-and-feedback model |
| [INGInious/INGInious](https://github.com/INGInious/INGInious) | 244 ✔ | AGPL-3.0 ◇ 🔴 | — | Study only |
| [autolab/Autolab](https://github.com/autolab/Autolab) | 806 ✔ | Apache-2.0 ✔ 🟢 | S1 | Permissive autograder |
| [jupyter/nbgrader](https://github.com/jupyter/nbgrader) | 1.4k ✔ | BSD-3 ✔ 🟢 | — | Reference |
| [ucbds-infra/otter-grader](https://github.com/ucbds-infra/otter-grader) | 163 ✔ | BSD-3 ✔ 🟢 | S4 | Golden-test patterns |
| [cs50/check50](https://github.com/cs50/check50) | 469 ✔ | GPL-3.0 ✔ 🟡 | S3 | Student-friendly check messages |
| [cs50/submit50](https://github.com/cs50/submit50) | 556 ✔ | GPL-3.0 ✔ 🟡 | — | Reference |
| [web-cat/web-cat-subsystem-Grader](https://github.com/web-cat/web-cat-subsystem-Grader) | 9 ✔ | AGPL ✔ 🔴 | — | Study only |
| [hexlet-basics/hexlet-basics](https://github.com/hexlet-basics/hexlet-basics) | 558 ✔ | AGPL-3.0 on exercises ✔ 🔴 | — | Exercise containers only |

## 9. Esoteric and niche languages (thin)

| Repo | ★ | Licence | Stage | Why |
|---|---|---|---|---|
| [Vyxal/Vyxal](https://github.com/Vyxal/Vyxal) | 309 ✔ | MIT 🟢 ✔ | S1 | Advertised Vyxal |
| [Vyxal/vyxal.github.io](https://github.com/Vyxal/vyxal.github.io) | 5 ✔ | MPL-2.0 🟡 ✔ | S2 | Possible tier 1 Vyxal |
| [justinmeza/lci](https://github.com/justinmeza/lci) | 823 ✔ | ✔ (GPL-3.0 expected) 🟡 | S1 | LOLCODE as a Piston package |
| [RockstarLang/rockstar](https://github.com/RockstarLang/rockstar) | 6.9k ✔ | AGPL-3.0 🔴 ✔ (v2 said: ) | S1 | Rockstar (Satriani) |
| [emojicode/emojicode](https://github.com/emojicode/emojicode) | 3.4k ✔ | Artistic-2.0 ✔ 🟡 | S1 S6 | Hard to package; test before claiming |
| [catseye/Befunge-93](https://github.com/catseye/Befunge-93) | 106 ✔ | BSD-style ◇ 🟢 | S1 | Canonical Befunge-93 |
| [fabianishere/brainfuck](https://github.com/fabianishere/brainfuck) | 628 ✔ | Apache-2.0 ✔ 🟢 | S1 S2 | Auditable Brainfuck |
| `sunarch/esolangs` **(not found on GitHub, 8 Dec 2026)** | n/a ◇ | MPL-2.0 🟡 ✔ | S1 | Extra references |
| [rakudo/rakudo](https://github.com/rakudo/rakudo) | 1.9k ✔ | Artistic-2.0 ✔ 🟡 | S1 | Raku |
| [ocaml/ocaml](https://github.com/ocaml/ocaml) | 6.7k ✔ | LGPL-2.1 w/ linking exc. ◇ 🟡 | S1 | OCaml |
| [idris-lang/Idris2](https://github.com/idris-lang/Idris2) | 3.1k ✔ | BSD-3 ◇ 🟢 | S1 | Idris |
| [elm/compiler](https://github.com/elm/compiler) | 8.0k ✔ | BSD-3 ✔ 🟢 | S1 S6 | No stdin model: compile-only |
| [Mercury-Language/mercury](https://github.com/Mercury-Language/mercury) | 1.1k ✔ | GPL/LGPL ◇ 🟡 | S1 | Mercury |
| [NixOS/nix](https://github.com/NixOS/nix) | 18.1k ✔ | LGPL-2.1 ✔ 🟡 | S1 | Nix evaluation |
| [githwxi/ATS-Postiats](https://github.com/githwxi/ATS-Postiats) | 400 ✔ | GPL-3.0 ◇ 🟡 | S1 | ATS |

GNU Guile lives on Savannah, not GitHub. Cow and several others have no canonical GitHub implementation; take recipes from TIO.

## 10. Supabase, Vercel and the edge

| Repo | ★ | Licence | Stage | Why |
|---|---|---|---|---|
| ✅ [supabase/supabase](https://github.com/supabase/supabase) | 116k ✔ | Apache-2.0 ✔ 🟢 | S5 | Edge function host; auth and storage later |
| [supabase/supabase-js](https://github.com/supabase/supabase-js) | 4.6k ✔ | MIT ✔ 🟢 | S5 | Client |
| [supabase/cli](https://github.com/supabase/cli) | 2.5k ✔ | MIT ✔ 🟢 | S5 | Deploys, secrets, migrations |
| [supabase/edge-runtime](https://github.com/supabase/edge-runtime) | 1.0k ✔ | MIT 🟢 ✔ | S1 S5 | Run the edge function locally or self-host |
| [supabase/auth](https://github.com/supabase/auth) | 2.6k ✔ | MIT ✔ 🟢 | S2 S5 | Gate tier 3 |
| [supabase/storage](https://github.com/supabase/storage) | 1.4k ✔ | Apache-2.0 ✔ 🟢 | S5 | Uploads (TUS) |
| [supabase/realtime](https://github.com/supabase/realtime) | 7.7k ✔ | Apache-2.0 ✔ 🟢 | S2 | Stream run status |
| [pgmq/pgmq](https://github.com/pgmq/pgmq) | 5.4k ✔ | PostgreSQL ✔ 🟢 | S1 | Queue batch runs without Redis |
| [timgit/pg-boss](https://github.com/timgit/pg-boss) | 4.2k ✔ | MIT ✔ 🟢 | S1 | VPS job queue |
| [taskforcesh/bullmq](https://github.com/taskforcesh/bullmq) | 9.7k ✔ | MIT ✔ 🟢 | S1 | Redis queue |
| ✅ [honojs/hono](https://github.com/honojs/hono) | 33.4k ✔ | MIT ✔ 🟢 | S1 S5 | Edge app |
| ✅ [colinhacks/zod](https://github.com/colinhacks/zod) | 44.7k ✔ | MIT ✔ 🟢 | S1 | Request schema |
| [open-circle/valibot](https://github.com/open-circle/valibot) | 9.2k ✔ | MIT ✔ 🟢 | S1 | Smaller validator |
| [ajv-validator/ajv](https://github.com/ajv-validator/ajv) | 14.9k ✔ | MIT ✔ 🟢 | S1 S6 | Publish the contract as JSON Schema |
| ✅ [connor4312/cockatiel](https://github.com/connor4312/cockatiel) | 1.8k ✔ | MIT ✔ 🟢 | S1 | Breakers and timeouts |
| [nodeshift/opossum](https://github.com/nodeshift/opossum) | 1.7k ✔ | Apache-2.0 ✔ 🟢 | S1 | Alternative breaker |
| [Effect-TS/effect](https://github.com/Effect-TS/effect) | 17.9k ✔ | MIT ✔ 🟢 | S1 | Typed errors throughout |
| [sindresorhus/p-queue](https://github.com/sindresorhus/p-queue) | 4.3k ✔ | MIT ✔ 🟢 | S1 | Per-engine concurrency |
| [upstash/ratelimit-js](https://github.com/upstash/ratelimit-js) | 2.1k ✔ | MIT ✔ 🟢 | S5 | **Durable** per-IP limits (v3's limiter is per instance) |
| [upstash/redis-js](https://github.com/upstash/redis-js) | 988 ✔ | MIT ✔ 🟢 | S5 | Rate-limit store |
| [animir/node-rate-limiter-flexible](https://github.com/animir/node-rate-limiter-flexible) | 3.6k ✔ | ISC ✔ 🟢 | S2 S5 | Limits on the VPS |
| [vercel/vercel](https://github.com/vercel/vercel) | 16.7k ✔ | Apache-2.0 ✔ 🟢 | S5 | CLI, headers, redirects |
| [vercel/examples](https://github.com/vercel/examples) | 5.2k ✔ | MIT ✔ 🟢 | S5 | Middleware patterns |
| ✅ [vitejs/vite](https://github.com/vitejs/vite) | 84.5k ✔ | MIT ✔ 🟢 | S5 | Build |
| [denoland/deno](https://github.com/denoland/deno) | 109k ✔ | MIT ✔ 🟢 | S5 | Edge runtime, `deno test` |
| [stackblitz/bolt.new](https://github.com/stackblitz/bolt.new) | 16.6k ✔ | MIT ✔ 🟢 | S5 | ⚠ LLM generator — context for the migration only |
| [stackblitz-labs/bolt.diy](https://github.com/stackblitz-labs/bolt.diy) | 20.2k ✔ | MIT ✔ 🟢 | S5 | ⚠ Same |
| [pinojs/pino](https://github.com/pinojs/pino) | 18.3k ✔ | MIT ✔ 🟢 | S1 | Structured router logs |

## 11. Self-hosting the backend

| Repo | ★ | Licence | Stage | Why |
|---|---|---|---|---|
| [docker/compose](https://github.com/docker/compose) | 39.3k ✔ | Apache-2.0 ✔ 🟢 | S1 | `backend/docker-compose.yml` |
| [coollabsio/coolify](https://github.com/coollabsio/coolify) | 68.1k ✔ | Apache-2.0 ✔ 🟢 | S1 | Push-to-deploy |
| [Dokploy/dokploy](https://github.com/Dokploy/dokploy) | 39.0k ✔ | Apache-2.0 + terms ◇ 🔴? | S1 | Check licence first |
| ✅ [caddyserver/caddy](https://github.com/caddyserver/caddy) | 80.1k ✔ | Apache-2.0 ✔ 🟢 | S1 S2 | TLS and the key gate |
| [traefik/traefik](https://github.com/traefik/traefik) | 66.1k ✔ | MIT ✔ 🟢 | S1 | Proxy with rate-limit middleware |
| ✅ [louislam/uptime-kuma](https://github.com/louislam/uptime-kuma) | 95.4k ✔ | MIT ✔ 🟢 | S1 | Engine monitors |
| [prometheus/prometheus](https://github.com/prometheus/prometheus) | 68.4k ✔ | Apache-2.0 ✔ 🟢 | S1 | Metrics |
| [grafana/grafana](https://github.com/grafana/grafana) | 78.5k ✔ | AGPL-3.0 ✔ 🔴 | — | Internal and unmodified, or skip |
| [open-telemetry/opentelemetry-js](https://github.com/open-telemetry/opentelemetry-js) | 3.5k ✔ | Apache-2.0 ✔ 🟢 | S1 | Trace routing |
| [getsentry/sentry-javascript](https://github.com/getsentry/sentry-javascript) | 8.8k ✔ | MIT SDK; server FSL 🔴 | S5 | Hosted free tier only |
| [falcosecurity/falco](https://github.com/falcosecurity/falco) | 9.7k ✔ | Apache-2.0 ✔ 🟢 | S1 | Escape-behaviour alerts |
| [aquasecurity/trivy](https://github.com/aquasecurity/trivy) | 40.1k ✔ | Apache-2.0 ✔ 🟢 | S1 S6 | Image scans and licence data |
| [google/osv-scanner](https://github.com/google/osv-scanner) | 11.7k ✔ | Apache-2.0 ✔ 🟢 | S6 | Dependency CVEs |

## 12. Repository import and secret safety

| Repo | ★ | Licence | Stage | Why |
|---|---|---|---|---|
| [octokit/octokit.js](https://github.com/octokit/octokit.js) | 7.9k ✔ | MIT ✔ 🟢 | S5 | Fetch repos by URL |
| [octokit/auth-oauth-device.js](https://github.com/octokit/auth-oauth-device.js) | 15 ✔ | MIT ✔ 🟢 | S5 | Device flow instead of pasted tokens |
| [isomorphic-git/isomorphic-git](https://github.com/isomorphic-git/isomorphic-git) | 8.4k ✔ | MIT ◇ 🟢 | S5 | In-browser shallow clone |
| [gitleaks/gitleaks](https://github.com/gitleaks/gitleaks) | 31.7k ✔ | MIT 🟢 ✔ | S5 | Scan uploads before running them |
| [gitleaks/gitleaks-action](https://github.com/gitleaks/gitleaks-action) | 694 ✔ | Commercial since v2.0.0 🔴 ✔ | — | Run the MIT CLI in CI instead |
| [trufflesecurity/trufflehog](https://github.com/trufflesecurity/trufflehog) | 29.9k ✔ | AGPL-3.0 ✔ 🔴 | — | Avoid in the hosted path |
| [Yelp/detect-secrets](https://github.com/Yelp/detect-secrets) | 4.7k ✔ | Apache-2.0 ✔ 🟢 | S5 | Runs in Pyodide for client-side checks |
| [awslabs/git-secrets](https://github.com/awslabs/git-secrets) | 13.5k ✔ | Apache-2.0 ✔ 🟢 | S6 | Maintainer pre-commit hook |
| [GitGuardian/ggshield](https://github.com/GitGuardian/ggshield) | 2.0k ✔ | MIT client; SaaS 🔴 ✔ | — | Not self-contained |
| [101arrowz/fflate](https://github.com/101arrowz/fflate) | 3.1k ✔ | MIT ✔ 🟢 | S5 | Unzip uploads with size limits |
| [Stuk/jszip](https://github.com/Stuk/jszip) | 10.4k ✔ | MIT or GPL-3.0 ◇ 🟢 | S5 | Alternative |
| [transloadit/uppy](https://github.com/transloadit/uppy) | 31.1k ✔ | MIT ✔ 🟢 | S5 | Resumable uploads |
| [tus/tus-js-client](https://github.com/tus/tus-js-client) | 2.6k ✔ | MIT ✔ 🟢 | S5 | Lighter uploads |

## 13. Testing and CI

| Repo | ★ | Licence | Stage | Why |
|---|---|---|---|---|
| ✅ [bats-core/bats-core](https://github.com/bats-core/bats-core) | 6.4k ✔ | MIT ✔ 🟢 | S4 | `tests/regression.bats` |
| [pexpect/pexpect](https://github.com/pexpect/pexpect) | 2.9k ✔ | ISC ◇ 🟢 | S2 S4 | Interactive stdin tests outside a browser |
| [approvals/ApprovalTests.Python](https://github.com/approvals/ApprovalTests.Python) | 218 ✔ | Apache-2.0 ✔ 🟢 | S4 | Golden output for all 27 challenges |
| [approvals/ApprovalTests.Java](https://github.com/approvals/ApprovalTests.Java) | 388 ✔ | Apache-2.0 ✔ 🟢 | S4 | Same for Java |
| [approvals/ApprovalTests.cpp](https://github.com/approvals/ApprovalTests.cpp) | 342 ✔ | Apache-2.0 ✔ 🟢 | S4 | Same for C++ |
| [HypothesisWorks/hypothesis](https://github.com/HypothesisWorks/hypothesis) | 9.4k ✔ | MPL-2.0 ◇ 🟡 | S3 S4 | Fuzz the input guards |
| [dubzzz/fast-check](https://github.com/dubzzz/fast-check) | 5.4k ✔ | MIT ✔ 🟢 | S1 S3 | Properties for the router and cap |
| [jqwik-team/jqwik](https://github.com/jqwik-team/jqwik) | 862 ✔ | EPL-2.0 ✔ 🟡 | S3 | JVM properties |
| [emil-e/rapidcheck](https://github.com/emil-e/rapidcheck) | 1.1k ✔ | BSD-2 ✔ 🟢 | S3 | C++ properties |
| [google/googletest](https://github.com/google/googletest) | 39.8k ✔ | BSD-3 ✔ 🟢 | S4 | C++ unit tests |
| [catchorg/Catch2](https://github.com/catchorg/Catch2) | 21.7k ✔ | BSL-1.0 ✔ 🟢 | S4 | Alternative |
| [pytest-dev/pytest](https://github.com/pytest-dev/pytest) | 15.0k ✔ | MIT ✔ 🟢 | S4 | Python harness |
| [junit-team/junit-framework](https://github.com/junit-team/junit-framework) | 7.1k ✔ | EPL-2.0 ✔ 🟡 | S4 | Java harness (renamed from junit5) ✔ |
| ✅ [vitest-dev/vitest](https://github.com/vitest-dev/vitest) | 17.7k ✔ | MIT ✔ 🟢 | S1 S5 | Unit tests |
| ✅ [microsoft/playwright](https://github.com/microsoft/playwright) | 102k ✔ | Apache-2.0 ✔ 🟢 | S2 S5 | End-to-end tests |
| [testcontainers/testcontainers-node](https://github.com/testcontainers/testcontainers-node) | 2.7k ✔ | MIT ✔ 🟢 | S1 | **Next:** integration tests against real engines |
| [nektos/act](https://github.com/nektos/act) | 72.9k ✔ | MIT ✔ 🟢 | S6 | Local GitHub Actions |
| [grafana/k6](https://github.com/grafana/k6) | 32.5k ✔ | AGPL-3.0 ✔ 🔴 | S1 | Local load tests only |
| [stryker-mutator/stryker-js](https://github.com/stryker-mutator/stryker-js) | 3.5k ✔ | Apache-2.0 ✔ 🟢 | S1 | Test the router tests |
| [hcoles/pitest](https://github.com/hcoles/pitest) | 1.9k ✔ | Apache-2.0 ✔ 🟢 | S4 | Optional |
| [boxed/mutmut](https://github.com/boxed/mutmut) | 1.6k ✔ | BSD-3 ✔ 🟢 | S4 | Test the patch tests |

## 14. Documentation, ADRs, releases and the licence ledger

| Repo | ★ | Licence | Stage | Why |
|---|---|---|---|---|
| [mermaid-js/mermaid](https://github.com/mermaid-js/mermaid) | 91.4k ✔ | MIT ✔ 🟢 | S6 | Tier diagrams in Markdown |
| [d2lang/d2](https://github.com/d2lang/d2) | 26.1k ✔ | MPL-2.0 ✔ 🟡 | S6 | CLI only |
| [plantuml/plantuml](https://github.com/plantuml/plantuml) | 13.5k ✔ | LGPL-3.0 🟡 ✔ (v2 said: GPL-3.0 (+ others)) | S6 | CLI only |
| [withastro/starlight](https://github.com/withastro/starlight) | 9.7k ✔ | MIT ✔ 🟢 | S6 | Docs site |
| [vuejs/vitepress](https://github.com/vuejs/vitepress) | 18.6k ✔ | MIT ✔ 🟢 | S6 | Matches the Vite stack |
| [meta/docusaurus](https://github.com/meta/docusaurus) | 66.9k ✔ | MIT ✔ 🟢 | S6 | Alternative |
| [TypeStrong/typedoc](https://github.com/TypeStrong/typedoc) | 8.5k ✔ | Apache-2.0 ✔ 🟢 | S6 | ExecResult docs from source |
| [vale-cli/vale](https://github.com/vale-cli/vale) | 6.5k ✔ | MIT ✔ 🟢 | S6 | Prose rules (e.g. ban "100+ languages") |
| [lycheeverse/lychee](https://github.com/lycheeverse/lychee) | 4.2k ✔ | MIT/Apache-2.0 ✔ 🟢 | S6 | Dead links in this file |
| [DavidAnson/markdownlint](https://github.com/DavidAnson/markdownlint) | 6.5k ✔ | MIT ✔ 🟢 | S6 | Markdown hygiene |
| [npryce/adr-tools](https://github.com/npryce/adr-tools) | 5.8k ✔ | ◇ | S6 | ADR CLI |
| [adr/madr](https://github.com/adr/madr) | 2.7k ✔ | MIT/CC0 ◇ 🟢 | S6 | ADR template |
| [thomvaill/log4brains](https://github.com/thomvaill/log4brains) | 1.6k ✔ | Apache-2.0 ✔ 🟢 | S6 | Publish ADRs |
| [architecture-decision-record/architecture-decision-record](https://github.com/architecture-decision-record/architecture-decision-record) | 17.6k ✔ | ◇ | S6 | ADR examples |
| [googleapis/release-please](https://github.com/googleapis/release-please) | 7.8k ✔ | Apache-2.0 ✔ 🟢 | S6 | Versioned releases |
| [changesets/changesets](https://github.com/changesets/changesets) | 12.6k ✔ | MIT ✔ 🟢 | S6 | Alternative |
| [semantic-release/semantic-release](https://github.com/semantic-release/semantic-release) | 24.2k ✔ | MIT ✔ 🟢 | S6 | Alternative |
| [conventional-changelog/commitlint](https://github.com/conventional-changelog/commitlint) | 18.9k ✔ | MIT ✔ 🟢 | S6 | Commit hygiene |
| [all-contributors/allcontributors.org](https://github.com/all-contributors/allcontributors.org) | 8.1k ✔ | MIT ✔ 🟢 | S6 | Credits |
| [jgm/pandoc](https://github.com/jgm/pandoc) | 47.3k ✔ | GPL-2.0 ✔ 🟡 | S6 | CLI exports |
| [dolanmiu/docx](https://github.com/dolanmiu/docx) | 6.0k ✔ | MIT ✔ 🟢 | S6 | Built the companion paper |
| [anchore/syft](https://github.com/anchore/syft) | 10.0k ✔ | Apache-2.0 ✔ 🟢 | S6 | SBOM → licence ledger |
| [aboutcode-org/scancode-toolkit](https://github.com/aboutcode-org/scancode-toolkit) | 2.7k ✔ | Apache-2.0 ◇ 🟢 | S6 | Licence detection in vendored files |
| [licensee/licensee](https://github.com/licensee/licensee) | 921 ✔ | MIT ✔ 🟢 | S6 | Cross-check SPDX fields |
| [fsfe/reuse-tool](https://github.com/fsfe/reuse-tool) | 599 ✔ | GPL-3.0 (+ parts) ◇ 🟡 | S6 | Per-file SPDX headers, CLI only |
| [CycloneDX/cyclonedx-node-npm](https://github.com/CycloneDX/cyclonedx-node-npm) | 154 ✔ | Apache-2.0 ✔ 🟢 | S6 | Front-end dependency ledger |

## 15. Discovery lists

[analysis-tools-dev/static-analysis](https://github.com/analysis-tools-dev/static-analysis) · [appcypher/awesome-wasm-langs](https://github.com/appcypher/awesome-wasm-langs) · [mbasso/awesome-wasm](https://github.com/mbasso/awesome-wasm) · [awesome-selfhosted/awesome-selfhosted](https://github.com/awesome-selfhosted/awesome-selfhosted) · [styfle/awesome-online-ide](https://github.com/styfle/awesome-online-ide)

---

---

# Part 2 · The Assist lane and wider platform support (new in v3)

## 16. Open-source Cursor-class assistants and agents

Study these; do not fork them. Several of the best-known projects stopped or went quiet in 2026 (see the Status column), so TCC builds on the libraries in §17–§22 and borrows designs from here.

| Repo | What it does for TCC | ★ | Lang | Licence | Last push | Status | Lane | M |
|---|---|---|---|---|---|---|---|---|
| [anomalyco/opencode](https://github.com/anomalyco/opencode) | MIT agent with TUI, desktop app and headless server; best reference for the tool loop, /undo, ACP and many providers (renamed from sst/opencode) | 232k | TypeScript | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |
| [cline/cline](https://github.com/cline/cline) | Plan/act modes, shadow-git checkpoints and a diff view before every write; the clearest apply-and-review UX to copy | 72.1k | TypeScript | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M4 M5 |
| [openai/codex](https://github.com/openai/codex) | Rust CLI agent with OS sandboxing (Seatbelt, Landlock) and approval modes; copy its sandbox policy, run it against local models with --oss | 138k | Rust | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |
| [google-gemini/gemini-cli](https://github.com/google-gemini/gemini-cli) | Tool-approval and MCP UX in a TypeScript CLI built on Ink | 110k | TypeScript | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |
| [QwenLM/qwen-code](https://github.com/QwenLM/qwen-code) | Gemini CLI fork tuned for Qwen-Coder; the simplest open-weight model + CLI pairing | 31.2k | TypeScript | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |
| [aaif-goose/goose](https://github.com/aaif-goose/goose) | MCP-native desktop and CLI agent, now foundation-governed (formerly block/goose) | 57.4k | Rust | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |
| [Kilo-Org/kilocode](https://github.com/Kilo-Org/kilocode) | Cline/Roo lineage rebuilt on the OpenCode server; its Agent Manager runs parallel agents in git worktrees | 28.2k | TypeScript | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |
| [OpenHands/OpenHands](https://github.com/OpenHands/OpenHands) | Agent platform with a sandboxed runtime and an ACP host; reference for background/cloud agents | 95.2k | TypeScript | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M5 M8 |
| [charmbracelet/crush](https://github.com/charmbracelet/crush) | Charm's TUI agent (continuation of opencode-ai/opencode); source-available, study only | 29.3k | Go | FSL-1.1-MIT (source-available) ◇ 🔴 | 2026-12-08 | Active | Assist | M5 |
| [zed-industries/zed](https://github.com/zed-industries/zed) | Agent panel, edit prediction and ACP host in a native editor; GPL, study only | 96.6k | Rust | GPL-3.0-or-later; some crates Apache-2.0, server AGPL-3.0 ◇ 🟡 | 2026-12-08 | Active | Assist | M6 |
| [TabbyML/tabby](https://github.com/TabbyML/tabby) | Self-hosted completion/FIM server with repository context; the closest open "Tab" | 33.9k | Rust | Apache-2.0; ee/ folder under an enterprise licence ◇ 🟢 | 2026-06-30 | Slow | Assist | M6 |
| [ggml-org/llama.vscode](https://github.com/ggml-org/llama.vscode) | Local FIM in VS Code against llama-server, reusing context chunks between requests; the best small reference for Tab on local models | 1.6k | TypeScript | MIT 🟢 ✔ | 2026-11-30 | Active | Assist | M6 |
| [ggml-org/llama.vim](https://github.com/ggml-org/llama.vim) | The same FIM approach for Vim; small and readable | 2.2k | Vim Script | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M6 |
| [microsoft/vscode-copilot-chat](https://github.com/microsoft/vscode-copilot-chat) | GitHub Copilot Chat extension, open-sourced by Microsoft: agent mode, inline chat and prompt assembly in production code; archived May 2026, still readable | 9.9k | TypeScript | MIT 🟢 ✔ | 2026-05-20 | **Archived** | Assist | M2 M5 |
| [microsoft/vscode](https://github.com/microsoft/vscode) | Code - OSS, the base Cursor is forked from; inline-completion API, diff editor and extension host to study | 196k | TypeScript | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M2 |
| [smallcloudai/refact](https://github.com/smallcloudai/refact) | Self-hosted agent and completion server; archived, read it as a Tab reference only | 3.5k | Rust | BSD-3-Clause 🟢 ✔ | 2026-05-30 | **Archived** | Assist | M6 |
| [continuedev/continue](https://github.com/continuedev/continue) | Autocomplete pipeline (debounce, FIM templates, context gathering) worth reading before writing Tab | 36.6k | TypeScript | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M6 |
| [RooCodeInc/Roo-Code](https://github.com/RooCodeInc/Roo-Code) | Modes and orchestrator patterns; archived in 2026 | 24.2k | TypeScript | Apache-2.0 🟢 ✔ | 2026-05-15 | **Archived** | Assist | M5 |
| [voideditor/void](https://github.com/voideditor/void) | VS Code fork with a readable apply/diff design; archived in 2026 | 28.7k | TypeScript | Apache-2.0 🟢 ✔ | 2026-06-02 | **Archived** | Assist | M4 |
| [Aider-AI/aider](https://github.com/Aider-AI/aider) | Repo map, SEARCH/REPLACE and udiff edit formats with benchmarks; quiet since mid-2026 | 50.4k | Python | Apache-2.0 🟢 ✔ | 2026-05-22 | Slow | Assist | M4 M8 |
| [plandex-ai/plandex](https://github.com/plandex-ai/plandex) | Sandboxed cumulative diffs for long plans; dormant | 15.9k | Go | MIT 🟢 ✔ | 2025-10-03 | Dormant | Assist | M4 |
| [SWE-agent/mini-swe-agent](https://github.com/SWE-agent/mini-swe-agent) | An agent loop in roughly a hundred lines that only runs bash; the minimum to understand first | 10.4k | Python | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |
| [SWE-agent/SWE-agent](https://github.com/SWE-agent/SWE-agent) | Agent-computer interface research behind many SWE-bench results | 20.9k | Python | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |
| [opensumi/core](https://github.com/opensumi/core) | IDE framework with AI modules (inline chat, completion) | 3.7k | TypeScript | MIT 🟢 ✔ | 2026-10-15 | Active | Assist | M2 |
| [The-PR-Agent/pr-agent](https://github.com/The-PR-Agent/pr-agent) | PR review bot in the Bugbot style; now in its own organisation (formerly qodo-ai/pr-agent) | 17.0k | Python | MIT 🟢 ✔ | 2026-12-07 | Active | Assist | M8 |
| [bytedance/trae-agent](https://github.com/bytedance/trae-agent) | Research agent with trajectory recording | 12.2k | Python | MIT 🟢 ✔ | 2026-02-05 | Slow | Assist | M5 |
| [huggingface/llm-ls](https://github.com/huggingface/llm-ls) | LSP server that serves model completions to any editor | 888 | Rust | Apache-2.0 🟢 ✔ | 2026-09-23 | Active | Assist | M6 |
| [sourcegraph/cody-public-snapshot](https://github.com/sourcegraph/cody-public-snapshot) | Last public snapshot of Cody's context-retrieval code; read-only | 3.8k | TypeScript | Apache-2.0 🟢 ✔ | 2025-08-01 | **Archived** | Assist | M8 |
| [anthropics/claude-code](https://github.com/anthropics/claude-code) | Hooks, skills and subagents design; no open-source licence, so study the docs only | 159k | TypeScript | no open-source licence ◇ 🔴 | 2026-12-08 | Active | Assist | M5 |

Also relevant here, already listed earlier: [stackblitz-labs/bolt.diy](https://github.com/stackblitz-labs/bolt.diy) (§10) · [stackblitz/bolt.new](https://github.com/stackblitz/bolt.new) (§10) · [eclipse-theia/theia](https://github.com/eclipse-theia/theia) (§4)

## 17. Editor and IDE foundations

TCC stays on CodeMirror 6 (PROJECT-PLAN OD-3). Monaco and VS Code entries are here for reference and for the desktop stretch.

| Repo | What it does for TCC | ★ | Lang | Licence | Last push | Status | Lane | M |
|---|---|---|---|---|---|---|---|---|
| [codemirror/lsp-client](https://github.com/codemirror/lsp-client) | Official CodeMirror 6 LSP client (npm @codemirror/lsp-client); the shortest path to diagnostics, hover and completion. CodeMirror moved development to code.haverbeke.berlin in April 2026, which is why the GitHub copy is archived | 111 | TypeScript | MIT 🟢 ✔ | 2026-04-15 | **Archived** | Both | M3 |
| [codemirror/merge](https://github.com/codemirror/merge) | Side-by-side and unified merge views for reviewing agent edits (npm @codemirror/merge); developed at code.haverbeke.berlin since April 2026 | 104 | TypeScript | MIT 🟢 ✔ | 2026-04-15 | **Archived** | Both | M4 |
| [CodinGame/monaco-vscode-api](https://github.com/CodinGame/monaco-vscode-api) | VS Code services and extensions running inside Monaco in a browser | 521 | TypeScript | MIT 🟢 ✔ | 2026-12-01 | Active | Both | M3 |
| [TypeFox/monaco-languageclient](https://github.com/TypeFox/monaco-languageclient) | LSP client for Monaco over WebSocket or a Web Worker | 1.4k | TypeScript | MIT 🟢 ✔ | 2026-10-15 | Active | Both | M3 |
| [FurqanSoftware/codemirror-languageserver](https://github.com/FurqanSoftware/codemirror-languageserver) | Earlier CM6 LSP client | 261 | TypeScript | BSD-3-Clause 🟢 ✔ | 2026-12-08 | Active | Both | M3 |
| [marimo-team/codemirror-languageserver](https://github.com/marimo-team/codemirror-languageserver) | Maintained CM6 LSP client used in production by marimo | 55 | TypeScript | BSD-3-Clause 🟢 ✔ | 2026-12-03 | Active | Both | M3 |
| [arshad-yaseen/monacopilot](https://github.com/arshad-yaseen/monacopilot) | Ghost-text completion for Monaco with debounce and caching | 298 | TypeScript | MIT 🟢 ✔ | 2026-01-09 | Slow | Assist | M6 |
| [asadm/codemirror-copilot](https://github.com/asadm/codemirror-copilot) | Ghost-text completion for CodeMirror 6; small enough to read in one sitting | 163 | JavaScript | MIT 🟢 ✔ | 2024-07-12 | Dormant | Assist | M6 |
| [VSCodium/vscodium](https://github.com/VSCodium/vscodium) | Telemetry-free VS Code builds wired to Open VSX | 34.4k | Shell | MIT 🟢 ✔ | 2026-12-05 | Active | Both | M9 |
| [eclipse-openvsx/openvsx](https://github.com/eclipse-openvsx/openvsx) | Vendor-neutral extension registry (the Microsoft Marketplace terms exclude forks) | 2.1k | Java | EPL-2.0 🟡 ✔ | 2026-12-08 | Active | Both | M9 |
| [lapce/lapce](https://github.com/lapce/lapce) | Rust editor with WASI plugins and built-in LSP | 39.2k | Rust | Apache-2.0 🟢 ✔ | 2026-11-29 | Active | Both | M3 |
| [helix-editor/helix](https://github.com/helix-editor/helix) | Its languages.toml maps many languages to their servers and grammars; reuse it as a lookup table | 47.3k | Rust | MPL-2.0 🟡 ✔ | 2026-11-30 | Active | Both | M3 |
| [avante-corp/avante.nvim](https://github.com/avante-corp/avante.nvim) | Cursor-style sidebar and apply flow for Neovim | 18.2k | Lua | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Both | M4 |
| [olimorris/codecompanion.nvim](https://github.com/olimorris/codecompanion.nvim) | Neovim chat, inline and agent plugin with ACP client support | 7.0k | Lua | Apache-2.0 🟢 ✔ | 2026-12-07 | Active | Assist | M5 |
| [vadimdemedes/ink](https://github.com/vadimdemedes/ink) | React for terminals; Gemini CLI and Qwen Code are built on it | 40.4k | TypeScript | MIT 🟢 ✔ | 2026-11-24 | Active | Both | M9 |
| [charmbracelet/bubbletea](https://github.com/charmbracelet/bubbletea) | Go TUI framework behind Crush | 46.1k | Go | MIT 🟢 ✔ | 2026-12-08 | Active | Both | M9 |
| [Textualize/textual](https://github.com/Textualize/textual) | Python TUI framework | 37.9k | Python | MIT 🟢 ✔ | 2026-11-09 | Active | Both | M9 |
| [ratatui/ratatui](https://github.com/ratatui/ratatui) | Rust TUI framework behind Codex CLI | 23.5k | Rust | MIT 🟢 ✔ | 2026-12-08 | Active | Both | M9 |

## 18. Language intelligence: LSP, DAP and tree-sitter

Deterministic, so these serve both lanes. Servers that cannot run in a browser run on the VPS behind an authenticated WebSocket.

| Repo | What it does for TCC | ★ | Lang | Licence | Last push | Status | Lane | M |
|---|---|---|---|---|---|---|---|---|
| [microsoft/language-server-protocol](https://github.com/microsoft/language-server-protocol) | The LSP specification | 13.1k | TypeScript | CC-BY-4.0 🟢 ✔ | 2026-12-08 | Active | Both | M3 |
| [microsoft/debug-adapter-protocol](https://github.com/microsoft/debug-adapter-protocol) | The DAP specification for debugging in the editor | 1.8k | HTML | other (read LICENSE) ◇ | 2026-12-06 | Active | Both | M9 |
| [microsoft/vscode-languageserver-node](https://github.com/microsoft/vscode-languageserver-node) | LSP client and server libraries, including browser builds for servers in Web Workers | 1.8k | TypeScript | MIT 🟢 ✔ | 2026-12-07 | Active | Both | M3 |
| [DetachHead/basedpyright](https://github.com/DetachHead/basedpyright) | Pyright fork with Pylance-only features restored | 3.7k | TypeScript | MIT (last known) ◇ 🟢 | 2026-11-25 | Active | Both | M3 |
| [astral-sh/ty](https://github.com/astral-sh/ty) | Rust Python type checker and LSP from the Ruff team; has a WebAssembly playground | 20.6k | Python | MIT 🟢 ✔ | 2026-12-08 | Active | Both | M3 |
| [pyrefly-org/pyrefly](https://github.com/pyrefly-org/pyrefly) | Rust Python type checker and LSP with a WebAssembly sandbox | 7.3k | Rust | MIT 🟢 ✔ | 2026-12-08 | Active | Both | M3 |
| [davidhalter/jedi](https://github.com/davidhalter/jedi) | Pure-Python completion and go-to-definition that runs under Pyodide with no server (deterministic, so Classic can use it too) | 6.2k | Python | MIT (last known) ◇ 🟢 | 2026-12-08 | Active | Both | M3 |
| [pappasam/jedi-language-server](https://github.com/pappasam/jedi-language-server) | LSP wrapper around Jedi | 735 | Python | MIT 🟢 ✔ | 2026-06-23 | Slow | Both | M3 |
| [python-lsp/python-lsp-server](https://github.com/python-lsp/python-lsp-server) | Plugin-based Python LSP | 2.6k | Python | MIT 🟢 ✔ | 2026-07-27 | Slow | Both | M3 |
| [typescript-language-server/typescript-language-server](https://github.com/typescript-language-server/typescript-language-server) | TypeScript and JavaScript LSP | 2.6k | TypeScript | Apache-2.0 with MIT parts (last known) ◇ 🟢 | 2026-12-08 | Active | Both | M3 |
| [microsoft/typescript-go](https://github.com/microsoft/typescript-go) | Staging repo for the native TypeScript port (TypeScript 7); archived after the port landed | 26.0k | Go | Apache-2.0 🟢 ✔ | 2026-08-31 | **Archived** | Both | M3 |
| [rust-lang/rust-analyzer](https://github.com/rust-lang/rust-analyzer) | Rust LSP | 17.0k | Rust | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Both | M3 |
| [clangd/clangd](https://github.com/clangd/clangd) | clangd release binaries and issue tracker | 2.3k | Shell | Apache-2.0 🟢 ✔ | 2026-10-06 | Active | Both | M3 |
| [guyutongxue/clangd-in-browser](https://github.com/guyutongxue/clangd-in-browser) | clangd compiled to WebAssembly: C++ intelligence entirely client-side | 78 | TypeScript | MIT 🟢 ✔ | 2025-12-31 | Slow | Both | M3 |
| [golang/tools](https://github.com/golang/tools) | gopls, the Go LSP | 8.0k | Go | BSD-3-Clause 🟢 ✔ | 2026-12-08 | Active | Both | M3 |
| [eclipse-jdtls/eclipse.jdt.ls](https://github.com/eclipse-jdtls/eclipse.jdt.ls) | Java LSP for the 17 Java projects; EPL, run as a separate process | 2.5k | Java | EPL-2.0 🟡 ✔ | 2026-12-08 | Active | Both | M3 |
| [Kotlin/kotlin-lsp](https://github.com/Kotlin/kotlin-lsp) | JetBrains' official Kotlin LSP | 3.6k | Kotlin | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Both | M3 |
| [fwcd/kotlin-language-server](https://github.com/fwcd/kotlin-language-server) | Older community Kotlin LSP | 2.0k | Kotlin | MIT 🟢 ✔ | 2025-06-02 | Dormant | Both | M3 |
| [razzmatazz/csharp-language-server](https://github.com/razzmatazz/csharp-language-server) | Roslyn-based C# LSP | 1.0k | F# | MIT 🟢 ✔ | 2026-12-08 | Active | Both | M3 |
| [OmniSharp/omnisharp-roslyn](https://github.com/OmniSharp/omnisharp-roslyn) | Widely deployed C# LSP | 2.1k | C# | MIT 🟢 ✔ | 2026-11-18 | Active | Both | M3 |
| [LuaLS/lua-language-server](https://github.com/LuaLS/lua-language-server) | Lua LSP | 4.4k | Lua | MIT 🟢 ✔ | 2026-12-08 | Active | Both | M3 |
| [zigtools/zls](https://github.com/zigtools/zls) | Zig LSP | 5.5k | Zig | MIT 🟢 ✔ | 2026-12-08 | Active | Both | M3 |
| [bash-lsp/bash-language-server](https://github.com/bash-lsp/bash-language-server) | Bash LSP | 2.8k | TypeScript | MIT 🟢 ✔ | 2026-12-07 | Active | Both | M3 |
| [redhat-developer/yaml-language-server](https://github.com/redhat-developer/yaml-language-server) | YAML LSP for configs and CI files | 1.5k | TypeScript | MIT 🟢 ✔ | 2026-12-08 | Active | Both | M3 |
| [Shopify/ruby-lsp](https://github.com/Shopify/ruby-lsp) | Ruby LSP | 2.0k | Ruby | MIT 🟢 ✔ | 2026-12-07 | Active | Both | M3 |
| [phpactor/phpactor](https://github.com/phpactor/phpactor) | PHP LSP | 1.9k | PHP | MIT 🟢 ✔ | 2026-12-08 | Active | Both | M3 |
| [REditorSupport/languageserver](https://github.com/REditorSupport/languageserver) | R LSP | 679 | R | MIT (last known) ◇ 🟢 | 2026-12-07 | Active | Both | M3 |
| [swiftlang/sourcekit-lsp](https://github.com/swiftlang/sourcekit-lsp) | Swift LSP | 3.9k | Swift | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Both | M3 |
| [haskell/haskell-language-server](https://github.com/haskell/haskell-language-server) | Haskell LSP | 3.0k | Haskell | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Both | M3 |
| [ocaml/ocaml-lsp](https://github.com/ocaml/ocaml-lsp) | OCaml LSP | 921 | OCaml | ISC (last known) ◇ 🟢 | 2026-12-08 | Active | Both | M3 |
| [scalameta/metals](https://github.com/scalameta/metals) | Scala LSP | 2.4k | Scala | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Both | M3 |
| [WhatsApp/erlang-language-platform](https://github.com/WhatsApp/erlang-language-platform) | Erlang LSP | 441 | Rust | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Both | M3 |
| [expert-lsp/expert](https://github.com/expert-lsp/expert) | Official Elixir LSP | 2.1k | Elixir | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Both | M3 |
| [microsoft/debugpy](https://github.com/microsoft/debugpy) | Python DAP adapter | 2.5k | Python | MIT (last known) ◇ 🟢 | 2026-12-08 | Active | Both | M9 |
| [go-delve/delve](https://github.com/go-delve/delve) | Go debugger with DAP | 25.0k | Go | MIT 🟢 ✔ | 2026-12-07 | Active | Both | M9 |
| [microsoft/vscode-js-debug](https://github.com/microsoft/vscode-js-debug) | JavaScript/TypeScript DAP adapter | 2.0k | TypeScript | MIT 🟢 ✔ | 2026-12-05 | Active | Both | M9 |
| [vadimcn/codelldb](https://github.com/vadimcn/codelldb) | LLDB-based DAP adapter for C, C++ and Rust | 3.3k | Rust | MIT 🟢 ✔ | 2026-10-01 | Active | Both | M9 |
| [tree-sitter/tree-sitter-python](https://github.com/tree-sitter/tree-sitter-python) | Grammar for the 27 Python challenges | 574 | JavaScript | MIT 🟢 ✔ | 2026-12-02 | Active | Both | M3 |
| [tree-sitter/tree-sitter-java](https://github.com/tree-sitter/tree-sitter-java) | Grammar for the 17 Java projects | 279 | JavaScript | MIT 🟢 ✔ | 2026-09-13 | Active | Both | M3 |
| [tree-sitter/tree-sitter-cpp](https://github.com/tree-sitter/tree-sitter-cpp) | Grammar for the 2 C++ tools | 471 | JavaScript | MIT 🟢 ✔ | 2026-09-17 | Active | Both | M3 |
| [tree-sitter/tree-sitter-javascript](https://github.com/tree-sitter/tree-sitter-javascript) | Grammar for JavaScript | 498 | JavaScript | MIT 🟢 ✔ | 2026-09-17 | Active | Both | M3 |
| [tree-sitter/tree-sitter-typescript](https://github.com/tree-sitter/tree-sitter-typescript) | Grammars for TypeScript and TSX | 537 | JavaScript | MIT 🟢 ✔ | 2026-09-17 | Active | Both | M3 |

Also relevant here, already listed earlier: [microsoft/pyright](https://github.com/microsoft/pyright) (§7) · [llvm/llvm-project](https://github.com/llvm/llvm-project) (§7) · [tree-sitter/tree-sitter](https://github.com/tree-sitter/tree-sitter) (§6) · [ast-grep/ast-grep](https://github.com/ast-grep/ast-grep) (§7) · [semgrep/semgrep](https://github.com/semgrep/semgrep) (§7)

## 19. Models: cloud, local and in the browser

One interface (the AI SDK) over three kinds of backend: the user's cloud keys, a local server, or a small model in the tab. Model weights live on Hugging Face, not GitHub; their licences are covered in PROJECT-PLAN §9.

| Repo | What it does for TCC | ★ | Lang | Licence | Last push | Status | Lane | M |
|---|---|---|---|---|---|---|---|---|
| [vercel/ai](https://github.com/vercel/ai) | Provider-agnostic streaming and tool calls in TypeScript; the core of the Assist lane's model layer | 28.4k | TypeScript | Apache-2.0 (last known) ◇ 🟢 | 2026-12-08 | Active | Assist | M2 |
| [OpenRouterTeam/ai-sdk-provider](https://github.com/OpenRouterTeam/ai-sdk-provider) | OpenRouter provider for the AI SDK: one key, hundreds of models | 703 | TypeScript | Apache-2.0 🟢 ✔ | 2026-11-23 | Active | Assist | M2 |
| [anthropics/anthropic-sdk-typescript](https://github.com/anthropics/anthropic-sdk-typescript) | Anthropic API client; supports direct calls from the browser | 2.2k | TypeScript | Apache-2.0 🟢 ✔ | 2026-12-07 | Active | Assist | M2 |
| [openai/openai-node](https://github.com/openai/openai-node) | OpenAI API client; most local servers speak this protocol | 11.3k | TypeScript | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M2 |
| [googleapis/js-genai](https://github.com/googleapis/js-genai) | Google Gemini API client | 1.7k | TypeScript | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M2 |
| [mistralai/client-ts](https://github.com/mistralai/client-ts) | Mistral API client, including the Codestral FIM endpoint | 163 | TypeScript | Apache-2.0 🟢 ✔ | 2026-12-01 | Active | Assist | M2 |
| [huggingface/huggingface.js](https://github.com/huggingface/huggingface.js) | Hugging Face Inference Providers client and Hub downloads for model weights | 2.6k | TypeScript | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M2 |
| [ollama/ollama](https://github.com/ollama/ollama) | Local model server with an OpenAI-compatible endpoint; the default local path for desktop users | 190k | Go | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M2 |
| [ollama/ollama-js](https://github.com/ollama/ollama-js) | Ollama client for JavaScript | 4.4k | TypeScript | MIT 🟢 ✔ | 2026-12-03 | Active | Assist | M2 |
| [ggml-org/llama.cpp](https://github.com/ggml-org/llama.cpp) | GGUF engine and llama-server with a FIM endpoint; the backbone of local Tab | 138k | C++ | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M2 M6 |
| [lmstudio-ai/lmstudio-js](https://github.com/lmstudio-ai/lmstudio-js) | LM Studio SDK (the app is closed; its server speaks the OpenAI API) | 1.8k | TypeScript | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M2 |
| [mlc-ai/web-llm](https://github.com/mlc-ai/web-llm) | WebGPU chat models inside the tab with an OpenAI-style API | 19.5k | TypeScript | Apache-2.0 🟢 ✔ | 2026-11-20 | Active | Assist | M2 |
| [huggingface/transformers.js](https://github.com/huggingface/transformers.js) | WebGPU/WASM inference and embeddings in the browser | 16.5k | JavaScript | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M2 M8 |
| [ngxson/wllama](https://github.com/ngxson/wllama) | llama.cpp compiled to WebAssembly; CPU fallback when WebGPU is missing | 1.4k | TypeScript | MIT 🟢 ✔ | 2026-12-06 | Active | Assist | M2 |
| [microsoft/onnxruntime](https://github.com/microsoft/onnxruntime) | ONNX Runtime Web, the backend under Transformers.js | 58 | C++ | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M2 |
| [google-ai-edge/mediapipe](https://github.com/google-ai-edge/mediapipe) | LLM Inference API for web and mobile | 38.1k | C++ | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M2 |
| [vllm-project/vllm](https://github.com/vllm-project/vllm) | High-throughput GPU serving for a shared or lab server | 98.5k | Python | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M2 |
| [sgl-project/sglang](https://github.com/sgl-project/sglang) | Fast serving with strong structured output | 39.6k | Python | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M2 |
| [huggingface/text-generation-inference](https://github.com/huggingface/text-generation-inference) | Hugging Face serving stack; archived, prefer vLLM, SGLang or llama.cpp | 10.9k | Python | Apache-2.0 🟢 ✔ | 2026-03-21 | **Archived** | Assist | M2 |
| [mudler/LocalAI](https://github.com/mudler/LocalAI) | Drop-in OpenAI-compatible local stack (LLMs, embeddings, more) | 50.8k | Go | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M2 |
| [mozilla-ai/llamafile](https://github.com/mozilla-ai/llamafile) | Newer home of llamafile | 26.8k | C++ | Apache-2.0 (last known) ◇ 🟢 | 2026-12-08 | Active | Assist | M2 |
| [EricLBuehler/mistral.rs](https://github.com/EricLBuehler/mistral.rs) | Rust inference server | 7.9k | Rust | MIT 🟢 ✔ | 2026-12-04 | Active | Assist | M2 |
| [huggingface/candle](https://github.com/huggingface/candle) | Rust ML framework with WASM demos | 21.6k | Rust | Apache-2.0 🟢 ✔ | 2026-12-07 | Active | Assist | M2 |
| [ml-explore/mlx-lm](https://github.com/ml-explore/mlx-lm) | Inference on Apple silicon | 7.9k | Python | MIT 🟢 ✔ | 2026-12-04 | Active | Assist | M2 |
| [janhq/jan](https://github.com/janhq/jan) | Desktop local-model app with an OpenAI-compatible server | 46.5k | Rust | Apache-2.0 (last known; earlier AGPL-3.0) ◇ 🟢 | 2026-11-23 | Active | Assist | M2 |
| [BerriAI/litellm](https://github.com/BerriAI/litellm) | OpenAI-compatible proxy for 100+ providers; releases were compromised twice in 2026, so pin by hash or use another gateway | 64.8k | Python | MIT; enterprise/ folder under a commercial licence ◇ 🟢 | 2026-12-08 | Active | Assist | M2 |
| [Portkey-AI/gateway](https://github.com/Portkey-AI/gateway) | Edge gateway with fallbacks, retries and caching | 13.5k | TypeScript | MIT 🟢 ✔ | 2026-11-20 | Active | Assist | M2 |
| [maximhq/bifrost](https://github.com/maximhq/bifrost) | Go gateway with keys, budgets and failover | 10.3k | Go | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M2 |
| [tensorzero/tensorzero](https://github.com/tensorzero/tensorzero) | Gateway plus observability and experiments, in Rust; archived June 2026 | 11.7k | Rust | Apache-2.0 🟢 ✔ | 2026-06-11 | **Archived** | Assist | M2 |
| [lm-sys/RouteLLM](https://github.com/lm-sys/RouteLLM) | Routes each request between a strong (cloud) and a weak (local) model to cut cost | 5.8k | Python | Apache-2.0 🟢 ✔ | 2024-08-10 | Dormant | Assist | M2 |
| [simonw/llm](https://github.com/simonw/llm) | CLI with plugins for cloud and local models; a clean provider-plugin design | 13.0k | Python | Apache-2.0 🟢 ✔ | 2026-12-05 | Active | Assist | M2 |
| [LibreChat-AI/LibreChat](https://github.com/LibreChat-AI/LibreChat) | Multi-provider chat with bring-your-own keys and custom endpoints; reference for provider config | 48.0k | TypeScript | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M2 |
| [open-webui/open-webui](https://github.com/open-webui/open-webui) | Local-first chat UI for Ollama and OpenAI-compatible servers; custom licence, study only | 161k | Svelte | Open WebUI License (BSD-3 + branding terms) ◇ 🔴 | 2026-12-08 | Active | Assist | M2 |
| [guidance-ai/llguidance](https://github.com/guidance-ai/llguidance) | Fast grammar-constrained decoding: reliable tool-call JSON from small local models | 931 | Rust | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |
| [mlc-ai/xgrammar](https://github.com/mlc-ai/xgrammar) | Structured-generation engine (also inside WebLLM) | 2.0k | Python | Apache-2.0 🟢 ✔ | 2026-12-06 | Active | Assist | M5 |
| [dottxt-ai/outlines](https://github.com/dottxt-ai/outlines) | Structured outputs for Python servers | 16.0k | Python | Apache-2.0 🟢 ✔ | 2026-12-01 | Active | Assist | M5 |
| [BoundaryML/baml](https://github.com/BoundaryML/baml) | Typed prompt functions with schema-aligned parsing | 9.7k | Rust | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |
| [567-labs/instructor](https://github.com/567-labs/instructor) | Pydantic-validated model outputs | 14.2k | Python | MIT 🟢 ✔ | 2026-12-07 | Active | Assist | M5 |
| [openai/tiktoken](https://github.com/openai/tiktoken) | Token counting for budgets and context limits | 19.8k | Python | MIT 🟢 ✔ | 2026-11-08 | Active | Assist | M2 |
| [dqbd/tiktoken](https://github.com/dqbd/tiktoken) | tiktoken compiled to WebAssembly for the browser | 1.1k | TypeScript | MIT 🟢 ✔ | 2025-08-09 | Dormant | Assist | M2 |
| [microsoft/LLMLingua](https://github.com/microsoft/LLMLingua) | Prompt and context compression | 7.0k | Python | MIT 🟢 ✔ | 2026-11-30 | Active | Assist | M8 |
| [langfuse/langfuse](https://github.com/langfuse/langfuse) | Self-hostable tracing, cost and evals (opt-in only) | 38.4k | TypeScript | MIT; ee/ folder under an enterprise licence ◇ 🟢 | 2026-12-08 | Active | Assist | M8 |
| [traceloop/openllmetry](https://github.com/traceloop/openllmetry) | OpenTelemetry instrumentation for model calls | 7.6k | Python | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M8 |
| [Arize-ai/phoenix](https://github.com/Arize-ai/phoenix) | Tracing and evals; Elastic licence, study only | 12.6k | Python | Elastic-2.0 (source-available) ◇ 🔴 | 2026-12-08 | Active | Assist | M8 |
| [Helicone/helicone](https://github.com/Helicone/helicone) | Proxy-style observability | 6.3k | TypeScript | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M8 |

## 20. Agent frameworks, protocols and sandboxes

MCP for tools, AGENTS.md for rules, ACP for hosting outside agents. Sandboxes keep agent-run code away from keys and the page.

| Repo | What it does for TCC | ★ | Lang | Licence | Last push | Status | Lane | M |
|---|---|---|---|---|---|---|---|---|
| [modelcontextprotocol/modelcontextprotocol](https://github.com/modelcontextprotocol/modelcontextprotocol) | The MCP specification | 9.9k | TypeScript | MIT (last known) ◇ 🟢 | 2026-12-08 | Active | Assist | M5 |
| [modelcontextprotocol/typescript-sdk](https://github.com/modelcontextprotocol/typescript-sdk) | MCP SDK for the browser client and our own servers | 13.9k | TypeScript | MIT (last known) ◇ 🟢 | 2026-12-08 | Active | Assist | M5 |
| [modelcontextprotocol/python-sdk](https://github.com/modelcontextprotocol/python-sdk) | MCP SDK for Python servers on the VPS | 25.1k | Python | MIT 🟢 ✔ | 2026-12-01 | Active | Assist | M5 |
| [modelcontextprotocol/servers](https://github.com/modelcontextprotocol/servers) | Reference servers (filesystem, git, fetch); pin versions, some had CVEs | 92.7k | TypeScript | MIT (last known) ◇ 🟢 | 2026-12-08 | Active | Assist | M5 |
| [modelcontextprotocol/inspector](https://github.com/modelcontextprotocol/inspector) | Debugging UI for MCP servers | 11.5k | TypeScript | MIT (last known) ◇ 🟢 | 2026-12-08 | Active | Assist | M5 |
| [modelcontextprotocol/registry](https://github.com/modelcontextprotocol/registry) | Official server registry; treat every listing as untrusted | 7.5k | Go | other (read LICENSE) ◇ | 2026-12-06 | Active | Assist | M5 |
| [agentclientprotocol/agent-client-protocol](https://github.com/agentclientprotocol/agent-client-protocol) | Agent Client Protocol: lets an editor host any ACP agent (Claude Code, Codex, Gemini CLI, OpenCode) | 4.8k | Rust | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |
| [a2aproject/A2A](https://github.com/a2aproject/A2A) | Agent-to-agent protocol | 26.9k | Shell | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |
| [agentsmd/agents.md](https://github.com/agentsmd/agents.md) | AGENTS.md convention for repository-level agent instructions | 25.9k | TypeScript | MIT 🟢 ✔ | 2026-09-10 | Active | Assist | M5 |
| [openai/openai-agents-js](https://github.com/openai/openai-agents-js) | Agents SDK in TypeScript: handoffs, guardrails, tracing | 4.1k | TypeScript | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |
| [openai/openai-agents-python](https://github.com/openai/openai-agents-python) | Agents SDK in Python | 31.1k | Python | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |
| [langchain-ai/langgraph](https://github.com/langchain-ai/langgraph) | Durable, interruptible agent graphs (Python) | 46.0k | Python | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |
| [langchain-ai/langgraphjs](https://github.com/langchain-ai/langgraphjs) | LangGraph for JavaScript/TypeScript | 3.5k | TypeScript | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |
| [pydantic/pydantic-ai](https://github.com/pydantic/pydantic-ai) | Typed agents with durable execution | 21.6k | Python | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |
| [mastra-ai/mastra](https://github.com/mastra-ai/mastra) | TypeScript agents, workflows, memory and evals | 30.1k | TypeScript | Apache-2.0; ee/ folder under an enterprise licence ◇ 🟢 | 2026-12-08 | Active | Assist | M5 |
| [huggingface/smolagents](https://github.com/huggingface/smolagents) | Agents that act by writing code | 30.7k | Python | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |
| [crewAIInc/crewAI](https://github.com/crewAIInc/crewAI) | Role-based multi-agent framework | 61.6k | Python | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |
| [microsoft/agent-framework](https://github.com/microsoft/agent-framework) | Successor to AutoGen and Semantic Kernel; MCP and A2A native | 234 | Python | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |
| [microsoft/autogen](https://github.com/microsoft/autogen) | Multi-agent pioneer; archived, superseded by microsoft/agent-framework | 62.0k | Python | CC-BY-4.0 🟢 ✔ | 2026-11-12 | **Archived** | Assist | M5 |
| [google/adk-python](https://github.com/google/adk-python) | Google Agent Development Kit | 22.6k | Python | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |
| [anthropics/claude-agent-sdk-typescript](https://github.com/anthropics/claude-agent-sdk-typescript) | Claude Agent SDK; check its licence before depending on it | 1.9k | Shell | Anthropic commercial terms, not open source ◇ 🔴 | 2026-12-07 | Active | Assist | M5 |
| [PrefectHQ/fastmcp](https://github.com/PrefectHQ/fastmcp) | The quickest way to write MCP servers in Python | 28.9k | Python | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |
| [pydantic/mcp-run-python](https://github.com/pydantic/mcp-run-python) | MCP server that ran Python in Pyodide under Deno, the same sandbox idea TCC uses; archived, read the design | 193 | Python | MIT 🟢 ✔ | 2026-01-30 | **Archived** | Assist | M5 |
| [langchain-ai/langchain-sandbox](https://github.com/langchain-ai/langchain-sandbox) | Pyodide + Deno sandbox for agent-written code; archived, read the design | 242 | Python | MIT (last known) ◇ 🟢 | 2026-01-14 | **Archived** | Assist | M5 |
| [github/github-mcp-server](https://github.com/github/github-mcp-server) | GitHub's MCP server for issues, pull requests and code search | 35.1k | Go | MIT 🟢 ✔ | 2026-12-07 | Active | Assist | M8 |
| [e2b-dev/E2B](https://github.com/e2b-dev/E2B) | SDK for Firecracker sandboxes that agents run code in | 15.2k | Python | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Both | M5 |
| [e2b-dev/code-interpreter](https://github.com/e2b-dev/code-interpreter) | Code-interpreter SDK on top of E2B | 2.4k | Python | Apache-2.0 🟢 ✔ | 2026-11-25 | Active | Assist | M5 |
| [daytonaio/daytona](https://github.com/daytonaio/daytona) | Sandboxes; public repo archived and AGPL, study only | 71.2k | — | AGPL-3.0 (last known) ◇ 🔴 | 2026-07-24 | **Archived** | Assist | M5 |
| [SWE-agent/SWE-ReX](https://github.com/SWE-agent/SWE-ReX) | Remote execution runtime for agents | 672 | Python | MIT 🟢 ✔ | 2026-12-08 | Active | Both | M5 |
| [browser-use/browser-use](https://github.com/browser-use/browser-use) | Model-driven browser automation | 123k | Python | MIT 🟢 ✔ | 2026-12-07 | Active | Assist | M8 |
| [microsoft/playwright-mcp](https://github.com/microsoft/playwright-mcp) | Playwright as an MCP server, so the agent can test the site it edits | 40.8k | TypeScript | Apache-2.0 🟢 ✔ | 2026-12-07 | Active | Assist | M8 |
| [browserbase/stagehand](https://github.com/browserbase/stagehand) | AI browser automation SDK | 26.3k | TypeScript | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M8 |
| [punkpeye/awesome-mcp-servers](https://github.com/punkpeye/awesome-mcp-servers) | Discovery list of MCP servers; scan anything before enabling it | 99.0k | — | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M5 |

Also relevant here, already listed earlier: [superradcompany/microsandbox](https://github.com/superradcompany/microsandbox) (§2)

## 21. Codebase indexing and retrieval

Grep plus a tree-sitter repo map first; vectors only as an option.

| Repo | What it does for TCC | ★ | Lang | Licence | Last push | Status | Lane | M |
|---|---|---|---|---|---|---|---|---|
| [asg017/sqlite-vec](https://github.com/asg017/sqlite-vec) | Vector search inside SQLite; runs in the browser's SQLite WASM on OPFS | 8.3k | C | Apache-2.0 🟢 ✔ | 2026-05-18 | Slow | Assist | M8 |
| [sqlite/sqlite-wasm](https://github.com/sqlite/sqlite-wasm) | Official SQLite WebAssembly build with OPFS persistence | 1.1k | JavaScript | other (read LICENSE) ◇ | 2026-11-06 | Active | Both | M8 |
| [rhashimoto/wa-sqlite](https://github.com/rhashimoto/wa-sqlite) | SQLite WASM with several OPFS and IndexedDB storage options | 1.4k | JavaScript | MIT 🟢 ✔ | 2026-11-18 | Active | Both | M8 |
| [electric-sql/pglite](https://github.com/electric-sql/pglite) | Postgres with pgvector in WebAssembly | 16.4k | TypeScript | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Both | M8 |
| [oramasearch/orama](https://github.com/oramasearch/orama) | Full-text, vector and hybrid search in the browser | 10.6k | TypeScript | Apache-2.0 (last known) ◇ 🟢 | 2026-10-18 | Active | Both | M8 |
| [lancedb/lancedb](https://github.com/lancedb/lancedb) | Embedded vector database (desktop or server) | 12.1k | Rust | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M8 |
| [qdrant/qdrant](https://github.com/qdrant/qdrant) | Vector database server | 35.9k | Rust | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M8 |
| [chroma-core/chroma](https://github.com/chroma-core/chroma) | Embedded or server vector database | 29.9k | Rust | Apache-2.0 🟢 ✔ | 2026-12-04 | Active | Assist | M8 |
| [pgvector/pgvector](https://github.com/pgvector/pgvector) | Vectors in Postgres; fits Supabase | 24.0k | C | PostgreSQL licence ◇ 🟢 | 2026-12-08 | Active | Assist | M8 |
| [BurntSushi/ripgrep](https://github.com/BurntSushi/ripgrep) | The search tool every coding agent shells out to | 71.0k | Rust | Unlicense 🟢 ✔ | 2026-11-24 | Active | Both | M5 |
| [sourcegraph/zoekt](https://github.com/sourcegraph/zoekt) | Trigram code search for large repositories | 2.1k | Go | Apache-2.0 🟢 ✔ | 2026-12-06 | Active | Both | M8 |
| [quickwit-oss/tantivy](https://github.com/quickwit-oss/tantivy) | Rust full-text search engine | 16.6k | Rust | MIT 🟢 ✔ | 2026-12-08 | Active | Both | M8 |
| [scip-code/scip](https://github.com/scip-code/scip) | Precise code-intelligence index format | 924 | Go | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M8 |
| [Aider-AI/grep-ast](https://github.com/Aider-AI/grep-ast) | Tree-sitter grep that shows the enclosing scope; a repo-map building block | 366 | Python | Apache-2.0 🟢 ✔ | 2025-05-08 | Dormant | Both | M8 |
| [zilliztech/claude-context](https://github.com/zilliztech/claude-context) | Semantic code search exposed as an MCP server | 12.8k | TypeScript | MIT 🟢 ✔ | 2026-11-24 | Active | Assist | M8 |
| [cocoindex-io/cocoindex](https://github.com/cocoindex-io/cocoindex) | Incremental indexing with tree-sitter chunking | 12.0k | Rust | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M8 |
| [yilinjz/astchunk](https://github.com/yilinjz/astchunk) | AST-aware code chunking for retrieval | 185 | Python | MIT 🟢 ✔ | 2026-06-27 | Slow | Assist | M8 |
| [run-llama/llama_index](https://github.com/run-llama/llama_index) | RAG framework with a tree-sitter code splitter | 53.2k | Python | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M8 |
| [deepset-ai/haystack](https://github.com/deepset-ai/haystack) | RAG pipelines | 27.2k | Python | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M8 |
| [huggingface/text-embeddings-inference](https://github.com/huggingface/text-embeddings-inference) | Embedding and reranker server | 5.2k | Rust | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M8 |
| [FlagOpen/FlagEmbedding](https://github.com/FlagOpen/FlagEmbedding) | BGE embedding and reranker models with training code | 12.4k | Python | MIT 🟢 ✔ | 2026-10-27 | Active | Assist | M8 |
| [huggingface/sentence-transformers](https://github.com/huggingface/sentence-transformers) | Embedding library | 19.4k | Python | Apache-2.0 🟢 ✔ | 2026-12-04 | Active | Assist | M8 |

## 22. Edit, diff, apply and checkpoints

The apply engine and the undo story.

| Repo | What it does for TCC | ★ | Lang | Licence | Last push | Status | Lane | M |
|---|---|---|---|---|---|---|---|---|
| [kpdecker/jsdiff](https://github.com/kpdecker/jsdiff) | Create, parse and apply unified diffs in JavaScript | 9.2k | JavaScript | BSD-3-Clause 🟢 ✔ | 2026-12-08 | Active | Both | M4 |
| [google/diff-match-patch](https://github.com/google/diff-match-patch) | Fuzzy matching and patching for edits whose anchors drifted; archived, vendor a copy | 8.1k | Python | Apache-2.0 🟢 ✔ | 2024-05-22 | **Archived** | Both | M4 |
| [JackuB/diff-match-patch](https://github.com/JackuB/diff-match-patch) | npm packaging of diff-match-patch | 268 | JavaScript | Apache-2.0 🟢 ✔ | 2023-05-18 | Dormant | Both | M4 |
| [jj-vcs/jj](https://github.com/jj-vcs/jj) | Jujutsu: an operation log that makes every agent step undoable | 32.8k | Rust | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Both | M4 |
| [Wilfred/difftastic](https://github.com/Wilfred/difftastic) | Syntax-aware structural diff | 26.4k | Rust | MIT 🟢 ✔ | 2026-12-03 | Active | Both | M4 |
| [dandavison/delta](https://github.com/dandavison/delta) | Readable diff rendering for a CLI front end | 33.2k | Rust | MIT 🟢 ✔ | 2026-12-08 | Active | Both | M9 |
| [matiasb/python-unidiff](https://github.com/matiasb/python-unidiff) | Parse and validate unified diffs on the server | 286 | Python | MIT 🟢 ✔ | 2026-11-06 | Active | Both | M4 |
| [gitbutlerapp/gitbutler](https://github.com/gitbutlerapp/gitbutler) | Virtual branches for parallel work; source-available, study only | 22.1k | Rust | FSL-1.1-MIT (source-available) ◇ 🔴 | 2026-12-08 | Active | Both | M5 |

## 23. More languages, platforms and systems

Additions to §1–§3: browser runtimes first, then toolchains, sandboxes, emulators and embedded tools.

| Repo | What it does for TCC | ★ | Lang | Licence | Last push | Status | Lane | M |
|---|---|---|---|---|---|---|---|---|
| [seanmorris/php-wasm](https://github.com/seanmorris/php-wasm) | PHP in the browser | 1.4k | PHP | Apache-2.0 🟢 ✔ | 2026-12-04 | Active | Both | M7 |
| [RustPython/RustPython](https://github.com/RustPython/RustPython) | A Python interpreter in Rust that compiles to WebAssembly | 22.5k | Rust | MIT 🟢 ✔ | 2026-12-08 | Active | Both | M7 |
| [micropython/micropython](https://github.com/micropython/micropython) | Tiny Python with a WebAssembly port and real microcontroller targets | 22.3k | C | MIT (last known) ◇ 🟢 | 2026-12-08 | Active | Both | M7 |
| [ceifa/wasmoon](https://github.com/ceifa/wasmoon) | Lua 5.4 in WebAssembly | 716 | TypeScript | MIT 🟢 ✔ | 2026-11-20 | Active | Both | M7 |
| [quickjs-ng/quickjs](https://github.com/quickjs-ng/quickjs) | Small JavaScript engine for sandboxed JS/TS runs | 4.3k | C | MIT 🟢 ✔ | 2026-12-03 | Active | Both | M7 |
| [justjake/quickjs-emscripten](https://github.com/justjake/quickjs-emscripten) | QuickJS as an isolated browser sandbox for user JavaScript and agent tools | 1.8k | TypeScript | MIT (last known) ◇ 🟢 | 2026-07-23 | Slow | Both | M5 M7 |
| [AssemblyScript/assemblyscript](https://github.com/AssemblyScript/assemblyscript) | TypeScript-like language that compiles to WebAssembly | 18.1k | WebAssembly | Apache-2.0 🟢 ✔ | 2026-12-01 | Active | Both | M7 |
| [scala-js/scala-js](https://github.com/scala-js/scala-js) | Scala to JavaScript | 4.7k | Scala | Apache-2.0 🟢 ✔ | 2026-11-29 | Active | Both | M7 |
| [ocsigen/js_of_ocaml](https://github.com/ocsigen/js_of_ocaml) | OCaml to JavaScript, and wasm_of_ocaml to WebAssembly | 1.1k | OCaml | LGPL-2.1 with linking exception ◇ 🟡 | 2026-12-08 | Active | Both | M7 |
| [tau-prolog/tau-prolog](https://github.com/tau-prolog/tau-prolog) | Prolog in JavaScript | 648 | JavaScript | BSD-3-Clause 🟢 ✔ | 2023-01-30 | Dormant | Both | M7 |
| [SWI-Prolog/swipl-wasm](https://github.com/SWI-Prolog/swipl-wasm) | SWI-Prolog compiled to WebAssembly; archived | 79 | HTML | BSD-2-Clause (last known) ◇ 🟢 | 2022-08-29 | **Archived** | Both | M7 |
| [biwascheme/biwascheme](https://github.com/biwascheme/biwascheme) | Scheme in JavaScript | 782 | JavaScript | MIT 🟢 ✔ | 2026-12-08 | Active | Both | M7 |
| [software-mansion/popcorn](https://github.com/software-mansion/popcorn) | Elixir in the browser on AtomVM | 796 | Elixir | Apache-2.0 🟢 ✔ | 2026-12-07 | Active | Both | M7 |
| [atomvm/AtomVM](https://github.com/atomvm/AtomVM) | Small BEAM VM for Erlang and Elixir, also on microcontrollers | 2.3k | Erlang | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Both | M7 |
| [duckdb/duckdb-wasm](https://github.com/duckdb/duckdb-wasm) | Analytical SQL in the browser | 2.2k | TypeScript | MIT 🟢 ✔ | 2026-12-08 | Active | Both | M7 |
| [sql-js/sql.js](https://github.com/sql-js/sql.js) | SQLite in the browser, for a SQL tab | 13.7k | JavaScript | MIT (last known) ◇ 🟢 | 2026-11-30 | Active | Both | M7 |
| [macaly/almostnode](https://github.com/macaly/almostnode) | Node.js-in-a-tab runtime with npm install; an MIT alternative to WebContainers | 1.2k | TypeScript | MIT 🟢 ✔ | 2026-02-14 | Slow | Both | M7 |
| [Sandpack/nodebox-runtime](https://github.com/Sandpack/nodebox-runtime) | Node in the browser; Sustainable Use licence, study only | 891 | TypeScript | Sustainable Use (source-available) ◇ 🔴 | 2023-11-29 | Dormant | Both | M7 |
| [WebAssembly/wasi-sdk](https://github.com/WebAssembly/wasi-sdk) | Clang toolchain for C/C++ to WASI (alternative to zig cc) | 1.7k | CMake | Apache-2.0 🟢 ✔ | 2026-12-04 | Active | Both | M7 |
| [wasmerio/wasmer-sdk](https://github.com/wasmerio/wasmer-sdk) | Wasmer's JavaScript SDK: run WASI/WASIX packages in the browser | 1.3k | Rust | other (read LICENSE) ◇ | 2026-12-05 | Active | Both | M7 |
| [wasm-micro-runtime/wasm-micro-runtime](https://github.com/wasm-micro-runtime/wasm-micro-runtime) | WAMR, a WebAssembly runtime for embedded targets | 6.3k | C | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Both | M7 |
| [wasm3/wasm3](https://github.com/wasm3/wasm3) | WebAssembly interpreter that runs on microcontrollers | 8.1k | C | MIT 🟢 ✔ | 2026-09-30 | Active | Both | M7 |
| [cloud-hypervisor/cloud-hypervisor](https://github.com/cloud-hypervisor/cloud-hypervisor) | Alternative microVM monitor | 6.6k | Rust | Apache-2.0 OR BSD-3-Clause ◇ 🟢 | 2026-12-08 | Active | Both | M5 |
| [nestybox/sysbox](https://github.com/nestybox/sysbox) | Docker inside containers without privileged mode | 4.0k | Shell | Apache-2.0 🟢 ✔ | 2026-11-23 | Active | Both | M5 |
| [qemu/qemu](https://github.com/qemu/qemu) | Full-system emulation for any architecture (GPL, separate process) | 14.2k | C | GPL-2.0 ◇ 🟡 | 2026-12-08 | Active | Both | M7 |
| [unicorn-engine/unicorn](https://github.com/unicorn-engine/unicorn) | CPU emulator library for assembly lessons (GPL) | 9.7k | C | GPL-2.0 🟡 ✔ | 2026-11-10 | Active | Both | M7 |
| [qilingframework/qiling](https://github.com/qilingframework/qiling) | Binary emulation framework on top of Unicorn | 6.2k | Python | GPL-2.0 🟡 ✔ | 2026-10-23 | Active | Both | M7 |
| [renode/renode](https://github.com/renode/renode) | Microcontroller and SoC simulation | 3.2k | RobotFramework | MIT (last known) ◇ 🟢 | 2026-12-08 | Active | Both | M7 |
| [wokwi/avr8js](https://github.com/wokwi/avr8js) | Arduino (AVR) emulator in JavaScript: sketches running in the tab | 862 | TypeScript | MIT 🟢 ✔ | 2026-08-31 | Slow | Both | M7 |
| [wokwi/rp2040js](https://github.com/wokwi/rp2040js) | Raspberry Pi Pico emulator in JavaScript | 538 | TypeScript | MIT 🟢 ✔ | 2026-11-27 | Active | Both | M7 |
| [buserror/simavr](https://github.com/buserror/simavr) | AVR simulator in C | 1.8k | C | GPL-3.0 🟡 ✔ | 2026-11-19 | Active | Both | M7 |
| [d0iasm/rvemu](https://github.com/d0iasm/rvemu) | RISC-V emulator that also runs in the browser | 965 | Rust | MIT 🟢 ✔ | 2024-05-29 | Dormant | Both | M7 |
| [riscv-software-src/riscv-isa-sim](https://github.com/riscv-software-src/riscv-isa-sim) | Spike, the reference RISC-V simulator | 3.3k | C++ | BSD-3-Clause (last known) ◇ 🟢 | 2026-12-08 | Active | Both | M7 |
| [caiiiycuk/js-dos](https://github.com/caiiiycuk/js-dos) | DOS in the browser, for old-school programs | 1.4k | TypeScript | GPL-2.0 (last known) ◇ 🟡 | 2026-11-24 | Active | Both | M7 |
| [capstone-engine/capstone](https://github.com/capstone-engine/capstone) | Disassembler for many architectures | 9.2k | C | BSD-3-Clause (last known) ◇ 🟢 | 2026-12-03 | Active | Both | M7 |
| [keystone-engine/keystone](https://github.com/keystone-engine/keystone) | Assembler for many architectures (GPL) | 2.7k | C++ | GPL-2.0 🟡 ✔ | 2026-11-08 | Active | Both | M7 |
| [NationalSecurityAgency/ghidra](https://github.com/NationalSecurityAgency/ghidra) | Reverse-engineering suite for study and teaching | 102k | Java | Apache-2.0 🟢 ✔ | 2026-12-07 | Active | Both | M7 |
| [rizinorg/rizin](https://github.com/rizinorg/rizin) | Reverse-engineering framework (LGPL) | 4.3k | C | LGPL-3.0 🟡 ✔ | 2026-12-08 | Active | Both | M7 |
| [radareorg/radare2](https://github.com/radareorg/radare2) | Reverse-engineering framework (LGPL) | 25.6k | C | LGPL-3.0 (last known) ◇ 🟡 | 2026-12-08 | Active | Both | M7 |
| [platformio/platformio-core](https://github.com/platformio/platformio-core) | Embedded build system across many boards and frameworks | 9.7k | Python | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Both | M7 |
| [arduino/arduino-cli](https://github.com/arduino/arduino-cli) | Arduino toolchain (GPL, invoke only) | 5.1k | Go | GPL-3.0 🟡 ✔ | 2026-12-07 | Active | Both | M7 |
| [espressif/esptool](https://github.com/espressif/esptool) | ESP32/ESP8266 flashing tool (GPL) | 6.6k | Python | GPL-2.0 🟡 ✔ | 2026-12-04 | Active | Both | M7 |
| [probe-rs/probe-rs](https://github.com/probe-rs/probe-rs) | Flashing and debugging for embedded targets | 3.0k | Rust | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Both | M7 |
| [openocd-org/openocd](https://github.com/openocd-org/openocd) | On-chip debugger (GPL) | 2.4k | C | GPL-2.0 (last known) ◇ 🟡 | 2026-12-04 | Active | Both | M7 |
| [marimo-team/marimo](https://github.com/marimo-team/marimo) | Reactive Python notebooks with a WebAssembly mode | 24.0k | Python | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Both | M7 |
| [quarto-dev/quarto-cli](https://github.com/quarto-dev/quarto-cli) | Publishing system for documents with executable code | 6.3k | JavaScript | other (read LICENSE) ◇ | 2026-12-08 | Active | Both | M9 |

Also relevant here, already listed earlier: [ruby/ruby.wasm](https://github.com/ruby/ruby.wasm) (§3) · [WordPress/wordpress-playground](https://github.com/WordPress/wordpress-playground) (§3) · [r-wasm/webr](https://github.com/r-wasm/webr) (§3) · [brython-dev/brython](https://github.com/brython-dev/brython) (§3) · [skulpt/skulpt](https://github.com/skulpt/skulpt) (§3) · [fengari-lua/fengari](https://github.com/fengari-lua/fengari) (§3) · [tinygo-org/tinygo](https://github.com/tinygo-org/tinygo) (§3) · [plasma-umass/doppio](https://github.com/plasma-umass/doppio) (§3) · [wasmerio/wasmer](https://github.com/wasmerio/wasmer) (§3) · [bytecodealliance/jco](https://github.com/bytecodealliance/jco) (§3) · [firecracker-microvm/firecracker](https://github.com/firecracker-microvm/firecracker) (§2) · [kata-containers/kata-containers](https://github.com/kata-containers/kata-containers) (§2) · [compiler-explorer/compiler-explorer](https://github.com/compiler-explorer/compiler-explorer) (§7)

## 24. Desktop, mobile, remote and key storage

How TCC reaches every platform and where keys live when it does.

| Repo | What it does for TCC | ★ | Lang | Licence | Last push | Status | Lane | M |
|---|---|---|---|---|---|---|---|---|
| [tauri-apps/tauri](https://github.com/tauri-apps/tauri) | Small desktop/mobile shell around the Vite app; adds a local proxy and the OS keychain | 114k | Rust | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Both | M9 |
| [tauri-apps/plugins-workspace](https://github.com/tauri-apps/plugins-workspace) | Official Tauri plugins (Stronghold, store, shell) | 1.9k | Rust | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Both | M9 |
| [electron/electron](https://github.com/electron/electron) | Chromium desktop shell (VS Code's approach); heavier than Tauri | 124k | C++ | MIT 🟢 ✔ | 2026-12-08 | Active | Both | M9 |
| [ionic-team/capacitor](https://github.com/ionic-team/capacitor) | Wrap the web app for iOS and Android | 17.2k | TypeScript | MIT 🟢 ✔ | 2026-12-08 | Active | Both | M9 |
| [vite-pwa/vite-plugin-pwa](https://github.com/vite-pwa/vite-plugin-pwa) | Installable, offline-capable PWA from the Vite build | 4.3k | TypeScript | MIT 🟢 ✔ | 2026-12-01 | Active | Both | M9 |
| [GoogleChrome/workbox](https://github.com/GoogleChrome/workbox) | Service-worker caching, including large model weights | 13.1k | JavaScript | MIT 🟢 ✔ | 2026-12-05 | Active | Both | M9 |
| [devcontainers/cli](https://github.com/devcontainers/cli) | Dev Container CLI for reproducible remote workspaces | 3.1k | TypeScript | MIT 🟢 ✔ | 2026-12-08 | Active | Both | M9 |
| [devcontainers/spec](https://github.com/devcontainers/spec) | The Dev Container specification | 5.9k | — | CC-BY-4.0 🟢 ✔ | 2026-03-20 | Slow | Both | M9 |
| [coder/coder](https://github.com/coder/coder) | Self-hosted remote dev workspaces (AGPL, run separately) | 17.6k | Go | AGPL-3.0 🔴 ✔ | 2026-12-08 | Active | Both | M9 |
| [loft-sh/devpod](https://github.com/loft-sh/devpod) | Client-only dev environments on any backend | 15.4k | Go | MPL-2.0 🟡 ✔ | 2025-11-14 | Dormant | Both | M9 |
| [open-source-cooperative/keyring-rs](https://github.com/open-source-cooperative/keyring-rs) | OS keychain access from Rust (Tauri) | 789 | Rust | Apache-2.0 🟢 ✔ | 2026-12-03 | Active | Both | M9 |
| [jaraco/keyring](https://github.com/jaraco/keyring) | OS keychain from Python | 1.5k | Python | MIT (last known) ◇ 🟢 | 2026-10-29 | Active | Both | M9 |
| [atom/node-keytar](https://github.com/atom/node-keytar) | Node keychain; archived, do not adopt | 1.4k | C++ | MIT 🟢 ✔ | 2022-12-12 | **Archived** | Both | M9 |
| [panva/oauth4webapi](https://github.com/panva/oauth4webapi) | OAuth 2 / OIDC including device flow, built on WebCrypto | 812 | TypeScript | MIT 🟢 ✔ | 2026-12-07 | Active | Both | M8 |

Also relevant here, already listed earlier: [octokit/auth-oauth-device.js](https://github.com/octokit/auth-oauth-device.js) (§12)

## 25. Safety, security and evaluation

Gates for M0, M5 and M8.

| Repo | What it does for TCC | ★ | Lang | Licence | Last push | Status | Lane | M |
|---|---|---|---|---|---|---|---|---|
| [anthropics/sandbox-runtime](https://github.com/anthropics/sandbox-runtime) | OS-level filesystem and network sandbox for agent commands | 7.5k | TypeScript | Apache-2.0 🟢 ✔ | 2026-12-02 | Active | Assist | M5 |
| [snyk/agent-scan](https://github.com/snyk/agent-scan) | Scans agents, MCP servers and agent skills for tool poisoning and other threats before they are enabled | 3.3k | Python | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M0 |
| [cisco-ai-defense/mcp-scanner](https://github.com/cisco-ai-defense/mcp-scanner) | A second MCP scanner, for a cross-check | 1.1k | Python | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M0 |
| [NVIDIA/garak](https://github.com/NVIDIA/garak) | LLM vulnerability scanner | 10.4k | Python | Apache-2.0 🟢 ✔ | 2026-12-07 | Active | Assist | M8 |
| [protectai/llm-guard](https://github.com/protectai/llm-guard) | Input and output scanners (prompt injection, secrets); archived | 3.2k | Python | MIT 🟢 ✔ | 2026-07-08 | **Archived** | Assist | M8 |
| [meta-llama/PurpleLlama](https://github.com/meta-llama/PurpleLlama) | Prompt Guard and LlamaFirewall; check the licence terms | 4.5k | Python | mixed: tools permissive, model weights under Llama terms ◇ None | 2026-12-08 | Active | Assist | M8 |
| [promptfoo/promptfoo](https://github.com/promptfoo/promptfoo) | Evals and red-teaming in CI | 28.1k | TypeScript | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M8 |
| [UKGovernmentBEIS/inspect_ai](https://github.com/UKGovernmentBEIS/inspect_ai) | Agent evaluation framework | 3.5k | Python | MIT 🟢 ✔ | 2026-12-08 | Active | Assist | M8 |
| [EleutherAI/lm-evaluation-harness](https://github.com/EleutherAI/lm-evaluation-harness) | Model evaluation harness | 14.6k | Python | MIT 🟢 ✔ | 2026-12-07 | Active | Assist | M8 |
| [SWE-bench/SWE-bench](https://github.com/SWE-bench/SWE-bench) | Repository-level bug-fix benchmark | 6.3k | Python | MIT 🟢 ✔ | 2026-09-18 | Active | Assist | M8 |
| [multi-swe-bench/multi-swe-bench](https://github.com/multi-swe-bench/multi-swe-bench) | SWE-bench across Java, C++, Go and more | 367 | Python | Apache-2.0 🟢 ✔ | 2025-12-18 | Slow | Assist | M8 |
| [LiveCodeBench/LiveCodeBench](https://github.com/LiveCodeBench/LiveCodeBench) | Contamination-resistant coding benchmark | 982 | Python | MIT 🟢 ✔ | 2025-07-16 | Dormant | Assist | M8 |
| [harbor-framework/terminal-bench](https://github.com/harbor-framework/terminal-bench) | Benchmark for agents working in a terminal | 1.2k | Python | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Assist | M8 |
| [Aider-AI/polyglot-benchmark](https://github.com/Aider-AI/polyglot-benchmark) | Exercism-based edit benchmark across six languages | 230 | C++ | none detected ◇ 🔴 | 2024-12-22 | Dormant | Assist | M8 |
| [bigcode-project/bigcodebench](https://github.com/bigcode-project/bigcodebench) | Practical coding benchmark with library calls; archived | 518 | Python | Apache-2.0 🟢 ✔ | 2026-01-03 | **Archived** | Assist | M8 |
| [ossf/scorecard](https://github.com/ossf/scorecard) | Security health score for every dependency we add | 5.9k | Go | Apache-2.0 🟢 ✔ | 2026-12-08 | Active | Both | M0 |

Also relevant here, already listed earlier: [google/osv-scanner](https://github.com/google/osv-scanner) (§11)

---

## What changed in 2026, as the GitHub API shows it

- **CodeMirror left GitHub.** In April 2026 CodeMirror moved development to its own Forgejo server, [code.haverbeke.berlin](https://code.haverbeke.berlin/codemirror/dev) ([announcement thread](https://discuss.codemirror.net/t/codemirrors-migration-to-forgejo/9706)). Every `codemirror/*` repository on GitHub is now an archived copy. TCC keeps using the npm packages; only the source links change.
- **Continue is active.** The December research pass reported `continuedev/continue` as read-only after an acquisition. GitHub shows it not archived and pushed on 8 December 2026, so v3 treats it as active.
- **PR-Agent is MIT now.** It moved from `qodo-ai/pr-agent` to [The-PR-Agent/pr-agent](https://github.com/The-PR-Agent/pr-agent), and GitHub detects MIT, not the AGPL reported earlier.
- **Meta's projects left the `facebook` organisation.** Docusaurus and Infer now live under [meta](https://github.com/meta); Pyrefly has its own organisation.

**Archived (read-only):** [atom/node-keytar](https://github.com/atom/node-keytar) · [bigcode-project/bigcodebench](https://github.com/bigcode-project/bigcodebench) · [chromium/hterm](https://github.com/chromium/hterm) · [codemirror/dev](https://github.com/codemirror/dev) · [codemirror/legacy-modes](https://github.com/codemirror/legacy-modes) · [codemirror/lsp-client](https://github.com/codemirror/lsp-client) · [codemirror/merge](https://github.com/codemirror/merge) · [daytonaio/daytona](https://github.com/daytonaio/daytona) · [google/diff-match-patch](https://github.com/google/diff-match-patch) · [huggingface/text-generation-inference](https://github.com/huggingface/text-generation-inference) · [langchain-ai/langchain-sandbox](https://github.com/langchain-ai/langchain-sandbox) · [microsoft/autogen](https://github.com/microsoft/autogen) · [microsoft/typescript-go](https://github.com/microsoft/typescript-go) · [microsoft/vscode-copilot-chat](https://github.com/microsoft/vscode-copilot-chat) · [protectai/llm-guard](https://github.com/protectai/llm-guard) · [pydantic/mcp-run-python](https://github.com/pydantic/mcp-run-python) · [RooCodeInc/Roo-Code](https://github.com/RooCodeInc/Roo-Code) · [smallcloudai/refact](https://github.com/smallcloudai/refact) · [sourcegraph/cody-public-snapshot](https://github.com/sourcegraph/cody-public-snapshot) · [SWI-Prolog/swipl-wasm](https://github.com/SWI-Prolog/swipl-wasm) · [tensorzero/tensorzero](https://github.com/tensorzero/tensorzero) · [vercel/hyper](https://github.com/vercel/hyper) · [voideditor/void](https://github.com/voideditor/void).

**No push in over a year:** [Aider-AI/grep-ast](https://github.com/Aider-AI/grep-ast) · [Aider-AI/polyglot-benchmark](https://github.com/Aider-AI/polyglot-benchmark) · [alexmojaki/comsync](https://github.com/alexmojaki/comsync) · [alexmojaki/pyodide-worker-runner](https://github.com/alexmojaki/pyodide-worker-runner) · [alexmojaki/python_runner](https://github.com/alexmojaki/python_runner) · [alexmojaki/sync-message](https://github.com/alexmojaki/sync-message) · [asadm/codemirror-copilot](https://github.com/asadm/codemirror-copilot) · [binji/wasm-clang](https://github.com/binji/wasm-clang) · [codesandbox/sandpack](https://github.com/codesandbox/sandpack) · [d0iasm/rvemu](https://github.com/d0iasm/rvemu) · [dqbd/tiktoken](https://github.com/dqbd/tiktoken) · [dthree/node-piston](https://github.com/dthree/node-piston) · [felixhao28/JSCPP](https://github.com/felixhao28/JSCPP) · [fwcd/kotlin-language-server](https://github.com/fwcd/kotlin-language-server) · [glotcode/glot](https://github.com/glotcode/glot) · [gzuidhof/coi-serviceworker](https://github.com/gzuidhof/coi-serviceworker) · [JackuB/diff-match-patch](https://github.com/JackuB/diff-match-patch) · [jprendes/emception](https://github.com/jprendes/emception) · [linuswillner/react-console-emulator](https://github.com/linuswillner/react-console-emulator) · [LiveCodeBench/LiveCodeBench](https://github.com/LiveCodeBench/LiveCodeBench) · [lm-sys/RouteLLM](https://github.com/lm-sys/RouteLLM) · [loft-sh/devpod](https://github.com/loft-sh/devpod) · [plandex-ai/plandex](https://github.com/plandex-ai/plandex) · [plasma-umass/doppio](https://github.com/plasma-umass/doppio) · [QingdaoU/Judger](https://github.com/QingdaoU/Judger) · [QingdaoU/JudgeServer](https://github.com/QingdaoU/JudgeServer) · [Sandpack/nodebox-runtime](https://github.com/Sandpack/nodebox-runtime) · [stackblitz/webcontainer-core](https://github.com/stackblitz/webcontainer-core) · [StriveMath/p5-python-web](https://github.com/StriveMath/p5-python-web) · [tau-prolog/tau-prolog](https://github.com/tau-prolog/tau-prolog) · [TryItOnline/tryitonline](https://github.com/TryItOnline/tryitonline) · [wavesoft/local-echo](https://github.com/wavesoft/local-echo) · [yudai/gotty](https://github.com/yudai/gotty).

**Moved** (the old path no longer resolves; the same repository name was found under a new owner, because GitHub's search does not follow renames): `sst/opencode` → [anomalyco/opencode](https://github.com/anomalyco/opencode); `block/goose` → [aaif-goose/goose](https://github.com/aaif-goose/goose); `zed-industries/agent-client-protocol` → [agentclientprotocol/agent-client-protocol](https://github.com/agentclientprotocol/agent-client-protocol); `openai/agents.md` → [agentsmd/agents.md](https://github.com/agentsmd/agents.md); `jlowin/fastmcp` → [PrefectHQ/fastmcp](https://github.com/PrefectHQ/fastmcp); `martinvonz/jj` → [jj-vcs/jj](https://github.com/jj-vcs/jj); `hwchen/keyring-rs` → [open-source-cooperative/keyring-rs](https://github.com/open-source-cooperative/keyring-rs); `UKPLab/sentence-transformers` → [huggingface/sentence-transformers](https://github.com/huggingface/sentence-transformers); `Mozilla-Ocho/llamafile` → [mozilla-ai/llamafile](https://github.com/mozilla-ai/llamafile); `qodo-ai/pr-agent` → [The-PR-Agent/pr-agent](https://github.com/The-PR-Agent/pr-agent); `eclipse/openvsx` → [eclipse-openvsx/openvsx](https://github.com/eclipse-openvsx/openvsx); `yetone/avante.nvim` → [avante-corp/avante.nvim](https://github.com/avante-corp/avante.nvim); `facebook/pyrefly` → [pyrefly-org/pyrefly](https://github.com/pyrefly-org/pyrefly); `danny-avila/LibreChat` → [LibreChat-AI/LibreChat](https://github.com/LibreChat-AI/LibreChat); `zerocore-ai/microsandbox` → [superradcompany/microsandbox](https://github.com/superradcompany/microsandbox); `sourcegraph/scip` → [scip-code/scip](https://github.com/scip-code/scip); `codesandbox/nodebox-runtime` → [Sandpack/nodebox-runtime](https://github.com/Sandpack/nodebox-runtime); `bytecodealliance/wasm-micro-runtime` → [wasm-micro-runtime/wasm-micro-runtime](https://github.com/wasm-micro-runtime/wasm-micro-runtime); `anthropic-experimental/sandbox-runtime` → [anthropics/sandbox-runtime](https://github.com/anthropics/sandbox-runtime); `laude-institute/terminal-bench` → [harbor-framework/terminal-bench](https://github.com/harbor-framework/terminal-bench); `google/gvisor` → [gvisor/gvisor](https://github.com/gvisor/gvisor); `containers/podman` → [podman-container-tools/podman](https://github.com/podman-container-tools/podman); `danmar/cppcheck` → [cppcheck-opensource/cppcheck](https://github.com/cppcheck-opensource/cppcheck); `facebook/infer` → [meta/infer](https://github.com/meta/infer); `facebook/docusaurus` → [meta/docusaurus](https://github.com/meta/docusaurus); `terrastruct/d2` → [d2lang/d2](https://github.com/d2lang/d2); `errata-ai/vale` → [vale-cli/vale](https://github.com/vale-cli/vale); `jupyter-xeus/xeus-cpp` → [compiler-research/xeus-cpp](https://github.com/compiler-research/xeus-cpp); `joelparkerhenderson/architecture-decision-record` → [architecture-decision-record/architecture-decision-record](https://github.com/architecture-decision-record/architecture-decision-record).

**Gone, with a replacement:** `wasmerio/wasmer-js` → [wasmerio/wasmer-sdk](https://github.com/wasmerio/wasmer-sdk) (Wasmer's current JavaScript package); `invariantlabs-ai/mcp-scan` → [snyk/agent-scan](https://github.com/snyk/agent-scan) (closest maintained equivalent); `all-contributors/all-contributors` → [all-contributors/allcontributors.org](https://github.com/all-contributors/allcontributors.org) (the project's current main repository).

**Licences corrected from v2** (v2 entry → what GitHub detects now):

- [criyle/go-judge-demo](https://github.com/criyle/go-judge-demo): — → **MIT**
- [trampgeek/jobe](https://github.com/trampgeek/jobe): GPL-3.0 → **MIT**
- [attempt-this-online/languages](https://github.com/attempt-this-online/languages): per file → **Artistic-2.0**
- [dthree/node-piston](https://github.com/dthree/node-piston): — → **MIT**
- [wavesoft/local-echo](https://github.com/wavesoft/local-echo): — → **Apache-2.0**
- [chromium/hterm](https://github.com/chromium/hterm): — → **BSD-3-Clause**
- [wasm-fmt/clang-format](https://github.com/wasm-fmt/clang-format): — → **MIT**
- [trampgeek/moodle-qtype_coderunner](https://github.com/trampgeek/moodle-qtype_coderunner): GPL-3.0 → **GPL-2.0**
- [RockstarLang/rockstar](https://github.com/RockstarLang/rockstar): — → **AGPL-3.0**
- [plantuml/plantuml](https://github.com/plantuml/plantuml): GPL-3.0 (+ others) → **LGPL-3.0**

## Priority shortlist (v3), ranked

Adopt these first, in milestone order. "Study" means read the design and vendor nothing.

1. **[engineer-man/piston](https://github.com/engineer-man/piston)** + **[testcontainers/testcontainers-node](https://github.com/testcontainers/testcontainers-node)** (M1): the first Tier 2 run against a real engine.
2. **[upstash/ratelimit-js](https://github.com/upstash/ratelimit-js)** (M1): a durable rate limit to replace v3's per-instance one.
3. **[vercel/ai](https://github.com/vercel/ai)** (M2): one streaming and tool-call interface for every provider.
4. **[ollama/ollama](https://github.com/ollama/ollama)** + **[ggml-org/llama.cpp](https://github.com/ggml-org/llama.cpp)** (M2, M6): the local servers. llama-server's FIM endpoint powers Tab.
5. **[mlc-ai/web-llm](https://github.com/mlc-ai/web-llm)** + **[huggingface/transformers.js](https://github.com/huggingface/transformers.js)** (M2): models in the tab, with a WASM fallback.
6. **[codemirror/lsp-client](https://github.com/codemirror/lsp-client)** (M3): LSP in the editor TCC already uses. Install it from npm as `@codemirror/lsp-client`; development is at code.haverbeke.berlin.
7. **[tree-sitter/tree-sitter](https://github.com/tree-sitter/tree-sitter)** (M3): outlines, symbols and repo maps.
8. **[astral-sh/ty](https://github.com/astral-sh/ty)** or **[DetachHead/basedpyright](https://github.com/DetachHead/basedpyright)** (M3): Python intelligence in a worker.
9. **[llvm/llvm-project](https://github.com/llvm/llvm-project)** (clangd) + **[eclipse-jdtls/eclipse.jdt.ls](https://github.com/eclipse-jdtls/eclipse.jdt.ls)** (M3): C++ and Java intelligence on the VPS.
10. **[codemirror/merge](https://github.com/codemirror/merge)** + **[kpdecker/jsdiff](https://github.com/kpdecker/jsdiff)** (M4): diff review and patch application.
11. **[isomorphic-git/isomorphic-git](https://github.com/isomorphic-git/isomorphic-git)** (M4): checkpoints with no server.
12. **[modelcontextprotocol/typescript-sdk](https://github.com/modelcontextprotocol/typescript-sdk)** (M5): tools for the agent.
13. **[ast-grep/ast-grep](https://github.com/ast-grep/ast-grep)** + **[BurntSushi/ripgrep](https://github.com/BurntSushi/ripgrep)** (M5): structural edits and fast search for the agent.
14. **[justjake/quickjs-emscripten](https://github.com/justjake/quickjs-emscripten)** (M5, M7): a JavaScript sandbox for tools and user code.
15. **[anomalyco/opencode](https://github.com/anomalyco/opencode)**, **[cline/cline](https://github.com/cline/cline)**, **[openai/codex](https://github.com/openai/codex)** (study): the agent loop, checkpoints and sandbox policy.
16. **[ggml-org/llama.vscode](https://github.com/ggml-org/llama.vscode)** (study): Tab on local models.
17. **[superradcompany/microsandbox](https://github.com/superradcompany/microsandbox)** or **[e2b-dev/E2B](https://github.com/e2b-dev/E2B)** (M5): microVM sandboxes for long agent runs.
18. **[konsoletyper/teavm](https://github.com/konsoletyper/teavm)** (M7): live Java, the last collective still batch-only.
19. **[ruby/ruby.wasm](https://github.com/ruby/ruby.wasm)**, **[ceifa/wasmoon](https://github.com/ceifa/wasmoon)**, **[sql-js/sql.js](https://github.com/sql-js/sql.js)**, **[r-wasm/webr](https://github.com/r-wasm/webr)** (M7): more live languages.
20. **[gitleaks/gitleaks](https://github.com/gitleaks/gitleaks)** + **[octokit/auth-oauth-device.js](https://github.com/octokit/auth-oauth-device.js)** (M8): repository import with secret scanning.
21. **[asg017/sqlite-vec](https://github.com/asg017/sqlite-vec)** (M8): the optional semantic index.
22. **[promptfoo/promptfoo](https://github.com/promptfoo/promptfoo)** + **[snyk/agent-scan](https://github.com/snyk/agent-scan)** (M8): evals, plus scanning of MCP servers and agent skills.
23. **[cppcheck-opensource/cppcheck](https://github.com/cppcheck-opensource/cppcheck)** + **[pmd/pmd](https://github.com/pmd/pmd)** (M8): Classic analyzers on the server.
24. **[tauri-apps/tauri](https://github.com/tauri-apps/tauri)** (M9): desktop builds with the OS keychain.
25. **[vale-cli/vale](https://github.com/vale-cli/vale)** + **[lycheeverse/lychee](https://github.com/lycheeverse/lychee)** (M9): mechanical checks for the truth pass.

## Thin categories and search terms

- **Open next-edit models** (multi-line edits and cross-file jumps, as in Cursor's Tab): open-weight options exist, but they are behind. Search `next edit prediction open weights`, `edit prediction model zed`.
- **Java language intelligence inside the browser:** we found no maintained WebAssembly build of a Java language server, so jdtls runs on the VPS. Search `java language server wasm`, `teavm language server`.
- **A standalone SEARCH/REPLACE apply library for JavaScript:** the best implementations live inside Aider and Cline. Search `search replace block apply`, `llm edit format parser`.
- **CodeMirror 6 + local FIM:** the pieces exist (codemirror-copilot, llama.vscode), but we found no maintained package that joins them. Search `codemirror inline completion llama.cpp`, `codemirror ollama completion`.
- **WebGPU on Safari and Firefox:** support is uneven, so test on real devices. Search `webgpu implementation status`.
- **Carried over from v2:** esolang interpreters with Docker recipes; turtle for Pyodide (solved in-house by `src/live/turtle_shim.py`); learner-friendly C++/Java diagnostics; Postgres-native rate limiting on Supabase. The v2 search terms still apply.

## Gaps no repository fills

- **Documentation that matches the implementation.** There is still no tool for this. The rule that every claim names its file, plus review, covers it.
- **An "AI-free" attestation for the Classic build.** `PLANNED` locally as `scripts/check-ai-free.mjs` (PROJECT-PLAN M0): a separate Classic build, a denylist scan and a negative test. We found no off-the-shelf tool for this.
- **A consent model for agent config that arrives with a repository.** No standard says when a cloned repository's hooks, MCP configs or rules may run. TCC's rule (C9) is never without an explicit prompt.
- **A tested language count.** Solved locally by `check-languages.mjs`. Per-language smoke tests (M7) make "supported" mean "runs", not just "installed".
- **Behaviour preservation for guard-only patches.** Still custom: the anchored patch scripts in Original-School-Coding.
- **Per-runtime licences on the engines.** Piston and Judge0 bundle compilers under many licences, so the ledger must be generated per package.

## Could not verify

These were not returned by the GitHub API on 8 Dec 2026. They may have been renamed, moved off GitHub, made private or deleted. Their v2 rows are kept without a link and marked n/a ◇; nothing in Part 2 depends on them.

- `e2b-dev/infra` (v2 row kept in §2, marked n/a ◇)
- `Marukome0743/coi-serviceworker` (v2 row kept in §3, marked n/a ◇)
- `wasmerio/wasmer-js` (v2 row kept in §3, marked n/a ◇)
- `ts1/lang-detector` (v2 row kept in §6, marked n/a ◇)
- `pgbovine/OnlinePythonTutor` (v2 row kept in §7, marked n/a ◇)
- `sunarch/esolangs` (v2 row kept in §9, marked n/a ◇)
