/**
 * types.ts — the one result shape every execution engine is normalized into,
 * and the error type that separates "the engine is broken" from "the
 * program failed".
 *
 * That distinction is the whole basis of failover. A syntax error, a crash or
 * a non-zero exit is a correct answer from a working engine and must reach the
 * user unchanged. Only a TransportError (unreachable, timed out, HTTP 5xx,
 * nonsense reply) counts against the engine's circuit breaker and moves the
 * request to the next engine.
 */

export type ProviderName = "piston" | "judge0";

export interface ExecRequest {
  language: string;
  code: string;
  stdin: string;
  version?: string;
  timeoutMs?: number;
}

export interface ExecResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  /** Null when the engine does not report one. */
  exitCode: number | null;
  compileError?: string;
  timeMs: number;
  provider: ProviderName;
  /** True when output hit OUTPUT_CAP_BYTES and was cut. See capOutput. */
  truncated: boolean;
}

export interface Runtime {
  language: string;
  version: string;
  aliases: string[];
}

export interface Provider {
  readonly name: ProviderName;
  /** Live list from the engine itself; this is what the site may claim. */
  runtimes(signal?: AbortSignal): Promise<Runtime[]>;
  /** Resolves for any program outcome; throws TransportError when the engine fails. */
  run(req: ExecRequest, signal?: AbortSignal): Promise<ExecResult>;
}

export class TransportError extends Error {
  constructor(
    readonly provider: ProviderName,
    message: string,
  ) {
    super(`${provider}: ${message}`);
    this.name = "TransportError";
  }
}

/** An object of an engine's JSON answer, as opposed to a list, a text or nothing. */
export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Output ceiling applied to every engine's response.
 *
 * Sized against the unguarded case, not the normal one: the original C++
 * collective emitted between roughly 0.6 and 0.9 GB in five seconds when its
 * input ran out. The largest well-formed run in the regression matrix is about
 * 6 KB, so 256 KB leaves ample room for real programs.
 */
export const OUTPUT_CAP_BYTES = 256 * 1024;

export function capOutput(text: string): { text: string; truncated: boolean } {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length <= OUTPUT_CAP_BYTES) return { text, truncated: false };
  const head = new TextDecoder().decode(bytes.subarray(0, OUTPUT_CAP_BYTES));
  return {
    text: `${head}\n\n[output truncated at ${OUTPUT_CAP_BYTES} bytes — the program was still writing]`,
    truncated: true,
  };
}

export function finish(
  provider: ProviderName,
  started: number,
  parts: { stdout?: string; stderr?: string; exitCode: number | null; compileError?: string; ok: boolean },
): ExecResult {
  const out = capOutput(parts.stdout ?? "");
  const err = capOutput(parts.stderr ?? "");
  return {
    ok: parts.ok,
    stdout: out.text,
    stderr: err.text,
    exitCode: parts.exitCode,
    ...(parts.compileError ? { compileError: capOutput(parts.compileError).text } : {}),
    timeMs: Date.now() - started,
    provider,
    truncated: out.truncated || err.truncated,
  };
}
