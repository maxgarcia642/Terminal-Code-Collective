/**
 * app.ts — the HTTP surface of the code-executor edge function (Hono, MIT),
 * with every request validated by a schema (zod, MIT) before it reaches an
 * engine.
 *
 *   POST /code-executor            run code       → ExecResult
 *   GET  /code-executor/runtimes   what the engines can run right now
 *   GET  /code-executor/health     circuit state per engine
 *
 * Kept free of Deno APIs so the test suite runs it under Node; index.ts reads
 * the environment and calls createApp.
 */

import { Hono } from "hono";
import { cors } from "hono/cors";
import { z } from "zod";
import { type Router, AllProvidersFailed } from "./router.ts";

export const LIMITS = {
  codeBytes: 512 * 1024,
  stdinBytes: 64 * 1024,
  timeoutMs: 15_000,
  languageChars: 40,
};

const bytes = (s: string) => new TextEncoder().encode(s).length;

export const ExecRequestSchema = z
  .object({
    language: z
      .string()
      .min(1)
      .max(LIMITS.languageChars)
      .regex(/^[a-z0-9+#._-]+$/i, "language must be a plain identifier such as python or c++"),
    code: z
      .string()
      .min(1, "code is empty")
      .refine((s) => bytes(s) <= LIMITS.codeBytes, `code exceeds ${LIMITS.codeBytes} bytes`),
    stdin: z
      .string()
      .default("")
      .refine((s) => bytes(s) <= LIMITS.stdinBytes, `stdin exceeds ${LIMITS.stdinBytes} bytes`),
    version: z.string().max(40).optional(),
    timeoutMs: z.number().int().positive().max(LIMITS.timeoutMs).optional(),
  })
  .strict();

export interface AppOptions {
  router: Router;
  allowedOrigins: string[];
  basePath?: string;
  /** Requests per window per client address. A best-effort guard per instance. */
  rateLimit?: { max: number; windowMs: number };
  now?: () => number;
}

export function createApp(opts: AppOptions) {
  const app = new Hono().basePath(opts.basePath ?? "/code-executor");
  const allowed = new Set(opts.allowedOrigins);
  const now = opts.now ?? Date.now;
  const limit = opts.rateLimit ?? { max: 30, windowMs: 60_000 };
  const hits = new Map<string, number[]>();

  app.use(
    "*",
    cors({
      origin: (origin) => (allowed.has(origin) ? origin : null),
      allowMethods: ["GET", "POST", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization", "X-Client-Info", "Apikey"],
      maxAge: 600,
    }),
  );

  // Sliding-window limit per client address. Edge instances are short-lived
  // and not shared, so this blunts bursts rather than enforcing a quota; the
  // durable limit belongs in front of the engines (backend/Caddyfile).
  app.use("*", async (c, next) => {
    if (c.req.method === "OPTIONS") return next();
    const who = c.req.header("x-forwarded-for")?.split(",")[0].trim() || "unknown";
    const t = now();
    const recent = (hits.get(who) ?? []).filter((x) => t - x < limit.windowMs);
    if (recent.length >= limit.max) {
      c.header("Retry-After", String(Math.ceil(limit.windowMs / 1000)));
      return c.json({ ok: false, error: "Too many runs from this address; wait a minute and try again." }, 429);
    }
    recent.push(t);
    hits.set(who, recent);
    return next();
  });

  app.get("/health", (c) => c.json({ ok: true, providers: opts.router.status() }));

  app.get("/runtimes", async (c) => c.json(await opts.router.runtimes()));

  app.post("/", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ ok: false, error: "Body must be JSON." }, 400);
    }
    const parsed = ExecRequestSchema.safeParse(body);
    if (!parsed.success) {
      const tooBig = parsed.error.issues.some((i) => /exceeds/.test(i.message));
      return c.json(
        { ok: false, error: parsed.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ") },
        tooBig ? 413 : 400,
      );
    }
    try {
      return c.json(await opts.router.execute(parsed.data));
    } catch (err) {
      if (err instanceof AllProvidersFailed) return c.json({ ok: false, error: err.message, attempts: err.attempts }, 503);
      return c.json({ ok: false, error: "Internal error in the router." }, 500);
    }
  });

  return app;
}
