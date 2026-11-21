/**
 * batch.js — runs code on the self-hosted backend (Tier 2) through the
 * Supabase edge function in supabase/functions/code-executor.
 *
 * Batch means the program gets all of its input up front, because it runs on a
 * server with no keyboard attached. The input box under the terminal queues
 * those lines. Anything that can run live in the browser should, and does.
 *
 * There is no fallback to a public execution API. The site used to call
 * emkc.org directly when the edge function failed; that endpoint has required
 * a token since 15 February 2026, so the fallback only ever produced errors.
 */

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const ENDPOINT = SUPABASE_URL ? `${SUPABASE_URL.replace(/\/$/, "")}/functions/v1/code-executor` : null;

export const batchConfigured = Boolean(ENDPOINT && SUPABASE_ANON_KEY);

function headers() {
  return { "Content-Type": "application/json", Authorization: `Bearer ${SUPABASE_ANON_KEY}` };
}

/** @returns {Promise<{ok:boolean, stdout:string, stderr:string, compileError?:string, exitCode:number|null, provider:string, timeMs:number, truncated:boolean}>} */
export async function runBatch({ language, code, stdin }) {
  if (!batchConfigured) {
    throw new Error("Batch backend is not configured. See backend/README.md to self-host it, then set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.");
  }
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ language, code, stdin }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = body && (body.error || body.message);
    throw new Error(detail ? `${detail} (HTTP ${res.status})` : `Backend returned HTTP ${res.status}`);
  }
  return body;
}

/** Languages the backend can actually run right now, straight from its engines. */
export async function fetchRuntimes() {
  if (!batchConfigured) return null;
  const res = await fetch(`${ENDPOINT}/runtimes`, { headers: headers() });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
