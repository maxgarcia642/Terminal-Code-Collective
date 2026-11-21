/**
 * runner.js — the page's side of the local runner (runner/server.mjs).
 *
 * The runner exists only when the page was served by it: it writes a one-time
 * token into the page, and every request here carries that token. On the hosted
 * site there is no token, connectRunner() resolves to null, and the page says
 * which languages need the runner instead of pretending to run them.
 */

const TOKEN_META = 'meta[name="tcc-runner-token"]';

async function call(token, method, path, body) {
  const response = await fetch(path, {
    method,
    headers: { "X-TCC-Token": token, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    /* an empty or non-JSON answer is reported by status below */
  }
  if (!response.ok) throw new Error(payload?.error || `The local runner answered ${response.status}.`);
  return payload;
}

export class Runner {
  constructor(token, info) {
    this.token = token;
    this.platform = info.platform;
    this.languages = info.languages;
  }

  /** The runner's entry for a language id, when its toolchain is installed. */
  find(language) {
    const key = { "c++": "cpp", js: "javascript", ts: "typescript" }[language] ?? language;
    return this.languages.find((l) => l.id === key && l.available) ?? null;
  }

  start(language, code) {
    return call(this.token, "POST", "/exec/run", { language, code });
  }

  /** Yields the program's events in order until it exits. */
  async *events(id) {
    let from = 0;
    for (;;) {
      const batch = await call(this.token, "GET", `/exec/run/${id}/events?from=${from}`);
      for (const event of batch.events) yield event;
      from = batch.next;
      if (batch.done) return;
    }
  }

  stdin(id, data) {
    return call(this.token, "POST", `/exec/run/${id}/stdin`, { data });
  }

  eof(id) {
    return call(this.token, "POST", `/exec/run/${id}/eof`, {});
  }

  kill(id) {
    return call(this.token, "POST", `/exec/run/${id}/kill`, {});
  }
}

export async function connectRunner() {
  const token = document.querySelector(TOKEN_META)?.content;
  if (!token) return null;
  try {
    return new Runner(token, await call(token, "GET", "/exec/languages"));
  } catch {
    return null;
  }
}
