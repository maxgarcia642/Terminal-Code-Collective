// What the unit tests need to know about the machine they run on.
//
// ROOT used to be `new URL("../../", import.meta.url).pathname`. On Windows that
// is "/C:/Users/...", which Node resolves to "C:\C:\Users\...", so every test
// that read a project file failed there. fileURLToPath gives the real path; the
// forward slashes keep it safe to paste into a Python string literal.

import { fileURLToPath } from "node:url";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const ROOT = fileURLToPath(new URL("../../", import.meta.url)).replace(/\\/g, "/");

/** The Python 3 command here: `python3` on Linux and macOS, usually `python` on Windows. */
export const PYTHON =
  ["python3", "python"].find(
    (cmd) => spawnSync(cmd, ["-c", "import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)"]).status === 0,
  ) ?? null;

function visualStudioVcvars() {
  if (process.platform !== "win32") return null;
  const vswhere = join(
    process.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)",
    "Microsoft Visual Studio",
    "Installer",
    "vswhere.exe",
  );
  if (!existsSync(vswhere)) return null;
  const found = spawnSync(
    vswhere,
    ["-latest", "-products", "*", "-requires", "Microsoft.VisualStudio.Component.VC.Tools.x86.x64", "-property", "installationPath"],
    { encoding: "utf8" },
  );
  const base = (found.stdout ?? "").trim().split(/\r?\n/)[0];
  if (!base) return null;
  const vcvars = join(base, "VC", "Auxiliary", "Build", "vcvars64.bat");
  return existsSync(vcvars) ? vcvars : null;
}

/**
 * A native C++17 compiler, or null. Returns `{ name, build(source) -> exePath }`.
 * g++ and clang++ are used as found; on Windows without either, MSVC is located
 * through vswhere. MSVC needs _USE_MATH_DEFINES for M_PI, which the GNU and
 * LLVM libraries define without being asked.
 */
export function nativeCxx() {
  for (const cmd of ["g++", "clang++"]) {
    if (spawnSync(cmd, ["--version"]).status === 0) {
      return {
        name: cmd,
        build(source) {
          const exe = join(mkdtempSync(join(tmpdir(), "tcc-native-")), process.platform === "win32" ? "collective.exe" : "collective");
          execFileSync(cmd, ["-std=c++17", "-O2", "-o", exe, source]);
          return exe;
        },
      };
    }
  }
  const vcvars = visualStudioVcvars();
  if (!vcvars) return null;
  return {
    name: "msvc",
    build(source) {
      const dir = mkdtempSync(join(tmpdir(), "tcc-native-"));
      const script = join(dir, "build.cmd");
      writeFileSync(
        script,
        [
          "@echo off",
          `call "${vcvars}" >nul`,
          "if errorlevel 1 exit /b 1",
          `cl /nologo /EHsc /O2 /std:c++17 /D_USE_MATH_DEFINES /Fe:collective.exe "${source.replace(/\//g, "\\")}" >build.log 2>&1`,
        ].join("\r\n"),
      );
      execFileSync("cmd.exe", ["/d", "/c", script], { cwd: dir });
      return join(dir, "collective.exe");
    },
  };
}

/**
 * Run a native program with all of its input up front and return what it
 * printed. A Windows console program writes "\r\n" for every "\n"; that is the
 * C runtime's text mode, not the program, so it is undone here.
 */
export function runNative(exe, stdin) {
  return execFileSync(exe, { input: stdin }).toString().replace(/\r\n/g, "\n");
}
