/**
 * piston.ts — client for a self-hosted Piston engine (MIT).
 *
 * Never points at emkc.org: that public endpoint has required a token since
 * 15 February 2026, and the platform's only execution path depending on it is
 * what took the first version of this site offline.
 *
 * Runtime versions are discovered from /runtimes and cached, instead of the
 * nineteen string literals the first version hard-coded.
 */

import {
  type ExecRequest,
  type ExecResult,
  type Provider,
  type Runtime,
  TransportError,
  finish,
} from "./types.ts";

export interface PistonOptions {
  /** e.g. http://piston:2000/api/v2 */
  baseUrl: string;
  /** Shared secret checked by the reverse proxy in front of the engines. */
  apiKey?: string;
  fetch?: typeof fetch;
  cacheMs?: number;
  /** Piston's own default run timeout is 3 s; anything above 15 s is refused. */
  maxRunMs?: number;
}

export function createPiston(opts: PistonOptions): Provider {
  const f = opts.fetch ?? fetch;
  const base = opts.baseUrl.replace(/\/$/, "");
  const cacheMs = opts.cacheMs ?? 5 * 60 * 1000;
  const maxRunMs = opts.maxRunMs ?? 15_000;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.apiKey) headers["X-TCC-Key"] = opts.apiKey;

  let cache: { at: number; list: Runtime[] } | null = null;

  async function runtimes(signal?: AbortSignal): Promise<Runtime[]> {
    if (cache && Date.now() - cache.at < cacheMs) return cache.list;
    let res: Response;
    try {
      res = await f(`${base}/runtimes`, { headers, signal });
    } catch (err) {
      throw new TransportError("piston", `unreachable (${(err as Error).message})`);
    }
    if (!res.ok) throw new TransportError("piston", `runtimes returned HTTP ${res.status}`);
    // A 200 that is not the list (a proxy's page, a reply cut short) is the
    // engine failing, not a bug here: it has to move the run to the next one.
    const raw = (await res.json().catch(() => null)) as Array<{ language: string; version: string; aliases?: string[] }> | null;
    if (!Array.isArray(raw)) throw new TransportError("piston", "runtimes did not return a list");
    const list = raw.map((r) => ({ language: r.language, version: r.version, aliases: r.aliases ?? [] }));
    cache = { at: Date.now(), list };
    return list;
  }

  function match(list: Runtime[], language: string): Runtime | undefined {
    const key = language.toLowerCase();
    return list.find((r) => r.language.toLowerCase() === key || r.aliases.some((a) => a.toLowerCase() === key));
  }

  return {
    name: "piston",
    runtimes,
    async run(req: ExecRequest, signal?: AbortSignal): Promise<ExecResult> {
      const started = Date.now();
      const runtime = match(await runtimes(signal), req.language);
      if (!runtime) {
        // Not a transport failure: the engine works, it just lacks this language.
        throw new TransportError("piston", `no runtime installed for "${req.language}"`);
      }
      const runTimeout = Math.min(req.timeoutMs ?? 5_000, maxRunMs);
      let res: Response;
      try {
        res = await f(`${base}/execute`, {
          method: "POST",
          headers,
          signal,
          body: JSON.stringify({
            language: runtime.language,
            version: req.version ?? runtime.version,
            files: [{ content: req.code }],
            stdin: req.stdin,
            run_timeout: runTimeout,
            compile_timeout: 10_000,
            run_memory_limit: 256 * 1024 * 1024,
          }),
        });
      } catch (err) {
        throw new TransportError("piston", `unreachable (${(err as Error).message})`);
      }
      if (res.status >= 500) throw new TransportError("piston", `execute returned HTTP ${res.status}`);
      const body = await res.json().catch(() => null);
      if (!res.ok || !body) {
        throw new TransportError("piston", `execute returned HTTP ${res.status}${body?.message ? `: ${body.message}` : ""}`);
      }
      if (body.compile && body.compile.code !== 0) {
        return finish("piston", started, {
          ok: false,
          exitCode: body.compile.code,
          compileError: body.compile.stderr || body.compile.output || "Compilation failed.",
        });
      }
      // Every run Piston did carries `run`. Without it nothing ran, and an empty
      // "Finished with errors" would hide that from the person and the breaker.
      if (!body.run || typeof body.run !== "object") throw new TransportError("piston", "execute returned no run result");
      return finish("piston", started, {
        ok: body.run.code === 0,
        stdout: body.run.stdout,
        stderr: body.run.stderr,
        exitCode: body.run.code ?? null,
      });
    },
  };
}
