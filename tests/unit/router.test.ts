// The router and the HTTP app are where the first version's documentation and
// code disagreed. These tests pin the documented behaviour to the code.

import { describe, it, expect } from "vitest";
import { createRouter, AllProvidersFailed } from "../../supabase/functions/_shared/exec/router.ts";
import { createApp, LIMITS } from "../../supabase/functions/_shared/exec/app.ts";
import { createPiston } from "../../supabase/functions/_shared/exec/piston.ts";
import { createJudge0 } from "../../supabase/functions/_shared/exec/judge0.ts";
import {
  type ExecRequest,
  type ExecResult,
  type Provider,
  OUTPUT_CAP_BYTES,
  TransportError,
  capOutput,
} from "../../supabase/functions/_shared/exec/types.ts";

const req = (over: Partial<ExecRequest> = {}): ExecRequest => ({ language: "python", code: "print(1)", stdin: "", ...over });

function fake(name: "piston" | "judge0", behave: () => Promise<Partial<ExecResult>>) {
  let calls = 0;
  const p: Provider & { calls: () => number } = {
    name,
    calls: () => calls,
    async runtimes() {
      return [{ language: "python", version: "3.12.0", aliases: ["py"] }];
    },
    async run() {
      calls++;
      const r = await behave();
      return { ok: true, stdout: "", stderr: "", exitCode: 0, timeMs: 1, provider: name, truncated: false, ...r };
    },
  };
  return p;
}

const down = (name: "piston" | "judge0") => () => Promise.reject(new TransportError(name, "unreachable"));

describe("router failover (gate G3: no single engine takes execution offline)", () => {
  it("uses the first engine when it works", async () => {
    const a = fake("piston", async () => ({ stdout: "hi" }));
    const b = fake("judge0", async () => ({ stdout: "fallback" }));
    const r = await createRouter({ providers: [a, b] }).execute(req());
    expect(r.provider).toBe("piston");
    expect(b.calls()).toBe(0);
  });

  it("fails over when the first engine is down", async () => {
    const a = fake("piston", down("piston"));
    const b = fake("judge0", async () => ({ stdout: "fallback" }));
    const r = await createRouter({ providers: [a, b] }).execute(req());
    expect(r.provider).toBe("judge0");
    expect(r.stdout).toBe("fallback");
  });

  it("works with either engine disabled", async () => {
    for (const exclude of ["piston", "judge0"]) {
      const router = createRouter({
        providers: [fake("piston", async () => ({})), fake("judge0", async () => ({}))],
      });
      const r = await router.execute(req(), { exclude: [exclude] });
      expect(r.provider).not.toBe(exclude);
    }
  });

  it("does not fail over on a program error — that is a real answer", async () => {
    const a = fake("piston", async () => ({ ok: false, exitCode: 1, stderr: "SyntaxError" }));
    const b = fake("judge0", async () => ({}));
    const r = await createRouter({ providers: [a, b] }).execute(req());
    expect(r.provider).toBe("piston");
    expect(r.stderr).toBe("SyntaxError");
    expect(b.calls()).toBe(0);
  });

  it("opens the circuit after three transport failures and stops calling the engine", async () => {
    const a = fake("piston", down("piston"));
    const b = fake("judge0", async () => ({}));
    const router = createRouter({ providers: [a, b], halfOpenAfterMs: 60_000 });
    for (let i = 0; i < 3; i++) await router.execute(req());
    expect(a.calls()).toBe(3);
    expect(router.status().find((s) => s.provider === "piston")?.circuit).toBe("Open");
    await router.execute(req());
    expect(a.calls()).toBe(3); // skipped instantly while open
  });

  it("program errors never open the circuit", async () => {
    const a = fake("piston", async () => ({ ok: false, exitCode: 2 }));
    const router = createRouter({ providers: [a] });
    for (let i = 0; i < 5; i++) await router.execute(req());
    expect(router.status()[0].circuit).toBe("Closed");
  });

  it("reports every attempt when all engines fail", async () => {
    const router = createRouter({ providers: [fake("piston", down("piston")), fake("judge0", down("judge0"))] });
    await expect(router.execute(req())).rejects.toBeInstanceOf(AllProvidersFailed);
    await router.execute(req()).catch((e: AllProvidersFailed) => {
      expect(e.attempts).toHaveLength(2);
    });
  });

  it("times out a hung engine and moves on", async () => {
    const hung = fake("piston", () => new Promise(() => {}));
    const b = fake("judge0", async () => ({ stdout: "ok" }));
    const r = await createRouter({ providers: [hung, b], attemptTimeoutMs: 50 }).execute(req());
    expect(r.provider).toBe("judge0");
  });

  it("follows the per-language preference", async () => {
    const a = fake("piston", async () => ({}));
    const b = fake("judge0", async () => ({}));
    const r = await createRouter({ providers: [a, b], preference: { java: ["judge0", "piston"] } }).execute(req({ language: "java" }));
    expect(r.provider).toBe("judge0");
  });
});

describe("output cap (defect D5 at the server boundary)", () => {
  it("passes normal output through untouched", () => {
    expect(capOutput("hello")).toEqual({ text: "hello", truncated: false });
  });
  it("cuts a runaway program and says so", () => {
    const runaway = "Invalid option, please choose again.\n".repeat(20_000);
    const r = capOutput(runaway);
    expect(r.truncated).toBe(true);
    expect(new TextEncoder().encode(r.text).length).toBeLessThan(OUTPUT_CAP_BYTES + 200);
    expect(r.text).toContain("output truncated");
  });
});

describe("Piston client", () => {
  const runtimes = [{ language: "python", version: "3.12.0", aliases: ["py", "python3"] }];

  it("discovers the runtime version instead of hard-coding it", async () => {
    const sent: any[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      if (url.endsWith("/runtimes")) return Response.json(runtimes);
      sent.push(JSON.parse(String(init?.body)));
      return Response.json({ run: { stdout: "1\n", stderr: "", code: 0 } });
    }) as typeof fetch;
    const r = await createPiston({ baseUrl: "http://piston/api/v2", fetch: f }).run(req({ language: "py" }));
    expect(sent[0].version).toBe("3.12.0");
    expect(sent[0].language).toBe("python");
    expect(r).toMatchObject({ ok: true, stdout: "1\n", exitCode: 0, provider: "piston" });
  });

  it("returns compile errors as results, not failures", async () => {
    const f = (async (url: string) =>
      url.endsWith("/runtimes")
        ? Response.json([{ language: "c++", version: "10.2.0", aliases: ["cpp"] }])
        : Response.json({ compile: { code: 1, stderr: "error: expected ';'" } })) as typeof fetch;
    const r = await createPiston({ baseUrl: "http://p", fetch: f }).run(req({ language: "cpp" }));
    expect(r.ok).toBe(false);
    expect(r.compileError).toContain("expected ';'");
  });

  it("treats an unreachable engine as a transport failure", async () => {
    const f = (async () => {
      throw new Error("ECONNREFUSED");
    }) as typeof fetch;
    await expect(createPiston({ baseUrl: "http://p", fetch: f }).run(req())).rejects.toBeInstanceOf(TransportError);
  });

  // A proxy's error page, or a reply cut short, arrives with status 200 too.
  const page = () => new Response("<html>Bad gateway</html>", { status: 200, headers: { "Content-Type": "text/html" } });

  /** An engine that lists its runtimes as it should and answers every run with `body`. */
  const answering = (body: unknown) =>
    createPiston({ baseUrl: "http://p", fetch: (async (url: string) => (url.endsWith("/runtimes") ? Response.json(runtimes) : typeof body === "function" ? body() : Response.json(body))) as typeof fetch });

  it("treats a 200 that is not a run as a transport failure, not as a program that failed silently", async () => {
    const ran = { stdout: "1\n", stderr: "", code: 0 };
    const noRuns = [
      page, {}, [], "ok", { message: "queued" },
      { run: null }, { run: [] }, { run: {} }, { run: { code: 0 } }, { run: { ...ran, code: "0" } }, { run: { ...ran, stdout: 1 } },
      { run: ran, compile: {} }, { run: ran, compile: [] },
    ];
    for (const body of noRuns) await expect(answering(body).run(req()), JSON.stringify(body)).rejects.toBeInstanceOf(TransportError);
  });

  it("takes a program that a signal ended for a result, with no exit code to report", async () => {
    const run = { stdout: "so far", stderr: "", output: "so far", code: null, signal: "SIGKILL" };
    expect(await answering({ run, compile: null }).run(req())).toMatchObject({ ok: false, stdout: "so far", exitCode: null });
  });

  it("treats a 200 that is not the list of runtimes as a transport failure", async () => {
    for (const answer of [page, () => Response.json({ message: "starting" }), () => Response.json([null, "python", { language: "python" }])]) {
      const piston = createPiston({ baseUrl: "http://p", fetch: (async () => answer()) as typeof fetch });
      await expect(piston.runtimes()).rejects.toBeInstanceOf(TransportError);
    }
  });

  it("passes over an entry of that list that is no runtime, and keeps the others", async () => {
    const list = [null, { language: 3, version: "1" }, { language: "python", version: "3.12.0", aliases: ["py", null] }, { language: "rust", version: "1.68.2" }];
    const piston = createPiston({ baseUrl: "http://p", fetch: (async () => Response.json(list)) as typeof fetch });
    expect(await piston.runtimes()).toEqual([
      { language: "python", version: "3.12.0", aliases: ["py"] },
      { language: "rust", version: "1.68.2", aliases: [] },
    ]);
  });

  it("sends the engine key the reverse proxy checks", async () => {
    let key: string | null = null;
    const f = (async (_u: string, init?: RequestInit) => {
      key = new Headers(init?.headers).get("X-TCC-Key");
      return Response.json(runtimes);
    }) as typeof fetch;
    await createPiston({ baseUrl: "http://p", fetch: f, apiKey: "s3cret" }).runtimes();
    expect(key).toBe("s3cret");
  });
});

describe("Judge0 client", () => {
  const b64 = (s: string) => Buffer.from(s).toString("base64");

  it("submits base64, polls until done, and decodes the verdict", async () => {
    let polls = 0;
    let submitted: any = null;
    const f = (async (url: string, init?: RequestInit) => {
      if (url.includes("/submissions?")) {
        submitted = JSON.parse(String(init?.body));
        return Response.json({ token: "t1" });
      }
      polls++;
      if (polls < 2) return Response.json({ status: { id: 2 } });
      return Response.json({ status: { id: 3 }, stdout: b64("héllo\n"), exit_code: 0 });
    }) as typeof fetch;
    const r = await createJudge0({ baseUrl: "http://j", fetch: f, sleep: async () => {} }).run(req({ stdin: "x\n" }));
    expect(Buffer.from(submitted.stdin, "base64").toString()).toBe("x\n");
    expect(submitted.enable_network).toBe(false);
    expect(r).toMatchObject({ ok: true, stdout: "héllo\n", provider: "judge0" });
  });

  it("maps compile errors (status 6) to a result", async () => {
    const f = (async (url: string) =>
      url.includes("/submissions?")
        ? Response.json({ token: "t" })
        : Response.json({ status: { id: 6 }, compile_output: b64("Main.java:3: error") })) as typeof fetch;
    const r = await createJudge0({ baseUrl: "http://j", fetch: f, sleep: async () => {} }).run(req({ language: "java" }));
    expect(r.compileError).toContain("Main.java:3");
  });

  it("sends a program of any size the edge function takes, accents included, as it was written", async () => {
    let submitted: any = null;
    const f = (async (url: string, init?: RequestInit) => {
      if (!url.includes("/submissions?")) return Response.json({ status: { id: 3 }, stdout: b64("ok"), exit_code: 0 });
      submitted = JSON.parse(String(init?.body));
      return Response.json({ token: "t" });
    }) as typeof fetch;
    const judge0 = createJudge0({ baseUrl: "http://j", fetch: f, sleep: async () => {} });
    for (const code of ["é".repeat(LIMITS.codeBytes / 2), "x".repeat(0x8000 - 1) + "€uro", ""]) {
      await judge0.run(req({ code }));
      expect(Buffer.from(submitted.source_code, "base64").toString() === code, `${code.length} characters`).toBe(true);
    }
  });

  it("treats JSON that is not Judge0's answer as a transport failure too, at once", async () => {
    let polls = 0;
    const answering = (submitted: unknown, verdict: unknown = null) =>
      createJudge0({
        baseUrl: "http://j",
        sleep: async () => {},
        fetch: (async (url: string) => {
          if (url.includes("/submissions?")) return Response.json(submitted);
          if (url.includes("/submissions/") && ++polls > 20) throw new Error("asked without end");
          return Response.json(verdict);
        }) as typeof fetch,
      });
    for (const submitted of [null, {}, [], { token: null }]) await expect(answering(submitted).run(req()), JSON.stringify(submitted)).rejects.toThrow("returned no token");
    expect(polls).toBe(0);
    for (const verdict of [null, {}, { status: null }]) await expect(answering({ token: "t" }, verdict).run(req()), JSON.stringify(verdict)).rejects.toThrow("returned no status");
    expect(polls).toBe(3);
    await expect(answering({ token: "t" }, { status: { id: 3 }, stdout: "not base64!" }).run(req())).rejects.toBeInstanceOf(TransportError);
    await expect(answering(null, { message: "starting" }).runtimes()).rejects.toBeInstanceOf(TransportError);
    expect(await answering(null, [null, { id: 71, name: "Python (3.11)" }]).runtimes()).toEqual([{ language: "python", version: "Python (3.11)", aliases: [] }]);
  });

  it("treats a 200 that is not JSON as a transport failure, so the router moves on", async () => {
    const page = (async () => new Response("<html>Bad gateway</html>", { status: 200 })) as typeof fetch;
    const judge0 = createJudge0({ baseUrl: "http://j", fetch: page, sleep: async () => {} });
    await expect(judge0.run(req())).rejects.toBeInstanceOf(TransportError);
    await expect(judge0.runtimes()).rejects.toBeInstanceOf(TransportError);

    const r = await createRouter({ providers: [judge0, fake("piston", async () => ({ stdout: "the next engine" }))] }).execute(req());
    expect(r.stdout).toBe("the next engine");
  });

  it("refuses languages it has no id for, so the router moves on", async () => {
    const r = createJudge0({ baseUrl: "http://j", fetch: (async () => Response.json({})) as typeof fetch });
    await expect(r.run(req({ language: "brainfuck" }))).rejects.toBeInstanceOf(TransportError);
  });
});

describe("HTTP app (Hono + zod)", () => {
  const ok = fake("piston", async () => ({ stdout: "ran" }));
  const make = (extra = {}) =>
    createApp({ router: createRouter({ providers: [ok] }), allowedOrigins: ["https://site.example"], ...extra });
  const post = (app: ReturnType<typeof make>, body: unknown, headers: Record<string, string> = {}) =>
    app.request("/code-executor", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });

  it("runs a valid request", async () => {
    const res = await post(make(), { language: "python", code: "print(1)" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ stdout: "ran", provider: "piston" });
  });

  it("rejects bodies that are not JSON", async () => {
    expect((await post(make(), "not json")).status).toBe(400);
  });

  it("rejects unknown fields instead of ignoring them", async () => {
    const res = await post(make(), { language: "python", code: "x", shell: "rm -rf /" });
    expect(res.status).toBe(400);
  });

  it("rejects odd language names", async () => {
    expect((await post(make(), { language: "python; curl evil", code: "x" })).status).toBe(400);
  });

  it("answers 413 for oversized code and stdin", async () => {
    const big = "x".repeat(LIMITS.codeBytes + 1);
    expect((await post(make(), { language: "python", code: big })).status).toBe(413);
    const bigIn = "y".repeat(LIMITS.stdinBytes + 1);
    expect((await post(make(), { language: "python", code: "x", stdin: bigIn })).status).toBe(413);
  });

  it("allows CORS only for configured origins", async () => {
    const app = make();
    const good = await post(app, { language: "python", code: "x" }, { Origin: "https://site.example" });
    expect(good.headers.get("access-control-allow-origin")).toBe("https://site.example");
    const bad = await post(app, { language: "python", code: "x" }, { Origin: "https://evil.example" });
    expect(bad.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("rate-limits bursts from one address", async () => {
    const app = make({ rateLimit: { max: 2, windowMs: 60_000 } });
    const h = { "X-Forwarded-For": "203.0.113.9" };
    expect((await post(app, { language: "python", code: "x" }, h)).status).toBe(200);
    expect((await post(app, { language: "python", code: "x" }, h)).status).toBe(200);
    const third = await post(app, { language: "python", code: "x" }, h);
    expect(third.status).toBe(429);
    expect(third.headers.get("retry-after")).toBe("60");
    expect((await post(app, { language: "python", code: "x" }, { "X-Forwarded-For": "198.51.100.1" })).status).toBe(200);
  });

  it("answers 503 with the attempt list when every engine is down", async () => {
    const app = createApp({
      router: createRouter({ providers: [fake("piston", down("piston"))] }),
      allowedOrigins: [],
    });
    const res = await post(app, { language: "python", code: "x" });
    expect(res.status).toBe(503);
    expect((await res.json()).attempts[0]).toContain("unreachable");
  });

  it("lists runtimes straight from the engines", async () => {
    const res = await make().request("/code-executor/runtimes");
    const body = await res.json();
    expect(body.providers).toEqual(["piston"]);
    expect(body.languages[0]).toMatchObject({ language: "python", provider: "piston" });
  });
});
