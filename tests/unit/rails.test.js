// The M0 rails of docs/PROJECT-PLAN.md: the AI-free Classic lane (ADR-009),
// the SBOM and the licence allowlist. Each check is shown a planted breach and
// must catch it: a gate that cannot fail proves nothing.

import { describe, it, expect, afterAll } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { build, loadEnv } from "vite";
import { forbiddenModule, laneFromEnv, laneOfBuild, lanePlugin, readLane, scanDist, scanSources } from "../../scripts/ai-free.mjs";
import { checkSbom, judge, parseSpdx } from "../../scripts/licences.mjs";
import { addComponents, wasmInfo } from "../../scripts/sbom.mjs";
import { WHEELS } from "../../scripts/wheels.mjs";
import { ROOT } from "./_env.js";

// Written as a variable so that this file never reads as an import of it.
const A = "assist";

const made = [];
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true });
});
function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), "tcc-rails-"));
  made.push(dir);
  return dir;
}
function put(root, files) {
  for (const [rel, content] of Object.entries(files)) {
    const path = join(root, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  return root;
}
const index = (lane) =>
  `<!doctype html><html><head>${lane === undefined ? "" : `<meta name="tcc-lane" content="${lane}">`}<title>TCC</title></head><body></body></html>`;
const classicDist = (files = {}) =>
  put(tempDir(), { "index.html": index("classic"), "assets/index-abc.js": 'console.log("terminal");', ...files });
const node = (script, args) =>
  spawnSync(process.execPath, [join(ROOT, "scripts", script), ...args], { encoding: "utf8" });

describe("the two lanes", () => {
  it("VITE_ASSIST=off is the Classic lane; anything else builds the full site", () => {
    expect(laneFromEnv({ VITE_ASSIST: "off" })).toBe("classic");
    expect(laneFromEnv({})).toBe("full");
    expect(laneFromEnv({ VITE_ASSIST: "on" })).toBe("full");
  });

  it(".env.classic makes `vite build --mode classic` the Classic lane", () => {
    expect(loadEnv("classic", ROOT, "VITE_").VITE_ASSIST).toBe("off");
    expect(laneFromEnv(loadEnv("production", ROOT, "VITE_"))).toBe("full");
  });

  // Vite lets a VITE_ASSIST already in the environment, or one in
  // .env.classic.local, win over .env.classic. Built anyway, that would be the
  // full site under the Classic name, with the guard off.
  it("refuses `vite build --mode classic` when the environment or .env.classic.local overrides VITE_ASSIST=off", async () => {
    const { default: config } = await import("../../vite.config.js");
    const saved = process.env.VITE_ASSIST;
    try {
      for (const value of ["on", "true", "1"]) {
        process.env.VITE_ASSIST = value;
        expect(loadEnv("classic", ROOT, "VITE_").VITE_ASSIST).toBe(value);
        expect(() => config({ mode: "classic", command: "build" })).toThrow(/needs VITE_ASSIST=off/);
        expect(laneOfBuild("production", { VITE_ASSIST: value })).toBe("full");
      }
      delete process.env.VITE_ASSIST;
      expect(laneOfBuild("classic", loadEnv("classic", ROOT, "VITE_"))).toBe("classic");
      const local = put(tempDir(), { ".env.classic": "VITE_ASSIST=off\n", ".env.classic.local": "VITE_ASSIST=on\n" });
      expect(() => laneOfBuild("classic", loadEnv("classic", local, "VITE_"))).toThrow(/needs VITE_ASSIST=off/);
    } finally {
      if (saved === undefined) delete process.env.VITE_ASSIST;
      else process.env.VITE_ASSIST = saved;
    }
  });

  it("package.json builds the Classic lane and writes an SBOM after every build", () => {
    const { scripts } = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
    expect(scripts["build:classic"]).toBe("vite build --mode classic");
    expect(scripts.postbuild).toBe("npm run sbom");
    expect(scripts["postbuild:classic"]).toBe("npm run sbom");
    expect(scripts["prebuild:classic"]).toBe(scripts.prebuild);
  });

  it("vite.config.js puts the guard on the page and on every worker, in the lane of the mode", async () => {
    const { default: config } = await import("../../vite.config.js");
    for (const [mode, lane] of [
      ["classic", "classic"],
      ["production", "full"],
    ]) {
      const resolved = config({ mode, command: "build" });
      const guards = [...resolved.plugins, ...resolved.worker.plugins()].filter((plugin) => plugin?.name === "tcc-lane");
      expect(guards).toHaveLength(2);
      for (const guard of guards) expect(guard.transformIndexHtml()[0].attrs.content).toBe(lane);
    }
  });

  it("CI runs every gate, after the negative tests", () => {
    const rails = readFileSync(join(ROOT, ".github", "workflows", "rails.yml"), "utf8");
    const steps = ["npm ci", "npm run test:rails", "npm run build:classic", "npm run check:ai-free", "npm run licences"];
    const at = steps.map((step) => rails.indexOf(`run: ${step}`));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(rails).toMatch(/osv-scanner"? scan source[\s\S]*--lockfile=package-lock\.json/);
  });
});

describe("the build guard (lanePlugin)", () => {
  const R = resolve("/repo");
  const guard = (lane, ids, shape = "moduleIds") => {
    const chunk = { type: "chunk", fileName: "assets/index.js" };
    if (shape === "moduleIds") chunk.moduleIds = ids;
    else chunk.modules = Object.fromEntries(ids.map((id) => [id, {}]));
    const bundle = { "assets/index.js": chunk, "assets/style.css": { type: "asset", fileName: "assets/style.css" } };
    lanePlugin({ lane, root: R }).generateBundle.call(
      {
        error(message) {
          throw new Error(message);
        },
      },
      {},
      bundle,
    );
  };
  const clean = [join(R, "src", "main.js"), join(R, "node_modules", "@xterm", "xterm", "lib", "xterm.mjs")];

  it("writes the lane into index.html", () => {
    for (const lane of ["classic", "full"]) {
      expect(lanePlugin({ lane, root: R }).transformIndexHtml()).toEqual([
        { tag: "meta", attrs: { name: "tcc-lane", content: lane }, injectTo: "head" },
      ]);
    }
  });

  it("passes a clean Classic bundle", () => {
    expect(() => guard("classic", clean)).not.toThrow();
    expect(() => guard("classic", clean, "modules")).not.toThrow();
  });

  it.each([
    ["openai", "index.mjs"],
    ["ai", "dist/index.mjs"],
    ["@ai-sdk/openai", "dist/index.mjs"],
    ["@anthropic-ai/sdk", "index.mjs"],
    ["@mlc-ai/web-llm", "lib/index.js"],
    ["@google/genai", "dist/index.mjs"],
    ["@huggingface/transformers", "dist/transformers.js"],
    ["onnxruntime-web", "dist/ort.mjs"],
    ["wllama", "esm/index.js"],
    ["@modelcontextprotocol/sdk", "dist/esm/client/index.js"],
  ])("fails a Classic bundle that holds %s", (pkg, file) => {
    const planted = join(R, "node_modules", ...pkg.split("/"), ...file.split("/"));
    expect(() => guard("classic", [...clean, planted])).toThrow(/may not contain AI code[\s\S]*denylisted package/);
  });

  it("fails a Classic bundle that holds Assist code, with either kind of slash or as a virtual module", () => {
    expect(() => guard("classic", [...clean, join(R, "src", A, "panel.js")])).toThrow(/Assist code/);
    expect(forbiddenModule("C:\\r\\src\\assist\\panel.js?worker", "C:/r/src/assist/")).toMatch(/Assist code/);
    expect(forbiddenModule("\0C:/r/src/assist/panel.js?commonjs-proxy", "C:/r/src/assist/")).toMatch(/Assist code/);
    expect(forbiddenModule("C:\\r\\node_modules\\openai\\index.js", "C:/r/src/assist/")).toMatch(/openai/);
  });

  it.runIf(process.platform === "win32")("reads a Windows path in any case, as Windows does", () => {
    expect(forbiddenModule("c:/R/Src/Assist/panel.js", "C:/r/src/assist/")).toMatch(/Assist code/);
  });

  it("fails a Classic bundle in which it finds no module, since it would prove nothing", () => {
    expect(() => guard("classic", [])).toThrow(/found no modules/);
  });

  it("does not take look-alike names for denylisted ones", () => {
    const dir = `${resolve("/r").replace(/\\/g, "/")}/src/assist/`;
    for (const id of ["/r/node_modules/air-datepicker/index.js", "/r/node_modules/openai-shaped/index.js", "/r/src/assistant.js", "/r/src/ai/x.js"]) {
      expect(forbiddenModule(resolve(id), dir)).toBeNull();
    }
  });

  it("never fails the full lane, which may carry Assist", () => {
    expect(() => guard("full", [...clean, join(R, "node_modules", "openai", "index.mjs")])).not.toThrow();
  });
});

describe("the build guard in a real Vite build", () => {
  const page = {
    "index.html": '<!doctype html><html><head><title>t</title></head><body><script type="module" src="/main.js"></script></body></html>',
  };
  const viteBuild = (root, { lane = "classic", mode = "production" } = {}) =>
    build({
      root,
      mode,
      configFile: false,
      logLevel: "silent",
      plugins: [lanePlugin({ lane, root })],
      build: { write: false, outDir: join(root, "dist"), emptyOutDir: false },
    });
  const outputs = (result) => (Array.isArray(result) ? result : [result]).flatMap((r) => r.output);

  it("builds a clean page, marked Classic", async () => {
    const root = put(tempDir(), { ...page, "main.js": 'document.body.textContent = "terminal";\n' });
    const html = outputs(await viteBuild(root)).find((o) => o.fileName === "index.html").source;
    expect(html).toContain('<meta name="tcc-lane" content="classic">');
  }, 60_000);

  it("fails when the page imports a planted openai package", async () => {
    const root = put(tempDir(), {
      ...page,
      "main.js": 'import { planted } from "openai";\ndocument.body.textContent = planted;\n',
      "node_modules/openai/package.json": '{ "name": "openai", "version": "0.0.0", "type": "module", "exports": "./index.js" }',
      "node_modules/openai/index.js": 'export const planted = "model";\n',
    });
    await expect(viteBuild(root)).rejects.toThrow(/may not contain AI code[\s\S]*openai/);
  }, 60_000);

  it("fails when the page imports Assist code", async () => {
    const root = put(tempDir(), {
      ...page,
      "main.js": `import { start } from "./src/${A}/panel.js";\nstart();\n`,
      [`src/${A}/panel.js`]: 'export function start() { document.title = "assist"; }\n',
    });
    await expect(viteBuild(root)).rejects.toThrow(/Assist code/);
  }, 60_000);

  // ADR-009's plan for Assist: one dynamic import(), taken only when the
  // build is not Classic. Vite replaces import.meta.env.VITE_ASSIST with
  // "off" in the Classic build, so the branch is dead and its chunk is never
  // emitted; the full build emits it, to load after the user opts in.
  it("drops a dynamic import that only the full lane takes, and the full lane keeps it", async () => {
    const files = {
      ...page,
      ".env.classic": "VITE_ASSIST=off\n",
      "main.js":
        'document.body.textContent = "terminal";\n' +
        `if (import.meta.env.VITE_ASSIST !== "off") import("./src/${A}/panel.js").then((m) => m.start());\n`,
      [`src/${A}/panel.js`]: 'export function start() { document.title = "assist"; }\n',
    };
    const classic = put(tempDir(), files);
    const classicOut = outputs(await viteBuild(classic, { lane: "classic", mode: "classic" }));
    expect(classicOut.some((o) => o.type === "chunk" && o.moduleIds.some((id) => /[\\/]assist[\\/]panel\.js$/.test(id)))).toBe(false);
    const full = put(tempDir(), files);
    const fullOut = outputs(await viteBuild(full, { lane: "full", mode: "production" }));
    expect(fullOut.some((o) => o.type === "chunk" && o.moduleIds.some((id) => /[\\/]assist[\\/]panel\.js$/.test(id)))).toBe(true);
  }, 60_000);
});

describe("the output check (scanDist)", () => {
  it("passes a clean Classic build", () => {
    expect(scanDist(classicDist()).findings).toEqual([]);
  });

  // Written out here rather than read from SIGNATURES, so that taking a string
  // out of scripts/ai-free.mjs fails this test.
  const MUST_CATCH = [
    "@ai-sdk/",
    "vercel.ai.error",
    "@anthropic-ai/",
    "@google/genai",
    "@google/generative-ai",
    "@mlc-ai/web-llm",
    "binary-mlc-llm-libs",
    "@huggingface/transformers",
    "transformers.js/",
    "onnxruntime-web",
    "onnxruntime-common",
    "wllama",
    "@modelcontextprotocol/",
    "notifications/initialized",
    "litellm",
    "openai",
    "api.anthropic.com",
    "generativelanguage.googleapis.com",
    "api.mistral.ai",
    "openrouter.ai",
    "chat/completions",
    "v1/completions",
    ":11434",
    "/api/generate",
  ];

  it("catches every signature planted in a built file (the M0 negative test)", () => {
    const planted = Object.fromEntries(MUST_CATCH.map((text, i) => [`assets/planted-${i}.js`, `const x = ${JSON.stringify(text)};`]));
    const { findings } = scanDist(classicDist(planted));
    MUST_CATCH.forEach((text, i) => {
      expect(findings.some((f) => f.file === `assets/planted-${i}.js` && f.detail.includes(`"${text}"`)), text).toBe(true);
    });
  });

  // docs/PROJECT-PLAN.md §3 names these; its bare `ai/` is checked by module
  // path instead (see SIGNATURES in scripts/ai-free.mjs).
  it.each([
    "@ai-sdk/provider",
    "openai",
    "@anthropic-ai/sdk",
    "@google/genai",
    "@mlc-ai/web-llm",
    "@huggingface/transformers",
    "onnxruntime-web",
    "wllama",
    "@modelcontextprotocol/sdk",
  ])("catches %s, one of the plan's denylist, planted in a built file", (planted) => {
    const { findings } = scanDist(classicDist({ "assets/vendor-1.js": `export const from = ${JSON.stringify(planted)};` }));
    expect(findings.map((f) => f.file)).toContain("assets/vendor-1.js");
  });

  it("reads the OpenAI signature in any case, and names where it is", () => {
    const { findings } = scanDist(classicDist({ "assets/chunk-9.js": 'fetch("https://api.OpenAI.com/v1/models")' }));
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ kind: "string", file: "assets/chunk-9.js" });
    expect(findings[0].detail).toMatch(/1 time\(s\), first at byte 19/);
  });

  it("reads Pyodide's catalog as a catalog: a listed package fails only when its file ships", () => {
    const lock = {
      info: { version: "0.0.0" },
      packages: {
        openai: { name: "openai", file_name: "openai-1.0.0-py3-none-any.whl", imports: ["openai"] },
        micropip: { name: "micropip", file_name: "micropip-0.9.0-py3-none-any.whl", imports: ["micropip"] },
      },
    };
    const listedOnly = scanDist(classicDist({ "pyodide/pyodide-lock.json": JSON.stringify(lock) }));
    expect(listedOnly.findings).toEqual([]);
    expect(listedOnly.notes.join("\n")).toMatch(/lists openai; its file openai-1\.0\.0-py3-none-any\.whl is not in the build/);
    const shipped = scanDist(
      classicDist({ "pyodide/pyodide-lock.json": JSON.stringify(lock), "pyodide/openai-1.0.0-py3-none-any.whl": "PK" }),
    );
    expect(shipped.findings.map((f) => f.file).sort()).toEqual(["pyodide/openai-1.0.0-py3-none-any.whl", "pyodide/pyodide-lock.json"]);
  });

  it("still reads the rest of the catalog for the strings", () => {
    const lock = { packages: { evil: { name: "evil", file_name: "evil-1.0-py3-none-any.whl", imports: ["@ai-sdk/core"] } } };
    const { findings } = scanDist(classicDist({ "pyodide/pyodide-lock.json": JSON.stringify(lock) }));
    expect(findings.map((f) => f.file)).toEqual(["pyodide/pyodide-lock.json (its other entries)"]);
  });

  it("catches a denylisted wheel named in the manifest or shipped as a file", () => {
    const manifest = { wheels: [{ name: "lizard", file: "lizard-1.26.1-py2.py3-none-any.whl" }, { name: "LiteLLM", file: "x.whl" }] };
    const { findings } = scanDist(
      classicDist({ "wheels/manifest.json": JSON.stringify(manifest), "wheels/llama_cpp_python-0.3.0-cp312-none-any.whl": "PK" }),
    );
    expect(findings.map((f) => f.detail)).toEqual(
      expect.arrayContaining([expect.stringMatching(/LiteLLM/), expect.stringMatching(/llama-cpp-python is denylisted/)]),
    );
  });

  it("reads the lane a build was made for", () => {
    expect(readLane(tempDir())).toBeNull();
    expect(readLane(put(tempDir(), { "index.html": index() }))).toBe("");
    expect(readLane(put(tempDir(), { "index.html": index("full") }))).toBe("full");
    expect(readLane(classicDist())).toBe("classic");
  });
});

describe("the import rule (scanSources)", () => {
  const repo = (files) => put(tempDir(), { "src/terminal.js": "export const t = 1;\n", ...files });

  it("allows one dynamic import() in src/main.js", () => {
    const root = repo({ "src/main.js": `const load = () => import("./${A}/index.js");\n` });
    const result = scanSources(root);
    expect(result.findings).toEqual([]);
    expect(result.assistImports).toEqual(["src/main.js:1"]);
  });

  it("allows no second one", () => {
    const root = repo({ "src/main.js": `import("./${A}/a.js");\nimport("./${A}/b.js");\n` });
    expect(scanSources(root).findings).toEqual([expect.objectContaining({ detail: expect.stringMatching(/2 times/) })]);
  });

  it.each([
    ["src/other.js", `import { x } from "./${A}/x.js";\n`],
    ["src/other.js", `import "./${A}/side-effect.js";\n`],
    ["src/other.js", `const m = await import("./${A}/x.js");\n`],
    ["src/main.js", `import { x } from "./${A}/x.js";\n`],
    ["src/live/worker.js", `const w = new Worker(new URL("../${A}/w.js", import.meta.url), { type: "module" });\n`],
    ["src/analysis/report.js", `export * from "../${A}/x.js";\n`],
    ["runner/server.mjs", `import {\n  x,\n} from "../src/${A}/x.js";\n`],
    ["scripts/tool.cjs", `const x = require("../src/${A}/x.js");\n`],
    ["tests/e2e/live.e2e.mjs", `import { x } from "/src/${A}/x.js";\n`],
    ["index.html", `<script type="module" src="/src/${A}/main.js"></script>\n`],
    // public/ is copied into every build as it is.
    ["public/loader.js", `import("/src/${A}/x.js");\n`],
    ["public/embed.html", `<script type="module" src="../src/${A}/main.js"></script>\n`],
  ])("catches %s loading src/assist/: %s", (file, source) => {
    const { findings } = scanSources(repo({ [file]: source }));
    expect(findings).toHaveLength(1);
    expect(findings[0].file).toMatch(new RegExp(`^${file.replace(/\./g, "\\.")}:\\d+$`));
  });

  it("lets files inside src/assist/ import each other", () => {
    expect(scanSources(repo({ [`src/${A}/a.js`]: 'import { b } from "./b.js";\n' })).findings).toEqual([]);
  });

  it("holds for this repository", () => {
    expect(scanSources(ROOT).findings).toEqual([]);
  });
});

describe("check-ai-free.mjs, the command", () => {
  it("exits 0 on a clean Classic build and writes its report", () => {
    const root = tempDir();
    const run = node("check-ai-free.mjs", ["--dist", classicDist(), "--root", root]);
    expect(run.status, run.stderr).toBe(0);
    expect(run.stdout).toMatch(/PASS/);
    expect(JSON.parse(readFileSync(join(root, "build-reports", "ai-free.json"), "utf8"))).toMatchObject({ result: "PASS", lane: "classic" });
  });

  it("exits 1 on a planted string and names the file", () => {
    const run = node("check-ai-free.mjs", ["--dist", classicDist({ "assets/x.js": 'import "@ai-sdk/provider";' }), "--root", tempDir()]);
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(/FAIL\s+string\s+assets\/x\.js/);
  });

  it("exits 1 when a source outside src/assist/ loads it, and names the line", () => {
    const root = put(tempDir(), { "src/other.js": `import { x } from "./${A}/x.js";\n` });
    const run = node("check-ai-free.mjs", ["--dist", classicDist(), "--root", root]);
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(/FAIL\s+import\s+src\/other\.js:1/);
  });

  it("exits 2 for a build of the full lane, a build without a mark, no build, or an unknown option", () => {
    expect(node("check-ai-free.mjs", ["--dist", put(tempDir(), { "index.html": index("full") }), "--root", tempDir()]).status).toBe(2);
    expect(node("check-ai-free.mjs", ["--dist", put(tempDir(), { "index.html": index() }), "--root", tempDir()]).status).toBe(2);
    expect(node("check-ai-free.mjs", ["--dist", join(tempDir(), "dist"), "--root", tempDir()]).status).toBe(2);
    expect(node("check-ai-free.mjs", ["--strict"]).status).toBe(2);
  });
});

const component = (name, licence, { dev = false, entries } = {}) => ({
  "bom-ref": `${name}@1.0.0`,
  type: "library",
  name,
  version: "1.0.0",
  purl: `pkg:npm/${name.replace("@", "%40")}@1.0.0`,
  properties: dev ? [{ name: "cdx:npm:package:development", value: "true" }] : [],
  licenses: entries ?? (licence === null ? [] : [/\s/.test(licence) ? { expression: licence } : { license: { id: licence } }]),
});

describe("the licence allowlist (licences.mjs)", () => {
  it("reads SPDX expressions", () => {
    expect(parseSpdx("(MIT OR Apache-2.0)")).toEqual({ or: [{ id: "MIT" }, { id: "Apache-2.0" }] });
    expect(parseSpdx("MIT AND BSD-3-Clause OR ISC")).toEqual({ or: [{ and: [{ id: "MIT" }, { id: "BSD-3-Clause" }] }, { id: "ISC" }] });
    expect(parseSpdx("GPL-2.0-only WITH Classpath-exception-2.0")).toEqual({ id: "GPL-2.0-only", exception: "Classpath-exception-2.0" });
    expect(() => parseSpdx("(MIT")).toThrow(/not closed/);
    expect(() => parseSpdx("MIT OR")).toThrow(/ends too early/);
  });

  it.each([
    ["MIT"],
    ["Apache-2.0"],
    ["BSD-3-Clause"],
    ["0BSD"],
    ["CC0-1.0"],
    ["(MIT OR Apache-2.0)"],
    ["MIT OR AGPL-3.0-only"],
  ])("passes a shipped component under %s", (licence) => {
    expect(judge(component("ok-pkg", licence))).toMatchObject({ shipped: true, ok: true });
  });

  it.each([
    ["AGPL-3.0-only", /blocked licence: AGPL-3\.0-only/],
    ["SSPL-1.0", /blocked/],
    ["BUSL-1.1", /blocked/],
    ["FSL-1.1-MIT", /blocked/],
    ["Elastic-2.0", /blocked/],
    ["Apache-2.0 WITH Commons-Clause", /blocked licence: Commons-Clause/],
    ["MIT AND AGPL-3.0-or-later", /blocked/],
    ["GPL-2.0-only WITH Classpath-exception-2.0", /not on the allowlist/],
    ["BlueOak-1.0.0", /not on the allowlist/],
    ["MPL-2.0", /used unchanged/],
  ])("fails a shipped component under %s", (licence, reason) => {
    expect(judge(component("bad-pkg", licence))).toMatchObject({ shipped: true, ok: false, reason: expect.stringMatching(reason) });
  });

  it("fails a shipped component with no licence, an unreadable one, or one entry off the list", () => {
    expect(judge(component("none", null))).toMatchObject({ ok: false, reason: "no licence declared" });
    expect(judge(component("broken", null, { entries: [{ expression: "(MIT" }] }))).toMatchObject({
      ok: false,
      licence: "(unreadable)",
      reason: expect.stringMatching(/cannot read/),
    });
    const two = component("two", null, { entries: [{ license: { id: "MIT" } }, { license: { id: "GPL-3.0-only" } }] });
    expect(judge(two)).toMatchObject({ ok: false, licence: "MIT AND GPL-3.0-only" });
    expect(judge(component("named", null, { entries: [{ license: { name: "SEE LICENSE IN LICENSE" } }] }))).toMatchObject({ ok: false });
  });

  it("allows MPL-2.0 only for what ships unchanged (Pyodide, pathspec)", () => {
    expect(judge(component("pyodide", "MPL-2.0"))).toMatchObject({ ok: true, reason: expect.stringMatching(/copy-pyodide/) });
    const pathspec = { name: "pathspec", version: "1.1.1", purl: "pkg:pypi/pathspec@1.1.1", licenses: [{ license: { id: "MPL-2.0" } }] };
    expect(judge(pathspec)).toMatchObject({ ok: true });
    expect(judge({ ...pathspec, purl: "pkg:npm/pathspec@1.1.1" })).toMatchObject({ ok: false });
    const lookalike = { ...pathspec, group: "@someone", name: "pyodide", purl: "pkg:npm/%40someone/pyodide@1.1.1" };
    expect(judge(lookalike)).toMatchObject({ name: "@someone/pyodide", ok: false });
  });

  it("lists a development dependency off the list without failing the check", () => {
    const result = checkSbom({ components: [component("fine", "MIT"), component("tooling", "AGPL-3.0-only", { dev: true })] });
    expect(result.problems).toEqual([]);
    expect(result.rows.find((row) => row.name === "tooling")).toMatchObject({ shipped: false, ok: false });
  });
});

describe("check-licences.mjs, the command", () => {
  const sbomFile = (components) => {
    const file = join(tempDir(), "sbom.cdx.json");
    writeFileSync(file, JSON.stringify({ bomFormat: "CycloneDX", specVersion: "1.5", components }));
    return file;
  };

  it("exits 0 when every shipped component is allowed, and writes the ledger", () => {
    const sbom = sbomFile([component("fine", "MIT"), component("tooling", "AGPL-3.0-only", { dev: true })]);
    const run = node("check-licences.mjs", ["--sbom", sbom]);
    expect(run.status, run.stderr).toBe(0);
    expect(readFileSync(join(dirname(sbom), "licences.txt"), "utf8")).toMatch(/Result: PASS, all 1 shipped/);
  });

  it("exits 1 on a planted AGPL package and names it", () => {
    const run = node("check-licences.mjs", ["--sbom", sbomFile([component("fine", "MIT"), component("planted", "AGPL-3.0-only")])]);
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(/FAIL\s+planted@1\.0\.0\s+AGPL-3\.0-only: blocked/);
  });

  it("exits 2 with no SBOM, or with a file that is not one", () => {
    expect(node("check-licences.mjs", ["--sbom", join(tempDir(), "missing.json")]).status).toBe(2);
    const notOne = join(tempDir(), "x.json");
    writeFileSync(notOne, '{"hello": 1}');
    expect(node("check-licences.mjs", ["--sbom", notOne]).status).toBe(2);
    const otherFormat = join(tempDir(), "spdx.json");
    writeFileSync(otherFormat, '{"spdxVersion": "SPDX-2.3", "components": []}');
    expect(node("check-licences.mjs", ["--sbom", otherFormat]).status).toBe(2);
  });
});

describe("the SBOM (sbom.mjs)", () => {
  it("adds the wheels and the first-party WebAssembly, and they pass the allowlist", () => {
    const sbom = {
      bomFormat: "CycloneDX",
      metadata: { component: { "bom-ref": "app@3.2.0" } },
      components: [],
      dependencies: [{ ref: "app@3.2.0", dependsOn: [] }],
    };
    const wasm = { output: "public/wasm/cpp_collective.wasm", source: "collectives/x.cpp", source_sha256: "s", compiler: "zig", sha256: "h" };
    const added = addComponents(sbom, { wheels: WHEELS, wasm, licence: "MIT", version: "3.2.0" });
    expect(added.map((c) => c["bom-ref"])).toEqual([
      "pkg:pypi/lizard@1.26.1",
      "pkg:pypi/pygments@2.21.0",
      "pkg:pypi/pathspec@1.1.1",
      "file:public/wasm/cpp_collective.wasm",
    ]);
    expect(added[2]).toMatchObject({ hashes: [{ alg: "SHA-256", content: WHEELS[2].sha256 }], licenses: [{ license: { id: "MPL-2.0" } }] });
    expect(added[3].properties).toContainEqual({ name: "tcc:first-party", value: "true" });
    expect(sbom.dependencies[0].dependsOn).toEqual(added.map((c) => c["bom-ref"]));
    expect(checkSbom(sbom).problems).toEqual([]);
  });

  it("describes the WebAssembly that is in the repository, and no file that BUILDINFO.json does not record", () => {
    const info = JSON.parse(readFileSync(join(ROOT, "public", "wasm", "BUILDINFO.json"), "utf8"));
    expect(wasmInfo(ROOT)).toMatchObject({ output: info.output, sha256: info.output_sha256 });
    const swapped = put(tempDir(), {
      "public/wasm/BUILDINFO.json": JSON.stringify({ output: "public/wasm/x.wasm", output_sha256: "0".repeat(64) }),
      "public/wasm/x.wasm": "not the recorded file",
    });
    expect(() => wasmInfo(swapped)).toThrow(/does not match public\/wasm\/BUILDINFO\.json/);
  });
});
