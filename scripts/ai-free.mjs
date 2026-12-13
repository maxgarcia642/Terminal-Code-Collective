/**
 * ai-free.mjs — the rules of the Classic lane (ADR-009; docs/PROJECT-PLAN.md
 * §3 and milestone M0).
 *
 * Classic is the lane that `npm run build:classic` builds, and the default
 * experience. It is AI-free: no model, inference runtime, provider SDK or
 * completion call (constraint C1a). Three checks hold it to that, and all
 * three live in this file:
 *
 * - lanePlugin() is a Vite plugin, used by vite.config.js for the page and
 *   for its workers. It writes the lane into index.html
 *   (<meta name="tcc-lane" content="classic">) and, in the Classic lane,
 *   fails the build when a chunk holds a denylisted package or any module
 *   under src/assist/. laneOfBuild() makes sure `vite build --mode classic`
 *   is that lane: it refuses a VITE_ASSIST that the environment or
 *   .env.classic.local sets over .env.classic.
 * - scanDist() reads every file of a finished build for the strings those
 *   packages and the providers' APIs leave behind, and every Python package
 *   file for a denylisted name. scripts/check-ai-free.mjs runs it on dist/.
 * - scanSources() is the import rule: nothing outside src/assist/ may load
 *   it, except one dynamic import() in src/main.js, which the Classic build
 *   drops. The plan names an ESLint rule for this; TCC has no ESLint, so the
 *   rule is kept here, with no new dependency.
 *
 * tests/unit/rails.test.js plants each kind of breach and checks that it is
 * caught.
 */
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

/** The lane of a build: "classic" when VITE_ASSIST is "off", otherwise "full". */
export function laneFromEnv(env) {
  return env?.VITE_ASSIST === "off" ? "classic" : "full";
}

/**
 * The lane of a build in `mode`, from the env Vite loaded for it. Mode
 * "classic" (`npm run build:classic`) must be the Classic lane. Its
 * .env.classic sets VITE_ASSIST=off, but Vite lets a VITE_ASSIST already in
 * the environment, or one in .env.classic.local, win over that file. Built
 * anyway, that would be the full site under the Classic name with the guard
 * off, so it is refused.
 */
export function laneOfBuild(mode, env) {
  const lane = laneFromEnv(env);
  if (mode === "classic" && lane !== "classic") {
    throw new Error(
      `tcc-lane: \`vite build --mode classic\` needs VITE_ASSIST=off, but VITE_ASSIST is ${JSON.stringify(env?.VITE_ASSIST ?? null)}. ` +
        "A VITE_ASSIST set in the environment or in .env.classic.local overrides .env.classic; unset it and build again.",
    );
  }
  return lane;
}

/**
 * npm packages that may not be in a Classic chunk. A name that ends in "/" is
 * a whole scope. Each is matched as a node_modules folder in the path of a
 * bundled module. The first ten are the plan's list; the rest are other
 * provider SDKs and model runtimes.
 */
export const NPM_DENYLIST = [
  "ai", // the Vercel AI SDK
  "@ai-sdk/",
  "openai",
  "@anthropic-ai/",
  "@google/genai",
  "@mlc-ai/", // WebLLM
  "@huggingface/transformers",
  "onnxruntime-web",
  "wllama",
  "@modelcontextprotocol/",
  "@wllama/",
  "@google/generative-ai",
  "@xenova/transformers",
  "onnxruntime-common",
  "ollama",
  "langchain",
  "@langchain/",
  "@mistralai/",
  "node-llama-cpp",
];

/** Python packages that may not ship, by their normalized (PEP 503) names. */
export const PYTHON_DENYLIST = [
  "openai",
  "anthropic",
  "google-genai",
  "google-generativeai",
  "transformers",
  "torch",
  "onnxruntime",
  "llama-cpp-python",
  "litellm",
  "mcp",
  "langchain",
  "ollama",
];

/**
 * Strings that the denylisted packages and the providers' APIs leave in built
 * output. None of them occurs in a clean Classic build (checked on 8 December
 * 2026, `npm run build:classic`). The plan's bare `ai/` is not among them: it
 * occurs by chance in the compressed bytes of a wheel. The `ai` package is
 * caught instead by its module path (lanePlugin) and by its error marker.
 */
export const SIGNATURES = [
  { text: "@ai-sdk/", what: "Vercel AI SDK" },
  { text: "vercel.ai.error", what: "Vercel AI SDK error marker (package ai)" },
  { text: "@anthropic-ai/", what: "Anthropic SDK" },
  { text: "@google/genai", what: "Google Gen AI SDK" },
  { text: "@google/generative-ai", what: "Google Generative AI SDK" },
  { text: "@mlc-ai/web-llm", what: "WebLLM" },
  { text: "binary-mlc-llm-libs", what: "WebLLM model libraries" },
  { text: "@huggingface/transformers", what: "Transformers.js" },
  { text: "transformers.js/", what: "Transformers.js" },
  { text: "onnxruntime-web", what: "ONNX Runtime Web" },
  { text: "onnxruntime-common", what: "ONNX Runtime" },
  { text: "wllama", what: "wllama (llama.cpp in WebAssembly)" },
  { text: "@modelcontextprotocol/", what: "Model Context Protocol SDK" },
  { text: "notifications/initialized", what: "Model Context Protocol handshake" },
  { text: "litellm", what: "LiteLLM" },
  { text: "openai", ignoreCase: true, what: "OpenAI SDK or API" },
  { text: "api.anthropic.com", what: "Anthropic API host" },
  { text: "generativelanguage.googleapis.com", what: "Gemini API host" },
  { text: "api.mistral.ai", what: "Mistral API host" },
  { text: "openrouter.ai", what: "OpenRouter API host" },
  { text: "chat/completions", what: "chat completion endpoint" },
  { text: "v1/completions", what: "completion endpoint" },
  { text: ":11434", what: "Ollama's port" },
  { text: "/api/generate", what: "Ollama's generate endpoint" },
];

/**
 * Files that list packages without shipping them. Pyodide's lock file names
 * every package Pyodide can load, openai among them; only the files of the
 * packages are what would ship. So the denylisted entries are taken out and
 * checked against the files in the build, and the rest is read as text.
 */
export const CATALOGS = ["pyodide/pyodide-lock.json"];

/**
 * Folders and files the import rule reads, from the repository root. public/
 * is among them because Vite copies it into every build as it is.
 */
export const SOURCE_ROOTS = ["src", "runner", "scripts", "tests", "supabase", "public", "index.html", "vite.config.js"];

const toPosix = (path) => String(path).split(sep).join("/").replace(/\\/g, "/");
const fold = (path) => (process.platform === "win32" ? path.toLowerCase() : path);
export const normalizePython = (name) => String(name).toLowerCase().replace(/[-_.]+/g, "-");
const PYTHON_DENIED = new Set(PYTHON_DENYLIST.map(normalizePython));
const PYTHON_ARCHIVE = /\.(?:whl|zip|tar|tgz|tar\.gz)$/i;

function* walk(dir, skip = new Set(), seen = new Set()) {
  const real = realpathSync(dir);
  if (seen.has(real)) return;
  seen.add(real);
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const path = join(dir, entry.name);
    const isDir = entry.isDirectory() || (entry.isSymbolicLink() && statSync(path).isDirectory());
    if (isDir) yield* walk(path, skip, seen);
    else yield path;
  }
}

/**
 * Why a bundled module may not be in a Classic chunk, or null when it may.
 * `assistDir` is the src/assist/ folder, in forward slashes, ending in "/".
 */
export function forbiddenModule(id, assistDir) {
  const path = toPosix(String(id).replace(/^\0+/, "").split("?")[0]);
  if (assistDir && fold(path).startsWith(fold(assistDir))) return "Assist code (src/assist/)";
  for (const name of NPM_DENYLIST) {
    const folder = name.endsWith("/") ? name : `${name}/`;
    if (path.includes(`/node_modules/${folder}`)) return `the denylisted package ${name.endsWith("/") ? `${name}*` : name}`;
  }
  return null;
}

/**
 * The Vite plugin of the two lanes. `lane` is "classic" or "full"; `root` is
 * the repository root, where src/assist/ would be.
 */
export function lanePlugin({ lane, root }) {
  const assistDir = `${toPosix(resolve(root, "src", "assist"))}/`;
  return {
    name: "tcc-lane",
    transformIndexHtml() {
      return [{ tag: "meta", attrs: { name: "tcc-lane", content: lane }, injectTo: "head" }];
    },
    generateBundle(_options, bundle) {
      if (lane !== "classic") return;
      const problems = [];
      let modules = 0;
      for (const output of Object.values(bundle)) {
        if (output.type !== "chunk") continue;
        const ids = output.moduleIds ?? Object.keys(output.modules ?? {});
        modules += ids.length;
        for (const id of ids) {
          const why = forbiddenModule(id, assistDir);
          if (why) problems.push(`${output.fileName}: ${why} (${toPosix(id)})`);
        }
      }
      if (modules === 0) {
        this.error("tcc-lane: the Classic guard found no modules in this bundle, so it would have proved nothing");
      }
      if (problems.length) {
        this.error(`tcc-lane: a Classic build may not contain AI code (ADR-009, constraint C1a):\n  ${problems.join("\n  ")}`);
      }
    },
  };
}

/**
 * The lane a build was made for, from its index.html: "classic", "full", ""
 * when index.html carries no lane, or null when there is no index.html.
 */
export function readLane(distDir) {
  const index = join(distDir, "index.html");
  if (!existsSync(index)) return null;
  const html = readFileSync(index, "utf8");
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (/\bname\s*=\s*["']tcc-lane["']/i.test(tag)) return tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i)?.[1] ?? "";
  }
  return "";
}

const excerpt = (text, at, length) =>
  JSON.stringify(text.slice(Math.max(0, at - 30), at + length + 30).replace(/[^\x20-\x7e]/g, "."));

function stringFindings(file, buf) {
  const text = buf.toString("latin1");
  let lower;
  const found = [];
  for (const sig of SIGNATURES) {
    const hay = sig.ignoreCase ? (lower ??= text.toLowerCase()) : text;
    const needle = sig.ignoreCase ? sig.text.toLowerCase() : sig.text;
    let at = hay.indexOf(needle);
    if (at < 0) continue;
    const first = at;
    let count = 0;
    while (at >= 0) {
      count += 1;
      at = hay.indexOf(needle, at + needle.length);
    }
    found.push({
      kind: "string",
      file,
      detail: `${sig.what}: "${sig.text}" ${count} time(s), first at byte ${first}: ${excerpt(text, first, needle.length)}`,
    });
  }
  return found;
}

function manifestFindings(file, buf) {
  let manifest;
  try {
    manifest = JSON.parse(buf.toString("utf8"));
  } catch {
    return [{ kind: "python-package", file, detail: "the wheel manifest is not JSON, so its wheels could not be checked" }];
  }
  return (manifest?.wheels ?? [])
    .filter((wheel) => PYTHON_DENIED.has(normalizePython(wheel?.name ?? "")))
    .map((wheel) => ({ kind: "python-package", file, detail: `names the denylisted wheel ${wheel.name}` }));
}

function readCatalog(file, buf, distDir) {
  let catalog;
  try {
    catalog = JSON.parse(buf.toString("utf8"));
  } catch {
    return null;
  }
  if (!catalog || typeof catalog.packages !== "object" || catalog.packages === null) return null;
  const notes = [];
  const findings = [];
  const folder = dirname(join(distDir, file));
  const rest = { ...catalog, packages: { ...catalog.packages } };
  for (const [key, entry] of Object.entries(catalog.packages)) {
    const name = normalizePython(entry?.name ?? key);
    if (!PYTHON_DENIED.has(name)) continue;
    delete rest.packages[key];
    const fileName = typeof entry?.file_name === "string" ? entry.file_name : "";
    if (fileName && existsSync(join(folder, fileName))) {
      findings.push({ kind: "python-package", file, detail: `lists ${name}, and its file ${fileName} is in the build` });
    } else {
      notes.push(`${file} lists ${name}; its file${fileName ? ` ${fileName}` : ""} is not in the build`);
    }
  }
  findings.push(...stringFindings(`${file} (its other entries)`, Buffer.from(JSON.stringify(rest), "utf8")));
  return { notes, findings };
}

/**
 * Read every file of a build. Returns the number of files and bytes read, the
 * findings (each with its file) and notes (catalog entries that do not ship).
 */
export function scanDist(distDir) {
  const findings = [];
  const notes = [];
  let files = 0;
  let bytes = 0;
  for (const path of walk(distDir)) {
    const file = toPosix(relative(distDir, path));
    const buf = readFileSync(path);
    files += 1;
    bytes += buf.length;
    const base = file.split("/").pop();
    if (PYTHON_ARCHIVE.test(base)) {
      const name = normalizePython(base.split("-")[0]);
      if (PYTHON_DENIED.has(name)) findings.push({ kind: "python-package", file, detail: `the Python package ${name} is denylisted` });
    }
    if (file === "wheels/manifest.json") findings.push(...manifestFindings(file, buf));
    if (CATALOGS.includes(file)) {
      const read = readCatalog(file, buf, distDir);
      if (read) {
        notes.push(...read.notes);
        findings.push(...read.findings);
        continue;
      }
      notes.push(`${file} could not be read as a catalog, so it was read as text`);
    }
    findings.push(...stringFindings(file, buf));
  }
  return { files, bytes, findings, notes };
}

const SOURCE_FILE = /\.(?:[cm]?[jt]sx?|html)$/i;
const SKIP_DIRS = new Set(["node_modules", "dist", ".git"]);
const PATTERNS = [
  { kind: "import", re: /\b(?:import|export)\b[^'"`;]*?\bfrom\s*(['"])([^'"\n]+)\1/g },
  { kind: "import", re: /\bimport\s*(['"])([^'"\n]+)\1/g },
  { kind: "dynamic import()", re: /\bimport\s*\(\s*(['"`])([^'"`\n]+)\1\s*[,)]/g },
  { kind: "new URL()", re: /\bnew\s+URL\s*\(\s*(['"`])([^'"`\n]+)\1\s*,\s*import\.meta\.url/g },
  { kind: "require()", re: /\brequire\s*\(\s*(['"`])([^'"`\n]+)\1\s*\)/g },
  { kind: "HTML", re: /<(?:script|link)\b[^>]*?\b(?:src|href)\s*=\s*(['"])([^'"]+)\1/gi },
];

function resolveSpecifier(spec, file, root) {
  const clean = spec.split(/[?#]/)[0];
  if (clean.startsWith("./") || clean.startsWith("../")) return resolve(dirname(file), clean);
  if (clean.startsWith("/") && !clean.startsWith("//")) return resolve(root, `.${clean}`);
  return null;
}

function isInside(path, dir) {
  const rel = relative(dir, path);
  return rel === "" || (rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

/**
 * The import rule over the sources: what loads src/assist/ from outside it.
 * Returns the number of files read, the findings (file:line) and the one
 * dynamic import() allowed in src/main.js, when there is one.
 */
export function scanSources(root) {
  const assistDir = resolve(root, "src", "assist");
  const mainFile = fold(resolve(root, "src", "main.js"));
  const findings = [];
  const fromMain = [];
  let files = 0;
  for (const entry of SOURCE_ROOTS) {
    const start = join(root, entry);
    if (!existsSync(start)) continue;
    const paths = statSync(start).isDirectory() ? walk(start, SKIP_DIRS) : [start];
    for (const path of paths) {
      if (!SOURCE_FILE.test(path) || isInside(path, assistDir)) continue;
      files += 1;
      const text = readFileSync(path, "utf8");
      const file = toPosix(relative(root, path));
      for (const { kind, re } of PATTERNS) {
        for (const match of text.matchAll(re)) {
          const target = resolveSpecifier(match[2], path, root);
          if (!target || !isInside(target, assistDir)) continue;
          const where = `${file}:${text.slice(0, match.index).split("\n").length}`;
          if (kind === "dynamic import()" && fold(resolve(path)) === mainFile) {
            fromMain.push(where);
            continue;
          }
          findings.push({
            kind: "import",
            file: where,
            detail: `${kind} of ${match[2]}: only one dynamic import() in src/main.js may load src/assist/`,
          });
        }
      }
    }
  }
  if (fromMain.length > 1) {
    findings.push({
      kind: "import",
      file: fromMain.join(", "),
      detail: `src/main.js loads src/assist/ ${fromMain.length} times; one dynamic import() is allowed`,
    });
  }
  return { files, findings, assistImports: fromMain };
}
