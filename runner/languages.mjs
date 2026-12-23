/**
 * languages.mjs — what the local runner can run, and how.
 *
 * Every entry names the real compiler or interpreter for a language. A program
 * is written to a temporary folder byte for byte and started the way its
 * language is normally started; its standard input stays open, so input(),
 * Scanner, cin and read_line wait for the viewer to type.
 *
 * Not listed: PowerShell. Run through pipes, Read-Host does not print its
 * prompt, and showing a prompt and then waiting is the point of this runner.
 * Not listed: bash. On Windows it is WSL's, which needs a Linux distribution
 * installed, and `read -p` has the same trouble with its prompt as Read-Host.
 *
 * SQL runs in PostgreSQL compiled to WebAssembly (PGlite, a dependency of this
 * project, so nothing else is installed): sql-run.mjs reads input the way psql
 * does, with \prompt, and has pgTAP for tests.
 *
 * Only languages that the test suite actually exercises are listed
 * (tests/unit/runner.test.js runs a program with typed input in each one that
 * is installed). A toolchain that is not installed is reported as missing,
 * never guessed at.
 */

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const UNBUFFER = join(HERE, "unbuffer.c");
const SQL_RUN = join(HERE, "sql-run.mjs");
const WINDOWS = process.platform === "win32";
const EXE = WINDOWS ? "program.exe" : "program";

// See node-stdin.cjs: it lets a Node program end by itself while its input pipe
// is still open, as it would in a terminal.
const NODE_PRELOAD = ["--require", join(HERE, "node-stdin.cjs")];

// A name in Java may hold the letters of any language: Año, Übung, Привет. (On
// Windows java itself only finds a class whose name the system's code page can
// spell, so Привет compiles on an English one and then does not start.)
const JAVA_NAME = String.raw`[\p{L}\p{Nl}\p{Sc}\p{Pc}][\p{L}\p{Nl}\p{Sc}\p{Pc}\p{Nd}\p{Mn}\p{Mc}]*`;
// A Java file's package line. Only comments may stand before it, so a line in a
// comment or further down that looks like one is not taken for it.
const JAVA_PACKAGE = new RegExp(String.raw`^(?:\s|\/\/[^\n]*(?:\n|$)|\/\*[^*]*\*+(?:[^/*][^*]*\*+)*\/)*package\s+(${JAVA_NAME}(?:\s*\.\s*${JAVA_NAME})*)\s*;`, "u");
const JAVA_PUBLIC_CLASS = new RegExp(String.raw`^\s*public\s+(?:final\s+|abstract\s+)*class\s+(${JAVA_NAME})`, "mu");
const JAVA_MAIN_CLASS = new RegExp(String.raw`class\s+(${JAVA_NAME})[^{]*\{(?:(?!\bclass\s)[\s\S])*?\bstatic\s+void\s+main\s*\(`, "u");

function probe(command, args) {
  try {
    const r = spawnSync(command, args, { encoding: "utf8", windowsHide: true, timeout: 15000 });
    if (r.status !== 0) return null;
    return (r.stdout || r.stderr || "").trim().split(/\r?\n/)[0] || "";
  } catch {
    return null;
  }
}

function firstWorking(candidates) {
  for (const [command, ...args] of candidates) {
    const version = probe(command, args);
    if (version !== null) return { command, version };
  }
  return null;
}

/**
 * The command a setting names (pythonCommand and the like), and nothing else:
 * when it does not answer, the language is missing and `problems` says why,
 * instead of another toolchain being used in its place.
 */
function given(command, args, key, problems) {
  const version = probe(command, args);
  if (version !== null) return { command, version };
  problems.push(`${key} ${command} did not answer to ${args.join(" ")}`);
  return null;
}

/** Visual Studio's environment script, found through vswhere; null when absent. */
function findVcvars() {
  if (!WINDOWS) return null;
  const vswhere = join(process.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)", "Microsoft Visual Studio", "Installer", "vswhere.exe");
  if (!existsSync(vswhere)) return null;
  const r = spawnSync(
    vswhere,
    ["-latest", "-products", "*", "-requires", "Microsoft.VisualStudio.Component.VC.Tools.x86.x64", "-property", "installationPath"],
    { encoding: "utf8", windowsHide: true },
  );
  const base = (r.stdout ?? "").trim().split(/\r?\n/)[0];
  if (!base) return null;
  const vcvars = join(base, "VC", "Auxiliary", "Build", "vcvars64.bat");
  return existsSync(vcvars) ? { vcvars, base } : null;
}

/** The installed version of a package of this project, or null when it is not installed. */
function packageVersion(...name) {
  try {
    return JSON.parse(readFileSync(join(HERE, "..", "node_modules", ...name, "package.json"), "utf8")).version ?? null;
  } catch {
    return null;
  }
}

function nodeMajorMinor(command) {
  const v = probe(command, ["--version"]);
  const m = v && /^v(\d+)\.(\d+)/.exec(v);
  return m ? { version: v, major: Number(m[1]), minor: Number(m[2]) } : null;
}

/** The standards a program is compiled to when the settings name none. */
export const DEFAULT_C_STANDARD = "c17";
export const DEFAULT_CPP_STANDARD = "c++17";
export const DEFAULT_RUST_EDITION = "2021";

/** What a person installs to get C or C++. */
const NATIVE_NEEDS = WINDOWS ? "GCC, Clang, or Visual Studio with its C++ tools" : "GCC or Clang";

/** How detectNative looks for compilers. Tests hand it their own. */
const LOOK = { firstWorking, findVcvars, given };

/**
 * Find a C or C++ compiler. `cxx` picks the C++ driver. A compiler named in
 * the settings (cCommand, cppCommand) is the only one tried: one that takes
 * gcc's options, or cl alone for Visual Studio's, which is found through
 * vswhere since it needs its environment script. Named or not, cl is not used
 * for a C standard it has no switch for, and `problems` says so.
 */
export function detectNative(cxx, options = {}, problems = [], look = LOOK) {
  const key = cxx ? "cppCommand" : "cCommand";
  const chosen = cxx ? options.commands?.cpp : options.commands?.c;
  const std = (cxx ? options.cppStandard : options.cStandard) || (cxx ? DEFAULT_CPP_STANDARD : DEFAULT_C_STANDARD);
  const msvc = (named) => {
    const vs = look.findVcvars();
    if (!vs) {
      if (named) problems.push(`${key} ${named}: Visual Studio's C and C++ tools were not found through vswhere`);
      return null;
    }
    if (!cxx && msvcCSwitch(std) === null) {
      problems.push(`cStandard ${std}: Visual Studio's cl has no switch for it (it takes c11 and c23, and c17 as its own C mode), so C is not offered with cl`);
      return null;
    }
    return { kind: "msvc", command: "cl", vcvars: vs.vcvars, version: `MSVC (${vs.base.split(/[\\/]/).slice(-2).join(" ")})`, std };
  };
  if (chosen && /^cl(\.exe)?$/i.test(chosen)) return msvc(chosen);
  if (chosen && /[\\/]cl(\.exe)?$/i.test(chosen)) {
    problems.push(`${key} ${chosen}: name Visual Studio's compiler as cl alone; it is found through vswhere, since it needs its environment script`);
    return null;
  }
  if (chosen) {
    const tool = look.given(chosen, ["--version"], key, problems);
    return tool ? { kind: "gnu", ...tool, std } : null;
  }
  const gnu = look.firstWorking(cxx ? [["g++", "--version"], ["clang++", "--version"]] : [["gcc", "--version"], ["clang", "--version"]]);
  if (gnu) return { kind: "gnu", ...gnu, std };
  return msvc(null);
}

/**
 * cl's switch for a C++ standard. It has none below C++14, and one switch,
 * /std:c++latest, for everything after C++20.
 */
export function msvcCppSwitch(std) {
  const plain = std.replace(/^gnu/, "c");
  return { "c++11": "/std:c++14", "c++14": "/std:c++14", "c++17": "/std:c++17", "c++20": "/std:c++20" }[plain] ?? "/std:c++latest";
}

/**
 * cl's switch for a C standard: "" for C17, the default, which cl has always
 * been left to compile in its own C mode; null for C89 and C99, which cl has
 * no switch for, so a C program is never compiled to a standard not asked for.
 */
export function msvcCSwitch(std) {
  return (
    { c11: "/std:c11", gnu11: "/std:c11", c17: "", gnu17: "", c2x: "/std:clatest", c23: "/std:clatest", gnu2x: "/std:clatest", gnu23: "/std:clatest" }[std] ??
    null
  );
}

function nativePlan(tool, source, cxx) {
  const std = tool.std ?? (cxx ? DEFAULT_CPP_STANDARD : DEFAULT_C_STANDARD);
  if (tool.kind === "msvc" && !cxx && msvcCSwitch(std) === null) throw new Error(`Visual Studio's cl has no switch for ${std}`);
  if (tool.kind === "gnu") {
    return {
      compile: {
        command: tool.command,
        args: [`-std=${std}`, "-O1", "-o", EXE, source, ...(cxx ? ["-x", "c++", UNBUFFER] : [UNBUFFER]), ...(cxx ? [] : ["-lm"])],
      },
      run: { command: `./${EXE}`, args: [], local: true },
    };
  }
  // MSVC: the environment script and the compiler run from one generated .cmd.
  // _USE_MATH_DEFINES gives M_PI, which the GNU and LLVM libraries define for
  // C++ without being asked, and for C under a gnu standard; it is a
  // command-line switch, not an edit.
  const flags = cxx ? `/EHsc ${msvcCppSwitch(std)} /TP` : [msvcCSwitch(std), "/TC"].filter(Boolean).join(" ");
  return {
    script: {
      name: "build.cmd",
      text: [
        "@echo off",
        `call "${tool.vcvars}" >nul`,
        "if errorlevel 1 exit /b 1",
        `cl /nologo ${flags} /D_USE_MATH_DEFINES /Fe:${EXE} "${source}" "${UNBUFFER}"`,
      ].join("\r\n"),
    },
    compile: { command: process.env.ComSpec || "cmd.exe", args: ["/d", "/c", "build.cmd"] },
    run: { command: EXE, args: [], local: true },
  };
}

/**
 * The table. `detect(options, problems)` returns { version, ...tool } or null;
 * `options` is what toolchainOptions() in settings.mjs makes of the settings,
 * and a command it names is the only one tried. `needs` is what a person has to
 * install for it, for the page to say when it was not found. `plan(tool)`
 * returns { file, compile?, script?, run, env? }.
 */
export const LANGUAGES = [
  {
    id: "python",
    label: "Python",
    extensions: ["py"],
    input: "input()",
    needs: "Python 3",
    detect: (options = {}, problems = []) =>
      options.commands?.python
        ? given(options.commands.python, ["--version"], "pythonCommand", problems)
        : firstWorking(WINDOWS ? [["python", "--version"], ["python3", "--version"]] : [["python3", "--version"], ["python", "--version"]]),
    plan: (tool) => ({
      file: "main.py",
      run: { command: tool.command, args: ["-u", "main.py"] },
      env: { PYTHONUNBUFFERED: "1", PYTHONIOENCODING: "utf-8", PYTHONDONTWRITEBYTECODE: "1" },
    }),
  },
  {
    id: "javascript",
    label: "JavaScript (Node.js)",
    extensions: ["js", "mjs", "cjs"],
    input: "readline",
    needs: "Node.js",
    detect: () => {
      const v = nodeMajorMinor(process.execPath);
      return v ? { command: process.execPath, version: `Node.js ${v.version}` } : null;
    },
    plan: (tool) => ({ file: "main.js", run: { command: tool.command, args: [...NODE_PRELOAD, "main.js"] } }),
  },
  {
    id: "typescript",
    label: "TypeScript (Node.js type stripping)",
    extensions: ["ts", "mts"],
    input: "readline",
    needs: "Node.js 23.6 or newer to start the runner with",
    detect: () => {
      const v = nodeMajorMinor(process.execPath);
      // Node runs .ts files directly, erasing the types, from 23.6.
      if (!v || v.major < 23 || (v.major === 23 && v.minor < 6)) return null;
      return { command: process.execPath, version: `Node.js ${v.version}` };
    },
    plan: (tool) => ({ file: "main.ts", run: { command: tool.command, args: ["--no-warnings", ...NODE_PRELOAD, "main.ts"] } }),
  },
  {
    id: "java",
    label: "Java",
    extensions: ["java"],
    input: "Scanner(System.in)",
    needs: "a JDK, both javac and java",
    detect: (options = {}, problems = []) => {
      const named = options.commands ?? {};
      const javac = named.javac ? given(named.javac, ["-version"], "javacCommand", problems) : firstWorking([["javac", "-version"]]);
      const java = named.java ? given(named.java, ["-version"], "javaCommand", problems) : firstWorking([["java", "-version"]]);
      return javac && java ? { command: java.command, javac: javac.command, version: javac.version } : null;
    },
    // Compile, then run the class that declares main. The file takes the name of
    // the public class, as javac requires; with no public class it is Main.java.
    // `-d .` puts a class with a package in that package's folder, and java
    // finds it there by its full name only.
    plan: (tool, code) => {
      const packageName = JAVA_PACKAGE.exec(code)?.[1].replace(/\s+/g, "");
      const publicClass = JAVA_PUBLIC_CLASS.exec(code)?.[1];
      const mainClass = JAVA_MAIN_CLASS.exec(code)?.[1] ?? publicClass ?? "Main";
      const file = `${publicClass ?? "Main"}.java`;
      return {
        file,
        compile: { command: tool.javac, args: ["-encoding", "UTF-8", "-d", ".", file] },
        run: { command: tool.command, args: ["-Dfile.encoding=UTF-8", "-cp", ".", packageName ? `${packageName}.${mainClass}` : mainClass] },
      };
    },
  },
  {
    id: "c",
    label: "C",
    extensions: ["c"],
    input: "scanf / fgets",
    needs: NATIVE_NEEDS,
    detect: (options, problems) => detectNative(false, options, problems),
    plan: (tool) => ({ file: "main.c", ...nativePlan(tool, "main.c", false) }),
  },
  {
    id: "cpp",
    label: "C++",
    extensions: ["cpp", "cc", "cxx"],
    input: "cin",
    needs: NATIVE_NEEDS,
    detect: (options, problems) => detectNative(true, options, problems),
    plan: (tool) => ({ file: "main.cpp", ...nativePlan(tool, "main.cpp", true) }),
  },
  {
    id: "rust",
    label: "Rust",
    extensions: ["rs"],
    input: "stdin().read_line",
    needs: "Rust's compiler, rustc",
    detect: (options = {}, problems = []) => {
      const tool = options.commands?.rustc ? given(options.commands.rustc, ["--version"], "rustcCommand", problems) : firstWorking([["rustc", "--version"]]);
      return tool ? { ...tool, edition: options.rustEdition || DEFAULT_RUST_EDITION } : null;
    },
    plan: (tool) => ({
      file: "main.rs",
      compile: { command: tool.command, args: ["--edition", tool.edition ?? DEFAULT_RUST_EDITION, "-o", EXE, "main.rs"] },
      run: { command: WINDOWS ? EXE : `./${EXE}`, args: [], local: true },
    }),
  },
  {
    id: "sql",
    label: "SQL (PostgreSQL in PGlite)",
    extensions: ["sql"],
    input: "\\prompt 'text' name, then :'name'",
    needs: "this project's own packages, which npm ci installs",
    detect: () => {
      const pglite = packageVersion("@electric-sql", "pglite");
      const pgtap = packageVersion("@electric-sql", "pglite-pgtap");
      if (!pglite || !pgtap || !existsSync(SQL_RUN)) return null;
      return { command: process.execPath, version: `PGlite ${pglite} with pgTAP (PostgreSQL in WebAssembly)` };
    },
    plan: (tool) => ({ file: "main.sql", run: { command: tool.command, args: [...NODE_PRELOAD, SQL_RUN, "main.sql"] } }),
  },
];

const ALIASES = {
  "c++": "cpp",
  js: "javascript",
  node: "javascript",
  ts: "typescript",
  py: "python",
  rs: "rust",
  postgres: "sql",
  postgresql: "sql",
  psql: "sql",
  pgsql: "sql",
};

export function normalizeLanguage(name) {
  const key = String(name ?? "").toLowerCase();
  return ALIASES[key] ?? key;
}

/**
 * Probe every toolchain once. Returns a Map of id -> { language, tool }.
 *
 * `options.languages` lists the languages to offer (all when absent); the
 * others are not probed, and the map's `off` set names them. The map's
 * `problems` list says which command named in the settings did not answer.
 */
export function detectAll(options = {}) {
  const found = new Map();
  const wanted = options.languages ?? LANGUAGES.map((language) => language.id);
  const off = new Set();
  const problems = [];
  for (const language of LANGUAGES) {
    if (!wanted.includes(language.id)) {
      off.add(language.id);
      continue;
    }
    const tool = language.detect(options, problems);
    if (tool) found.set(language.id, { language, tool });
  }
  Object.defineProperty(found, "off", { value: off });
  Object.defineProperty(found, "problems", { value: problems });
  return found;
}

export function describe(found) {
  return LANGUAGES.map((language) => {
    const hit = found.get(language.id);
    return {
      id: language.id,
      label: language.label,
      extensions: language.extensions,
      input: language.input,
      needs: language.needs,
      available: Boolean(hit),
      // Turned off in the settings, as opposed to not installed.
      ...(found.off?.has(language.id) ? { off: true } : {}),
      version: hit ? hit.tool.version : null,
      compiled: hit ? Boolean(language.plan(hit.tool, "").compile) : null,
    };
  });
}
