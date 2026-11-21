/**
 * router.ts — failover across execution engines, with a circuit breaker per
 * engine (cockatiel, MIT).
 *
 * The rule this enforces, and the acceptance gate (G3) that tests it: no
 * single engine being down takes execution offline. The first version of the
 * site documented this router but shipped a single fetch to one public
 * endpoint; when that endpoint closed, everything stopped.
 *
 * Breaker semantics: three consecutive transport failures open an engine's
 * circuit for 30 seconds, during which requests skip it instantly instead of
 * each waiting out a timeout. After that, one request is let through to test it.
 * A program that fails is a correct answer from a working engine and never
 * counts — otherwise one syntax error would cascade through every engine.
 */

import {
  BrokenCircuitError,
  CircuitState,
  ConsecutiveBreaker,
  TimeoutStrategy,
  circuitBreaker,
  handleWhen,
  isTaskCancelledError,
  timeout,
  wrap,
} from "cockatiel";
import { type ExecRequest, type ExecResult, type Provider, type Runtime, TransportError } from "./types.ts";

export interface RouterOptions {
  providers: Provider[];
  /** Engine order per language; languages not listed use the providers' order. */
  preference?: Record<string, string[]>;
  failuresToOpen?: number;
  halfOpenAfterMs?: number;
  /** Wall-clock budget per engine attempt, on top of the program's own limit. */
  attemptTimeoutMs?: number;
}

export interface RouteOptions {
  only?: string;
  exclude?: string[];
}

export class AllProvidersFailed extends Error {
  constructor(readonly attempts: string[]) {
    super(`Every execution engine failed:\n${attempts.map((a) => `  - ${a}`).join("\n")}`);
    this.name = "AllProvidersFailed";
  }
}

export function createRouter(opts: RouterOptions) {
  const failuresToOpen = opts.failuresToOpen ?? 3;
  const halfOpenAfter = opts.halfOpenAfterMs ?? 30_000;
  const attemptTimeoutMs = opts.attemptTimeoutMs ?? 25_000;

  // Only transport problems trip a breaker; program outcomes are results.
  const transportOnly = handleWhen((err) => err instanceof TransportError || isTimeout(err));

  const guarded = new Map(
    opts.providers.map((p) => {
      const breaker = circuitBreaker(transportOnly, {
        halfOpenAfter,
        breaker: new ConsecutiveBreaker(failuresToOpen),
      });
      const policy = wrap(breaker, timeout(attemptTimeoutMs, TimeoutStrategy.Aggressive));
      return [p.name, { provider: p, breaker, policy }] as const;
    }),
  );

  function chainFor(language: string, route: RouteOptions): Provider[] {
    const order = opts.preference?.[language.toLowerCase()] ?? opts.providers.map((p) => p.name);
    return order
      .filter((name) => (route.only ? name === route.only : true))
      .filter((name) => !(route.exclude ?? []).includes(name))
      .map((name) => guarded.get(name as Provider["name"])?.provider)
      .filter((p): p is Provider => Boolean(p));
  }

  return {
    async execute(req: ExecRequest, route: RouteOptions = {}): Promise<ExecResult> {
      const chain = chainFor(req.language, route);
      if (chain.length === 0) throw new AllProvidersFailed([`no engine is configured for "${req.language}"`]);

      const attempts: string[] = [];
      for (const provider of chain) {
        const g = guarded.get(provider.name)!;
        try {
          return await g.policy.execute(({ signal }) => provider.run(req, signal));
        } catch (err) {
          if (err instanceof BrokenCircuitError) attempts.push(`${provider.name}: skipped, circuit open`);
          else if (isTimeout(err)) attempts.push(`${provider.name}: timed out after ${attemptTimeoutMs} ms`);
          else if (err instanceof TransportError) attempts.push(err.message);
          else throw err; // a bug in this code, not an engine failure: surface it
        }
      }
      throw new AllProvidersFailed(attempts);
    },

    /** What every reachable engine can run right now — the only honest language list. */
    async runtimes(): Promise<{ providers: string[]; languages: Array<Runtime & { provider: string }>; errors: string[] }> {
      const providers: string[] = [];
      const languages: Array<Runtime & { provider: string }> = [];
      const errors: string[] = [];
      await Promise.all(
        opts.providers.map(async (p) => {
          try {
            const list = await p.runtimes();
            providers.push(p.name);
            for (const r of list) languages.push({ ...r, provider: p.name });
          } catch (err) {
            errors.push((err as Error).message);
          }
        }),
      );
      languages.sort((a, b) => a.language.localeCompare(b.language) || a.provider.localeCompare(b.provider));
      return { providers: providers.sort(), languages, errors };
    },

    status() {
      return [...guarded.values()].map((g) => ({
        provider: g.provider.name,
        circuit: CircuitState[g.breaker.state],
      }));
    },
  };
}

export type Router = ReturnType<typeof createRouter>;

// cockatiel 4 throws TaskCancelledError with name "Error", so match the class.
function isTimeout(err: unknown): boolean {
  return isTaskCancelledError(err);
}
