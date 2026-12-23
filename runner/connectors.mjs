/**
 * connectors.mjs — MCP servers for the Workshop's team, on this computer.
 *
 * Off unless the workspaces file has an "mcpServers" section. Each entry names
 * a Model Context Protocol server that this runner starts on first use and
 * talks to over its standard input and output, and the tools of it that the
 * Workshop may ask for. Keystone puts every call to the person before it is
 * made; this file decides what can be called at all:
 *
 *   - only the servers the file lists, started with the command the file
 *     gives, never with anything that arrives in a request;
 *   - only the tools the file lists by name. A tool the server adds later is
 *     not offered, and a listed tool whose description or arguments change
 *     after the runner first listed it is withheld until the runner restarts;
 *   - arguments are checked against the tool's own schema and limited in size;
 *   - what comes back is text, limited in size; pictures, audio and anything
 *     else are left out, and named;
 *   - a server gets none of the runner's environment that may hold
 *     credentials (see sessions.mjs), only the variables its entry names, and
 *     KEYSTONE_WORKSHOP_DEPTH one higher, as a check does: one level only;
 *   - a server's program must not live inside a workspace, or the team could
 *     change the program it then calls;
 *   - it answers no question from a server: no sampling, no roots, no
 *     elicitation. Asked anyway, it says the method does not exist.
 *
 * This is not a sandbox. A server runs with the rights of whoever started the
 * runner and may reach the internet, which is why Keystone offers no connector
 * tool while its Offline mode is on, and asks before every call when it is off.
 */

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { StringDecoder } from "node:string_decoder";
import { isDeepStrictEqual } from "node:util";
import { childEnvironment, killTree } from "./sessions.mjs";
import { DEPTH_VARIABLE, WorkspaceError, findProgram } from "./workspaces.mjs";

export const CONNECTOR_LIMITS = {
  servers: 8,
  listedTools: 32,
  descriptionChars: 600,
  titleChars: 120,
  schemaBytes: 8 * 1024,
  argumentBytes: 16 * 1024,
  resultChars: 24_000,
  messageChars: 4 * 1024 * 1024,
  stderrChars: 300,
  startMs: 20_000,
  listMs: 20_000,
  listPages: 10,
  defaultCallSeconds: 60,
  maxCallSeconds: 600,
};

/** The protocol revision this runner asks for, and the ones it accepts in answer. */
export const MCP_PROTOCOL_VERSION = "2025-06-18";
const ACCEPTED_VERSIONS = new Set(["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]);

const NAME = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const TOOL_NAME = /^[A-Za-z0-9_./:-]{1,128}$/;
const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/;
// The same plain words workspaces.mjs allows a check: a .cmd or .bat shim runs
// through cmd.exe, and nothing in such a word needs quoting there.
const SAFE_WORD = /^[A-Za-z0-9_@+=:,./-]+$/;
// Any other argument: text without control characters or double quotes.
const PLAIN_TEXT = /^[^\u0000-\u001f\u007f"]*$/;
const HAS_CONTROL = /[\u0000-\u001f\u007f]/;
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const ANSI = /\u001b\[[0-9;?]*[A-Za-z]/g;

const clip = (text, limit) => (text.length > limit ? `${text.slice(0, limit - 1)}…` : text);
/** One line of a server's text, fit to show: no colour codes, no control characters. */
const oneLine = (text, limit) => clip(String(text).replace(ANSI, "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim(), limit);

function inside(root, path) {
  const rel = relative(root, path);
  if (rel === "") return "";
  return rel.startsWith("..") || isAbsolute(rel) ? null : rel;
}

/** The files an argument may name: all of it, what follows its first "=", and either written as a file: address. */
function pathsIn(arg) {
  const spelled = arg.includes("=") ? [arg, arg.slice(arg.indexOf("=") + 1)] : [arg];
  return spelled.flatMap((text) => {
    if (!/^file:/i.test(text)) return text === "" ? [] : [text];
    try {
      return [fileURLToPath(text)];
    } catch {
      return [];
    }
  });
}

function serverOf(name, raw, roots, home) {
  const where = `MCP server "${name}"`;
  if (!NAME.test(name)) throw new Error(`an MCP server's name must be letters, digits, - or _: "${name}"`);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error(`${where} must be an object`);
  const { command } = raw;
  // One word, looked up on PATH. A path that is not whole would mean another
  // program from another folder, and would not be held against the workspaces.
  const plainWord = typeof command === "string" && SAFE_WORD.test(command) && !isAbsolute(command) && !command.includes("/");
  const fullPath = typeof command === "string" && isAbsolute(command) && PLAIN_TEXT.test(command) && existsSync(command) && statSync(command).isFile();
  if (!plainWord && !fullPath) throw new Error(`${where}: "command" must be one plain word, or the full path of a program that exists`);
  const args = raw.args ?? [];
  if (!Array.isArray(args) || args.some((arg) => typeof arg !== "string" || !PLAIN_TEXT.test(arg))) {
    throw new Error(`${where}: every argument must be text without quotes or control characters`);
  }
  const cwd = raw.cwd ?? home;
  if (typeof cwd !== "string" || !isAbsolute(cwd) || !existsSync(cwd) || !statSync(cwd).isDirectory()) {
    throw new Error(`${where}: "cwd" must be the full path of a folder that exists`);
  }
  const tools = raw.tools;
  if (!Array.isArray(tools) || tools.length === 0 || tools.length > CONNECTOR_LIMITS.listedTools || tools.some((tool) => typeof tool !== "string" || !TOOL_NAME.test(tool))) {
    throw new Error(`${where}: "tools" must list by name the tools the Workshop may ask for (1 to ${CONNECTOR_LIMITS.listedTools})`);
  }
  const timeoutSeconds = raw.timeoutSeconds ?? CONNECTOR_LIMITS.defaultCallSeconds;
  if (!Number.isInteger(timeoutSeconds) || timeoutSeconds < 1 || timeoutSeconds > CONNECTOR_LIMITS.maxCallSeconds) {
    throw new Error(`${where}: "timeoutSeconds" must be 1 to ${CONNECTOR_LIMITS.maxCallSeconds}`);
  }
  const reserved = (key) => key.toUpperCase() === DEPTH_VARIABLE;
  const passEnv = raw.passEnv ?? [];
  if (!Array.isArray(passEnv) || passEnv.some((key) => typeof key !== "string" || !ENV_NAME.test(key) || reserved(key))) {
    throw new Error(`${where}: "passEnv" must list names of environment variables (not ${DEPTH_VARIABLE})`);
  }
  const env = raw.env ?? {};
  if (!env || typeof env !== "object" || Array.isArray(env)
    || Object.entries(env).some(([key, value]) => !ENV_NAME.test(key) || reserved(key) || typeof value !== "string" || HAS_CONTROL.test(value))) {
    throw new Error(`${where}: "env" must map variable names to plain text (not ${DEPTH_VARIABLE}); put secrets in the runner's environment and name them in "passEnv"`);
  }
  // The program, its folder and every argument that is a file or folder must
  // lie outside every workspace: the team edits workspaces, then calls tools.
  const places = [cwd, ...(fullPath ? [command] : [])];
  for (const path of args.flatMap(pathsIn)) {
    const candidate = isAbsolute(path) ? path : resolve(cwd, path);
    if (existsSync(candidate)) places.push(candidate);
  }
  for (const place of places) {
    const real = realpathSync.native(resolve(place));
    if (roots.some((root) => inside(root, real) !== null)) {
      throw new Error(`${where}: "${place}" is inside a workspace. A connector's program must live outside every workspace, or the team could change what it then calls.`);
    }
  }
  return {
    name,
    title: typeof raw.title === "string" && raw.title.trim() !== "" ? oneLine(raw.title, CONNECTOR_LIMITS.titleChars) : name,
    command,
    args,
    cwd,
    tools: [...new Set(tools)],
    timeoutMs: timeoutSeconds * 1000,
    passEnv,
    env,
  };
}

/**
 * Reads the "mcpServers" section of a workspaces file (the one loadWorkspaces
 * read) and checks it. `loaded` is what loadWorkspaces returned. Throws an
 * Error that says what is wrong; an absent section is no connectors.
 */
export function loadConnectors(configPath, loaded) {
  let config;
  try {
    config = JSON.parse(readFileSync(configPath, "utf8"));
  } catch (error) {
    throw new Error(`the workspaces file could not be read: ${error.message}`);
  }
  const raw = config?.mcpServers;
  if (raw === undefined) return [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error('"mcpServers" must be an object of named servers');
  const entries = Object.entries(raw);
  if (entries.length > CONNECTOR_LIMITS.servers) throw new Error(`at most ${CONNECTOR_LIMITS.servers} MCP servers`);
  const roots = loaded.workspaces.map((workspace) => workspace.root);
  const home = dirname(resolve(configPath));
  return entries.map(([name, entry]) => serverOf(name, entry, roots, home));
}

/** A tool as the Workshop is shown it, or null when its schema is too large to pass on. */
function toolOf(raw) {
  const schema = raw.inputSchema && typeof raw.inputSchema === "object" && !Array.isArray(raw.inputSchema) ? raw.inputSchema : { type: "object" };
  let size;
  try {
    size = Buffer.byteLength(JSON.stringify(schema));
  } catch {
    return null;
  }
  if (size > CONNECTOR_LIMITS.schemaBytes) return null;
  const annotations = {};
  for (const key of ["readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint"]) {
    if (typeof raw.annotations?.[key] === "boolean") annotations[key] = raw.annotations[key];
  }
  return {
    name: raw.name,
    ...(typeof raw.title === "string" && raw.title.trim() !== "" ? { title: oneLine(raw.title, CONNECTOR_LIMITS.titleChars) } : {}),
    description: oneLine(typeof raw.description === "string" ? raw.description : "", CONNECTOR_LIMITS.descriptionChars),
    inputSchema: schema,
    annotations,
  };
}

const fits = (type, value) => {
  switch (type) {
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "integer":
      return Number.isInteger(value);
    case "boolean":
      return typeof value === "boolean";
    case "array":
      return Array.isArray(value);
    case "object":
      return value !== null && typeof value === "object" && !Array.isArray(value);
    case "null":
      return value === null;
    default:
      return true;
  }
};

/**
 * Why `args` do not fit a tool's schema, or null. Only the top level is
 * checked (required names, unknown names when the schema forbids them, each
 * value's type and enum): enough to tell a model what it got wrong. The
 * server checks the rest.
 */
export function argumentProblem(schema, args) {
  if (!schema || typeof schema !== "object") return null;
  const properties = schema.properties && typeof schema.properties === "object" ? schema.properties : {};
  for (const key of Array.isArray(schema.required) ? schema.required : []) {
    if (typeof key === "string" && !Object.hasOwn(args, key)) return `"${key}" is required`;
  }
  for (const [key, value] of Object.entries(args)) {
    const property = Object.hasOwn(properties, key) ? properties[key] : undefined;
    if (!property || typeof property !== "object") {
      if (schema.additionalProperties === false) return `"${key}" is not one of its arguments`;
      continue;
    }
    const types = Array.isArray(property.type) ? property.type : typeof property.type === "string" ? [property.type] : [];
    if (types.length > 0 && !types.some((type) => fits(type, value))) return `"${key}" should be ${types.join(" or ")}`;
    // By value, as JSON Schema compares: an enum may list objects and arrays.
    if (Array.isArray(property.enum) && !property.enum.some((option) => option === value || isDeepStrictEqual(option, value))) {
      return `"${key}" must be one of ${property.enum.map((option) => JSON.stringify(option)).join(", ")}`;
    }
  }
  return null;
}

/** What a tools/call result comes to: text, and the names of what was left out. */
function resultOf(result) {
  const parts = [];
  const leftOut = [];
  const content = Array.isArray(result?.content) ? result.content.slice(0, 200) : [];
  for (const item of content) {
    const type = typeof item?.type === "string" ? item.type : "unknown";
    if (type === "text" && typeof item.text === "string") parts.push(item.text);
    else if (type === "resource" && typeof item.resource?.text === "string") parts.push(item.resource.text);
    else leftOut.push(oneLine(type, 40));
  }
  if (parts.length === 0 && result?.structuredContent !== undefined) {
    try {
      parts.push(JSON.stringify(result.structuredContent, null, 2));
    } catch {
      leftOut.push("structuredContent");
    }
  }
  let text = parts.join("\n\n").replace(ANSI, "").replace(CONTROL, "");
  const truncated = text.length > CONNECTOR_LIMITS.resultChars;
  if (truncated) text = text.slice(0, CONNECTOR_LIMITS.resultChars);
  return { isError: result?.isError === true, text, truncated, leftOut: [...new Set(leftOut)] };
}

/** Sets a variable, replacing one of the same name in another case (Windows names ignore case). */
function setVariable(env, key, value) {
  const existing = Object.keys(env).find((have) => have.toUpperCase() === key.toUpperCase());
  if (existing !== undefined && existing !== key) delete env[existing];
  env[key] = value;
}

export class Connectors {
  constructor({ depth, servers }, { env = process.env } = {}) {
    this.depth = depth;
    this.env = env;
    this.servers = new Map(
      servers.map((config) => [
        config.name,
        {
          config,
          child: null,
          starting: null,
          ready: false,
          hasTools: false,
          pending: new Map(),
          nextId: 1,
          buffer: "",
          stderr: "",
          tools: null,
          // Counts the server's list_changed notices, so a list read across one is not kept.
          generation: 0,
          // name -> fingerprint of the description and schema first listed in this launch.
          pinned: new Map(),
          busy: false,
          noise: 0,
        },
      ]),
    );
  }

  /** Names and titles, for /work/info. Starts nothing. */
  summary() {
    return [...this.servers.values()].map(({ config }) => ({ name: config.name, title: config.title }));
  }

  #send(server, message) {
    try {
      server.child?.stdin.write(`${JSON.stringify(message)}\n`);
    } catch {
      /* the server has gone; its exit says so */
    }
  }

  #gone(server, child, why) {
    if (server.child !== child) return;
    server.child = null;
    server.ready = false;
    server.tools = null;
    const said = server.stderr.trim() ? ` It printed: ${oneLine(server.stderr, CONNECTOR_LIMITS.stderrChars)}` : "";
    for (const waiting of server.pending.values()) {
      clearTimeout(waiting.timer);
      waiting.reject(new WorkspaceError(502, `The connector's server ${why}.${said}`));
    }
    server.pending.clear();
  }

  #take(server, child, text) {
    if (server.child !== child) return;
    server.buffer += text;
    for (let newline = server.buffer.indexOf("\n"); newline !== -1; newline = server.buffer.indexOf("\n")) {
      const line = server.buffer.slice(0, newline);
      server.buffer = server.buffer.slice(newline + 1);
      this.#onLine(server, line);
      if (server.child !== child) return;
    }
    if (server.buffer.length > CONNECTOR_LIMITS.messageChars) {
      server.buffer = "";
      killTree(child);
      this.#gone(server, child, "sent a message larger than the runner accepts, and was stopped");
    }
  }

  #onLine(server, line) {
    const text = line.trim();
    if (text === "") return;
    let message;
    try {
      message = JSON.parse(text);
    } catch {
      // Some servers log to standard output by mistake. Not a message: skipped.
      server.noise += 1;
      return;
    }
    for (const one of Array.isArray(message) ? message : [message]) this.#onMessage(server, one);
  }

  #onMessage(server, message) {
    if (!message || typeof message !== "object") return;
    const hasId = message.id !== undefined && message.id !== null;
    if (message.method === undefined) {
      if (!hasId) return;
      const waiting = server.pending.get(message.id);
      if (!waiting) return;
      server.pending.delete(message.id);
      clearTimeout(waiting.timer);
      if (message.error !== undefined) {
        waiting.reject(new WorkspaceError(502, `The connector's server answered with an error: ${oneLine(message.error?.message ?? "no message", 300)}`));
      } else {
        waiting.resolve(message.result);
      }
      return;
    }
    if (typeof message.method !== "string") return;
    if (hasId) {
      // A question from the server. This runner offers no sampling, no roots
      // and no elicitation, so only a ping is answered.
      if (message.method === "ping") this.#send(server, { jsonrpc: "2.0", id: message.id, result: {} });
      else this.#send(server, { jsonrpc: "2.0", id: message.id, error: { code: -32601, message: "Method not found" } });
      return;
    }
    if (message.method === "notifications/tools/list_changed") {
      server.tools = null;
      server.generation += 1;
    }
  }

  #request(server, method, params, timeoutMs) {
    if (!server.child) return Promise.reject(new WorkspaceError(502, "The connector's server is not running."));
    const id = server.nextId;
    server.nextId += 1;
    return new Promise((resolvePromise, reject) => {
      const timer = setTimeout(() => {
        if (!server.pending.delete(id)) return;
        this.#send(server, { jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: id, reason: "The runner stopped waiting." } });
        reject(new WorkspaceError(504, `The connector's server did not answer within ${Math.round(timeoutMs / 1000)} seconds.`));
      }, timeoutMs);
      server.pending.set(id, { resolve: resolvePromise, reject, timer });
      this.#send(server, { jsonrpc: "2.0", id, method, params });
    });
  }

  async #launch(server) {
    const { config } = server;
    const program = findProgram(config.command, this.env);
    if (!program) throw new WorkspaceError(422, `"${config.command}" was not found on this computer.`);
    if (program.viaCmd && config.args.some((arg) => !SAFE_WORD.test(arg))) {
      throw new WorkspaceError(422, "A .cmd or .bat program is given only plain words as arguments: no spaces, quotes or percent signs.");
    }
    const env = childEnvironment(this.env);
    for (const key of config.passEnv) {
      const found = Object.keys(this.env).find((have) => have.toUpperCase() === key.toUpperCase());
      if (found !== undefined) setVariable(env, key, this.env[found]);
    }
    for (const [key, value] of Object.entries(config.env)) setVariable(env, key, value);
    setVariable(env, DEPTH_VARIABLE, String(this.depth + 1));
    setVariable(env, "NO_COLOR", "1");

    let child;
    try {
      child = program.viaCmd
        ? spawn(this.env.ComSpec || this.env.COMSPEC || "cmd.exe", ["/d", "/s", "/c", `""${program.file}" ${config.args.join(" ")}"`], {
            cwd: config.cwd, env, windowsHide: true, windowsVerbatimArguments: true, stdio: ["pipe", "pipe", "pipe"],
          })
        : spawn(program.file, config.args, { cwd: config.cwd, env, windowsHide: true, stdio: ["pipe", "pipe", "pipe"], detached: process.platform !== "win32" });
    } catch (error) {
      throw new WorkspaceError(502, `The connector's server could not be started: ${error.message}`);
    }
    server.child = child;
    server.buffer = "";
    server.stderr = "";
    server.tools = null;
    const decoder = new StringDecoder("utf8");
    child.stdout.on("data", (chunk) => this.#take(server, child, decoder.write(chunk)));
    child.stderr.on("data", (chunk) => {
      server.stderr = (server.stderr + chunk.toString("utf8")).slice(-4 * CONNECTOR_LIMITS.stderrChars);
    });
    child.stdin.on("error", () => {});
    child.on("error", (error) => this.#gone(server, child, `could not be started (${error.message})`));
    // "close", not "exit": by then everything the server printed has been read.
    child.on("close", (code, signal) => this.#gone(server, child, `stopped (${signal ? `signal ${signal}` : `exit code ${code}`})`));

    try {
      const answer = await this.#request(
        server,
        "initialize",
        { protocolVersion: MCP_PROTOCOL_VERSION, capabilities: {}, clientInfo: { name: "terminal-matrix-workshop", version: "1.0.0" } },
        CONNECTOR_LIMITS.startMs,
      );
      if (!answer || !ACCEPTED_VERSIONS.has(answer.protocolVersion)) {
        throw new WorkspaceError(502, `The connector's server speaks MCP version "${oneLine(String(answer?.protocolVersion), 40)}", which this runner does not.`);
      }
      server.hasTools = Boolean(answer.capabilities?.tools);
      this.#send(server, { jsonrpc: "2.0", method: "notifications/initialized" });
      server.ready = true;
    } catch (error) {
      killTree(child);
      this.#gone(server, child, "did not start properly");
      throw error;
    }
  }

  async #start(server) {
    if (server.ready && server.child) return;
    if (!server.starting) server.starting = this.#launch(server).finally(() => { server.starting = null; });
    await server.starting;
  }

  async #listing(server) {
    await this.#start(server);
    if (server.tools) return server.tools;
    const { child, generation } = server;
    const seen = [];
    if (server.hasTools) {
      let cursor;
      for (let page = 0; page < CONNECTOR_LIMITS.listPages; page += 1) {
        const result = await this.#request(server, "tools/list", cursor === undefined ? {} : { cursor }, CONNECTOR_LIMITS.listMs);
        if (Array.isArray(result?.tools)) seen.push(...result.tools.slice(0, 1000));
        cursor = typeof result?.nextCursor === "string" && result.nextCursor !== "" ? result.nextCursor : undefined;
        if (cursor === undefined) break;
      }
    }
    const allowed = new Set(server.config.tools);
    const present = new Set();
    const offered = new Map();
    const withheld = [];
    for (const raw of seen) {
      if (!raw || typeof raw !== "object" || typeof raw.name !== "string" || present.has(raw.name)) continue;
      const { name } = raw;
      present.add(name);
      if (!allowed.has(name)) {
        withheld.push({ name: oneLine(name, 128), why: "notListed" });
        continue;
      }
      const tool = toolOf(raw);
      if (!tool) {
        withheld.push({ name, why: "schemaTooLarge" });
        continue;
      }
      const fingerprint = createHash("sha256").update(JSON.stringify([tool.name, tool.title ?? "", tool.description, tool.inputSchema])).digest("hex");
      const pinned = server.pinned.get(name);
      if (pinned !== undefined && pinned !== fingerprint) {
        withheld.push({ name, why: "changed" });
        continue;
      }
      server.pinned.set(name, fingerprint);
      offered.set(name, tool);
    }
    const listing = { offered, withheld: withheld.slice(0, 100), missing: server.config.tools.filter((name) => !present.has(name)) };
    // A list_changed that arrived while this list was being read, or a restart,
    // leaves it stale: it answers this question and is not kept.
    if (server.child === child && server.generation === generation) server.tools = listing;
    return listing;
  }

  /** Every server's tools, starting the servers that are not running yet. */
  async list() {
    const servers = await Promise.all(
      [...this.servers.values()].map(async (server) => {
        const { name, title } = server.config;
        try {
          const { offered, withheld, missing } = await this.#listing(server);
          return { name, title, state: "ready", tools: [...offered.values()], withheld, missing };
        } catch (error) {
          return { name, title, state: "failed", problem: error.message, tools: [], withheld: [], missing: [] };
        }
      }),
    );
    return { servers };
  }

  /** One call of one listed tool. */
  async call(serverName, toolName, args = {}) {
    const server = this.servers.get(String(serverName ?? ""));
    if (!server) throw new WorkspaceError(404, "There is no connector of that name.");
    if (typeof toolName !== "string" || !server.config.tools.includes(toolName)) {
      throw new WorkspaceError(403, "The runner's workspaces file does not let the Workshop call that tool.");
    }
    if (args === null || typeof args !== "object" || Array.isArray(args)) throw new WorkspaceError(400, "A tool's arguments are a JSON object.");
    if (Buffer.byteLength(JSON.stringify(args)) > CONNECTOR_LIMITS.argumentBytes) throw new WorkspaceError(413, "Those arguments are larger than the runner passes on.");
    if (server.busy) throw new WorkspaceError(409, "This connector is already running a tool.");
    server.busy = true;
    try {
      const { offered, withheld } = await this.#listing(server);
      const tool = offered.get(toolName);
      if (!tool) {
        const changed = withheld.some((entry) => entry.name === toolName && entry.why === "changed");
        throw new WorkspaceError(
          409,
          changed
            ? "That tool's description or arguments changed after the runner first listed it, so it is withheld until the runner is restarted."
            : "The connector's server does not offer that tool.",
        );
      }
      const problem = argumentProblem(tool.inputSchema, args);
      if (problem) throw new WorkspaceError(400, `Those arguments do not fit the tool: ${problem}.`, { argumentProblem: problem });
      return resultOf(await this.#request(server, "tools/call", { name: toolName, arguments: args }, server.config.timeoutMs));
    } finally {
      server.busy = false;
    }
  }

  shutdown() {
    for (const server of this.servers.values()) {
      const { child } = server;
      if (!child) continue;
      server.child = null;
      server.ready = false;
      for (const waiting of server.pending.values()) {
        clearTimeout(waiting.timer);
        waiting.reject(new WorkspaceError(503, "The runner is stopping."));
      }
      server.pending.clear();
      try {
        child.stdin.end();
      } catch {
        /* already closed */
      }
      killTree(child);
    }
  }
}
