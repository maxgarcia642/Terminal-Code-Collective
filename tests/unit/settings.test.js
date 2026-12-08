// The runner's settings: built-in values unchanged, each place beating the one
// below it, an administrator's policy beating everybody, and every value
// reaching the part of the runner it is meant for.

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRunner } from "../../runner/server.mjs";
import { DEFAULT_LIMITS, Sessions, checkLimits, formatBytes } from "../../runner/sessions.mjs";
import { LANGUAGES, detectAll, describe as describeLanguages, msvcCSwitch, msvcCppSwitch } from "../../runner/languages.mjs";
import {
  BUILT_IN,
  ENFORCED,
  ENVIRONMENT,
  FLAG,
  POLICY_DEFAULT,
  SETTINGS,
  SETTINGS_FILE,
  SettingsError,
  helpText,
  isToken,
  limitsFrom,
  parseArguments,
  resolveSettings,
  settingsReport,
  toolchainOptions,
} from "../../runner/settings.mjs";
import { PYTHON } from "./_env.js";

const SERVER = fileURLToPath(new URL("../../runner/server.mjs", import.meta.url));
const roots = [];

afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

/** A private home, settings file and machine policy for one test. */
function place() {
  const root = mkdtempSync(join(tmpdir(), "tcc-settings-"));
  roots.push(root);
  const home = join(root, "home");
  mkdirSync(join(home, ".terminal-code-collective"), { recursive: true });
  return {
    root,
    home,
    userFile: join(home, ".terminal-code-collective", "settings.json"),
    machinePolicy: join(root, "machine-policy.json"),
    extraPolicy: join(root, "extra-policy.json"),
    write: (path, data) => writeFileSync(path, typeof data === "string" ? data : JSON.stringify(data)),
  };
}

const resolveIn = (p, { argv = [], env = {} } = {}) => resolveSettings({ argv, env, home: p.home, cwd: p.root, machinePolicy: p.machinePolicy });

describe("the runner's settings", () => {
  it("are built in as the runner has always behaved", () => {
    const { values, sources, problems } = resolveIn(place());
    expect(problems).toEqual([]);
    expect(Object.values(sources).every((source) => source === BUILT_IN)).toBe(true);
    expect(values).toMatchObject({
      port: 8787,
      maxSessions: 4,
      runMinutes: 60,
      idleMinutes: 15,
      compileSeconds: 120,
      maxSourceBytes: 1_000_000,
      maxOutputBytes: 4_000_000,
      maxStdinBytes: 65_536,
      cStandard: "c17",
      cppStandard: "c++17",
      rustEdition: "2021",
      workspaces: "",
      allowOrigins: [],
      execOrigins: [],
    });
    expect(values.languages).toEqual(LANGUAGES.map((language) => language.id));
    const limits = limitsFrom(values);
    for (const [name, value] of Object.entries(limits)) expect(value, name).toBe(DEFAULT_LIMITS[name]);
  });

  it("every built-in value is one the setting itself accepts", () => {
    for (const setting of SETTINGS) expect(setting.parse(setting.default).ok, setting.key).toBe(true);
  });

  it("each place beats the one below it: policy default, settings file, variable, flag", () => {
    const p = place();
    p.write(p.machinePolicy, { defaults: { maxSessions: 5, runMinutes: 30, idleMinutes: 20, compileSeconds: 60 } });
    let r = resolveIn(p);
    expect([r.values.maxSessions, r.sources.maxSessions]).toEqual([5, POLICY_DEFAULT]);

    p.write(p.userFile, { maxSessions: 6, runMinutes: 40, idleMinutes: 25 });
    r = resolveIn(p);
    expect([r.values.maxSessions, r.sources.maxSessions]).toEqual([6, SETTINGS_FILE]);
    expect([r.values.compileSeconds, r.sources.compileSeconds]).toEqual([60, POLICY_DEFAULT]);

    r = resolveIn(p, { env: { TCC_RUNNER_MAX_SESSIONS: "7", TCC_RUNNER_RUN_MINUTES: "45" } });
    expect([r.values.maxSessions, r.sources.maxSessions]).toEqual([7, ENVIRONMENT]);
    expect([r.values.idleMinutes, r.sources.idleMinutes]).toEqual([25, SETTINGS_FILE]);

    r = resolveIn(p, { argv: ["--max-sessions", "8"], env: { TCC_RUNNER_MAX_SESSIONS: "7", TCC_RUNNER_RUN_MINUTES: "45" } });
    expect([r.values.maxSessions, r.sources.maxSessions]).toEqual([8, FLAG]);
    expect([r.values.runMinutes, r.sources.runMinutes]).toEqual([45, ENVIRONMENT]);
  });

  it("keeps TCC_RUNNER_PORT, the variable the runner has always read", () => {
    const r = resolveIn(place(), { env: { TCC_RUNNER_PORT: "9100" } });
    expect([r.values.port, r.sources.port]).toEqual([9100, ENVIRONMENT]);
  });

  it("lets the policy enforce a value that nothing below it changes", () => {
    const p = place();
    p.write(p.machinePolicy, { enforced: { maxSessions: 2, execOrigins: [] } });
    p.write(p.userFile, { maxSessions: 9 });
    const r = resolveIn(p, { env: { TCC_RUNNER_EXEC_ORIGINS: "http://localhost:4173" } });
    expect([r.values.maxSessions, r.sources.maxSessions]).toEqual([2, ENFORCED]);
    expect([r.values.execOrigins, r.sources.execOrigins]).toEqual([[], ENFORCED]);
    expect(r.problems.join("\n")).toContain("the settings file sets maxSessions to 9, but the policy enforces 2");
    expect(r.problems.join("\n")).toContain("the environment sets execOrigins to http://localhost:4173, but the policy enforces (none)");
  });

  it("stops the runner when a flag asks for what the policy forbids, and says why", () => {
    const p = place();
    p.write(p.machinePolicy, { enforced: { execOrigins: [], maxSessions: 2 } });
    expect(() => resolveIn(p, { argv: ["--allow-exec-origin", "http://localhost:4173"] })).toThrow(
      new SettingsError("the administrator's policy sets execOrigins to (none), so it cannot be http://localhost:4173"),
    );
    expect(() => resolveIn(p, { argv: ["--max-sessions", "3"] })).toThrow(/policy sets maxSessions to 2, so it cannot be 3/);
    // Asking for the enforced value itself is fine.
    expect(resolveIn(p, { argv: ["--max-sessions", "2"] }).values.maxSessions).toBe(2);
  });

  it("lets the machine's policy beat the one TCC_POLICY names", () => {
    const p = place();
    p.write(p.extraPolicy, { defaults: { maxSessions: 3, idleMinutes: 5 }, enforced: { runMinutes: 10, compileSeconds: 30 } });
    p.write(p.machinePolicy, { defaults: { maxSessions: 6 }, enforced: { runMinutes: 20 } });
    const r = resolveIn(p, { env: { TCC_POLICY: p.extraPolicy } });
    expect(r.values.maxSessions).toBe(6);
    expect(r.values.idleMinutes).toBe(5);
    expect([r.values.runMinutes, r.sources.runMinutes]).toEqual([20, ENFORCED]);
    expect([r.values.compileSeconds, r.sources.compileSeconds]).toEqual([30, ENFORCED]);
  });

  it("passes over a value that is not valid, names it, and uses the place below", () => {
    const p = place();
    p.write(p.userFile, { maxSessions: 0, runMinutes: "soon", languages: "python, cobol", bogus: 1, execOrigins: ["http://localhost:4173/chat"] });
    const r = resolveIn(p, { env: { TCC_RUNNER_IDLE_MINUTES: "-5", TCC_RUNNER_CPP_STANDARD: "c++99" } });
    expect(r.values.maxSessions).toBe(4);
    expect(r.values.runMinutes).toBe(60);
    expect(r.values.idleMinutes).toBe(15);
    expect(r.values.cppStandard).toBe("c++17");
    expect(r.values.languages).toEqual(LANGUAGES.map((language) => language.id));
    expect(r.values.execOrigins).toEqual([]);
    const said = r.problems.join("\n");
    for (const part of ["maxSessions must be a whole number from 1 to 64", "runMinutes must be", "no language called cobol", "there is no setting called bogus", "not an origin", "TCC_RUNNER_IDLE_MINUTES: idleMinutes must be", "cppStandard must be one of"]) {
      expect(said).toContain(part);
    }
  });

  it("never stops for a settings file it cannot read", () => {
    const p = place();
    p.write(p.userFile, "{ not json");
    p.write(p.machinePolicy, "[1, 2]");
    const r = resolveIn(p);
    expect(r.values.maxSessions).toBe(4);
    expect(r.problems.join("\n")).toMatch(/settings file .* could not be read/);
    expect(r.problems.join("\n")).toMatch(/policy .* does not hold a JSON object/);
  });

  it("stops for an option it does not have, a flag without a value, or a flag value that is not valid", () => {
    expect(() => parseArguments(["--bogus"])).toThrow(/--bogus is not an option of the runner/);
    expect(() => parseArguments(["--port"])).toThrow(/--port needs a value/);
    expect(() => parseArguments(["--port", "--max-sessions", "2"])).toThrow(/--port needs a value/);
    expect(() => parseArguments(["--json"])).toThrow(/--json only goes with --print-config/);
    expect(() => resolveIn(place(), { argv: ["--max-sessions", "65"] })).toThrow(/--max-sessions: maxSessions must be a whole number from 1 to 64/);
    expect(() => resolveIn(place(), { argv: ["--config", "no-such-file.json"] })).toThrow(/was not found/);
  });

  it("takes --name=value, repeated origins and lists separated by commas", () => {
    const r = resolveIn(place(), {
      argv: ["--port=9000", "--allow-exec-origin", "http://localhost:4173", "--allow-exec-origin=http://127.0.0.1:5173,http://localhost:4173", "--languages", "py, c++,js"],
    });
    expect(r.values.port).toBe(9000);
    expect(r.values.execOrigins).toEqual(["http://127.0.0.1:5173", "http://localhost:4173"]);
    expect(r.values.languages).toEqual(["python", "javascript", "cpp"]);
    expect(resolveIn(place(), { argv: ["--languages", "none"] }).values.languages).toEqual([]);
  });

  it("reads a path in a settings file from that file's folder", () => {
    const p = place();
    p.write(p.userFile, { workspaces: "workspaces.json" });
    expect(resolveIn(p).values.workspaces).toBe(join(p.home, ".terminal-code-collective", "workspaces.json"));
  });

  it("reports every setting with its source, its default and how to set it", () => {
    const p = place();
    p.write(p.userFile, { rustEdition: "2024" });
    const report = settingsReport(resolveIn(p));
    const rust = report.settings.find((s) => s.key === "rustEdition");
    expect(rust).toMatchObject({ value: "2024", source: SETTINGS_FILE, default: "2021", flag: "--rust-edition", environment: "TCC_RUNNER_RUST_EDITION" });
    expect(report.settings.map((s) => s.key)).toEqual(SETTINGS.map((s) => s.key));
    for (const setting of SETTINGS) expect(helpText()).toContain(setting.flag);
  });
});

describe("the runner started with settings", () => {
  const run = (args, env = {}) =>
    spawnSync(process.execPath, [SERVER, ...args], { encoding: "utf8", timeout: 20_000, windowsHide: true, env: { ...process.env, ...env } });

  it("prints its settings and where each came from, then exits", () => {
    const p = place();
    p.write(p.userFile, { maxSessions: 6, languages: ["python", "java"] });
    const shown = run(["--print-config", "--json", "--compile-seconds", "300"], { TCC_CONFIG: p.userFile, TCC_RUNNER_IDLE_MINUTES: "30" });
    expect(shown.status, shown.stderr).toBe(0);
    const report = JSON.parse(shown.stdout);
    const pick = (key) => report.settings.find((s) => s.key === key);
    expect([pick("maxSessions").value, pick("maxSessions").source]).toEqual([6, SETTINGS_FILE]);
    expect([pick("idleMinutes").value, pick("idleMinutes").source]).toEqual([30, ENVIRONMENT]);
    expect([pick("compileSeconds").value, pick("compileSeconds").source]).toEqual([300, FLAG]);
    expect(pick("languages").value).toEqual(["python", "java"]);
    const text = run(["--print-config"], { TCC_CONFIG: p.userFile });
    expect(text.stdout).toMatch(/maxSessions\s+6\s+settings file/);
  });

  it("explains its options with --help", () => {
    const help = run(["--help"]);
    expect(help.status).toBe(0);
    expect(help.stdout).toContain("--max-sessions");
    expect(help.stdout).toContain("TCC_RUNNER_MAX_SESSIONS");
  });

  it("will not start with an option it does not have, or a token that could change its page", () => {
    const unknown = run(["--port", "0", "--max-session", "3"]);
    expect(unknown.status).toBe(2);
    expect(unknown.stderr).toContain("--max-session is not an option of the runner");
    const token = run(["--port", "0"], { TCC_RUNNER_TOKEN: '"><script>alert(1)</script>' });
    expect(token.status).toBe(2);
    expect(token.stderr).toContain("TCC_RUNNER_TOKEN must be 16 to 256 letters, digits, - or _");
  });
});

// Node runs the tests, so JavaScript is the one language every machine has.
const javascript = LANGUAGES.find((language) => language.id === "javascript");
const jsOnly = () => new Map([["javascript", { language: javascript, tool: { command: process.execPath, version: process.version } }]]);

function request(port, token, { method = "GET", path = "/exec/languages", body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: "127.0.0.1", port, method, path, headers: { host: `127.0.0.1:${port}`, "x-tcc-token": token, ...(body !== undefined ? { "content-type": "application/json" } : {}) } },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(Buffer.concat(chunks).toString("utf8") || "null") }));
      },
    );
    req.on("error", reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

describe("the settings reach the runner", () => {
  it("reports every limit, so another program can tell what it may send", async () => {
    const values = { ...resolveIn(place()).values, maxSessions: 2, runMinutes: 5, idleMinutes: 3, compileSeconds: 30, maxStdinBytes: 2048 };
    const runner = createRunner({ port: 0, toolchains: jsOnly(), limits: limitsFrom(values) });
    const port = await runner.listen();
    try {
      const r = await request(port, runner.token);
      expect(r.body.limits).toEqual({ maxSessions: 2, maxSourceBytes: 1_000_000, maxOutputBytes: 4_000_000, maxStdinBytes: 2048, compileSeconds: 30, idleMinutes: 3, runMinutes: 5 });
    } finally {
      await runner.close();
    }
  });

  it("takes a larger request when the source limit is raised, and no larger one by default", async () => {
    const code = JSON.stringify({ language: "cobol", code: "x".repeat(1_500_000) });
    const big = createRunner({ port: 0, toolchains: jsOnly(), limits: { maxSourceBytes: 3_000_000 } });
    const plain = createRunner({ port: 0, toolchains: jsOnly() });
    const [bigPort, plainPort] = [await big.listen(), await plain.listen()];
    try {
      // Read in full, it reaches the language check, which has no cobol.
      expect((await request(bigPort, big.token, { method: "POST", path: "/exec/run", body: code })).status).toBe(422);
      expect((await request(plainPort, plain.token, { method: "POST", path: "/exec/run", body: code })).status).toBe(413);
    } finally {
      await big.close();
      await plain.close();
    }
  });

  it("refuses a token that is not plain letters and digits, since the page carries it", () => {
    expect(() => createRunner({ port: 0, toolchains: jsOnly(), token: '"><script>' })).toThrow(TypeError);
    expect(() => createRunner({ port: 0, toolchains: jsOnly(), token: "short" })).toThrow(TypeError);
    expect(isToken("a".repeat(48))).toBe(true);
  });

  it("will not run with a limit that is not a positive number", () => {
    expect(() => new Sessions(jsOnly(), { maxSessions: 0 })).toThrow(/maxSessions limit must be a positive number/);
    expect(() => new Sessions(jsOnly(), { idleMs: Number.NaN })).toThrow(/idleMs limit/);
    expect(() => new Sessions(jsOnly(), { maxSessions: 1.5 })).toThrow(/whole number/);
    expect(checkLimits({}).maxSessions).toBe(4);
  });

  it("says how much output stopped a program in the unit that fits", () => {
    expect(formatBytes(4_000_000)).toBe("4 MB");
    expect(formatBytes(50_000)).toBe("50 KB");
    expect(formatBytes(2_500_000)).toBe("2.5 MB");
  });

  it("offers only the languages left on, and says a language is off rather than missing", async () => {
    const toolchains = detectAll({ languages: ["javascript"] });
    expect([...toolchains.keys()]).toEqual(["javascript"]);
    const python = describeLanguages(toolchains).find((language) => language.id === "python");
    expect(python).toMatchObject({ available: false, off: true });
    const runner = createRunner({ port: 0, toolchains });
    const port = await runner.listen();
    try {
      const r = await request(port, runner.token, { method: "POST", path: "/exec/run", body: JSON.stringify({ language: "python", code: "print(1)\n" }) });
      expect(r.status).toBe(422);
      expect(r.body.error).toBe("Python is turned off in this runner's settings.");
    } finally {
      await runner.close();
    }
  });

  it("tries only the command the settings name, and says when it does not answer", () => {
    const missing = detectAll({ languages: ["python"], commands: { python: "tcc-no-such-python-here" } });
    expect(missing.has("python")).toBe(false);
    expect(missing.problems).toEqual(["pythonCommand tcc-no-such-python-here did not answer to --version"]);
  });

  it.skipIf(!PYTHON)("runs Python with the command the settings name", () => {
    const found = detectAll(toolchainOptions({ ...resolveIn(place()).values, languages: ["python"], pythonCommand: PYTHON }));
    expect(found.get("python").tool.command).toBe(PYTHON);
  });

  it("hands the C and C++ standards and the Rust edition to the compilers", () => {
    const plan = (id, tool) => LANGUAGES.find((language) => language.id === id).plan(tool, "");
    expect(plan("c", { kind: "gnu", command: "gcc" }).compile.args).toContain("-std=c17");
    expect(plan("c", { kind: "gnu", command: "gcc", std: "c11" }).compile.args).toContain("-std=c11");
    expect(plan("cpp", { kind: "gnu", command: "g++" }).compile.args).toContain("-std=c++17");
    expect(plan("cpp", { kind: "gnu", command: "g++", std: "c++20" }).compile.args).toContain("-std=c++20");
    expect(plan("cpp", { kind: "msvc", vcvars: "vcvars64.bat", std: "c++20" }).script.text).toContain("/EHsc /std:c++20 /TP");
    expect(plan("cpp", { kind: "msvc", vcvars: "vcvars64.bat" }).script.text).toContain("/EHsc /std:c++17 /TP");
    // C with cl: compiled in cl's own mode, as before, unless C11 or the latest is asked for.
    expect(plan("c", { kind: "msvc", vcvars: "vcvars64.bat" }).script.text).toMatch(/cl \/nologo \/TC /);
    expect(plan("c", { kind: "msvc", vcvars: "vcvars64.bat", std: "c11" }).script.text).toContain("/std:c11 /TC");
    expect(msvcCSwitch("c23")).toBe("/std:clatest");
    expect(msvcCppSwitch("gnu++23")).toBe("/std:c++latest");
    expect(msvcCppSwitch("c++11")).toBe("/std:c++14");
    const rust = plan("rust", { command: "rustc", edition: "2018" }).compile.args;
    expect(rust.slice(rust.indexOf("--edition"), rust.indexOf("--edition") + 2)).toEqual(["--edition", "2018"]);
    expect(plan("rust", { command: "rustc" }).compile.args).toContain("2021");
  });

  it("hands the standard to a C compiler that detection finds", () => {
    const found = detectAll({ languages: ["c"], cStandard: "c11" });
    if (found.has("c")) expect(found.get("c").tool.std).toBe("c11");
    else expect(found.problems).toEqual([]);
  });
});
