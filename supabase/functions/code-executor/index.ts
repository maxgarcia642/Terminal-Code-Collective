/**
 * code-executor — Supabase edge function (Deno).
 *
 * Wires the environment into the router and the HTTP app. All logic lives in
 * ../_shared/exec/ so it can be unit-tested under Node; this file only reads
 * configuration. Bare imports (hono, zod, cockatiel) resolve through the import
 * map in ./deno.json.
 *
 * Environment (set with `supabase secrets set`):
 *   PISTON_URL        https://engines.example.com/piston/api/v2
 *   JUDGE0_URL        https://engines.example.com/judge0      (optional)
 *   JUDGE0_TOKEN      Judge0 auth token                       (optional)
 *   ENGINE_KEY        shared secret checked by backend/Caddyfile
 *   ALLOWED_ORIGINS   comma-separated site origins
 */

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createApp } from "../_shared/exec/app.ts";
import { createJudge0 } from "../_shared/exec/judge0.ts";
import { createPiston } from "../_shared/exec/piston.ts";
import { createRouter } from "../_shared/exec/router.ts";
import type { Provider } from "../_shared/exec/types.ts";

const env = (k: string) => Deno.env.get(k)?.trim() || undefined;
const engineKey = env("ENGINE_KEY");

const providers: Provider[] = [];
const pistonUrl = env("PISTON_URL");
if (pistonUrl) providers.push(createPiston({ baseUrl: pistonUrl, apiKey: engineKey }));
const judge0Url = env("JUDGE0_URL");
if (judge0Url) providers.push(createJudge0({ baseUrl: judge0Url, authToken: env("JUDGE0_TOKEN"), apiKey: engineKey }));

const router = createRouter({
  providers,
  // Judge0's resource accounting is stricter for compiled languages; Piston
  // has the wider catalogue, so it leads everywhere else.
  preference: {
    c: ["judge0", "piston"],
    cpp: ["judge0", "piston"],
    "c++": ["judge0", "piston"],
    java: ["judge0", "piston"],
    rust: ["judge0", "piston"],
  },
});

const app = createApp({
  router,
  allowedOrigins: (env("ALLOWED_ORIGINS") ?? "http://localhost:5173,http://localhost:4173")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
});

Deno.serve(app.fetch);
