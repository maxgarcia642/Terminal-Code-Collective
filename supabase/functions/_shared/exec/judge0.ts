/**
 * judge0.ts — client for a self-hosted Judge0 CE engine, the fallback.
 *
 * LICENSE: Judge0 CE is GPL-3.0 and this repository is MIT. Judge0 runs as a
 * separate service reached over HTTP; its source is never vendored, linked or
 * redistributed here. See docs/adr/ADR-003-copyleft-at-arms-length.md.
 *
 * SECURITY: run v1.13.1 or later. Earlier releases are affected by
 * CVE-2024-29021 (a sandbox escape through the internal database) and two
 * related CVEs, and this service exists to run code from strangers.
 *
 * Judge0 is asynchronous: submit, receive a token, poll for the verdict.
 */

import {
  type ExecRequest,
  type ExecResult,
  type Provider,
  type Runtime,
  TransportError,
  finish,
  isRecord,
} from "./types.ts";

export interface Judge0Options {
  /** e.g. http://judge0-server:2358 */
  baseUrl: string;
  authToken?: string;
  /** Shared secret checked by the reverse proxy in front of the engines. */
  apiKey?: string;
  fetch?: typeof fetch;
  pollMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

/** Judge0 CE language ids. Stable across CE releases; recheck after an upgrade. */
export const JUDGE0_LANGUAGE_IDS: Record<string, number> = {
  assembly: 45,
  bash: 46,
  c: 50,
  csharp: 51,
  cpp: 54,
  "c++": 54,
  fortran: 59,
  go: 60,
  haskell: 61,
  java: 62,
  javascript: 63,
  lua: 64,
  pascal: 67,
  php: 68,
  python: 71,
  ruby: 72,
  rust: 73,
  typescript: 74,
  kotlin: 78,
  r: 80,
  scala: 81,
  swift: 83,
  perl: 85,
};

// In pieces: one call with every byte as an argument overflows the stack at
// about 120 KB, well inside the 512 KB of code the edge function takes.
const B64_CHUNK = 0x8000;
const b64 = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  let binary = "";
  for (let i = 0; i < bytes.length; i += B64_CHUNK) binary += String.fromCharCode(...bytes.subarray(i, i + B64_CHUNK));
  return btoa(binary);
};
const unb64 = (s: unknown) => {
  if (s === null || s === undefined || s === "") return "";
  try {
    return new TextDecoder().decode(Uint8Array.from(atob(String(s)), (c) => c.charCodeAt(0)));
  } catch {
    throw new TransportError("judge0", "returned output that is not base64");
  }
};

const ACCEPTED = 3;
const COMPILE_ERROR = 6;

export function createJudge0(opts: Judge0Options): Provider {
  const f = opts.fetch ?? fetch;
  const base = opts.baseUrl.replace(/\/$/, "");
  const pollMs = opts.pollMs ?? 150;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.authToken) headers["X-Auth-Token"] = opts.authToken;
  if (opts.apiKey) headers["X-TCC-Key"] = opts.apiKey;

  async function call(path: string, init: RequestInit = {}) {
    let res: Response;
    try {
      res = await f(`${base}${path}`, { ...init, headers });
    } catch (err) {
      throw new TransportError("judge0", `unreachable (${(err as Error).message})`);
    }
    if (!res.ok) throw new TransportError("judge0", `${path.split("?")[0]} returned HTTP ${res.status}`);
    // A 200 that is not JSON (a proxy's page, a reply cut short) is the engine
    // failing: as a bare SyntaxError it ended the request with a 500 and never
    // reached the next engine or the circuit breaker.
    try {
      return await res.json();
    } catch {
      throw new TransportError("judge0", `${path.split("?")[0]} did not return JSON`);
    }
  }

  return {
    name: "judge0",

    async runtimes(signal?: AbortSignal): Promise<Runtime[]> {
      const list: unknown = await call("/languages", { signal });
      if (!Array.isArray(list)) throw new TransportError("judge0", "/languages did not return a list");
      const byId = new Map(list.filter(isRecord).map((l) => [l.id, String(l.name)] as const));
      return Object.entries(JUDGE0_LANGUAGE_IDS)
        .filter(([, id]) => byId.has(id))
        .map(([language, id]) => ({ language, version: byId.get(id)!, aliases: [] }));
    },

    async run(req: ExecRequest, signal?: AbortSignal): Promise<ExecResult> {
      const started = Date.now();
      const id = JUDGE0_LANGUAGE_IDS[req.language.toLowerCase()];
      if (!id) throw new TransportError("judge0", `no language id for "${req.language}"`);
      const seconds = Math.min((req.timeoutMs ?? 5_000) / 1000, 15);

      const submitted: unknown = await call("/submissions?base64_encoded=true&wait=false", {
        method: "POST",
        signal,
        body: JSON.stringify({
          language_id: id,
          source_code: b64(req.code),
          stdin: b64(req.stdin),
          cpu_time_limit: seconds,
          wall_time_limit: seconds + 2,
          memory_limit: 256_000,
          // Stops a runaway at the engine, before it reaches the network.
          max_file_size: 4096,
          enable_network: false,
        }),
      });
      if (!isRecord(submitted) || typeof submitted.token !== "string") throw new TransportError("judge0", "/submissions returned no token");
      const { token } = submitted;

      let delay = pollMs;
      for (;;) {
        if (signal?.aborted) throw new TransportError("judge0", "timed out while polling");
        await sleep(delay);
        delay = Math.min(delay * 1.5, 1_000);
        const s = await call(`/submissions/${token}?base64_encoded=true`, { signal });
        const status = s?.status?.id;
        if (typeof status !== "number") throw new TransportError("judge0", "/submissions returned no status");
        if (status <= 2) continue; // queued or processing

        if (status === COMPILE_ERROR) {
          return finish("judge0", started, {
            ok: false,
            exitCode: s.exit_code ?? null,
            compileError: unb64(s.compile_output) || "Compilation failed.",
          });
        }
        if (status >= 13) throw new TransportError("judge0", `internal error (${s.status?.description})`);
        return finish("judge0", started, {
          ok: status === ACCEPTED,
          stdout: unb64(s.stdout),
          stderr: unb64(s.stderr) || unb64(s.message),
          exitCode: s.exit_code ?? null,
        });
      }
    },
  };
}
