/**
 * settings.mjs — what the local runner can be set to, and who set it.
 *
 * Every setting has a built-in value, kept here in the code: the runner behaves
 * exactly as it always has until somebody changes one. Each place below can
 * change a setting, and the strongest place that names it wins:
 *
 *   built-in < policy "defaults" < settings file < TCC_RUNNER_* variable < flag < policy "enforced"
 *
 * The settings file is ~/.terminal-code-collective/settings.json, or the file
 * named with --config or TCC_CONFIG: { "maxSessions": 8, "execOrigins": [...] }.
 *
 * The policy file belongs to whoever runs the computer:
 *   Windows  C:\Program Files\terminal-code-collective\policy.json
 *   macOS    /Library/Application Support/terminal-code-collective/policy.json
 *   others   /etc/terminal-code-collective/policy.json
 * These are places only an administrator can write to, and that is all that
 * makes the file the administrator's. C:\ProgramData is not one: every user of
 * the computer may create a folder there, and a policy can name the program
 * that runs as Python for everybody else.
 * Its place is fixed, never taken from the environment, so whoever starts the
 * runner cannot point it at another folder. On Windows, when %ProgramFiles%
 * names a folder other than C:\Program Files, the policy there is read as well,
 * as a weaker one: on a computer whose Program Files really is elsewhere, that
 * is where its administrator put it, and a weaker policy can add to the
 * machine's but never take anything away. TCC_POLICY may name one more policy file,
 * weaker still. A policy holds { "defaults": {...}, "enforced": {...} }:
 * defaults are where everyone starts, enforced values cannot be changed by
 * anybody below it.
 *
 * A policy is used whole or not at all. One that cannot be read, holds anything
 * but "defaults" and "enforced", holds a name twice (JSON would keep the last
 * and say nothing), or enforces a setting that does not exist or a
 * value that is not valid stops the runner with exit code 2 and says why:
 * running without part of a policy would be running without the limits it
 * sets. So does a TCC_POLICY file that is not there, a flag that asks for
 * something a policy enforces, and a flag with a value that is not valid, since
 * the person typing it is there to fix it. A value that is not valid in the
 * settings file, a variable or a policy's defaults is passed over, named in
 * `problems`, and the next place down is used.
 *
 * A variable that is set to nothing counts where nothing is a value: a path is
 * off, a list of origins has none, a command is looked for on PATH. For a
 * number, a choice or the languages it is as if the variable were not set.
 *
 * A path in a setting (workspaces, or a command such as pythonCommand that is
 * a path and not a bare name) is read from the folder of the file that names
 * it, and from the working folder for a flag or a variable. Programs run in a
 * folder of their own, so a command must not depend on where that is.
 */

import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, resolve, win32 } from "node:path";
import { DEFAULT_CPP_STANDARD, DEFAULT_C_STANDARD, DEFAULT_RUST_EDITION, LANGUAGES, normalizeLanguage } from "./languages.mjs";
import { DEFAULT_LIMITS } from "./sessions.mjs";

export const BUILT_IN = "built-in";
export const POLICY_DEFAULT = "policy default";
export const SETTINGS_FILE = "settings file";
export const ENVIRONMENT = "environment";
export const FLAG = "flag";
export const ENFORCED = "enforced by policy";

/** A setting the person asked for cannot be used; the runner exits with code 2. */
export class SettingsError extends Error {}

/** An origin as a browser sends it: a scheme and a host, nothing after. */
export function isOrigin(text) {
  return typeof text === "string" && /^[a-z][a-z0-9+.-]*:\/\/[A-Za-z0-9.\-[\]:]+$/.test(text);
}

/**
 * The token goes into the page the runner hands out, inside an attribute, so
 * it may hold nothing that HTML treats specially.
 */
export function isToken(text) {
  return typeof text === "string" && /^[A-Za-z0-9_-]{16,256}$/.test(text);
}

export const C_STANDARDS = ["c89", "c99", "c11", "c17", "c2x", "c23", "gnu89", "gnu99", "gnu11", "gnu17", "gnu2x", "gnu23"];
export const CPP_STANDARDS = ["c++11", "c++14", "c++17", "c++20", "c++2b", "c++23", "c++2c", "c++26", "gnu++11", "gnu++14", "gnu++17", "gnu++20", "gnu++2b", "gnu++23"];
export const RUST_EDITIONS = ["2015", "2018", "2021", "2024"];

const LANGUAGE_IDS = LANGUAGES.map((language) => language.id);

const ok = (value) => ({ ok: true, value });
const no = (why) => ({ ok: false, why });
const kebab = (key) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const snake = (key) => key.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase();

function words(raw) {
  if (Array.isArray(raw)) return raw.every((item) => typeof item === "string") ? raw.flatMap((item) => item.split(/[\s,]+/)).filter(Boolean) : null;
  if (typeof raw === "string") return raw.split(/[\s,]+/).filter(Boolean);
  return null;
}

/** A path as written, made whole: ~ is the home folder, and a relative path is read from `base`. */
function fullPath(value, base) {
  const expanded = value === "~" || value.startsWith("~/") || value.startsWith("~\\") ? join(homedir(), value.slice(1)) : value;
  return isAbsolute(expanded) ? expanded : resolve(base, expanded);
}

/** A command that names a file (it has a slash, a drive or a ~) rather than a name to look up on PATH. */
const namesAFile = (command) => /[\\/]|^~|^[A-Za-z]:/.test(command);

const KINDS = {
  int: {
    parse(setting, raw) {
      const text = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim() : "";
      const value = /^\d{1,12}$/.test(text) ? Number(text) : NaN;
      if (!Number.isSafeInteger(value) || value < setting.min || value > setting.max) {
        return no(`${setting.key} must be a whole number from ${setting.min} to ${setting.max}, not ${JSON.stringify(raw)}`);
      }
      return ok(value);
    },
    takes: (setting) => `a whole number from ${setting.min} to ${setting.max}`,
  },
  choice: {
    parse(setting, raw) {
      const value = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim().toLowerCase() : "";
      return setting.choices.includes(value) ? ok(value) : no(`${setting.key} must be one of ${setting.choices.join(", ")}, not ${JSON.stringify(raw)}`);
    },
    takes: (setting) => `one of ${setting.choices.join(", ")}`,
  },
  command: {
    parse(setting, raw, base) {
      if (typeof raw !== "string") return no(`${setting.key} must be a command or a path, not ${JSON.stringify(raw)}`);
      const value = raw.trim();
      // eslint-disable-next-line no-control-regex
      if (value.length > 400 || /[\x00-\x1f\x7f]/.test(value)) return no(`${setting.key} must be a command or a path on one line`);
      // A name is looked up on PATH. A path is made whole here: programs run in
      // a folder of their own, where a relative path would point elsewhere.
      return ok(value && namesAFile(value) ? fullPath(value, base) : value);
    },
    takes: () => "a command or a path (empty: look for one)",
    takesNothing: true,
  },
  path: {
    parse(setting, raw, base) {
      if (typeof raw !== "string") return no(`${setting.key} must be a path to a file, not ${JSON.stringify(raw)}`);
      const value = raw.trim();
      if (!value) return ok("");
      // eslint-disable-next-line no-control-regex
      if (/[\x00-\x1f\x7f]/.test(value)) return no(`${setting.key} must be a path on one line`);
      return ok(fullPath(value, base));
    },
    takes: () => "a path to a file (empty: off)",
    takesNothing: true,
  },
  origins: {
    parse(setting, raw) {
      const list = words(raw);
      if (list === null) return no(`${setting.key} must be a list of origins, not ${JSON.stringify(raw)}`);
      const bad = list.filter((origin) => !isOrigin(origin));
      if (bad.length) return no(`${setting.key}: not an origin (a scheme and a host, nothing after): ${bad.join(", ")}`);
      return ok([...new Set(list.map((origin) => origin.toLowerCase()))].sort());
    },
    takes: () => "origins such as http://localhost:4173, separated by commas (empty: none)",
    takesNothing: true,
  },
  languages: {
    parse(setting, raw) {
      const list = words(raw);
      if (list === null) return no(`${setting.key} must be a list of languages, not ${JSON.stringify(raw)}`);
      const lowered = list.map((name) => name.toLowerCase());
      if (lowered.length === 1 && lowered[0] === "all") return ok([...LANGUAGE_IDS]);
      if (lowered.length === 1 && lowered[0] === "none") return ok([]);
      const ids = lowered.map(normalizeLanguage);
      const bad = lowered.filter((_, i) => !LANGUAGE_IDS.includes(ids[i]));
      if (bad.length) return no(`${setting.key}: the runner has no language called ${bad.join(", ")} (it has ${LANGUAGE_IDS.join(", ")})`);
      return ok(LANGUAGE_IDS.filter((id) => ids.includes(id)));
    },
    takes: () => `all, none, or some of ${LANGUAGE_IDS.join(", ")}`,
  },
};

function define(key, kind, fallback, help, extra = {}) {
  const setting = { key, kind, default: fallback, help, flag: `--${kebab(key)}`, env: `TCC_RUNNER_${snake(key)}`, ...extra };
  setting.parse = (raw, base = process.cwd()) => KINDS[kind].parse(setting, raw, base);
  setting.takes = () => KINDS[kind].takes(setting);
  return Object.freeze(setting);
}

/** Every setting, with its built-in value. The order is the order of --help and --print-config. */
export const SETTINGS = Object.freeze([
  define("port", "int", 8787, "The port on 127.0.0.1 that serves the page and runs programs (0: any free port).", { min: 0, max: 65535 }),
  define("maxSessions", "int", DEFAULT_LIMITS.maxSessions, "How many programs may run at once.", { min: 1, max: 64 }),
  define("runMinutes", "int", DEFAULT_LIMITS.wallMs / 60_000, "A program is stopped after running this many minutes.", { min: 1, max: 1440 }),
  define("idleMinutes", "int", DEFAULT_LIMITS.idleMs / 60_000, "A program is stopped after this many minutes with no typed input.", { min: 1, max: 1440 }),
  define("compileSeconds", "int", DEFAULT_LIMITS.compileMs / 1000, "A compiler is stopped after this many seconds.", { min: 5, max: 3600 }),
  define("maxSourceBytes", "int", DEFAULT_LIMITS.maxSourceBytes, "The largest program the runner takes, in bytes.", { min: 1_000, max: 100_000_000 }),
  define("maxOutputBytes", "int", DEFAULT_LIMITS.maxOutputBytes, "A program that prints more than this many bytes is stopped.", { min: 10_000, max: 1_000_000_000 }),
  define("maxStdinBytes", "int", DEFAULT_LIMITS.maxStdinBytes, "The longest line of typed input, in bytes.", { min: 1_024, max: 10_000_000 }),
  define("languages", "languages", [...LANGUAGE_IDS], "The languages the runner offers. A language left out is reported as turned off.", {}),
  define("pythonCommand", "command", "", "The Python to run. Empty: python3 or python, whichever answers."),
  define("javaCommand", "command", "", "The java launcher. Empty: java."),
  define("javacCommand", "command", "", "The Java compiler. Empty: javac."),
  define("cCommand", "command", "", "A C compiler that takes gcc's options, or cl for Visual Studio's (found through vswhere). Empty: gcc, clang, then Visual Studio's cl."),
  define("cppCommand", "command", "", "A C++ compiler that takes g++'s options, or cl for Visual Studio's (found through vswhere). Empty: g++, clang++, then Visual Studio's cl."),
  define("rustcCommand", "command", "", "The Rust compiler. Empty: rustc."),
  define(
    "cStandard",
    "choice",
    DEFAULT_C_STANDARD,
    "The C standard programs are compiled to (-std=). Visual Studio's cl: c11 is /std:c11, c2x and c23 are /std:clatest, c17 is cl's own C mode as before, and c89 or c99 it cannot do, so C is not offered with it.",
    { choices: C_STANDARDS },
  ),
  define("cppStandard", "choice", DEFAULT_CPP_STANDARD, "The C++ standard programs are compiled to (-std=, or Visual Studio's /std:).", { choices: CPP_STANDARDS }),
  define("rustEdition", "choice", DEFAULT_RUST_EDITION, "The Rust edition programs are compiled with.", { choices: RUST_EDITIONS }),
  define("workspaces", "path", "", "A workspaces file. Turns on workspace mode (/work); see workspaces.mjs."),
  define("allowOrigins", "origins", [], "Origins that may call /work. Only with workspaces.", { flag: "--allow-origin", repeat: true }),
  define("execOrigins", "origins", [], "Origins that may run programs (/exec), such as Keystone's chat.", { flag: "--allow-exec-origin", repeat: true }),
]);

const BY_KEY = new Map(SETTINGS.map((setting) => [setting.key, setting]));
const BY_FLAG = new Map(SETTINGS.map((setting) => [setting.flag, setting]));

export function setting(key) {
  const found = BY_KEY.get(key);
  if (!found) throw new SettingsError(`there is no setting called ${key}`);
  return found;
}

/**
 * Where the machine's policy is on Windows. Fixed: nothing in the environment
 * moves it. Only an administrator may write there (see the top of this file).
 */
export const WINDOWS_MACHINE_POLICY = "C:\\Program Files\\terminal-code-collective\\policy.json";

/**
 * The machine's policy file. Its place is fixed, never read from the
 * environment: whoever starts the runner sets the environment, and could
 * otherwise point the runner at a folder of their own and leave the
 * administrator's policy unread.
 */
export function machinePolicyPath(platform = process.platform) {
  if (platform === "win32") return WINDOWS_MACHINE_POLICY;
  if (platform === "darwin") return "/Library/Application Support/terminal-code-collective/policy.json";
  return "/etc/terminal-code-collective/policy.json";
}

/**
 * On Windows, the policy file under the folder %ProgramFiles% names, when that
 * is not C:\Program Files; otherwise null. It is read as a weaker policy than the
 * machine's, since the environment that names it is not the administrator's.
 */
export function environmentPolicyPath(platform = process.platform, env = process.env) {
  if (platform !== "win32") return null;
  const folder = env.ProgramFiles ?? env.PROGRAMFILES;
  if (typeof folder !== "string" || folder.trim() === "") return null;
  const path = win32.join(folder.trim(), "terminal-code-collective", "policy.json");
  return path.toLowerCase() === WINDOWS_MACHINE_POLICY.toLowerCase() ? null : path;
}

export function defaultSettingsPath(home = homedir()) {
  return join(home, ".terminal-code-collective", "settings.json");
}

/** The command line, read strictly: an option the runner does not have stops it. */
export function parseArguments(argv) {
  const flags = {};
  const extras = { help: false, printConfig: false, json: false, config: null };
  for (let i = 0; i < argv.length; i++) {
    let name = argv[i];
    let value;
    const equals = name.startsWith("--") ? name.indexOf("=") : -1;
    if (equals !== -1) {
      value = name.slice(equals + 1);
      name = name.slice(0, equals);
    }
    if (name === "--help" || name === "-h") extras.help = true;
    else if (name === "--print-config") extras.printConfig = true;
    else if (name === "--json") extras.json = true;
    else {
      const known = name === "--config" ? null : BY_FLAG.get(name);
      if (name !== "--config" && !known) throw new SettingsError(`${name} is not an option of the runner (see --help)`);
      if (value === undefined) {
        value = argv[i + 1];
        if (value === undefined || value.startsWith("--")) throw new SettingsError(`${name} needs a value`);
        i += 1;
      }
      if (!known) extras.config = value;
      else if (known.repeat) (flags[known.key] ??= []).push(value);
      else flags[known.key] = value;
    }
  }
  if (extras.json && !extras.printConfig) throw new SettingsError("--json only goes with --print-config");
  return { flags, ...extras };
}

/**
 * A name that one object in this JSON holds twice, or null. JSON.parse keeps
 * the last and says nothing. The text must have been parsed already: in valid
 * JSON a colon outside a text follows a name, and nothing else.
 */
function repeatedName(text) {
  const open = [];
  let last = "";
  for (const [token] of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}[\]:]/g)) {
    if (token === "{" || token === "[") open.push(new Set());
    else if (token === "}" || token === "]") open.pop();
    else if (token === ":") {
      if (open.at(-1).has(last)) return last;
      open.at(-1).add(last);
    } else last = JSON.parse(token);
  }
  return null;
}

const show = (value) => (Array.isArray(value) ? (value.length ? value.join(",") : "(none)") : value === "" ? "(empty)" : String(value));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Every setting's value and where it came from.
 *
 * Returns { values, sources, problems, files, help, printConfig, json }; with
 * --help, nothing is read and only `help` is set, so help shows even when a
 * policy would stop the runner. Throws SettingsError for what the person
 * typed (an unknown option, a flag value that is not valid, a flag a policy
 * forbids, a --config file that is not there) and for a policy that cannot be
 * used whole (see the top of this file).
 */
export function resolveSettings({
  argv = [],
  env = process.env,
  cwd = process.cwd(),
  home = homedir(),
  platform = process.platform,
  machinePolicy = machinePolicyPath(platform),
  environmentPolicy = environmentPolicyPath(platform, env),
} = {}) {
  const args = parseArguments(argv);
  if (args.help) return { values: {}, sources: {}, problems: [], files: [], help: true, printConfig: false, json: false };
  const problems = [];
  const files = [];

  /**
   * A JSON object from a file, or null. A settings file that cannot be used is
   * named in `problems` and passed over; a policy that cannot be used whole
   * stops the runner, since without it the runner would drop its limits.
   */
  function readJson(path, label, { named = false, policy = false } = {}) {
    const entry = { label, path, state: "not found" };
    files.push(entry);
    const unusable = (why) => {
      entry.state = "not used";
      if (policy) throw new SettingsError(`${label} ${path} ${why}, and the runner does not start without the whole of a policy`);
      problems.push(`${label} ${path} ${why}`);
      return null;
    };
    let text;
    try {
      text = readFileSync(path, "utf8");
    } catch (error) {
      if (error.code !== "ENOENT" && error.code !== "ENOTDIR") return unusable(`could not be read: ${error.message}`);
      if (named && policy) throw new SettingsError(`${label} ${path} was not found, and the runner does not start without a policy it was told to use`);
      if (named) problems.push(`${label} ${path} was not found`);
      return null;
    }
    let data;
    try {
      data = JSON.parse(text.replace(/^\uFEFF/, ""));
    } catch (error) {
      return unusable(`could not be read: ${error.message}`);
    }
    if (data === null || typeof data !== "object" || Array.isArray(data)) return unusable("does not hold a JSON object");
    if (policy) {
      const other = Object.keys(data).find((key) => key !== "defaults" && key !== "enforced");
      if (other !== undefined) return unusable(`holds "${other}", which is neither "defaults" nor "enforced"`);
      const twice = repeatedName(text);
      if (twice !== null) return unusable(`holds "${twice}" twice, so only the last of them would count`);
      for (const part of ["defaults", "enforced"]) {
        if (data[part] !== undefined && (data[part] === null || typeof data[part] !== "object" || Array.isArray(data[part]))) {
          return unusable(`holds a "${part}" that is not a JSON object`);
        }
      }
    }
    entry.state = "read";
    return data;
  }

  const configPath = args.config ? resolve(cwd, args.config) : env.TCC_CONFIG ? resolve(cwd, env.TCC_CONFIG) : defaultSettingsPath(home);
  if (args.config && !existsSync(configPath)) throw new SettingsError(`the settings file ${configPath} was not found`);
  // Weakest first. A path in a policy is read from that policy's own folder.
  const policies = [];
  const readPolicy = (path, where, named = false) => policies.push({ data: readJson(path, where, { named, policy: true }), where, base: dirname(path) });
  if (env.TCC_POLICY) readPolicy(resolve(cwd, env.TCC_POLICY), "policy (TCC_POLICY)", true);
  if (environmentPolicy) readPolicy(environmentPolicy, "policy (%ProgramFiles%)");
  readPolicy(machinePolicy, "policy");
  const userFile = readJson(configPath, "settings file", { named: Boolean(env.TCC_CONFIG) });

  const values = {};
  const sources = {};
  for (const item of SETTINGS) {
    values[item.key] = Array.isArray(item.default) ? [...item.default] : item.default;
    sources[item.key] = BUILT_IN;
  }

  function apply(layer, source, where, base, { strict = false } = {}) {
    for (const [key, raw] of Object.entries(layer ?? {})) {
      const item = BY_KEY.get(key);
      if (!item) {
        problems.push(`${where}: there is no setting called ${key}`);
        continue;
      }
      const parsed = item.parse(raw, base);
      if (!parsed.ok) {
        if (strict) throw new SettingsError(`${item.flag}: ${parsed.why}`);
        problems.push(`${where}: ${parsed.why}`);
        continue;
      }
      values[key] = parsed.value;
      sources[key] = source;
    }
  }

  const envLayer = {};
  for (const item of SETTINGS) {
    const raw = env[item.env];
    if (typeof raw === "string" && (raw.trim() !== "" || KINDS[item.kind].takesNothing)) envLayer[item.key] = raw;
  }

  for (const { data, where, base } of policies) apply(data?.defaults, POLICY_DEFAULT, `${where} defaults`, base);
  apply(userFile, SETTINGS_FILE, "settings file", dirname(configPath));
  for (const [key, raw] of Object.entries(envLayer)) apply({ [key]: raw }, ENVIRONMENT, BY_KEY.get(key).env, cwd);
  apply(args.flags, FLAG, "flags", cwd, { strict: true });

  // An enforced value that cannot be used stops the runner: passing over it
  // would leave whatever is below it in force, the opposite of enforcing.
  const enforced = {};
  for (const { data, where, base } of policies) {
    for (const [key, raw] of Object.entries(data?.enforced ?? {})) {
      const item = BY_KEY.get(key);
      if (!item) throw new SettingsError(`${where} enforces ${key}, which is not a setting, and the runner does not start without the whole of a policy`);
      const parsed = item.parse(raw, base);
      if (!parsed.ok) throw new SettingsError(`${where} enforces a value that is not valid (${parsed.why}), and the runner does not start without the whole of a policy`);
      enforced[key] = parsed.value;
    }
  }
  for (const [key, value] of Object.entries(enforced)) {
    if (!same(values[key], value)) {
      if (sources[key] === FLAG) {
        throw new SettingsError(`the administrator's policy sets ${key} to ${show(value)}, so it cannot be ${show(values[key])}`);
      }
      if (sources[key] !== BUILT_IN && sources[key] !== POLICY_DEFAULT) {
        problems.push(`the ${sources[key]} sets ${key} to ${show(values[key])}, but the policy enforces ${show(value)}`);
      }
    }
    values[key] = value;
    sources[key] = ENFORCED;
  }

  return { values, sources, problems, files, help: args.help, printConfig: args.printConfig, json: args.json };
}

/** The limits Sessions takes, from the settings. */
export function limitsFrom(values) {
  return {
    maxSessions: values.maxSessions,
    maxSourceBytes: values.maxSourceBytes,
    maxOutputBytes: values.maxOutputBytes,
    maxStdinBytes: values.maxStdinBytes,
    compileMs: values.compileSeconds * 1000,
    idleMs: values.idleMinutes * 60_000,
    wallMs: values.runMinutes * 60_000,
  };
}

/** What detectAll takes, from the settings. */
export function toolchainOptions(values) {
  return {
    languages: values.languages,
    commands: {
      python: values.pythonCommand,
      java: values.javaCommand,
      javac: values.javacCommand,
      c: values.cCommand,
      cpp: values.cppCommand,
      rustc: values.rustcCommand,
    },
    cStandard: values.cStandard,
    cppStandard: values.cppStandard,
    rustEdition: values.rustEdition,
  };
}

/** The settings that are not built-in, for the line the runner prints at start. */
export function changedSettings(resolved) {
  return SETTINGS.filter((item) => resolved.sources[item.key] !== BUILT_IN).map(
    (item) => `${item.key} ${show(resolved.values[item.key])} (${resolved.sources[item.key]})`,
  );
}

/** --print-config, as text. */
export function describeSettings(resolved) {
  const lines = [
    "Terminal Matrix runner settings. The strongest place wins:",
    "  built-in < policy defaults < settings file < TCC_RUNNER_* variable < flag < policy enforced",
    "",
  ];
  for (const file of resolved.files) lines.push(`  ${file.label.padEnd(24)} ${file.path} (${file.state})`);
  lines.push("");
  const width = Math.max(...SETTINGS.map((item) => item.key.length));
  for (const item of SETTINGS) {
    lines.push(`  ${item.key.padEnd(width)}  ${show(resolved.values[item.key]).padEnd(28)} ${resolved.sources[item.key]}`);
  }
  if (resolved.problems.length) {
    lines.push("", "Not used:");
    for (const problem of resolved.problems) lines.push(`  ${problem}`);
  }
  return lines.join("\n");
}

/** --print-config --json. */
export function settingsReport(resolved) {
  return {
    settings: SETTINGS.map((item) => ({
      key: item.key,
      value: resolved.values[item.key],
      source: resolved.sources[item.key],
      default: item.default,
      flag: item.flag,
      environment: item.env,
      takes: item.takes(),
    })),
    files: resolved.files,
    problems: resolved.problems,
  };
}

/** --help. */
export function helpText() {
  const lines = [
    "Terminal Matrix local runner",
    "",
    "  node runner/server.mjs [options]      (npm run runner -- [options])",
    "",
    "Serves the terminal page on 127.0.0.1 and runs programs with the compilers",
    "and interpreters on this computer, for that page only.",
    "",
    "Options (each is also a setting; see --print-config):",
  ];
  for (const item of SETTINGS) {
    lines.push(`  ${item.flag} <${item.kind === "int" ? "n" : item.kind}>${item.repeat ? " (may be repeated)" : ""}`);
    lines.push(`      ${item.help}`);
    lines.push(`      Takes ${item.takes()}. Built-in: ${show(item.default)}. Variable: ${item.env}.`);
  }
  lines.push(
    "  --config <file>",
    "      The settings file to read instead of ~/.terminal-code-collective/settings.json (also TCC_CONFIG).",
    "  --print-config [--json]",
    "      Show every setting, its value and where it came from, then exit.",
    "  --help",
    "      Show this, then exit.",
    "",
    "TCC_RUNNER_TOKEN sets the pairing code (16 to 256 letters, digits, - or _); without it each start makes a new one.",
    "The machine's policy file, which beats everything else:",
    `  ${machinePolicyPath()}`,
    ...(process.platform === "win32" ? ["  and, weaker, the same file under %ProgramFiles% when that names another folder."] : []),
    "TCC_POLICY names one more policy file, weaker than the machine's.",
    "A policy that cannot be read, or that enforces a value that is not valid, stops the runner.",
  );
  return lines.join("\n");
}
