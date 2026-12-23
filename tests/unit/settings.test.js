// The runner's settings: built-in values unchanged, each place beating the one
// below it, an administrator's policy beating everybody, and every value
// reaching the part of the runner it is meant for.

import { describe, it, expect, afterAll } from "vitest";
import { once } from "node:events";
import http from "node:http";
import { connect, createServer } from "node:net";
import { mkdtempSync, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, relative, win32 } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { bodyLimits, createRunner } from "../../runner/server.mjs";
import { DEFAULT_LIMITS, Sessions, checkLimits, formatBytes } from "../../runner/sessions.mjs";
import { LANGUAGES, detectAll, detectNative, describe as describeLanguages, msvcCSwitch, msvcCppSwitch } from "../../runner/languages.mjs";
import {
  BUILT_IN,
  ENFORCED,
  ENVIRONMENT,
  FLAG,
  POLICY_DEFAULT,
  SETTINGS,
  SETTINGS_FILE,
  SettingsError,
  WINDOWS_MACHINE_POLICY,
  environmentPolicyPath,
  helpText,
  isToken,
  limitsFrom,
  machinePolicyPath,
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

/** Groups everybody with an account on a Windows computer is in: Everyone, Interactive, Authenticated Users, Users. */
const EVERYBODY = ["S-1-1-0", "S-1-5-4", "S-1-5-11", "S-1-5-32-545"];

/** Who may create a file or a folder in *folder* itself, on Windows. Reads its permissions; nothing is written. */
function mayCreateIn(folder) {
  const rules =
    "(Get-Acl -LiteralPath $env:TCC_FOLDER).GetAccessRules($true, $true, [System.Security.Principal.SecurityIdentifier]) | " +
    "Where-Object { $_.AccessControlType -eq 'Allow' -and -not ([int]$_.PropagationFlags -band 2) -and ([int64]$_.FileSystemRights -band 6) } | " +
    "ForEach-Object { $_.IdentityReference.Value }";
  const { stdout } = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", rules], {
    encoding: "utf8",
    windowsHide: true,
    env: { ...process.env, TCC_FOLDER: folder },
  });
  return stdout.split(/\s+/).filter(Boolean);
}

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

  it("takes a variable set to nothing as --help says: a path is off, origins are none, a command is looked for", () => {
    const p = place();
    p.write(p.userFile, { workspaces: "work.json", allowOrigins: ["http://localhost:4173"], execOrigins: ["http://localhost:4173"], pythonCommand: "python3.12", maxSessions: 6, cppStandard: "c++20", languages: ["python"] });
    const empty = { TCC_RUNNER_WORKSPACES: "", TCC_RUNNER_ALLOW_ORIGINS: "", TCC_RUNNER_EXEC_ORIGINS: " ", TCC_RUNNER_PYTHON_COMMAND: "" };
    const r = resolveIn(p, { env: { ...empty, TCC_RUNNER_MAX_SESSIONS: "", TCC_RUNNER_CPP_STANDARD: "", TCC_RUNNER_LANGUAGES: "" } });
    expect(r.problems).toEqual([]);
    expect(r.values).toMatchObject({ workspaces: "", allowOrigins: [], execOrigins: [], pythonCommand: "" });
    for (const key of ["workspaces", "allowOrigins", "execOrigins", "pythonCommand"]) expect(r.sources[key], key).toBe(ENVIRONMENT);
    // Nothing is no number, no choice and no language: the settings file still counts.
    expect(r.values).toMatchObject({ maxSessions: 6, cppStandard: "c++20", languages: ["python"] });
    for (const key of ["maxSessions", "cppStandard", "languages"]) expect(r.sources[key], key).toBe(SETTINGS_FILE);
    // Every setting that --help says may be empty may be emptied, and no other.
    for (const setting of SETTINGS) expect(/\(empty: /.test(setting.takes()), setting.key).toBe(["path", "origins", "command"].includes(setting.kind));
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
    const r = resolveIn(p);
    expect(r.values.maxSessions).toBe(4);
    expect(r.problems.join("\n")).toMatch(/settings file .* could not be read/);
  });

  it("stops, and says why, for a policy it cannot use whole, since running without it would drop its limits", () => {
    const stops = (policy, why) => {
      const p = place();
      p.write(p.machinePolicy, policy);
      expect(() => resolveIn(p), JSON.stringify(policy)).toThrow(SettingsError);
      expect(() => resolveIn(p), JSON.stringify(policy)).toThrow(why);
    };
    stops("{ half-written", /^policy .* could not be read: .*the runner does not start without the whole of a policy$/);
    stops("[1, 2]", /policy .* does not hold a JSON object/);
    stops({ enforced: { maxSessions: 2 }, enforce: { execOrigins: [] } }, /holds "enforce", which is neither "defaults" nor "enforced"/);
    stops({ enforced: ["execOrigins"] }, /holds a "enforced" that is not a JSON object/);
    // A misspelled key or a value that is not valid would leave what is below it in force.
    stops({ enforced: { execOrigin: [] } }, /policy enforces execOrigin, which is not a setting/);
    stops({ enforced: { maxSessions: 0 } }, /policy enforces a value that is not valid \(maxSessions must be a whole number from 1 to 64/);
    stops({ enforced: { execOrigins: "http://localhost:4173/chat" } }, /policy enforces a value that is not valid \(execOrigins: not an origin/);
    // A folder where the file should be cannot be read either.
    const p = place();
    mkdirSync(p.machinePolicy);
    expect(() => resolveIn(p)).toThrow(/policy .* could not be read/);
  });

  it("stops when TCC_POLICY names a policy that is not there, or one it cannot use", () => {
    const p = place();
    expect(() => resolveIn(p, { env: { TCC_POLICY: "no-such-policy.json" } })).toThrow(/policy \(TCC_POLICY\) .*no-such-policy\.json was not found/);
    p.write(p.extraPolicy, { enforced: { runMinutes: "soon" } });
    expect(() => resolveIn(p, { env: { TCC_POLICY: p.extraPolicy } })).toThrow(/policy \(TCC_POLICY\) enforces a value that is not valid \(runMinutes must be/);
  });

  it("passes over a policy default that is not valid, since a default limits nothing", () => {
    const p = place();
    p.write(p.machinePolicy, { defaults: { maxSessions: "many", bogus: 1, runMinutes: 30 } });
    const r = resolveIn(p);
    expect([r.values.maxSessions, r.values.runMinutes]).toEqual([4, 30]);
    expect(r.problems.join("\n")).toContain("policy defaults: maxSessions must be a whole number from 1 to 64");
    expect(r.problems.join("\n")).toContain("policy defaults: there is no setting called bogus");
  });

  it("shows --help even when a policy would stop the runner", () => {
    const p = place();
    p.write(p.machinePolicy, "{ broken");
    expect(resolveIn(p, { argv: ["--help"] }).help).toBe(true);
    expect(() => resolveIn(p, { argv: ["--print-config"] })).toThrow(SettingsError);
  });

  it("finds the Windows machine policy in one fixed place, whatever the environment says", () => {
    // Whoever starts the runner sets %ProgramFiles%; it must not move the administrator's policy.
    expect(machinePolicyPath("win32")).toBe("C:\\Program Files\\terminal-code-collective\\policy.json");
    expect(machinePolicyPath("win32", { ProgramFiles: "D:\\Elsewhere" })).toBe(WINDOWS_MACHINE_POLICY);
    expect(machinePolicyPath("linux")).toBe("/etc/terminal-code-collective/policy.json");
    const q = place();
    const r = resolveSettings({ argv: [], env: { ProgramFiles: join(q.root, "redirected") }, cwd: q.root, platform: "win32", home: q.home });
    expect(r.files.find((file) => file.label === "policy").path).toBe(WINDOWS_MACHINE_POLICY);
    expect(r.files.find((file) => file.label === "policy (%ProgramFiles%)").path).toBe(win32.join(q.root, "redirected", "terminal-code-collective", "policy.json"));
    // The redirected folder's policy is read too, but only as a weaker one.
    expect(environmentPolicyPath("win32", { ProgramFiles: "D:\\Elsewhere" })).toBe("D:\\Elsewhere\\terminal-code-collective\\policy.json");
    expect(environmentPolicyPath("win32", { PROGRAMFILES: "c:\\program files" })).toBeNull();
    expect(environmentPolicyPath("win32", {})).toBeNull();
    expect(environmentPolicyPath("linux", { ProgramFiles: "D:\\Elsewhere" })).toBeNull();
  });

  it("keeps the machine's policy where an ordinary user of the computer cannot make one", () => {
    // Its place is all that makes the file an administrator's, and a policy can
    // name the program that runs as Python for everybody. C:\ProgramData is no
    // such place: every user of the computer may create a folder there.
    const above = dirname(dirname(machinePolicyPath()));
    if (process.platform === "win32") {
      const who = mayCreateIn(above);
      expect(who, "the permissions were read").toContain("S-1-5-32-544"); // the administrators
      expect(who.filter((sid) => EVERYBODY.includes(sid))).toEqual([]);
    } else {
      const { uid, mode } = statSync(above);
      expect({ owner: uid, othersMayWrite: mode & 0o022 }).toEqual({ owner: 0, othersMayWrite: 0 });
    }
  });

  it("stops on a policy that holds a name twice, since only the last would count", () => {
    const p = place();
    for (const [text, name] of [
      ['{"enforced":{"maxSessions":2},"defaults":{},"enforced":{}}', "enforced"],
      ['{"enforced":{"maxSessions":2,"maxSessions":16}}', "maxSessions"],
      ['{"enforced":{"maxSessions":2,"max\\u0053essions":16}}', "maxSessions"],
    ]) {
      p.write(p.machinePolicy, text);
      expect(() => resolveIn(p), text).toThrow(new RegExp(`holds "${name}" twice.*does not start without the whole of a policy`));
    }
    // The same name in two objects, or inside a text, is no repetition.
    p.write(p.machinePolicy, '{"defaults":{"maxSessions":3,"pythonCommand":"a \\"maxSessions\\": {b}"},"enforced":{"maxSessions":2}}');
    expect(resolveIn(p).values).toMatchObject({ maxSessions: 2, pythonCommand: 'a "maxSessions": {b}' });
  });

  it("reads the %ProgramFiles% policy as weaker than the machine's: it can add a limit, never lift one", () => {
    const p = place();
    const elsewhere = join(p.root, "elsewhere-policy.json");
    p.write(elsewhere, { defaults: { idleMinutes: 5 }, enforced: { execOrigins: ["http://localhost:4173"], maxSessions: 8, runMinutes: 10 } });
    p.write(p.machinePolicy, { enforced: { execOrigins: [], maxSessions: 2 } });
    const r = resolveSettings({ argv: [], env: {}, cwd: p.root, home: p.home, machinePolicy: p.machinePolicy, environmentPolicy: elsewhere });
    expect([r.values.execOrigins, r.sources.execOrigins]).toEqual([[], ENFORCED]);
    expect(r.values.maxSessions).toBe(2);
    expect([r.values.runMinutes, r.sources.runMinutes]).toEqual([10, ENFORCED]);
    expect([r.values.idleMinutes, r.sources.idleMinutes]).toEqual([5, POLICY_DEFAULT]);
    expect(r.files.map((file) => file.label)).toEqual(["policy (%ProgramFiles%)", "policy", "settings file"]);
  });

  it("reads a path in a TCC_POLICY file from that file's folder, for its defaults and what it enforces", () => {
    const p = place();
    const folder = join(p.root, "policies");
    mkdirSync(folder);
    const extra = join(folder, "extra.json");
    p.write(extra, { defaults: { workspaces: "workspaces.json" }, enforced: { pythonCommand: "./bin/python" } });
    const r = resolveIn(p, { env: { TCC_POLICY: relative(p.root, extra) } });
    expect(r.values.workspaces).toBe(join(folder, "workspaces.json"));
    expect([r.values.pythonCommand, r.sources.pythonCommand]).toEqual([join(folder, "bin", "python"), ENFORCED]);
  });

  it("makes a command that is a path whole, from the folder of the file that names it; a bare name is left for PATH", () => {
    const p = place();
    p.write(p.userFile, { pythonCommand: "./venv/bin/python", javaCommand: "java", rustcCommand: "~/rust/rustc", cCommand: "" });
    const r = resolveIn(p, { argv: ["--javac-command", "tools/javac"] });
    expect(r.values.pythonCommand).toBe(join(dirname(p.userFile), "venv", "bin", "python"));
    expect(r.values.javaCommand).toBe("java");
    expect(r.values.rustcCommand).toBe(join(homedir(), "rust", "rustc"));
    expect(r.values.cCommand).toBe("");
    expect(r.values.javacCommand).toBe(join(p.root, "tools", "javac"));
  });

  it("finds a compiler named by a relative path from anywhere, as the folder a program runs in needs", () => {
    // Node stands in for the compiler: it answers --version, as a C++ compiler does.
    const p = place();
    p.write(p.userFile, { cppCommand: relative(dirname(p.userFile), process.execPath), languages: ["cpp"] });
    const found = detectAll(toolchainOptions(resolveIn(p).values));
    expect(found.problems).toEqual([]);
    expect(found.get("cpp").tool.command).toBe(process.execPath);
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

  it("will not start with a policy it cannot use, and says which and why", () => {
    const p = place();
    p.write(p.extraPolicy, { enforced: { maxSessions: "two" } });
    const stopped = run(["--port", "0"], { TCC_POLICY: p.extraPolicy });
    expect(stopped.status).toBe(2);
    expect(stopped.stderr).toContain("The runner was not started: policy (TCC_POLICY) enforces a value that is not valid (maxSessions must be");
    expect(run(["--help"], { TCC_POLICY: p.extraPolicy }).status).toBe(0);
  });

  it("says in words that its port is taken, and stops", async () => {
    const p = place();
    p.write(p.userFile, {});
    const other = createServer().listen(0, "127.0.0.1");
    await once(other, "listening");
    const { port } = other.address();
    try {
      const started = run(["--port", String(port), "--languages", "javascript"], { TCC_CONFIG: p.userFile });
      expect(started.status).toBe(2);
      expect(started.stderr).toContain(`The runner was not started: port ${port} is in use`);
      expect(started.stderr).not.toMatch(/\n\s+at /);
    } finally {
      other.close();
    }
  });

  it("does not start workspace mode when its own settings file lies in a workspace", () => {
    const p = place();
    p.write(join(p.root, "workspaces.json"), { workspaces: [{ name: "home", root: p.home }] });
    p.write(p.userFile, { workspaces: join(p.root, "workspaces.json") });
    const started = run(["--port", "0", "--languages", "javascript"], { TCC_CONFIG: p.userFile });
    expect(started.status).toBe(2);
    expect(started.stderr).toMatch(/Workspace mode was not started: the settings file .*settings\.json lies inside workspace "home"/);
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

  it("sizes each request by what it carries: six times the source or input limit, since JSON may write a byte as six", () => {
    expect(bodyLimits({ maxSourceBytes: 1_000_000, maxStdinBytes: 65_536 })).toEqual({ run: 6_004_096, stdin: 397_312, control: 16_384, work: 1_048_576 });
    expect(bodyLimits({ maxSourceBytes: 1_000, maxStdinBytes: 3_000_000 })).toMatchObject({ run: 10_096, stdin: 18_004_096 });
    // The worst case is real: JSON.stringify writes a control character as \u0001.
    expect(JSON.stringify("\u0001")).toHaveLength(8);
  });

  it("takes a source at its limit however its JSON is escaped, and nothing larger than that allows", async () => {
    // Every byte of this source becomes six in JSON: 1.2 MB for 200,000 bytes.
    const atLimit = JSON.stringify({ language: "cobol", code: "\u0001".repeat(200_000) });
    const runner = createRunner({ port: 0, toolchains: jsOnly(), limits: { maxSourceBytes: 200_000 } });
    const port = await runner.listen();
    try {
      // Read in full, it reaches the language check, which has no cobol.
      expect((await request(port, runner.token, { method: "POST", path: "/exec/run", body: atLimit })).status).toBe(422);
      const cap = bodyLimits(runner.sessions.limits).run;
      const head = '{"language":"cobol","code":"x","pad":"';
      const over = `${head}${"y".repeat(cap + 1 - head.length - 2)}"}`;
      expect(over).toHaveLength(cap + 1);
      expect((await request(port, runner.token, { method: "POST", path: "/exec/run", body: over })).status).toBe(413);
    } finally {
      await runner.close();
    }
  });

  it("holds typed input to the input limit and eof or kill to a few bytes, not to the source limit", async () => {
    const id = "0".repeat(24); // no such program: a request read in full answers 404
    const raised = createRunner({ port: 0, toolchains: jsOnly(), limits: { maxStdinBytes: 3_000_000 } });
    const plain = createRunner({ port: 0, toolchains: jsOnly(), limits: { maxSourceBytes: 50_000_000 } });
    const [raisedPort, plainPort] = [await raised.listen(), await plain.listen()];
    try {
      // A 2 MB line is within a 3 MB input limit, so it is read.
      const line = JSON.stringify({ data: "z".repeat(2_000_000) });
      expect((await request(raisedPort, raised.token, { method: "POST", path: `/exec/run/${id}/stdin`, body: line })).status).toBe(404);
      // With the input limit at its 64 KB default, a 500 KB body is refused unread, however large the source limit.
      const big = JSON.stringify({ data: "z".repeat(500_000) });
      expect((await request(plainPort, plain.token, { method: "POST", path: `/exec/run/${id}/stdin`, body: big })).status).toBe(413);
      const padded = JSON.stringify({ pad: "z".repeat(20_000) });
      for (const action of ["eof", "kill"]) {
        expect((await request(plainPort, plain.token, { method: "POST", path: `/exec/run/${id}/${action}`, body: padded })).status, action).toBe(413);
        expect((await request(plainPort, plain.token, { method: "POST", path: `/exec/run/${id}/${action}`, body: "{}" })).status, action).toBe(404);
      }
    } finally {
      await raised.close();
      await plain.close();
    }
  });

  it("answers the next request on a connection that brought one too large", async () => {
    const runner = createRunner({ port: 0, toolchains: jsOnly() });
    const port = await runner.listen();
    const post = (body) =>
      [`POST /exec/run/${"0".repeat(24)}/stdin HTTP/1.1`, `Host: 127.0.0.1:${port}`, `X-TCC-Token: ${runner.token}`, "Content-Type: application/json", `Content-Length: ${body.length}`, "", body].join("\r\n");
    const socket = connect(port, "127.0.0.1");
    try {
      let answers = "";
      socket.on("error", () => {});
      socket.on("data", (chunk) => (answers += chunk));
      socket.write(post(JSON.stringify({ data: "z".repeat(3_000_000) })) + post("{}"));
      // Node gives a connection up after six idle seconds: an answer by then is one that did not wait.
      await expect.poll(() => answers.match(/HTTP\/1\.1 \d+/g), { timeout: 4000 }).toEqual(["HTTP/1.1 413", "HTTP/1.1 404"]);
    } finally {
      socket.destroy();
      await runner.close();
    }
  });

  it("never lets two programs started at once pass maxSessions together", async () => {
    const sessions = new Sessions(jsOnly(), { maxSessions: 1 });
    try {
      const both = await Promise.allSettled([
        sessions.start({ language: "javascript", code: "setTimeout(() => {}, 1500);\n" }),
        sessions.start({ language: "javascript", code: "setTimeout(() => {}, 1500);\n" }),
      ]);
      expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
      expect(both.find((r) => r.status === "rejected").reason.status).toBe(429);
      expect(sessions.live).toBe(1);
    } finally {
      sessions.shutdown();
    }
  });

  it("says why when a program's folder cannot be made, and gives its slot back", async () => {
    // No temporary folder can be made under a folder that is not there.
    const names = ["TEMP", "TMP", "TMPDIR"];
    const before = Object.fromEntries(names.map((name) => [name, process.env[name]]));
    const missing = join(place().root, "no-such-folder");
    for (const name of names) process.env[name] = missing;
    const sessions = new Sessions(jsOnly(), { maxSessions: 1 });
    try {
      const { id } = await sessions.start({ language: "javascript", code: "1;\n" });
      expect(sessions.get(id).events).toMatchObject([{ type: "exit", code: 1, text: expect.stringContaining("could not prepare the program: ENOENT") }]);
      expect(sessions.live).toBe(0);
    } finally {
      for (const name of names) {
        if (before[name] === undefined) delete process.env[name];
        else process.env[name] = before[name];
      }
    }
    // The slot is free again: the next program starts.
    try {
      await expect(sessions.start({ language: "javascript", code: "1;\n" })).resolves.toMatchObject({ language: "javascript" });
    } finally {
      sessions.shutdown();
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

  it("carries the standards and the edition from the settings through detection into each compile", () => {
    // Node stands in for each compiler: it answers --version, which is all detection asks.
    const r = resolveIn(place(), {
      argv: ["--languages", "c,cpp,rust", "--c-command", process.execPath, "--cpp-command", process.execPath, "--rustc-command", process.execPath],
      env: { TCC_RUNNER_C_STANDARD: "c11", TCC_RUNNER_CPP_STANDARD: "c++20", TCC_RUNNER_RUST_EDITION: "2018" },
    });
    const found = detectAll(toolchainOptions(r.values));
    expect(found.problems).toEqual([]);
    const compile = (id) => found.get(id).language.plan(found.get(id).tool, "").compile.args;
    expect(compile("c")).toContain("-std=c11");
    expect(compile("cpp")).toContain("-std=c++20");
    const rust = compile("rust");
    expect(rust.slice(rust.indexOf("--edition"), rust.indexOf("--edition") + 2)).toEqual(["--edition", "2018"]);
  });
});

describe("picking a C or C++ compiler", () => {
  /** What detection could find, and a record of what it looked for. */
  const machine = ({ gnu = true, vs = true } = {}) => {
    const asked = [];
    return {
      asked,
      look: {
        firstWorking: (candidates) => (asked.push("firstWorking"), gnu ? { command: candidates[0][0], version: "gcc 14" } : null),
        findVcvars: () => (asked.push("findVcvars"), vs ? { vcvars: "C:\\VS\\VC\\Auxiliary\\Build\\vcvars64.bat", base: "C:\\VS\\2022\\Community" } : null),
        given: (command) => (asked.push(`given ${command}`), { command, version: "named" }),
      },
    };
  };

  it("uses Visual Studio's cl when cl is named, and nothing else, even with gcc on PATH", () => {
    const m = machine();
    const problems = [];
    expect(detectNative(true, { commands: { cpp: "cl" } }, problems, m.look)).toMatchObject({ kind: "msvc", command: "cl" });
    expect(detectNative(false, { commands: { c: "CL.EXE" } }, problems, m.look)).toMatchObject({ kind: "msvc" });
    expect(m.asked).not.toContain("firstWorking");
    expect(problems).toEqual([]);
  });

  it("offers no compiler, and says why, when cl is named and Visual Studio is not there", () => {
    const m = machine({ vs: false });
    const problems = [];
    expect(detectNative(false, { commands: { c: "cl" } }, problems, m.look)).toBeNull();
    expect(problems).toEqual(["cCommand cl: Visual Studio's C and C++ tools were not found through vswhere"]);
    expect(m.asked).not.toContain("firstWorking");
  });

  it("refuses a path to cl, which cannot run without its environment script, instead of picking another compiler", () => {
    const m = machine();
    const problems = [];
    expect(detectNative(true, { commands: { cpp: "C:\\VS\\bin\\Hostx64\\x64\\cl.exe" } }, problems, m.look)).toBeNull();
    expect(problems[0]).toMatch(/^cppCommand C:\\VS\\bin\\Hostx64\\x64\\cl\.exe: name Visual Studio's compiler as cl alone/);
    expect(m.asked).toEqual([]);
  });

  it("does not compile C with cl to a standard cl has no switch for, and says so", () => {
    const problems = [];
    for (const std of ["c89", "c99", "gnu99"]) {
      expect(detectNative(false, { cStandard: std }, problems, machine({ gnu: false }).look), std).toBeNull();
      expect(msvcCSwitch(std), std).toBeNull();
    }
    expect(problems).toHaveLength(3);
    expect(problems[0]).toBe("cStandard c89: Visual Studio's cl has no switch for it (it takes c11 and c23, and c17 as its own C mode), so C is not offered with cl");
    // gcc and clang take every standard, so a C99 program still compiles where one of them is found.
    expect(detectNative(false, { cStandard: "c99" }, [], machine().look)).toMatchObject({ kind: "gnu", std: "c99" });
    // C17, the default, is cl's own C mode, as it has always been; c11 and c23 have their switches.
    expect(detectNative(false, { cStandard: "c17" }, [], machine({ gnu: false }).look)).toMatchObject({ kind: "msvc", std: "c17" });
    expect(msvcCSwitch("c17")).toBe("");
    const plan = (std) => LANGUAGES.find((language) => language.id === "c").plan({ kind: "msvc", vcvars: "vcvars64.bat", std }, "");
    expect(plan("c23").script.text).toContain("/std:clatest /TC");
    expect(() => plan("c99")).toThrow(/no switch for c99/);
  });

  it("tries only the compiler a setting names, when it is not cl", () => {
    const m = machine();
    expect(detectNative(false, { commands: { c: "/opt/gcc/bin/gcc-14" }, cStandard: "c23" }, [], m.look)).toMatchObject({ kind: "gnu", command: "/opt/gcc/bin/gcc-14", std: "c23" });
    expect(m.asked).toEqual(["given /opt/gcc/bin/gcc-14"]);
  });
});
