/**
 * workspaces.mjs — workspace mode.
 *
 * Off unless the runner is started with `--workspaces <config.json>`. It lets
 * another program on this computer (Keystone's Workshop) do four things in a
 * folder the person named, and nothing else:
 *
 *   read    list a folder, read part of a text file, search for a piece of text
 *   edit    replace one piece of text that occurs exactly once in a file, or
 *           create a new file
 *   check   run one of the commands the config file lists, never one that
 *           arrives in a request
 *   undo    put back what an edit changed; show `git diff`
 *
 * The config file, the settings file that names it and the runner itself must
 * lie outside every workspace, or workspace mode does not start: nothing
 * working inside a workspace can widen its own permissions.
 *
 * What is never read, listed, searched, written or shown in a diff: .git,
 * node_modules, target, dist, files whose name starts with .env, and key files
 * (*.pem, *.key, *.pfx, id_rsa*). Every path is checked twice, as written and
 * after links are followed, and must stay inside the workspace.
 *
 * This is not a sandbox either. A check runs the project's own code with the
 * rights of whoever started the runner. Whoever may edit a file and then run a
 * check can therefore run anything; that is why the caller shows each edit to
 * the person first, and why a workspace should be a copy.
 *
 * One level only: every check gets KEYSTONE_WORKSHOP_DEPTH set to this
 * runner's depth plus one, and a runner that finds the variable already at 1
 * or more refuses workspace mode. A copy that is being worked on cannot start
 * working on a copy of its own.
 */

import { spawn, spawnSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync, realpathSync, statSync } from "node:fs";
import { readdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { childEnvironment, killTree, SessionError } from "./sessions.mjs";

export const DEPTH_VARIABLE = "KEYSTONE_WORKSHOP_DEPTH";

export const WORKSPACE_LIMITS = {
  fileBytes: 512 * 1024,
  sliceLines: 400,
  sliceBytes: 64 * 1024,
  defaultLines: 200,
  matches: 100,
  matchText: 240,
  searchedFiles: 20_000,
  checkOutput: 12_000,
  checkBuffer: 400_000,
  diffBytes: 200 * 1024,
  // Windows takes at most 32,767 characters on one command line.
  namesPerCommand: 16_000,
  keptChecks: 20,
};

const CLOSED_FOLDERS = new Set([".git", "node_modules", "target", "dist"]);
const CLOSED_FILES = [/^\.env/i, /\.pem$/i, /\.key$/i, /\.pfx$/i, /^id_rsa/i];
const NAME = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
// What a check's command and arguments may be made of. No spaces, quotes,
// percent signs or shell punctuation: on Windows a .cmd shim runs through
// cmd.exe, and nothing here needs quoting or can be read as more than a word.
const SAFE_WORD = /^[A-Za-z0-9_@+=:,./-]+$/;
const SAFE_PATH = /^[A-Za-z0-9_./-]+$/;
const SEGMENT = /^[^\\/:*?"<>|\u0000-\u001f]+$/;
// Terminal colour and cursor codes, for tools that print them whatever they are told.
const ANSI = /\u001b\[[0-9;?]*[A-Za-z]/g;

/** A refusal with a status, and for an edit how often the text occurs. */
export class WorkspaceError extends SessionError {
  constructor(status, message, details = {}) {
    super(status, message);
    this.details = details;
  }
}

/** How many workshops deep this process already is. Anything unreadable is 0. */
export function currentDepth(env = process.env) {
  const raw = String(env[DEPTH_VARIABLE] ?? "").trim();
  return /^\d+$/.test(raw) ? Number.parseInt(raw, 10) : 0;
}

function inside(root, path) {
  const rel = relative(root, path);
  if (rel === "") return "";
  return rel.startsWith("..") || isAbsolute(rel) ? null : rel;
}

const closed = (parts) => parts.some((part) => CLOSED_FOLDERS.has(part.toLowerCase()) || CLOSED_FILES.some((pattern) => pattern.test(part)));
/** The same for a real place, given from the workspace's root ("" is the root). */
const closedPlace = (rest) => closed(rest.split(sep).filter(Boolean));

/** Where the nearest folder above a path that exists really is, from the root; null when that is outside it. */
function folderPlace(root, absolute) {
  let folder = dirname(absolute);
  while (!existsSync(folder)) folder = dirname(folder);
  return inside(root, realpathSync.native(folder));
}

function segments(rel, allowEmpty) {
  if (typeof rel !== "string") throw new WorkspaceError(400, "A path is needed.");
  if (rel === "" && allowEmpty) return [];
  if (rel.includes("\0") || rel.includes("\\") || rel.startsWith("/") || /^[A-Za-z]:/.test(rel)) {
    throw new WorkspaceError(400, "Paths are relative to the workspace and use forward slashes.");
  }
  const parts = rel.split("/");
  for (const part of parts) {
    if (part === "" || part === "." || part === ".." || !SEGMENT.test(part) || part.endsWith(".") || part.endsWith(" ")) {
      throw new WorkspaceError(400, "That path cannot be used.");
    }
  }
  return parts;
}

/** Whether anything has this name, a link that leads nowhere included. */
function isThere(path) {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

/** Where a workspace-relative path really is, or a refusal. */
function locate(workspace, rel, { allowEmpty = false } = {}) {
  const parts = segments(rel, allowEmpty);
  if (closed(parts)) throw new WorkspaceError(403, "That part of the workspace is closed.");
  const absolute = join(workspace.root, ...parts);
  let real = null;
  try {
    real = realpathSync.native(absolute);
  } catch {
    real = null;
  }
  if (real !== null) {
    // A link or a junction may lead elsewhere: judge the place it leads to.
    const rest = inside(workspace.root, real);
    if (rest === null) throw new WorkspaceError(403, "That path leads out of the workspace.");
    if (closedPlace(rest)) throw new WorkspaceError(403, "That part of the workspace is closed.");
  } else {
    // A link to a place that does not exist yet cannot be followed, but writing
    // to it would make the file there, wherever that is.
    if (isThere(absolute)) throw new WorkspaceError(403, "That path is a link that leads nowhere.");
    // A new file goes where its folder really is, and that is judged the same way.
    const rest = folderPlace(workspace.root, absolute);
    if (rest === null) throw new WorkspaceError(403, "That path leads out of the workspace.");
    if (closedPlace(rest)) throw new WorkspaceError(403, "That part of the workspace is closed.");
  }
  return { path: parts.join("/"), absolute, exists: real !== null };
}

/**
 * Whether a name that git gave may be shown: the closed parts, and what lies
 * behind a link out of the workspace, are not. A link itself is, since its diff
 * is only where it leads.
 */
function showable(root) {
  const folders = new Map();
  return (name) => {
    const parts = name.split("/").filter(Boolean);
    if (closed(parts)) return false;
    const folder = parts.slice(0, -1).join("/");
    if (!folders.has(folder)) {
      const rest = folderPlace(root, join(root, ...parts));
      folders.set(folder, rest !== null && !closedPlace(rest));
    }
    return folders.get(folder);
  };
}

/** Names in lists short enough for one command line. */
function* inCommands(names, room = WORKSPACE_LIMITS.namesPerCommand) {
  let list = [];
  let used = 0;
  for (const name of names) {
    if (list.length > 0 && used + name.length > room) {
      yield list;
      list = [];
      used = 0;
    }
    list.push(name);
    used += name.length + 3; // the space, and the quotes a name with a blank gets
  }
  if (list.length > 0) yield list;
}

const isBinary = (buffer) => buffer.subarray(0, 8192).includes(0);
const linesOf = (text) => {
  const lines = text.split(/\r?\n/);
  if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
  return lines;
};

async function readText(found, limit = WORKSPACE_LIMITS.fileBytes) {
  if (!found.exists) throw new WorkspaceError(404, "There is no such file in the workspace.");
  const info = await stat(found.absolute);
  if (!info.isFile()) throw new WorkspaceError(400, "That is not a file.");
  if (info.size > limit) throw new WorkspaceError(413, "That file is larger than workspace mode handles.");
  const buffer = await readFile(found.absolute);
  if (isBinary(buffer)) throw new WorkspaceError(415, "That is not a text file.");
  return buffer.toString("utf8");
}

/** A program on PATH, as Windows would find it. `viaCmd` when it is a .cmd or .bat shim. */
export function findProgram(command, env = process.env) {
  if (process.platform !== "win32") return { file: command, viaCmd: false };
  if (isAbsolute(command)) return existsSync(command) ? { file: command, viaCmd: /\.(cmd|bat)$/i.test(command) } : null;
  const extensions = /\.[A-Za-z0-9]+$/.test(command) ? [""] : (env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD").split(";").filter(Boolean);
  for (const folder of (env.PATH ?? env.Path ?? "").split(";").filter(Boolean)) {
    for (const extension of extensions) {
      const file = join(folder, command + extension.toLowerCase());
      if (existsSync(file)) return { file, viaCmd: /\.(cmd|bat)$/i.test(file) };
    }
  }
  return null;
}

function checkOf(name, raw, root) {
  const where = `check "${name}"`;
  if (!NAME.test(name)) throw new Error(`a check's name must be letters, digits, - or _: "${name}"`);
  if (!raw || typeof raw !== "object") throw new Error(`${where} must be an object`);
  if (typeof raw.command !== "string" || !SAFE_WORD.test(raw.command)) throw new Error(`${where}: "command" must be one plain word`);
  const args = raw.args ?? [];
  if (!Array.isArray(args) || args.some((arg) => typeof arg !== "string" || (arg !== "{path}" && !SAFE_WORD.test(arg)))) {
    throw new Error(`${where}: every argument must be one plain word, or {path}`);
  }
  const takesPath = args.includes("{path}");
  let pathMustMatch = null;
  if (takesPath) {
    if (typeof raw.pathMustMatch !== "string" || raw.pathMustMatch === "") throw new Error(`${where} uses {path} and needs "pathMustMatch"`);
    pathMustMatch = new RegExp(raw.pathMustMatch);
  }
  const cwd = raw.cwd ?? "";
  const cwdParts = segments(cwd, true);
  const folder = join(root, ...cwdParts);
  if (closed(cwdParts) || !existsSync(folder) || !statSync(folder).isDirectory() || inside(root, realpathSync.native(folder)) === null) {
    throw new Error(`${where}: "cwd" must be a folder inside the workspace`);
  }
  const timeoutSeconds = raw.timeoutSeconds ?? 600;
  if (!Number.isInteger(timeoutSeconds) || timeoutSeconds < 1 || timeoutSeconds > 7200) throw new Error(`${where}: "timeoutSeconds" must be 1 to 7200`);
  return {
    name,
    title: typeof raw.title === "string" && raw.title.trim() !== "" ? raw.title.trim() : name,
    command: raw.command,
    args,
    cwd: cwdParts.join("/"),
    folder,
    takesPath,
    pathMustMatch,
    timeoutMs: timeoutSeconds * 1000,
  };
}

const RUNNER_FOLDER = fileURLToPath(new URL(".", import.meta.url));

/** A path's places: as it is written, in the folder that really is, and where it leads when it is a link. */
function placesOf(path) {
  const full = resolve(path);
  return [full, join(realpathSync.native(dirname(full)), basename(full)), realpathSync.native(full)];
}

/**
 * What decides what may be done in a workspace must not lie in one: whoever
 * works there could change it, and the change would hold from the next start.
 */
function keepOutside(list, what, path, instead = "Move it out of every workspace.") {
  for (const place of placesOf(path)) {
    const holder = list.find((workspace) => inside(workspace.root, place) !== null);
    if (holder) throw new Error(`${what} lies inside workspace "${holder.name}", so whoever edits there could change what the runner allows. ${instead}`);
  }
}

/**
 * Reads and checks a workspaces config. Throws an Error that says what is
 * wrong; `error.code === "DEPTH"` when workspace mode is refused because this
 * process is already inside a workshop. `settingsFiles` are the files that the
 * runner's settings were read from.
 */
export function loadWorkspaces(configPath, env = process.env, { settingsFiles = [] } = {}) {
  const depth = currentDepth(env);
  if (depth >= 1) {
    const error = new Error(
      `${DEPTH_VARIABLE} is ${depth}: this runner was started from inside a workshop, and a workshop does not get a workshop of its own.`,
    );
    error.code = "DEPTH";
    throw error;
  }
  let config;
  try {
    config = JSON.parse(readFileSync(configPath, "utf8"));
  } catch (error) {
    throw new Error(`the workspaces file could not be read: ${error.message}`);
  }
  if (!config || !Array.isArray(config.workspaces) || config.workspaces.length === 0) throw new Error('the workspaces file needs a "workspaces" list');
  const list = config.workspaces.map((raw) => {
    if (!raw || typeof raw !== "object" || !NAME.test(String(raw.name ?? ""))) throw new Error("every workspace needs a name of letters, digits, - or _");
    if (typeof raw.root !== "string" || !isAbsolute(raw.root) || !existsSync(raw.root) || !statSync(raw.root).isDirectory()) {
      throw new Error(`workspace "${raw.name}": "root" must be the full path of a folder that exists`);
    }
    const root = realpathSync.native(resolve(raw.root));
    const checks = new Map();
    for (const [name, check] of Object.entries(raw.checks ?? {})) checks.set(name, checkOf(name, check, root));
    return { name: raw.name, root, checks };
  });
  for (const a of list) {
    for (const b of list) {
      if (a !== b && (a.name === b.name || inside(a.root, b.root) !== null)) {
        throw new Error(`workspaces "${a.name}" and "${b.name}" share a name or lie inside one another`);
      }
    }
  }
  keepOutside(list, "the workspaces file", configPath);
  for (const file of settingsFiles) keepOutside(list, `the settings file ${file}`, file);
  keepOutside(list, "the runner itself", RUNNER_FOLDER, "Name a copy of that folder as the workspace instead.");
  return { depth, workspaces: list };
}

export class Workspaces {
  constructor({ depth, workspaces }, { env = process.env } = {}) {
    this.depth = depth;
    this.env = env;
    this.git = env.TCC_GIT && existsSync(env.TCC_GIT) ? { file: env.TCC_GIT, viaCmd: false } : findProgram("git", env);
    this.workspaces = new Map(
      workspaces.map((workspace) => [
        workspace.name,
        // history: what each file held before every edit of this launch, oldest first (null: it did not exist).
        { ...workspace, history: new Map(), lastChange: Promise.resolve(), running: null, runs: new Map(), isGit: this.#isGit(workspace.root) },
      ]),
    );
  }

  #git(root, args) {
    if (!this.git) return null;
    const result = spawnSync(this.git.file, ["-C", root, ...args], { encoding: "utf8", windowsHide: true, timeout: 30_000, maxBuffer: 32 * 1024 * 1024 });
    return result.status === 0 ? result.stdout : null;
  }

  #isGit(root) {
    return (this.#git(root, ["rev-parse", "--is-inside-work-tree"]) ?? "").trim() === "true";
  }

  #workspace(name) {
    const workspace = this.workspaces.get(name);
    if (!workspace) throw new WorkspaceError(404, "There is no workspace of that name.");
    return workspace;
  }

  info() {
    return {
      runner: "terminal-matrix",
      depth: this.depth + 1,
      workspaces: [...this.workspaces.values()].map((workspace) => ({
        name: workspace.name,
        git: workspace.isGit,
        checks: [...workspace.checks.values()].map((check) => ({ name: check.name, title: check.title, takesPath: check.takesPath })),
      })),
    };
  }

  async tree(name, dir = "") {
    const workspace = this.#workspace(name);
    const found = locate(workspace, dir, { allowEmpty: true });
    if (!found.exists || !statSync(found.absolute).isDirectory()) throw new WorkspaceError(404, "There is no such folder in the workspace.");
    const entries = [];
    for (const entry of await readdir(found.absolute, { withFileTypes: true })) {
      if (closed([entry.name])) continue;
      if (entry.isDirectory()) entries.push({ name: entry.name, type: "dir" });
      else if (entry.isFile()) entries.push({ name: entry.name, type: "file", size: statSync(join(found.absolute, entry.name)).size });
    }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    return { dir: found.path, entries };
  }

  async file(name, path, from, to) {
    const workspace = this.#workspace(name);
    const found = locate(workspace, path);
    const lines = linesOf(await readText(found));
    const first = Number.isInteger(from) && from >= 1 ? from : 1;
    let last = Number.isInteger(to) && to >= first ? to : first + WORKSPACE_LIMITS.defaultLines - 1;
    last = Math.min(last, first + WORKSPACE_LIMITS.sliceLines - 1, Math.max(lines.length, first));
    let text = lines.slice(first - 1, last).join("\n");
    while (Buffer.byteLength(text) > WORKSPACE_LIMITS.sliceBytes && last > first) {
      last -= 1;
      text = lines.slice(first - 1, last).join("\n");
    }
    return { path: found.path, totalLines: lines.length, from: first, to: Math.min(last, lines.length), text };
  }

  async search(name, query, under = "", max = WORKSPACE_LIMITS.matches) {
    const workspace = this.#workspace(name);
    if (typeof query !== "string" || query.trim() === "") throw new WorkspaceError(400, "There is nothing to search for.");
    const needle = query.toLowerCase();
    const limit = Math.max(1, Math.min(Number.isInteger(max) ? max : WORKSPACE_LIMITS.matches, WORKSPACE_LIMITS.matches));
    const start = locate(workspace, under, { allowEmpty: true });
    if (!start.exists) throw new WorkspaceError(404, "There is no such folder in the workspace.");
    const matches = [];
    let truncated = false;
    let visited = 0;
    const walk = async (absolute, rel) => {
      const entries = await readdir(absolute, { withFileTypes: true });
      entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
      for (const entry of entries) {
        if (truncated) return;
        if (closed([entry.name]) || entry.isSymbolicLink()) continue;
        const next = join(absolute, entry.name);
        const nextRel = rel === "" ? entry.name : `${rel}/${entry.name}`;
        if (entry.isDirectory()) {
          await walk(next, nextRel);
        } else if (entry.isFile()) {
          visited += 1;
          if (visited > WORKSPACE_LIMITS.searchedFiles) {
            truncated = true;
            return;
          }
          if (statSync(next).size > WORKSPACE_LIMITS.fileBytes) continue;
          const buffer = await readFile(next);
          if (isBinary(buffer)) continue;
          const text = buffer.toString("utf8");
          if (!text.toLowerCase().includes(needle)) continue;
          const lines = linesOf(text);
          for (let index = 0; index < lines.length; index += 1) {
            if (!lines[index].toLowerCase().includes(needle)) continue;
            if (matches.length >= limit) {
              truncated = true;
              return;
            }
            matches.push({ path: nextRel, line: index + 1, text: lines[index].slice(0, WORKSPACE_LIMITS.matchText) });
          }
        }
      }
    };
    if (statSync(start.absolute).isDirectory()) await walk(start.absolute, start.path);
    return { matches, truncated };
  }

  /**
   * Changes to a workspace happen one at a time, in the order they came in. Two
   * edits of one file at the same moment would otherwise both start from the
   * text before either, and the second to be written would undo the first.
   */
  #inTurn(workspace, change) {
    const done = workspace.lastChange.then(change);
    workspace.lastChange = done.catch(() => {}); // a refused change does not hold up the next one
    return done;
  }

  async edit(name, body) {
    const workspace = this.#workspace(name);
    return this.#inTurn(workspace, () => this.#edit(workspace, body));
  }

  async #edit(workspace, body) {
    const found = locate(workspace, body.path);
    const remember = (before) => {
      if (!workspace.history.has(found.path)) workspace.history.set(found.path, []);
      workspace.history.get(found.path).push(before);
    };
    if (typeof body.create === "string") {
      if (found.exists) throw new WorkspaceError(409, "That file exists already.");
      if (!existsSync(dirname(found.absolute))) throw new WorkspaceError(404, "The folder for that file does not exist.");
      if (Buffer.byteLength(body.create) > WORKSPACE_LIMITS.fileBytes) throw new WorkspaceError(413, "That file is larger than workspace mode handles.");
      try {
        // "wx": fails when the file is there. Another program may have made it
        // since it was looked for.
        await writeFile(found.absolute, body.create, { encoding: "utf8", flag: "wx" });
      } catch (error) {
        if (error.code === "EEXIST") throw new WorkspaceError(409, "That file exists already.");
        throw error;
      }
      remember(null);
      return { path: found.path, changed: true, linesBefore: 0, linesAfter: linesOf(body.create).length };
    }
    if (typeof body.find !== "string" || typeof body.replace !== "string" || body.find === "") {
      throw new WorkspaceError(400, 'An edit needs "path", "find" and "replace", or "path" and "create".');
    }
    const text = await readText(found);
    // The file's own line endings are kept, whichever kind the edit arrives with.
    const eol = text.includes("\r\n") ? "\r\n" : "\n";
    const asFile = (piece) => piece.replace(/\r\n?/g, "\n").replace(/\n/g, eol);
    const find = asFile(body.find);
    const replace = asFile(body.replace);
    const occurrences = text.split(find).length - 1;
    if (occurrences !== 1) {
      throw new WorkspaceError(
        409,
        occurrences === 0 ? "The text to replace is not in the file." : `The text to replace occurs ${occurrences} times in the file; it must occur exactly once.`,
        { occurrences },
      );
    }
    const changed = text.replace(find, () => replace);
    if (Buffer.byteLength(changed) > WORKSPACE_LIMITS.fileBytes) throw new WorkspaceError(413, "The file would become larger than workspace mode handles.");
    await writeFile(found.absolute, changed, "utf8");
    remember(text);
    return { path: found.path, changed: true, linesBefore: linesOf(text).length, linesAfter: linesOf(changed).length };
  }

  /** Undoes the last edit of one file, or every edit of this launch. Touches nothing else. */
  async revert(name, path) {
    const workspace = this.#workspace(name);
    return this.#inTurn(workspace, () => this.#revert(workspace, path));
  }

  async #revert(workspace, path) {
    const putBack = async (rel, before) => {
      const found = locate(workspace, rel);
      if (before === null) {
        if (found.exists) await unlink(found.absolute);
      } else {
        await writeFile(found.absolute, before, "utf8");
      }
    };
    const restored = [];
    if (typeof path === "string" && path !== "") {
      const found = locate(workspace, path);
      const history = workspace.history.get(found.path);
      if (history && history.length > 0) {
        await putBack(found.path, history.pop());
        if (history.length === 0) workspace.history.delete(found.path);
        restored.push(found.path);
      }
    } else {
      for (const [rel, history] of workspace.history) {
        await putBack(rel, history[0]);
        restored.push(rel);
      }
      workspace.history.clear();
    }
    return { ok: true, restored };
  }

  /**
   * What changed in the workspace, by names from its own root. The workspace
   * may be one folder of a larger checkout, so git is asked about that folder
   * only; and it is asked for names first, so that no line of a closed file is
   * ever read out.
   */
  diff(name) {
    const workspace = this.#workspace(name);
    const none = { git: false, diff: "", files: [] };
    if (!workspace.isGit) return none;
    const { root } = workspace;
    const prefix = this.#git(root, ["rev-parse", "--show-prefix"]);
    const status = this.#git(root, ["status", "--porcelain=v1", "-z", "--no-renames", "--untracked-files=all", "--", "."]);
    const changed = this.#git(root, ["diff", "--relative", "--name-only", "-z", "--no-renames", "--no-ext-diff"]);
    if (prefix === null || status === null || changed === null) return none;
    const mayShow = showable(root);
    // git status names files from the root of the checkout, after two letters and a blank.
    const above = prefix.replace(/\r?\n$/, "");
    const files = status.split("\0").filter(Boolean).map((entry) => entry.slice(3)).map((file) => (file.startsWith(above) ? file.slice(above.length) : file)).filter(mayShow);
    let diff = "";
    for (const names of inCommands(changed.split("\0").filter((file) => file !== "" && mayShow(file)))) {
      if (diff.length >= WORKSPACE_LIMITS.diffBytes) break;
      const part = this.#git(root, [
        "--no-pager", "--literal-pathspecs", "-c", "core.quotepath=off",
        "diff", "--relative", "--no-renames", "--submodule=short", "--no-color", "--no-ext-diff", "--no-textconv", "--", ...names,
      ]);
      if (part === null) return none;
      diff += part;
    }
    return { git: true, diff: diff.slice(0, WORKSPACE_LIMITS.diffBytes), files };
  }

  startCheck(name, checkName, path) {
    const workspace = this.#workspace(name);
    const check = workspace.checks.get(String(checkName ?? ""));
    if (!check) throw new WorkspaceError(404, "This workspace has no check of that name.");
    if (workspace.running) throw new WorkspaceError(409, "A check is already running in this workspace.");
    let args = check.args;
    if (check.takesPath) {
      if (typeof path !== "string" || !SAFE_PATH.test(path) || !check.pathMustMatch.test(path)) {
        throw new WorkspaceError(400, "This check runs on one file, and that path is not one it accepts.");
      }
      // The path is given as the check sees it, from the check's own folder.
      const rel = check.cwd === "" ? path : `${check.cwd}/${path}`;
      const found = locate(workspace, rel);
      if (!found.exists || !statSync(found.absolute).isFile()) throw new WorkspaceError(404, "There is no such file for the check to run on.");
      args = args.map((arg) => (arg === "{path}" ? path : arg));
    } else if (path !== undefined && path !== null && path !== "") {
      throw new WorkspaceError(400, "This check does not take a file.");
    }
    const program = findProgram(check.command, this.env);
    if (!program) throw new WorkspaceError(422, `"${check.command}" was not found on this computer.`);

    // What a check prints is read by a program, and by a model after that: no
    // colour codes. NO_COLOR only: with FORCE_COLOR set as well, Node warns
    // that one of them is ignored, and that warning would land in the output.
    const env = childEnvironment(this.env, { [DEPTH_VARIABLE]: String(this.depth + 1), NO_COLOR: "1" });
    // Every word was checked against SAFE_WORD or SAFE_PATH, so the line for a
    // .cmd shim needs no quoting beyond the shim's own path.
    const child = program.viaCmd
      ? spawn(this.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", `""${program.file}" ${args.join(" ")}"`], {
          cwd: check.folder, env, windowsHide: true, windowsVerbatimArguments: true, stdio: ["ignore", "pipe", "pipe"],
        })
      : spawn(program.file, args, { cwd: check.folder, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], detached: process.platform !== "win32" });

    const run = { id: randomBytes(12).toString("hex"), check: check.name, started: Date.now(), ended: null, exitCode: null, output: "", produced: 0, done: false, child };
    const take = (chunk) => {
      const text = chunk.toString("utf8").replace(ANSI, "");
      run.produced += text.length;
      run.output = (run.output + text).slice(-WORKSPACE_LIMITS.checkBuffer);
    };
    const finish = (code, note) => {
      if (run.done) return;
      run.done = true;
      run.ended = Date.now();
      run.exitCode = code;
      if (note) take(`\n[${note}]\n`);
      clearTimeout(timer);
      workspace.running = null;
      run.child = null;
    };
    const timer = setTimeout(() => {
      killTree(child);
      finish(null, `stopped: the check ran longer than ${Math.round(check.timeoutMs / 1000)} seconds`);
    }, check.timeoutMs);
    child.stdout.on("data", take);
    child.stderr.on("data", take);
    child.on("error", (error) => finish(null, `the check could not be started: ${error.message}`));
    child.on("close", (code) => finish(code, null));

    workspace.running = run;
    workspace.runs.set(run.id, run);
    while (workspace.runs.size > WORKSPACE_LIMITS.keptChecks) workspace.runs.delete(workspace.runs.keys().next().value);
    return { id: run.id };
  }

  #run(name, id) {
    const run = this.#workspace(name).runs.get(String(id));
    if (!run) throw new WorkspaceError(404, "There is no such check run.");
    return run;
  }

  checkStatus(name, id) {
    const run = this.#run(name, id);
    const output = run.output.slice(-WORKSPACE_LIMITS.checkOutput);
    return {
      done: run.done,
      exitCode: run.exitCode,
      seconds: ((run.ended ?? Date.now()) - run.started) / 1000,
      output,
      truncated: run.produced > output.length,
    };
  }

  killCheck(name, id) {
    const run = this.#run(name, id);
    if (!run.done && run.child) {
      killTree(run.child);
      run.output += "\n[stopped on request]\n";
    }
    return { ok: true };
  }

  shutdown() {
    for (const workspace of this.workspaces.values()) {
      if (workspace.running?.child) killTree(workspace.running.child);
    }
  }

  /** One request. Returns the JSON to answer with; throws WorkspaceError to refuse. */
  async route(method, pathname, query, body) {
    if (method === "GET" && pathname === "/work/info") return this.info();
    const match = /^\/work\/([^/]+)\/(tree|file|search|edit|check|diff|revert)(?:\/([a-f0-9]{24})(?:\/(kill))?)?$/.exec(pathname);
    if (!match) throw new WorkspaceError(404, "Not found.");
    const [, encoded, action, id, kill] = match;
    let name;
    try {
      name = decodeURIComponent(encoded);
    } catch {
      throw new WorkspaceError(400, "That workspace name cannot be read.");
    }
    const number = (key) => (query.has(key) ? Number.parseInt(query.get(key), 10) : undefined);
    if (id !== undefined && action !== "check") throw new WorkspaceError(404, "Not found.");
    if (method === "GET") {
      if (action === "tree") return this.tree(name, query.get("dir") ?? "");
      if (action === "file") return this.file(name, query.get("path") ?? "", number("from"), number("to"));
      if (action === "diff") return this.diff(name);
      if (action === "check" && id && !kill) return this.checkStatus(name, id);
    }
    if (method === "POST") {
      if (action === "search") return this.search(name, body.query, body.under ?? "", body.max);
      if (action === "edit") return this.edit(name, body);
      if (action === "revert") return this.revert(name, body.path);
      if (action === "check" && !id) return this.startCheck(name, body.check, body.path);
      if (action === "check" && id && kill) return this.killCheck(name, id);
    }
    throw new WorkspaceError(405, "That is not something workspace mode does.");
  }
}
