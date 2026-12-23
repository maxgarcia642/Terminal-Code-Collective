#!/usr/bin/env node
/**
 * server.mjs — the local runner.
 *
 *   npm run local            build the site, then serve it with the runner
 *   node runner/server.mjs   serve an existing build (dist/)
 *
 * It serves the terminal page on http://127.0.0.1:<port> and, for that page
 * only, runs programs with the compilers and interpreters installed on this
 * computer. Java, C, C++, Rust and the rest then take typed input a line at a
 * time, the way they do in a real terminal.
 *
 * A server that runs code must not be reachable by other web pages, so every
 * request to /exec is refused unless all of these hold:
 *   1. the Host header is this loopback address (stops DNS rebinding);
 *   2. the Origin and Sec-Fetch-Site headers, when a browser sends them, say
 *      the request comes from this same page (stops other sites);
 *   3. it carries the token generated for this launch, which is written into
 *      the page this server hands out and nowhere else;
 *   4. a request with a body is JSON, and no larger than what it carries
 *      allows: a program, up to six times the source limit (JSON may write
 *      one byte as six); a line of input, six times the input limit; eof and
 *      kill, 16 KB; /work, 1 MiB.
 * No cross-origin headers are sent unless an origin is named as below, so a
 * preflight from another site fails. It listens on 127.0.0.1 only.
 *
 * One widening of /exec, which the person asks for by name: an origin given
 * with --allow-exec-origin may run programs too (Keystone's chat does, for a
 * model on this computer, after the person has read each program and said
 * yes). It gets the cross-origin headers for exactly that origin and still
 * needs the token, which this process prints at start and the person carries
 * over by hand. No other origin gains anything.
 *
 *   node runner/server.mjs --allow-exec-origin http://localhost:4173
 *
 * Workspace mode (off unless started with --workspaces <config.json>) adds
 * /work: reading, one exact edit and listed checks inside named folders, for
 * another program on this computer. See workspaces.mjs. The same four rules
 * hold for /work, with one widening that the person asks for by name: an
 * origin given with --allow-origin may call /work (never /exec), and gets the
 * cross-origin headers for exactly that origin. It still needs the token,
 * which this process prints at start and the person carries over by hand.
 *
 * A workspaces file may also list MCP servers ("mcpServers"); then /work/tools
 * lists the tools the file allows and /work/tools/call calls one, under the
 * same rules. See connectors.mjs.
 *
 *   node runner/server.mjs --workspaces workspaces.json --allow-origin http://localhost:4173
 *
 * Everything above, and the limits, the languages offered and the compilers
 * used, are settings: a flag, a TCC_RUNNER_* variable, a settings file, or an
 * administrator's policy file can set each one. See settings.mjs, --help and
 * --print-config.
 */

import http from "node:http";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { detectAll, describe } from "./languages.mjs";
import { Sessions, SessionError } from "./sessions.mjs";
import { Workspaces, loadWorkspaces } from "./workspaces.mjs";
import { Connectors, loadConnectors } from "./connectors.mjs";
import {
  FLAG,
  SettingsError,
  changedSettings,
  describeSettings,
  helpText,
  isOrigin,
  isToken,
  limitsFrom,
  resolveSettings,
  settingsReport,
  toolchainOptions,
} from "./settings.mjs";

export { isOrigin };

const ROOT = fileURLToPath(new URL("..", import.meta.url));
// /work's requests, as before: 1 MiB.
const MAX_BODY = 1_048_576;
// eof and kill carry nothing ({}), so a little is plenty.
const CONTROL_BODY = 16_384;
// JSON may write one byte of text as six (\u0001), so a body that carries a
// text of n bytes may be 6n bytes, plus the rest of the object around it.
const JSON_WORST = 6;
const JSON_ROOM = 4_096;

/**
 * The largest body each /exec request may have, from the limits on what it
 * carries: a program's source, a line of typed input, or nothing. Each is
 * read in full only up to its own cap, and every valid source or line fits,
 * however its JSON is escaped.
 */
export function bodyLimits({ maxSourceBytes, maxStdinBytes }) {
  return {
    run: JSON_WORST * maxSourceBytes + JSON_ROOM,
    stdin: JSON_WORST * maxStdinBytes + JSON_ROOM,
    control: CONTROL_BODY,
    work: MAX_BODY,
  };
}

/** The Host headers this runner answers to: its own loopback address, by IP or by name. */
export function loopbackHosts(port) {
  const names = ["127.0.0.1", "localhost", "[::1]"];
  // A browser leaves http's own port out of the address, and out of Host with it.
  return [...names.map((name) => `${name}:${port}`), ...(port === 80 ? names : [])];
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".py": "text/plain; charset=utf-8",
  ".zip": "application/zip",
  ".whl": "application/octet-stream",
  ".map": "application/json; charset=utf-8",
};

// The same isolation the hosted site sets in vercel.json: without it the
// browser withholds SharedArrayBuffer and in-page Python cannot block on input.
const PAGE_HEADERS = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

function sameToken(given, expected) {
  if (typeof given !== "string") return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Why a request is refused, or null when it may proceed. `otherOrigins` are
 * the origins named with --allow-origin; only /work passes any.
 */
export function refusal(req, { port, token }, otherOrigins = new Set()) {
  const host = String(req.headers.host ?? "").toLowerCase();
  if (!loopbackHosts(port).includes(host)) return { status: 403, message: "This runner only answers on its own loopback address." };
  const origin = req.headers.origin;
  const named = origin !== undefined && otherOrigins.has(origin);
  if (origin !== undefined && origin !== `http://${host}` && !named) return { status: 403, message: "Requests from other sites are refused." };
  const site = req.headers["sec-fetch-site"];
  if (site !== undefined && site !== "same-origin" && !named) return { status: 403, message: "Requests from other sites are refused." };
  if (!sameToken(req.headers["x-tcc-token"], token)) return { status: 401, message: "Missing or wrong runner token." };
  if (req.method === "POST") {
    const type = String(req.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
    if (type !== "application/json") return { status: 415, message: "Send JSON." };
  }
  return null;
}

function send(res, status, body, extra = {}) {
  const raw = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(raw),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...extra,
  });
  res.end(raw);
}

/**
 * The bytes of a request's body. One past the limit is refused at once, and the
 * rest of it is still read, but not kept: left in the connection, it would stand
 * in front of the next request there, which then waits until Node gives the
 * connection up as idle, and is cut off without an answer.
 */
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size <= limit) return chunks.push(chunk);
      chunks.length = 0;
      reject(new SessionError(413, "That request is larger than the runner accepts."));
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function readJson(req, limit = MAX_BODY) {
  const raw = await readBody(req, limit);
  if (!raw.length) return {};
  try {
    const body = JSON.parse(raw.toString("utf8"));
    if (body === null || typeof body !== "object" || Array.isArray(body)) throw new Error("not an object");
    return body;
  } catch {
    throw new SessionError(400, "The request body is not a JSON object.");
  }
}

export function createRunner({
  port = 8787,
  token = randomBytes(24).toString("hex"),
  dist = join(ROOT, "dist"),
  limits,
  toolchains = detectAll(),
  workspaces = null,
  connectors = [],
  allowOrigins = [],
  execOrigins = [],
} = {}) {
  // The token is written into the page; one that is not plain letters and digits could change the page.
  if (!isToken(token)) throw new TypeError("A runner token is 16 to 256 letters, digits, - or _.");
  const sessions = new Sessions(toolchains, limits);
  const caps = bodyLimits(sessions.limits);
  const state = { port, token };
  // Workspace mode exists only when a config was loaded; without one /work is a 404 like any other path.
  const work = workspaces ? new Workspaces(workspaces) : null;
  // Connectors exist only inside workspace mode, and only when the same file lists some.
  const tools = work && connectors.length > 0 ? new Connectors({ depth: workspaces.depth, servers: connectors }) : null;
  const otherOrigins = new Set(work ? allowOrigins.filter(isOrigin) : []);
  // Origins that may run programs (/exec). Named on their own: --allow-origin never opens /exec.
  const execOthers = new Set(execOrigins.filter(isOrigin));

  const onThisAddress = (req) => loopbackHosts(state.port).includes(String(req.headers.host ?? "").toLowerCase());

  /** Cross-origin headers for a request from one of `named`, and none for anybody else. */
  function corsFor(req, named) {
    const origin = req.headers.origin;
    return origin !== undefined && named.has(origin) ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {};
  }

  /** A preflight carries no token. It is answered for a named origin on this address, and for nobody else. */
  function preflight(req, res, cors) {
    if (!onThisAddress(req) || cors["Access-Control-Allow-Origin"] === undefined) return send(res, 403, { error: "Requests from other sites are refused." });
    res.writeHead(204, {
      ...cors,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "content-type, x-tcc-token",
      "Access-Control-Allow-Private-Network": "true",
      "Access-Control-Max-Age": "600",
    });
    return res.end();
  }

  async function workAnswer(req, url, body) {
    if (req.method === "GET" && url.pathname === "/work/info") return { ...work.info(), connectors: tools ? tools.summary() : [] };
    if (url.pathname === "/work/tools" || url.pathname === "/work/tools/call") {
      if (!tools) throw new SessionError(404, "This runner's workspaces file lists no MCP servers.");
      if (req.method === "GET" && url.pathname === "/work/tools") return tools.list();
      if (req.method === "POST" && url.pathname === "/work/tools/call") return tools.call(body.server, body.tool, body.arguments ?? {});
      throw new SessionError(405, "That is not something workspace mode does.");
    }
    return work.route(req.method, url.pathname, url.searchParams, body);
  }

  async function workApi(req, res, url) {
    const cors = corsFor(req, otherOrigins);
    if (req.method === "OPTIONS") return preflight(req, res, cors);
    const denied = refusal(req, state, otherOrigins);
    if (denied) return send(res, denied.status, { error: denied.message }, cors);
    try {
      const body = req.method === "POST" ? await readJson(req, caps.work) : {};
      return send(res, 200, await workAnswer(req, url, body), cors);
    } catch (err) {
      if (!(err instanceof SessionError)) throw err;
      return send(res, err.status, { error: err.message, ...(err.details ?? {}) }, cors);
    }
  }

  /** What /exec answers: [status, body]. */
  async function execAnswer(req, url) {
    const path = url.pathname;
    if (req.method === "GET" && path === "/exec/languages") {
      const { maxSessions, maxSourceBytes, maxOutputBytes, maxStdinBytes, compileMs, idleMs, wallMs } = sessions.limits;
      const limits = { maxSessions, maxSourceBytes, maxOutputBytes, maxStdinBytes, compileSeconds: compileMs / 1000, idleMinutes: idleMs / 60_000, runMinutes: wallMs / 60_000 };
      return [200, { platform: process.platform, languages: describe(toolchains), limits }];
    }
    if (req.method === "POST" && path === "/exec/run") {
      const body = await readJson(req, caps.run);
      return [200, await sessions.start({ language: body.language, code: body.code, seconds: body.seconds })];
    }
    const match = /^\/exec\/run\/([a-f0-9]{24})\/(events|stdin|eof|kill)$/.exec(path);
    if (match) {
      const [, id, action] = match;
      if (req.method === "GET" && action === "events") {
        const from = Number.parseInt(url.searchParams.get("from") ?? "0", 10);
        return [200, await sessions.read(id, Number.isFinite(from) && from >= 0 ? from : 0)];
      }
      if (req.method === "POST") {
        const body = await readJson(req, action === "stdin" ? caps.stdin : caps.control);
        if (action === "stdin") sessions.write(id, body.data);
        else if (action === "eof") sessions.end(id);
        else if (action === "kill") sessions.kill(id);
        else return [405, { error: "Method not allowed." }];
        return [200, { ok: true }];
      }
    }
    return [req.method === "GET" || req.method === "POST" ? 404 : 405, { error: "Not found." }];
  }

  async function api(req, res, url) {
    // Only an origin named with --allow-exec-origin gets cross-origin headers; the page needs none.
    const cors = corsFor(req, execOthers);
    if (req.method === "OPTIONS") return preflight(req, res, cors);
    const denied = refusal(req, state, execOthers);
    if (denied) return send(res, denied.status, { error: denied.message }, cors);
    try {
      const [status, body] = await execAnswer(req, url);
      return send(res, status, body, cors);
    } catch (err) {
      // Said here, with the headers, so a named origin can read why.
      if (!(err instanceof SessionError)) throw err;
      return send(res, err.status, { error: err.message }, cors);
    }
  }

  function page(req, res, url) {
    // The page carries the token, so it too is only handed to this address.
    if (!onThisAddress(req)) {
      res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("This runner only answers on its own loopback address.");
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD" });
      return res.end();
    }
    let relative;
    try {
      relative = decodeURIComponent(url.pathname);
    } catch {
      res.writeHead(400);
      return res.end();
    }
    if (relative === "/") relative = "/index.html";
    const file = normalize(join(dist, relative));
    if (!file.startsWith(normalize(dist) + sep) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", ...PAGE_HEADERS });
      return res.end(existsSync(dist) ? "Not found." : "There is no build to serve. Run: npm run build");
    }
    const type = MIME[extname(file).toLowerCase()] ?? "application/octet-stream";
    if (relative === "/index.html") {
      const html = readFileSync(file, "utf8").replace("<head>", `<head>\n  <meta name="tcc-runner-token" content="${state.token}">`);
      res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store", ...PAGE_HEADERS });
      return res.end(req.method === "HEAD" ? undefined : html);
    }
    res.writeHead(200, { "Content-Type": type, "Content-Length": statSync(file).size, "Cache-Control": "no-cache", ...PAGE_HEADERS });
    if (req.method === "HEAD") return res.end();
    // A build may replace the file between that look and this one.
    createReadStream(file).on("error", () => res.destroy()).pipe(res);
  }

  /** One request that went wrong is answered as such. Nothing may be thrown past here: it would end the runner, and every program it runs. */
  function failed(res, err) {
    if (res.headersSent) return res.destroy();
    return send(res, err instanceof SessionError ? err.status : 500, { error: err instanceof SessionError ? err.message : "The runner failed to handle that request." });
  }

  const server = http.createServer((req, res) => {
    let url;
    try {
      url = new URL(req.url || "/", "http://127.0.0.1");
    } catch {
      return send(res, 400, { error: "That address cannot be read." }); // "//", for one
    }
    if (url.pathname === "/exec" || url.pathname.startsWith("/exec/")) {
      api(req, res, url).catch((err) => failed(res, err));
    } else if (work && (url.pathname === "/work" || url.pathname.startsWith("/work/"))) {
      workApi(req, res, url).catch((err) => failed(res, err));
    } else {
      try {
        page(req, res, url);
      } catch (err) {
        failed(res, err);
      }
    }
  });

  return {
    server,
    sessions,
    work,
    connectors: tools,
    token,
    listen: () =>
      new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, "127.0.0.1", () => {
          state.port = server.address().port;
          resolve(state.port);
        });
      }),
    close: () =>
      new Promise((resolve) => {
        const programs = sessions.shutdown();
        work?.shutdown();
        tools?.shutdown();
        server.close(() => programs.then(resolve));
        server.closeAllConnections?.();
      }),
  };
}

/** Why the runner could not start listening, in words. */
function listenProblem(error, port) {
  if (error.code === "EADDRINUSE") return `port ${port} is in use, perhaps by a runner that is still open. Close that, or name another port with --port.`;
  if (error.code === "EACCES") return `this computer does not let it use port ${port}. Name another port with --port.`;
  return error.message;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const stopWith = (message) => {
    console.error(message);
    process.exit(2);
  };
  let resolved;
  try {
    resolved = resolveSettings({ argv: process.argv.slice(2) });
  } catch (error) {
    if (!(error instanceof SettingsError)) throw error;
    stopWith(`The runner was not started: ${error.message}`);
  }
  if (resolved.help) {
    console.log(helpText());
    process.exit(0);
  }
  if (resolved.printConfig) {
    console.log(resolved.json ? JSON.stringify(settingsReport(resolved), null, 2) : describeSettings(resolved));
    process.exit(0);
  }
  const settings = resolved.values;
  const notes = [...resolved.problems];
  const token = process.env.TCC_RUNNER_TOKEN;
  if (token && !isToken(token)) stopWith("The runner was not started: TCC_RUNNER_TOKEN must be 16 to 256 letters, digits, - or _.");
  let allowOrigins = settings.allowOrigins;
  let workspaces = null;
  let connectors = [];
  if (settings.workspaces) {
    try {
      workspaces = loadWorkspaces(settings.workspaces, process.env, { settingsFiles: resolved.files.filter((file) => file.state === "read").map((file) => file.path) });
      connectors = loadConnectors(settings.workspaces, workspaces);
    } catch (error) {
      stopWith(`Workspace mode was not started: ${error.message}`);
    }
  } else if (allowOrigins.length) {
    if (resolved.sources.allowOrigins === FLAG) stopWith("--allow-origin only means something together with --workspaces.");
    notes.push(`allowOrigins only means something together with workspaces, which is not set`);
    allowOrigins = [];
  }
  const toolchains = detectAll(toolchainOptions(settings));
  notes.push(...toolchains.problems);
  const runner = createRunner({
    port: settings.port,
    limits: limitsFrom(settings),
    toolchains,
    workspaces,
    connectors,
    allowOrigins,
    execOrigins: settings.execOrigins,
    ...(token ? { token } : {}),
  });
  const execOrigins = settings.execOrigins;
  let actual;
  try {
    actual = await runner.listen();
  } catch (error) {
    stopWith(`The runner was not started: ${listenProblem(error, settings.port)}`);
  }
  const found = describe(runner.sessions.toolchains);
  console.log(`Terminal Code Collective · local runner`);
  console.log(`  open  http://127.0.0.1:${actual}/`);
  console.log(`  runs  ${found.filter((l) => l.available).map((l) => `${l.label} (${l.version})`).join("\n        ") || "nothing: no toolchain was found"}`);
  const missing = found.filter((l) => !l.available && !l.off).map((l) => l.label);
  if (missing.length) console.log(`  not installed here: ${missing.join(", ")}`);
  const off = found.filter((l) => l.off).map((l) => l.label);
  if (off.length) console.log(`  turned off in the settings: ${off.join(", ")}`);
  const changed = changedSettings(resolved);
  if (changed.length) console.log(`  settings: ${changed.join("; ")}`);
  for (const note of notes) console.error(`  settings: ${note} (not used)`);
  console.log(`  Programs run with your own user rights, as they would from your terminal.`);
  if (runner.work) {
    const info = runner.work.info();
    console.log(`  workspace mode is ON for: ${info.workspaces.map((w) => `${w.name} (${w.checks.map((c) => c.name).join(", ") || "no checks"})`).join("; ")}`);
    console.log(`    also answers /work for: ${allowOrigins.length ? allowOrigins.join(", ") : "no other origin"}`);
    if (connectors.length) {
      console.log(`    connectors (MCP), started on first use: ${connectors.map((c) => `${c.name} (${c.tools.join(", ")})`).join("; ")}`);
      console.log(`    A connector's server runs with your rights and may reach the internet. Keystone asks you before every call, and offers none in Offline mode.`);
    }
  }
  if (execOrigins.length) {
    console.log(`  also runs programs for: ${execOrigins.join(", ")}`);
    console.log(`    A program that page sends runs with your rights, like one you start yourself. Keystone shows you each one first and runs it only when you say yes.`);
  }
  if (runner.work || execOrigins.length) {
    console.log(`    pairing code: ${runner.token}`);
    console.log(`    Give the pairing code only to the program you want to let in.${runner.work ? " A check runs the workspace's own code with your rights." : ""}`);
  }
  const named = execOrigins.length > 0 || (runner.work !== null && allowOrigins.length > 0);
  console.log(`  Only this page${named ? " and the ones named above" : ""} can reach the runner. Press Ctrl+C to stop it.`);
  const stop = () => runner.close().then(() => process.exit(0));
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}
