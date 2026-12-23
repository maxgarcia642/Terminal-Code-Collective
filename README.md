<p align="center">
  <img src="public/terminal-matrix-logo.jpg" alt="Terminal Matrix: browser terminal, runs old Python, Java, and C++ coursework" width="420">
</p>

# Terminal-Code-Collective

A Matrix-themed browser terminal that runs Maximiliano Garcia's Python, Java
and C++ coursework, and code you paste or upload. Python and the C++ collective
run **live in your browser**: the program waits for you to type, Ctrl+C
interrupts it, and nothing is sent to a server. Java, C, C++, Rust and
TypeScript run the same way through a small runner on your own computer. No generative AI is used
anywhere on the site, and every pull request proves it of the Classic build
(`npm run check:ai-free`, see "Rails" below).

- First version (2026, generated with Bolt), preserved:
  <https://garciacode-terminalcollective.bolt.host/>
- The programs it runs: `Original-School-Coding`
- Companion write-up: *Before the Assistant* (`Garcia_Before_the_Assistant.docx`)

**Part of Keystone, and a program of its own.** Keystone lists this terminal
among its programs as *Terminal Matrix*. Keystone's Workshop works through its
workspace mode, and Keystone's chat may run a program here for a model on this
computer, after you have read the program and said yes (see "Running programs
for another page" below). This repository keeps its own version (`VERSION`),
tests and releases, and runs without Keystone: nothing in it needs Keystone.

## How this README is written

The first version's README described a three-engine failover router that the
code did not contain, called a keyword-scoring language detector "AI-powered",
and advertised 100+ languages while nineteen versions were hard-coded. So this
file follows one rule: **every claim names the file that implements it, or the
test that checks it.** Anything not built is marked `PLANNED`.

## What runs where

Every program runs as it was written and takes its input the normal way for its
language: you press EXECUTE and type when the program asks. Nothing is queued
up front and nothing in the source is replaced.

| Program | Where it runs | Reads input with | Implemented in |
|---|---|---|---|
| Python collective (27 challenges), pasted or uploaded Python | this page, Pyodide 314 (CPython 3.14) | `input()` | `src/live/python.worker.js` |
| JavaScript | this page, the browser's own engine in a worker | `prompt()`, Node's `readline`, `process.stdin` | `src/live/js.worker.js` |
| C++ collective (2 tools) | this page, WebAssembly | `cin` | `src/live/wasi.worker.js`, `public/wasm/` |
| Brainfuck | this page | `,` | `src/live/js.worker.js` |
| Java collective (17 projects), and your own Java, C, C++, Rust, TypeScript | your computer, through the local runner | `Scanner`, `scanf`, `cin`, `read_line`, `readline` | `runner/`, `src/live/runner.js` |
| SQL: PostgreSQL in WebAssembly (PGlite), with pgTAP | your computer, through the local runner; the database lives in memory for one run | `\prompt 'text' name`, then `:'name'`, as in psql | `runner/sql-run.mjs` |

**In this page** means the program runs inside the browser and nothing is sent
anywhere. `input()`, `prompt()` and `cin >>` block until you press Enter. Ctrl+C
raises `KeyboardInterrupt` in Python, so the 2018 stopwatch's own handler runs.
The story game's narration is paced one character at a time, as written. The
turtle clock draws in a window that CLOSE dismisses, returning to the menu; the
words in the drawing are also there as text, for a screen reader
(`src/turtle-canvas.js`). Lines typed before the program asks wait for it in
order, empty ones and Ctrl+D (end of input) too, and STOP while Python is still
loading ends the run at once (`src/live/session.js`).

**Through the local runner** means a real compiler or interpreter on your own
machine, connected to the same terminal. A browser cannot compile Java or C, so
those languages need it:

```bash
npm ci
npm run local      # builds the site, then serves it with the runner on http://127.0.0.1:8787
```

The runner lists what it found at start-up and the Language Info panel shows the
same list. EXECUTE pressed before the runner has answered waits for it, five
seconds at most; the button says STOP meanwhile, and pressing it, or going to
another tab, takes the click back (`src/main.js`). On the hosted site, where
there is no runner, the Java tab says so and gives these two commands instead of
failing. With a runner that lacks a language, the page says what that language
needs, or that the runner's settings leave it out; a language that neither the
page nor the runner has, such as Go, is not promised one (`src/runMode.js`).

What the runner adds to a program, and why (the source itself is compiled or
interpreted byte for byte, `runner/sessions.mjs`):

- C and C++ are linked with `runner/unbuffer.c`, one extra file that turns off
  stdio buffering. Without it a program attached to a pipe holds its prompts
  back until 4 KB have piled up.
- MSVC is passed `/D_USE_MATH_DEFINES`, so `M_PI` exists, as it does with GCC
  for C++. For C under an exact standard such as the built-in `c17`, GCC on
  Linux leaves `M_PI` out; the setting `cStandard` takes `gnu17` as well.
- A Java class in a package is started by its full name (`pets.Main`); javac
  puts it in that package's folder (`-d .`). Names may have letters of any
  language, but `java` on Windows takes them in the computer's own code page: on
  a Western one a class `Año` runs, while `Пример` compiles and does not start.
- Node programs are started with `--require runner/node-stdin.cjs`, so a
  script ends when it is finished instead of waiting for Ctrl+D.

Each program runs in a temporary folder of its own, removed when it ends. One
that prints past `maxOutputBytes` is stopped, and nothing past the limit is
kept. Its time limit counts from the request, the compiler's time included.
Closing the runner (Ctrl+C) first ends its programs and removes their folders.
A program that cannot be ended is named in its own terminal, with the number of
its process, and a folder that cannot be removed in the runner's window
(`runner/sessions.mjs`, `tests/unit/stop.test.js`, `tests/unit/sessions.test.js`).

**The runner is not a sandbox.** A program it starts has your user rights, as it
would from your own terminal. What it guards is the door: it listens on
127.0.0.1 only and refuses every request that does not come from the page it
served, carrying the token generated for that launch (`runner/server.mjs`,
checked by `tests/unit/runner.test.js`). A request it cannot read is answered as
such and does not end it, and when its port is taken it says so and stops.

A hosted engine (`supabase/functions/`, `backend/`) is still in the repository
for anyone who deploys the site with their own Piston or Judge0. It cannot wait
for typing, so it is off unless configured, and the page only mentions it then.

## Run it

```bash
npm ci
npm run dev        # http://localhost:5173, cross-origin isolated
```

It takes Node.js 20.19 or newer, or 22.12 or newer; not 21. The unit tests need
22.12, and TypeScript on the local runner needs 23.6, the first Node.js that runs
`.ts` files as they are.

`npm ci` installs exactly what `package-lock.json` pins, each package checked
against its recorded hash, and changes nothing in the lockfile (constraint C10
of `docs/PROJECT-PLAN.md`). `npm run setup:assets` follows automatically on
`dev` and `build`: it copies Pyodide into `public/pyodide/` and downloads the
three wheels ANALYZE needs into `public/wheels/`, checking each against a
pinned SHA-256 (`scripts/copy-pyodide.mjs`, `scripts/fetch-wheels.mjs`,
`scripts/wheels.mjs`).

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

Files under `/pyodide` and `/wasm` keep their names from one version of the
site to the next, so `vercel.json` also has a browser ask whether they changed
before it uses its own copy (`tests/unit/deploy.test.js`).

## Workspace mode

Off unless you start the runner with a workspaces file. It lets one other
program on this computer work in a folder you name: read its files, make one
exact edit, run a check you listed, and undo. Keystone's Workshop uses it as
its hands; the page of this site does not use it at all.

```bash
node runner/server.mjs --workspaces workspaces.json --allow-origin http://localhost:4173
```

It prints a **pairing code**. Type it into the program you want to let in. The
code is this launch's token: it is never written anywhere else, and a new one
is made at every start.

The workspaces file must lie **outside** every workspace, and so must the
runner's settings file and the runner itself: workspace mode does not start
otherwise, so that nothing working inside a workspace can widen its own
permissions. To work on Terminal Matrix itself, name a copy of it.

```json
{
  "workspaces": [
    {
      "name": "keystone-copy",
      "root": "C:/work/keystone-copy",
      "checks": {
        "typecheck": { "title": "TypeScript types", "cwd": "app", "command": "npx", "args": ["tsc", "-b"], "timeoutSeconds": 900 },
        "unit": {
          "title": "One unit test file", "cwd": "app", "command": "npx", "args": ["vitest", "run", "{path}"],
          "pathMustMatch": "^src/[A-Za-z0-9_./-]+\\.test\\.tsx?$", "timeoutSeconds": 900
        }
      }
    }
  ]
}
```

| It will | It will not |
|---|---|
| List a folder, read up to 400 lines of a text file at a time, search text files for a piece of text | Read, list, search, write or show in a diff `.git`, `node_modules`, `target`, `dist`, files named `.env*`, or key files (`*.pem`, `*.key`, `*.pfx`, `id_rsa*`), also when a link inside the workspace leads there |
| Replace a piece of text that occurs **exactly once** in a file (the file's own line endings are kept), or create a new file | Guess: text that is missing or occurs twice is turned down with the count, and the file is not touched |
| Run a check from the file above, with `{path}` replaced by a path that matches `pathMustMatch`, uses only letters, digits and `_ . / -`, and names a file that exists | Run anything that arrives in a request. A command and its arguments are single plain words; there is no shell |
| Undo the last edit of a file, or every edit since it started; show `git diff` when the folder is a git checkout or lies in one | Touch a file it did not edit, commit, push, or leave the folder: paths are checked as written and again after links are followed, and of a larger checkout the diff shows the workspace's part only |

Who may call `/work`: the same rules as `/exec` (this loopback address, this
launch's token, JSON), with requests of up to 1 MiB, and in addition each origin you name with
`--allow-origin`, which then gets cross-origin headers for exactly that origin.
`/exec` gains nothing from the flag.

**A check runs the workspace's own code with your user rights.** Whoever may
edit a file and then run a check can therefore run anything. Use a copy, and
let the calling program show you each edit first.

**One level only.** Every check is started with `KEYSTONE_WORKSHOP_DEPTH=1`. A
runner that finds that variable already set to 1 or more refuses workspace
mode, and a Keystone built or served by a check does not open its Workshop. A
copy that is being worked on cannot start working on a copy of its own.

Set `TCC_GIT` to the full path of `git` if it is not on your `PATH`; without
git the diff is empty and everything else works.

### Connectors (MCP servers)

The same workspaces file may list Model Context Protocol servers, whose tools
the Workshop's planner may then ask for. The runner starts a server on first
use and talks to it over its standard input and output (`runner/connectors.mjs`):

```json
{
  "workspaces": [ ... ],
  "mcpServers": {
    "notes": {
      "title": "Project notes",
      "command": "node",
      "args": ["C:/tools/notes-mcp/server.mjs"],
      "tools": ["search_notes", "read_note"],
      "timeoutSeconds": 60,
      "passEnv": ["NOTES_TOKEN"],
      "env": { "NOTES_LANGUAGE": "en" }
    }
  }
}
```

| It will | It will not |
|---|---|
| Start a server the file lists, with the command and arguments the file gives, when Keystone first asks for its tools. The command is one word looked up on PATH, or the full path of a program | Start anything named in a request, or a server whose program, folder or file arguments lie inside a workspace (the team could change it, then call it), whether an argument is the file alone, `--name=file` or a `file:` address |
| Offer the tools the file lists **by name** (`tools` is required) | Offer a tool the server adds later; offer a listed tool whose description or arguments changed after it was first listed (withheld until the runner restarts) |
| Check arguments against the tool's own schema (names, types, required ones), up to 16 KB | Pass arguments that do not fit, without the server seeing them |
| Return text, cut at 24,000 characters, and name what it left out (pictures, audio) | Answer a server's questions: no sampling, no roots, no elicitation (a ping is answered) |
| Give the server `KEYSTONE_WORKSHOP_DEPTH` one higher, the variables named in `passEnv`, and the plain values in `env` | Give it the runner's other environment, where tokens and keys live |
| Stop waiting after `timeoutSeconds` (60 unless set, at most 600) and tell the server so; run one call at a time per server; restart a server that died on its next use | Keep a message larger than 4 MB: the server is stopped instead |

`GET /work/tools` lists every server's tools (starting the servers);
`POST /work/tools/call` with `{"server", "tool", "arguments"}` makes one call.
Both are under the `/work` rules above. `/work/info` names the servers without
starting them.

**A connector's server runs with your user rights and may reach the
internet.** Keystone offers no connector tool while its Offline mode is on,
asks you before every call, and gives the planner what a tool returns as
data, not as instructions. Prefer an installed server to `npx -y`, which
downloads code at every start. Put secrets in the runner's environment and
name them in `passEnv`; never in the file.

## Running programs for another page (`--allow-exec-origin`)

Off unless you name the page. Keystone's chat uses it, so that a model on this
computer can run a short program here and read what it printed:

```bash
node runner/server.mjs --allow-exec-origin http://localhost:4173
```

The runner prints a **pairing code**, as in workspace mode; type it into
Keystone (Keystone Programs, "Local models in the chat"). That origin may then call
`/exec` the way this site's own page does: `GET /exec/languages`,
`POST /exec/run` with `{"language", "code"}`, then the run's `events`,
`stdin`, `eof` and `kill`. It gets cross-origin headers for exactly that origin
and still needs this launch's token, the loopback Host and JSON; every other
origin is refused as before (`tests/unit/execorigin.test.js`). `--allow-origin`
does not open `/exec`, and `--allow-exec-origin` does not open `/work`. Both may
be given to one runner.

A run may bring a time limit of its own: `"seconds": 60` stops it a minute
after it was asked for, compiling included. The runner keeps that limit itself,
so it holds when the page that asked is closed meanwhile. It can only shorten
`runMinutes`; the answer's `seconds` says which limit holds, and a value that is
not a whole number from 1 to 86,400 is refused (422) rather than passed over.

**A program run this way has your user rights**, like every program the runner
starts. Keystone shows you each program before it runs and runs it only when
you say yes, and it offers no runs while its Offline mode is on.

## Settings

Everything above has a built-in value, kept in the code, and the runner and the
page behave exactly as before until somebody changes one.

### The runner

Every flag is also a setting (`runner/settings.mjs`). The strongest place that
names a setting wins:

```
built-in < policy "defaults" < settings file < TCC_RUNNER_* variable < flag < policy "enforced"
```

A variable that is set to nothing counts where nothing is a value: a path is
off, a list of origins has none, a command is looked for on PATH. For a number,
a choice or `languages` it is as if the variable were not set.

```bash
npm run runner -- --help             # every option, what it takes, its built-in value and variable
npm run runner -- --print-config     # every setting's value and where it came from (--json too)
npm run runner -- --max-sessions 8 --languages python,java,c --cpp-standard c++20
```

The settings file is `~/.terminal-code-collective/settings.json`, or the file
named with `--config` or `TCC_CONFIG`:

```json
{
  "maxSessions": 8,
  "runMinutes": 30,
  "pythonCommand": "C:/Python312/python.exe",
  "execOrigins": ["http://localhost:4173"]
}
```

| Setting | Built-in | What it does |
|---|---|---|
| `port` | 8787 | the port on 127.0.0.1 (0: any free one); `TCC_RUNNER_PORT` as before |
| `maxSessions` | 4 | programs running at once |
| `runMinutes` / `idleMinutes` / `compileSeconds` | 60 / 15 / 120 | when a program, an idle program and a compiler are stopped |
| `maxSourceBytes` / `maxOutputBytes` / `maxStdinBytes` | 1,000,000 / 4,000,000 / 65,536 | the largest program, its output, one typed line. Each request is read only up to what it carries allows: a program six times the source limit plus 4 KB, a line of input six times the input limit plus 4 KB (JSON may write one byte as six), eof and kill 16 KB |
| `languages` | all | the languages offered; one left out is reported as turned off, not as missing |
| `pythonCommand`, `javaCommand`, `javacCommand`, `cCommand`, `cppCommand`, `rustcCommand` | empty (look for one) | the toolchain to use; when named, it is the only one tried, and the runner says if it does not answer. A path is made whole from the folder of the file that names it (from where the runner starts, for a flag or a variable); a bare name is looked up on PATH. `cl` alone names Visual Studio's compiler, found through vswhere; a path to `cl.exe` is refused, since it cannot run without Visual Studio's environment |
| `cStandard` / `cppStandard` / `rustEdition` | c17 / c++17 / 2021 | passed as `-std=` (MSVC: `/std:`) and `--edition`. Visual Studio's cl takes c11 (`/std:c11`), c2x and c23 (`/std:clatest`), and c17 as its own C mode, as before; it has no switch for c89 or c99, so C is not offered with cl for those, and the runner says why |
| `workspaces`, `allowOrigins`, `execOrigins` | off | the same as `--workspaces`, `--allow-origin`, `--allow-exec-origin` |

**For whoever runs the computer**, a policy file sets what everyone starts
from (`defaults`) and what nobody can change (`enforced`):

- Windows: `C:\Program Files\terminal-code-collective\policy.json`, a fixed
  place: nothing in the environment moves it, since whoever starts the runner
  sets the environment. When `%ProgramFiles%` names another folder, the file
  there is read too, as a weaker policy: it may add a limit, never lift one
  the machine's policy sets.
- macOS: `/Library/Application Support/terminal-code-collective/policy.json`
- elsewhere: `/etc/terminal-code-collective/policy.json`
- and `TCC_POLICY` may name one more, weaker than the machine's.

Only an administrator can write to the first three, which is what makes a
policy there the administrator's. `C:\ProgramData` is not used: every user of
the computer may create a folder in it, and a policy can name the program that
runs as Python for everybody else.

A path in a policy is read from that policy file's own folder.

```json
{ "defaults": { "maxSessions": 2 }, "enforced": { "execOrigins": [], "workspaces": "" } }
```

A policy is used whole or not at all. One that cannot be read, is not a JSON
object, holds anything but `defaults` and `enforced`, holds a name twice (JSON
would keep only the last), or enforces a setting that does not exist or a value
that is not valid stops the runner with exit code 2, naming the file and why,
and so does a `TCC_POLICY` file that is not there: running without it would
drop its limits. `--help` still shows. A policy default that is not valid is
passed over and named, since a default limits nothing.

A flag that asks for something the policy enforces stops the runner with exit
code 2 and says why ("the administrator's policy sets execOrigins to (none),
so it cannot be http://localhost:4173"). A file or variable that does is passed
over, and so is any value in them that is not valid: the runner names it at
start ("settings: ... (not used)") and uses the next place down. A flag with a
value that is not valid, or an option the runner does not have, stops it.
`TCC_RUNNER_TOKEN`, when set, must be 16 to 256 letters, digits, `-` or `_`,
since the page carries it. `GET /exec/languages` reports every limit in force.

### The page

**SETTINGS** in the terminal's header changes the terminal's text size and
color, the lines it keeps, the cursor blink, the editors' text size, the Matrix
rain and the glitch, shake and sparks. Your choices are kept in this browser
(`src/siteSettings.js`). The rain and the effects are on `auto` unless you
choose: they stay still when your system asks for reduced motion.

Whoever deploys the site may put a `tcc-settings.json` next to `index.html`
(in `public/` before a build, or in `dist/`):

```json
{ "defaults": { "terminalFontSize": 16 }, "enforced": { "matrixRain": "off" } }
```

The strongest place wins: built-in < the site's defaults < yours < the site's
enforced values, which the window shows locked. Without the file, nothing
changes. A value the site enforces that is not valid still locks the setting,
at the value below yours (the site's default or the built-in one), and the
window says so. A file that is there but cannot be used (an error status, no
answer, a body that is not JSON) is named in the window and the console, and
its settings are not used; a 404, or an index page in its place, means there
is none.

A change is made to what the browser keeps at that moment, so a change made in
another tab is not undone, and an open tab takes another's changes at once.
When the browser does not keep a change or a reset, the window says so. While
the window is open the rest of the page is inert and Tab stays inside it;
closing it gives focus back to SETTINGS.

## Rails (milestone M0 of `docs/PROJECT-PLAN.md`)

The plan for an opt-in assistant (ADR-009, accepted) keeps the site as it is
in a **Classic** lane that stays AI-free, and puts any assistant in an
**Assist** lane under `src/assist/`, which does not exist yet. These checks
come first, before any of it is written:

```bash
npm run build:classic   # the Classic lane (VITE_ASSIST=off, from .env.classic); writes the SBOM after
npm run check:ai-free   # proves that build AI-free; exit 1 names each finding
npm run licences        # checks the SBOM against the licence allowlist
make rails              # the rails tests, then all three
```

| Check | What fails it | File |
|---|---|---|
| The build guard | in the Classic lane, a chunk of the page or of a worker that holds a module under `src/assist/` or a denylisted package (19 names and scopes: the Vercel AI SDK, the OpenAI, Anthropic, Google and Mistral SDKs, WebLLM, Transformers.js, ONNX Runtime, wllama, MCP, Ollama, LangChain, node-llama-cpp). Before that, `npm run build:classic` itself refuses to start when a `VITE_ASSIST` in the environment or in `.env.classic.local` would override `.env.classic` | `lanePlugin` and `laneOfBuild` in `scripts/ai-free.mjs`, on the page and the workers by `vite.config.js` |
| `check:ai-free` | in the built files, any of 24 strings those packages and the providers' APIs leave behind, or a denylisted Python package that ships or is named in the wheel manifest (Pyodide's package list names `openai`, which counts only if its file is in the build; it is not); in the sources and in `public/`, which every build copies as it is, anything outside `src/assist/` that loads it, except one dynamic `import()` in `src/main.js`. A build not marked Classic is refused (exit 2) | `scripts/check-ai-free.mjs`, `scripts/ai-free.mjs` |
| SBOM | written after every build to `build-reports/sbom.cdx.json` (CycloneDX 1.5): npm's own SBOM of the lockfile, the three wheels with their SHA-256, and the WebAssembly C++, whose hash must match `public/wasm/BUILDINFO.json` | `scripts/sbom.mjs` |
| Licences | a shipped component under anything but MIT, BSD-*, Apache-2.0, ISC, 0BSD, Unlicense, CC0-1.0, Zlib, or MPL-2.0 for a component used unchanged (Pyodide and the pathspec wheel, each named with how it is used); AGPL, SSPL, BUSL, FSL, Elastic and Commons Clause are blocked. Packages used only in development are listed, never failed | `scripts/licences.mjs`, `scripts/check-licences.mjs` |
| Known vulnerabilities | OSV-Scanner on `package-lock.json` and the three wheels: any known vulnerability fails. It must first flag a planted vulnerable lockfile | `.github/workflows/rails.yml` |
| OpenSSF Scorecard | weekly and on every push to `main`; it reports and does not block | `.github/workflows/scorecard.yml` |
| Dependabot | npm and GitHub Actions, weekly, each new release held back 7 days | `.github/dependabot.yml` |
| REPO-INDEX links | every link of `docs/REPO-INDEX.md` checked against the GitHub API once a quarter | `.github/workflows/verify-index.yml`, `scripts/verify-index.py` |

`.github/workflows/rails.yml` runs the rails tests, the Classic build,
`check:ai-free`, the licence check and OSV-Scanner on every pull request, and the
type check and every unit test on Linux with the real compilers and interpreters.
The browser checks and the coursework matrix are not in CI yet; they run on a
machine with a browser and the toolchains (see Tests). The rules an Assist lane
would have to keep, for keys, consent and logging, are in
`docs/SECURITY-ASSIST.md`.

## Tests

```bash
npm test                 # strict type-check + 436 unit tests
npm run test:rails       # the 89 tests of the M0 rails alone, in about 5 seconds
npm run test:e2e         # 24 checks in headless Chromium against a preview (needs Playwright)
npm run build && npm run test:matrix   # all 46 coursework programs, typed through the real page
```

| What is checked | File |
|---|---|
| Every one of the 46 coursework programs, answered a line at a time in the page: Python 1–27 and C++ 1–2 in the browser, Java 1–17 through the runner. Where a program draws no random numbers and native CPython prints the same thing twice, the page must print all of it, in order | `tests/e2e/matrix.e2e.mjs`, `tests/coursework/scripts.mjs` |
| One freshly written program per language (Python, JavaScript, Java, C, C++, Rust, TypeScript) prints a prompt, waits, and reads the typed line | `tests/e2e/matrix.e2e.mjs`, `tests/unit/runner.test.js` |
| Who may reach the runner: token, loopback Host (without a port on port 80, as browsers send it), same-origin, JSON only, size limits, no cross-origin headers, no path traversal, no inherited secrets; an address that cannot be read, or a file that goes away while it is sent, costing one answer and not the runner | `tests/unit/runner.test.js` |
| Workspace mode: only the named origin, nothing outside the workspace or in its closed parts (also through a link, or one that leads nowhere yet), edits exact and undoable, two that arrive together both kept, a file another program made meanwhile left alone, only listed checks with checked words, time limits, one level deep; of a larger checkout only the workspace's changes shown, and never a closed file's; no start while the workspaces file, the settings file or the runner itself lies in a workspace | `tests/unit/workspace.test.js` |
| Connectors: started only when asked, only listed tools of listed servers, arguments checked before the server sees them, text only and limited, a changed tool withheld, no secrets and one level of depth for the server, no questions answered but ping, a server that hangs, floods or dies dealt with, `.cmd` shims given plain words only, no program or file of a workspace accepted however it is spelled | `tests/unit/connectors.test.js` (with a fake MCP server written by the test) |
| Runs for another page: only the origin named with `--allow-exec-origin`, with headers for exactly it, still behind the token and the loopback Host; a run's output, exit code and refusals readable by it; a run's own time limit kept by the runner, only ever shorter than `runMinutes`, and refused when it is not one; `--allow-origin` alone opens no `/exec`; a malformed origin stops the start, and a started runner says who can reach it | `tests/unit/execorigin.test.js` |
| The runner's settings: built-in values unchanged, each place beating the one below, the policy enforcing and a flag against it refused, bad values passed over and named, every limit, language, command, standard and edition reaching the runner, and a token that could change the page refused. A policy that cannot be used whole stops the runner; the machine's policy is in one fixed place where an ordinary user cannot make one (its folder's real permissions are read), and the one under `%ProgramFiles%` can only add limits; a policy that holds a name twice is refused; paths are read from the folder of the file that names them; each request is sized by what it carries; two programs started at once cannot pass `maxSessions` together; `cl` is used only when named alone, and never for a C standard it has no switch for; a port that is taken is said in words | `tests/unit/settings.test.js` |
| Stopping a program: one `taskkill` at a time however often it is asked, up to five tries for one that does not end, and its process named when none helped; a program that prints without end stopped once, with nothing past the limit kept; a run ended although something its program left behind still holds its output, and on Linux and macOS that ended too; the runner closed only after its programs have ended and their folders are gone | `tests/unit/stop.test.js`, `tests/unit/runner.test.js` |
| A run from its request on: counted and under its time limit before its folder is there, never started once it was stopped, no program after a stopped compiler, nothing new while the runner closes, a folder that cannot be made or removed said | `tests/unit/sessions.test.js` |
| SQL without a database: typed values quoted, a script cut into statements (comments inside comments, dollar quotes with any name), the line an error is reported on, tables as psql prints them | `tests/unit/sqlrun.test.js` |
| The page's settings: built-in values matching the old look, the site's defaults, yours, the site's enforced values, a browser that keeps nothing. A value the site enforces that is not valid still locks; a site file that fails is named; a change is made to what the browser keeps now | `tests/unit/sitesettings.test.js` |
| The WebAssembly C++ matches a native build on both tools (g++, clang++ or MSVC), and exits cleanly on end of input | `tests/unit/wasi.test.js` |
| The site embeds the canonical coursework exactly, not a rewrite, and the generated files name no folder of the machine that made them | `tests/unit/codedata.test.js` |
| Router failover, circuit breaker, timeouts, request validation, CORS, rate limit, an engine's answer that is not one passed on to the next engine (hosted engine) | `tests/unit/router.test.ts` |
| What the page does between you and a program: lines and Ctrl+D typed early kept in order for the page's programs and the runner's, a line the runner refuses costing neither the program's output nor what is typed after it, STOP while Python loads, what Enter does while nothing runs, where each language runs and why one cannot, two uploads that finish out of order, EXECUTE before the runner has answered, the turtle window for someone who cannot see it | `tests/unit/session.test.js`, `tests/unit/page.test.js` |
| The language of a pasted or uploaded program, SQL among them, whatever comments it starts with | `tests/unit/detector.test.js` |
| The files a deployment uses: how long a browser may keep each folder, the engines' key asked for before anything is passed on, the WebAssembly build's checksums on Linux and macOS | `tests/unit/deploy.test.js` |
| Stdin channel encoding, end of input, interrupt semantics, interruptible sleep | `tests/unit/channel.test.js` |
| Turtle stand-in geometry, text, timers and mainloop | `tests/unit/turtle.test.js` |
| Ruff catches the D2 pattern; the repaired collective is clean | `tests/unit/analysis.test.js` |
| Live input, Ctrl+C, pacing, turtle, C++ in a worker, JavaScript `prompt` and `readline`, lines and Ctrl+D typed early, STOP while Python loads, the same file chosen twice, EXECUTE before the runner has answered and that click taken back, the keyboard returned after a drawing is closed, Brainfuck, ANALYZE without network, SETTINGS kept after a reload with a site's value locked; SETTINGS keeping Tab inside and giving focus back, its small text at 4.5:1 or better, a change in another tab kept, a failed reset reported, a site's invalid enforced value still locked and a failing site file named; the runner's language names shown as text, never as markup | `tests/e2e/live.e2e.mjs` |
| The rails: the lane each mode builds and the guard on the page and every worker; the guard in real Vite builds (a planted `openai` package and an import of Assist code each fail the build; Assist's dynamic `import()` is dropped from the Classic build and kept in the full one); every signature, denylisted package and Python package planted in a build; each way of loading `src/assist/` from outside it; the commands' exit codes; the licence rules (SPDX OR, AND and WITH; blocked, unlisted, missing and unreadable licences; MPL-2.0 only where it ships unchanged); what the SBOM adds, and a WebAssembly file its record does not describe refused | `tests/unit/rails.test.js` |

Measured on Windows 11 with Python 3.12, JDK 21, MSVC 2022, Rust 1.98 and
Node 24 (21 November 2026): 87 of 87, 13 of 13, and 53 of 53. A toolchain that
is not installed is reported as SKIP by the matrix, never as a pass. With
workspace mode (1 December 2026) the unit tests are 134 of 134; the two
browser suites were not run again for it, since the page does not change.
With SQL and connectors (2 December 2026) they are 179 of 179, the connector
tests among them caught all 22 deliberate breakages of `runner/connectors.mjs`
tried on them, and the connectors were run against a server built on the
official MCP SDK (1.32.1): started, listed, called, and refused bad arguments.
With runs for another page (3 December 2026, version 3.1.0) they are 187 of
187; six of the eight new tests fail on the runner before the change, and the
other two check that nothing else was opened. With the check that the
generated files name no folder of the machine that made them (also 3 December;
it fails on the files as they were) they are 188 of 188. With settings
(8 December 2026, version 3.2.0) the unit tests are 223 of 223, the browser
checks 14 of 14, and the coursework matrix 52 of 53: python-11 is a game in
which the computer chooses at random, and the two native runs it is compared
with chose alike that time while the page did not. Run alone three times
afterwards, it passed each time as a program whose output varies. With the
fixes from the bot reviews of that version (also 8 December, still 3.2.0)
the unit tests are 247 of 247, the browser checks 18 of 18 and the matrix 53
of 53; each fix was switched off in turn, and the unit tests caught 33 of
33 such breakages, the browser checks 13 of 13. With the M0 rails (9 December
2026, still 3.2.0) the unit tests are 333 of 333, 86 of them the rails tests,
and the browser checks 18 of 18 on the Classic build and on the full one,
whose files the output check also reads clean. Each check of the rails was
switched off in turn, and the rails tests caught 60 of 60 such breakages. The
coursework matrix was not run again: the page changed only in its lane mark
and in two setup hints shown when there is no runner, which the matrix never
reaches. On 13 December two review findings were fixed: `npm run
build:classic` now refuses a `VITE_ASSIST` that the environment or
`.env.classic.local` sets over `.env.classic` (tried for real, it stops before
building), and the import rule also reads `public/`. The unit tests are 336 of
336, 89 of them the rails tests, and with each fix undone the new tests fail
(3 of 3). With the fixes of 21 December 2026 (version 3.2.1: 21 suggestions of
the review bots that were still true, what a second reading found beside them,
two defects that only the first run on Linux showed, and the bots' comments on
these fixes) there are 415 unit tests; on Windows one of them, which needs bash,
is skipped and the others pass. The browser checks are 24 of 24 and the matrix
53 of 53, none skipped. Each fix was switched off in turn: the unit tests
noticed 100 of 100 such breakages, the browser checks 11 of 11. A reading of the
whole repository for gaps (23 December, still 3.2.1) brought 21 more tests, 436
in all; 19 of the 21 fail on the runner and the page as they were, and with each
fix switched off in turn the tests noticed 34 of 34 such breakages. The browser
checks and the matrix were not run again for it; the page's new messages were
looked at in a browser, with stand-ins for its editor and terminal.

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
runner/             the local runner: languages, sessions, settings, and workspace mode (workspaces.mjs)
src/siteSettings.js the page's settings: built-in values, the site's file, yours
src/runMode.js      where each language runs; src/inputBox.js: what the input box does with a line
supabase/functions/ tier 2: edge function and the shared router
backend/            docker compose for Piston, Judge0, Caddy, Uptime Kuma
scripts/            asset setup, code generation, sync, wasm build, language check; the M0 rails
                    (ai-free, check-ai-free, sbom, licences, check-licences, wheels) and the
                    REPO-INDEX verifier (verify-index.py)
docs/adr/           nine architecture decision records (ADR-009 is accepted)
docs/PROJECT-PLAN.md      milestones M0–M9 with exit criteria, risks and decisions
docs/REPO-INDEX.md        the repositories the plan draws on, with licence and status
docs/SECURITY-ASSIST.md   the rules an Assist lane must keep: keys, consent, logging
.github/            CI: the rails, OpenSSF Scorecard, the quarterly index check; Dependabot
build-reports/      not committed: the SBOM of the last build, the licence ledger, the AI-free report
```

## Not built

- `PLANNED` Tier 3: an interactive terminal on the server for languages that
  cannot run in a browser (ADR-002, ADR-004). Python and C++ no longer need it.
- `PLANNED` Java inside the browser page (TeaVM). Today Java runs live through the
  local runner, and is unavailable on the hosted site.
- PowerShell is left out on purpose: run through pipes, `Read-Host` does not print
  its prompt, and printing a prompt and then waiting is the point. Bash too: on
  Windows it is WSL's, which needs a Linux distribution installed, and `read -p`
  hides its prompt in a pipe the same way. Both can still run as a workspace
  check (`"command": "powershell", "args": ["-NoProfile", "-File", "check.ps1"]`).
- SQL runs a script the way `psql -v ON_ERROR_STOP=1 -f` does: each result as a
  table, the first error with its line, and nothing after it. Only `\prompt` and
  `\echo` of psql's backslash commands are understood; a typed value goes in
  quoted (`:'name'`, `:"name"`), never raw, so typed text cannot become SQL.
  `E'...'` strings with backslash escapes are not followed when looking for
  `:'name'` and semicolons.
- `PLANNED` Go, Ruby and other toolchains for the runner. Each needs an entry in
  `runner/languages.mjs` and a typed-input test; none is listed until it has both.
- `PLANNED` clang-tidy, cppcheck and PMD as backend analyzers.
- `PLANNED` Repository import by URL with secret scanning (Gitleaks CLI).
- `PLANNED` (ADR-009, accepted) The Assist lane: an opt-in, Cursor-class
  assistant (chat, inline edit with diff review, an agent with checkpoints,
  Tab completion) that uses the user's own cloud keys or local models. The
  Classic lane stays AI-free. Plan and exit criteria: `docs/PROJECT-PLAN.md`.
- The turtle stand-in ignores keyboard and mouse events and does not draw the
  turtle's shape. Nothing in the coursework uses either.

## Licenses

MIT — see `LICENSE`. Pyodide (MPL-2.0) is served unmodified. Judge0 (GPL-3.0)
runs as a separate service and is never vendored (ADR-003). The analysis
wheels are MIT, BSD-2-Clause and MPL-2.0. `npm run licences` checks every
component the site ships against the plan's allowlist (see Rails).
