// The local runner: who may reach it, and that every language it lists really
// runs a program that stops and waits for typed input.
//
// Each language test waits for the program's prompt to arrive BEFORE it sends
// the answer. A runner that needed its input up front, or a toolchain that
// held the prompt back in a buffer, fails here.

import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import http from "node:http";
import { spawnSync } from "node:child_process";
import fs, { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRunner, loopbackHosts, refusal } from "../../runner/server.mjs";
import { childEnvironment } from "../../runner/sessions.mjs";
import { LANGUAGES, detectAll } from "../../runner/languages.mjs";
import siteLanguages from "../../src/data/languages.json";

const toolchains = detectAll();
let runner;
let base;
let port;

beforeAll(async () => {
  process.env.TCC_TEST_SECRET = "must-not-reach-the-program";
  runner = createRunner({ port: 0, toolchains, limits: { maxSessions: 3, pollMs: 2000 } });
  port = await runner.listen();
  base = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  await runner.close();
});

/** A raw request, so the test controls Host and the other guarded headers. */
function raw({ method = "GET", path = "/exec/languages", headers = {}, body }) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, method, path, headers: { host: `127.0.0.1:${port}`, ...headers } }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString("utf8") }));
    });
    req.on("error", reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

const auth = () => ({ "x-tcc-token": runner.token });
const json = () => ({ ...auth(), "content-type": "application/json" });

async function post(path, payload) {
  const r = await raw({ method: "POST", path, headers: json(), body: JSON.stringify(payload) });
  return { status: r.status, body: JSON.parse(r.text) };
}

/**
 * Run a program, typing each `send` only once its `waitFor` has appeared in
 * the output that followed the previous answer.
 */
async function converse(language, code, steps, { timeoutMs = 120_000, endInput = false } = {}) {
  const started = await post("/exec/run", { language, code });
  if (started.status !== 200) throw new Error(`${language}: ${JSON.stringify(started.body)}`);
  const id = started.body.id;
  let output = "";
  let cursor = 0;
  let from = 0;
  let exit = null;
  const pending = [...steps];
  const deadline = Date.now() + timeoutMs;
  while (exit === null) {
    if (Date.now() > deadline) {
      await post(`/exec/run/${id}/kill`, {});
      throw new Error(`${language}: timed out. Output so far:\n${output}`);
    }
    const r = await raw({ path: `/exec/run/${id}/events?from=${from}`, headers: auth() });
    const batch = JSON.parse(r.text);
    from = batch.next;
    for (const event of batch.events) {
      if (event.type === "out" || event.type === "err") output += event.text;
      if (event.type === "exit") exit = event.code;
    }
    while (pending.length && output.indexOf(pending[0].waitFor, cursor) !== -1) {
      const step = pending.shift();
      cursor = output.indexOf(step.waitFor, cursor) + step.waitFor.length;
      await post(`/exec/run/${id}/stdin`, { data: step.send });
      if (!pending.length && endInput) await post(`/exec/run/${id}/eof`, {});
    }
  }
  return { output: output.replace(/\r\n/g, "\n"), exit, unanswered: pending.length };
}

// ------------------------------------------------------------------ access

describe("who may reach the runner", () => {
  it("answers the page it served: loopback host and this launch's token", async () => {
    const r = await raw({ headers: auth() });
    expect(r.status).toBe(200);
    expect(JSON.parse(r.text).languages.length).toBe(LANGUAGES.length);
  });

  it("refuses a request without the token, or with the wrong one", async () => {
    expect((await raw({})).status).toBe(401);
    expect((await raw({ headers: { "x-tcc-token": "0".repeat(48) } })).status).toBe(401);
  });

  it("refuses any other Host, which is what a DNS-rebinding page would send", async () => {
    const r = await raw({ headers: { ...auth(), host: `attacker.example:${port}` } });
    expect(r.status).toBe(403);
  });

  it("refuses another site's Origin and Sec-Fetch-Site even with a valid token", async () => {
    expect((await raw({ headers: { ...auth(), origin: "https://attacker.example" } })).status).toBe(403);
    expect((await raw({ headers: { ...auth(), "sec-fetch-site": "cross-site" } })).status).toBe(403);
    expect((await raw({ headers: { ...auth(), origin: `http://127.0.0.1:${port}`, "sec-fetch-site": "same-origin" } })).status).toBe(200);
  });

  it("refuses a form-style POST, the kind a page can send across sites without asking", async () => {
    const r = await raw({ method: "POST", path: "/exec/run", headers: { ...auth(), "content-type": "text/plain" }, body: '{"language":"python","code":"print(1)"}' });
    expect(r.status).toBe(415);
  });

  it("never sends a cross-origin permission header, so a preflight from another site fails", async () => {
    const preflight = await raw({ method: "OPTIONS", path: "/exec/run", headers: { origin: "https://attacker.example", "access-control-request-method": "POST" } });
    expect(preflight.status).toBeGreaterThanOrEqual(400);
    for (const r of [preflight, await raw({ headers: auth() }), await raw({ path: "/" })]) {
      expect(Object.keys(r.headers).filter((h) => h.startsWith("access-control-"))).toEqual([]);
    }
  });

  it("refuses a body over 1 MB and a body that is not a JSON object", async () => {
    const big = await raw({ method: "POST", path: "/exec/run", headers: json(), body: JSON.stringify({ language: "python", code: "#".repeat(1_100_000) }) });
    expect(big.status).toBe(413);
    const bad = await raw({ method: "POST", path: "/exec/run", headers: json(), body: "[1,2,3]" });
    expect(bad.status).toBe(400);
  });

  it("hands the page, and the token inside it, to the loopback address only", async () => {
    const other = await raw({ path: "/", headers: { host: "attacker.example" } });
    expect(other.status).toBe(403);
    expect(other.text).not.toContain(runner.token);
  });

  it("serves nothing outside the build folder", async () => {
    for (const path of ["/..%2f..%2fpackage.json", "/%2e%2e/%2e%2e/package.json", "/../runner/server.mjs"]) {
      const r = await raw({ path });
      expect(r.status).toBe(404);
      expect(r.text).not.toContain("terminal-code-collective");
    }
  });

  it("answers an address that cannot be read, and goes on running", async () => {
    for (const path of ["//", "///", "//["]) expect((await raw({ path })).status, path).toBe(400);
    expect((await raw({ headers: auth() })).status).toBe(200);
  });

  it("loses one answer, and goes on running, when a new build takes a file away under it", async () => {
    const dist = mkdtempSync(join(tmpdir(), "tcc-dist-"));
    writeFileSync(join(dist, "app.js"), "// the page's code\n");
    const built = createRunner({ port: 0, toolchains: new Map(), dist });
    const at = await built.listen();
    const fetched = () =>
      new Promise((resolve) => {
        const req = http.get({ host: "127.0.0.1", port: at, path: "/app.js" }, (res) => {
          let text = "";
          res.on("data", (chunk) => (text += chunk));
          res.on("error", () => {});
          res.on("close", () => resolve({ status: res.statusCode, whole: res.complete, text }));
        });
        req.on("error", () => resolve({ whole: false, text: "" }));
      });
    /** One request while `name` of node:fs behaves as if the file had just gone. */
    const fetchedWith = async (name, stand) => {
      const real = fs[name];
      fs[name] = stand(real);
      syncBuiltinESMExports();
      try {
        return await fetched();
      } finally {
        fs[name] = real;
        syncBuiltinESMExports();
      }
    };
    try {
      // Gone before it is measured, and gone before it is opened.
      const unmeasured = await fetchedWith("statSync", (real) => (file, ...rest) => real(`${file}.gone`, ...rest));
      expect(unmeasured).toMatchObject({ status: 500, whole: true });
      const unopened = await fetchedWith("createReadStream", (real) => (file, ...rest) => real(`${file}.gone`, ...rest));
      expect(unopened).toMatchObject({ whole: false, text: "" });
      expect(await fetched()).toEqual({ status: 200, whole: true, text: "// the page's code\n" });
    } finally {
      await built.close();
      rmSync(dist, { recursive: true, force: true });
    }
  });

  it("knows its own address without a port when it listens on 80, which browsers leave out", () => {
    const token = "t".repeat(48);
    const asked = (host) => ({ method: "GET", headers: { host, origin: `http://${host}`, "x-tcc-token": token } });
    for (const host of ["127.0.0.1", "localhost", "[::1]", "localhost:80"]) expect(refusal(asked(host), { port: 80, token }), host).toBeNull();
    expect(refusal(asked("attacker.example"), { port: 80, token })).toMatchObject({ status: 403 });
    expect(refusal(asked("localhost"), { port: 8787, token })).toMatchObject({ status: 403 });
    expect(loopbackHosts(8787)).toEqual(["127.0.0.1:8787", "localhost:8787", "[::1]:8787"]);
  });

  it("keeps the runner's other environment variables away from the program", () => {
    const env = childEnvironment({ PATH: "/bin", Path: "C:\\Windows", GH_TOKEN: "x", AWS_SECRET_ACCESS_KEY: "y", TCC_TEST_SECRET: "z", HOME: "/home/a" }, { PYTHONUNBUFFERED: "1" });
    expect(env).toEqual({ PATH: "/bin", Path: "C:\\Windows", HOME: "/home/a", PYTHONUNBUFFERED: "1" });
  });
});

// --------------------------------------------------------------- languages

const HELLO = {
  python: 'name = input("name: ")\nprint("hello " + name)\n',
  javascript: [
    'const readline = require("readline");',
    "const rl = readline.createInterface({ input: process.stdin, output: process.stdout });",
    'rl.question("name: ", (name) => { console.log("hello " + name); rl.close(); });',
    "",
  ].join("\n"),
  typescript: [
    'import * as readline from "node:readline";',
    "const rl = readline.createInterface({ input: process.stdin, output: process.stdout });",
    'const greet = (name: string): string => "hello " + name;',
    'rl.question("name: ", (name: string): void => { console.log(greet(name)); rl.close(); });',
    "",
  ].join("\n"),
  java: [
    "import java.util.Scanner;",
    "public class Hello {",
    "  public static void main(String[] args) {",
    "    Scanner in = new Scanner(System.in);",
    '    System.out.print("name: ");',
    '    System.out.println("hello " + in.nextLine());',
    "  }",
    "}",
    "",
  ].join("\n"),
  c: [
    "#include <stdio.h>",
    "int main(void) {",
    "  char name[64];",
    '  printf("name: ");',
    '  if (scanf("%63s", name) != 1) return 1;',
    '  printf("hello %s\\n", name);',
    "  return 0;",
    "}",
    "",
  ].join("\n"),
  cpp: [
    "#include <iostream>",
    "#include <string>",
    "int main() {",
    "  std::string name;",
    '  std::cout << "name: ";',
    "  std::getline(std::cin, name);",
    '  std::cout << "hello " << name << std::endl;',
    "}",
    "",
  ].join("\n"),
  rust: [
    "use std::io::{self, Write};",
    "fn main() {",
    '    print!("name: ");',
    "    io::stdout().flush().unwrap();",
    "    let mut name = String::new();",
    "    io::stdin().read_line(&mut name).unwrap();",
    '    println!("hello {}", name.trim());',
    "}",
    "",
  ].join("\n"),
  sql: ["\\prompt 'name: ' name", "SELECT 'hello ' || :'name' AS greeting;", ""].join("\n"),
};

describe("every language the runner lists", () => {
  it("has a typed-input program in this test", () => {
    expect(Object.keys(HELLO).sort()).toEqual(LANGUAGES.map((l) => l.id).sort());
  });

  it("covers every language the site says the runner provides", () => {
    for (const claimed of siteLanguages.runner) expect(LANGUAGES.map((l) => l.id)).toContain(claimed.language);
  });

  it("says of each what has to be installed for it, for the page to pass on", async () => {
    for (const entry of JSON.parse((await raw({ headers: auth() })).text).languages) expect(entry.needs, entry.id).toMatch(/\w/);
    expect(LANGUAGES.find((l) => l.id === "typescript").needs).toContain("Node.js 23.6 or newer");
  });

  for (const language of LANGUAGES) {
    const installed = toolchains.has(language.id);
    it.skipIf(!installed)(
      `${language.label}: prints its prompt, waits, then reads the typed line (${language.input})`,
      async () => {
        const result = await converse(language.id, HELLO[language.id], [{ waitFor: "name", send: "Ada\n" }]);
        expect(result.unanswered, result.output).toBe(0);
        expect(result.output).toContain("hello Ada");
        expect(result.exit, result.output).toBe(0);
      },
      180_000,
    );
  }

  it.skipIf(!toolchains.has("javascript"))("JavaScript: ends by itself after the prompt of Node's own documentation, too", async () => {
    const code = [
      'import * as readline from "node:readline/promises";',
      'import { stdin as input, stdout as output } from "node:process";',
      "const rl = readline.createInterface({ input, output });",
      'console.log("hello " + (await rl.question("name: ")));',
      "rl.close();",
      "",
    ].join("\n");
    const result = await converse("javascript", code, [{ waitFor: "name", send: "Ada\n" }], { timeoutMs: 15_000 });
    expect(result.output).toContain("hello Ada");
    expect(result.exit, result.output).toBe(0);
  }, 40_000);

  it.skipIf(!toolchains.has("javascript"))("JavaScript: stays for a second question after closing the interface of the first", async () => {
    const code = [
      'const readline = require("readline");',
      "const ask = (question) => new Promise((done) => {",
      "  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });",
      "  rl.question(question, (answer) => { rl.close(); done(answer); });",
      "});",
      'ask("first: ").then(async (first) => console.log(first + " and " + (await ask("second: "))));',
      "",
    ].join("\n");
    const result = await converse("javascript", code, [{ waitFor: "first", send: "Ada\n" }, { waitFor: "second", send: "Grace\n" }], { timeoutMs: 15_000 });
    expect(result.unanswered, result.output).toBe(0);
    expect(result.output).toContain("Ada and Grace");
    expect(result.exit, result.output).toBe(0);
  }, 40_000);

  it.skipIf(!toolchains.has("javascript"))("JavaScript: a program that reads all its input at once waits for it", async () => {
    const code = 'const fs = require("fs");\nfs.writeSync(1, "ready\\n");\nconsole.log("read " + fs.readFileSync(0, "utf8").trim().split("\\n").length + " lines");\n';
    const result = await converse("javascript", code, [{ waitFor: "ready", send: "a\nb\n" }], { timeoutMs: 15_000, endInput: true });
    expect(result.output).toContain("read 2 lines");
    expect(result.exit, result.output).toBe(0);
  }, 40_000);

  it("leaves a Node program's input alone until the program asks for it", () => {
    const preload = fileURLToPath(new URL("../../runner/node-stdin.cjs", import.meta.url));
    const held = (code) => {
      const r = spawnSync(process.execPath, ["--require", preload, "-e", `${code}; require("fs").writeSync(1, String(process.getActiveResourcesInfo().length))`], { encoding: "utf8", input: "", windowsHide: true });
      return r.stdout || r.stderr;
    };
    expect(held("0")).toBe("0");
    expect(held("process.stdin")).toBe("1");
  });

  it("Java: runs a class that is in a package by its full name, and takes only a real package line for one", () => {
    const java = LANGUAGES.find((language) => language.id === "java");
    const mainClass = (code) => java.plan({ command: "java", javac: "javac" }, code).run.args.at(-1);
    const main = "class Main { public static void main(String[] args) {} }";
    expect(mainClass(`public ${main}`)).toBe("Main");
    expect(mainClass(`package school.week3;\n\npublic ${main}`)).toBe("school.week3.Main");
    expect(mainClass(`// Week 3\n/* a * star\n ** and more */\n\tpackage school . week3 ;\npublic ${main}`)).toBe("school.week3.Main");
    expect(mainClass(`\uFEFFpackage a;\n${main}`)).toBe("a.Main");
    expect(mainClass(`/*\npackage no;\n*/\npublic ${main}`)).toBe("Main");
    expect(mainClass(`public class Main {\n  String s = """\npackage no;\n""";\n  public static void main(String[] args) {}\n}`)).toBe("Main");
    // Java's names may hold the letters of any language.
    expect(mainClass(`package año.übung;\n\npublic ${main.replace("Main", "Überblick")}`)).toBe("año.übung.Überblick");
    expect(java.plan({ command: "java", javac: "javac" }, `public ${main.replace("Main", "Año2026")}`).file).toBe("Año2026.java");
    // Many comments and no package line: answered at once, not after trying every way to divide them.
    const started = Date.now();
    expect(mainClass(`${"/* c */ ".repeat(5000)}\npublic ${main}`)).toBe("Main");
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it.skipIf(!toolchains.has("java"))("Java: runs a program that is in a package", async () => {
    const code = "package school.week3;\n\npublic class Main {\n  public static void main(String[] args) {\n    System.out.println(\"in \" + Main.class.getPackageName());\n  }\n}\n";
    const result = await converse("java", code, []);
    expect(result.output).toContain("in school.week3");
    expect(result.exit, result.output).toBe(0);
  }, 120_000);

  const sql = toolchains.has("sql");
  it("offers SQL wherever the project's own dependencies are installed (PGlite and pgTAP are among them)", () => {
    expect(sql).toBe(true);
  });

  it.skipIf(!sql)("SQL: runs pgTAP tests, the way Keystone's access-rule tests are written", async () => {
    const code = ["CREATE EXTENSION pgtap;", "SELECT plan(2);", "SELECT ok(true, 'it runs');", "SELECT is(2 + 2, 4, 'it counts');", "SELECT * FROM finish();", ""].join("\n");
    const result = await converse("sql", code, []);
    expect(result.output).toContain("ok 1 - it runs");
    expect(result.output).toContain("ok 2 - it counts");
    expect(result.output).not.toContain("not ok");
    expect(result.exit, result.output).toBe(0);
  }, 120_000);

  it.skipIf(!sql)("SQL: names the line of the first error, and runs nothing after it", async () => {
    const code = ["SELECT 1 AS one;", "-- a comment above it,", "-- which does not move the line", "SELECT *", "  FROM nowhere;", "SELECT 'not reached' AS two;", ""].join("\n");
    const result = await converse("sql", code, []);
    expect(result.output).toContain('main.sql:5: ERROR:  relation "nowhere" does not exist');
    expect(result.output).not.toContain("not reached");
    expect(result.exit, result.output).toBe(1);
  }, 120_000);

  it.skipIf(!sql)("SQL: shows each result before the statement that fails, and that statement's line when PostgreSQL gives no position", async () => {
    // pgTAP's is() with two untyped strings fails without a position in the text.
    const code = ["CREATE EXTENSION pgtap;", "SELECT 'first' AS one;", "SELECT is('a', 'a');", ""].join("\n");
    const result = await converse("sql", code, []);
    expect(result.output).toContain(" first");
    expect(result.output).toMatch(/main\.sql:3: ERROR: {2}could not determine polymorphic type/);
    expect(result.exit, result.output).toBe(1);
  }, 120_000);

  it.skipIf(!sql)("SQL: refuses a psql command it does not have instead of skipping it", async () => {
    const result = await converse("sql", ["SELECT 1 AS one;", "\\dt", "SELECT 2 AS two;", ""].join("\n"), []);
    expect(result.output).toContain("main.sql:2: \\dt is a psql command this runner does not have");
    expect(result.output).not.toContain(" two");
    expect(result.exit, result.output).toBe(1);
  }, 120_000);

  it.skipIf(!sql)("SQL: drops the byte-order mark Windows PowerShell puts in front of piped input", async () => {
    const result = await converse("sql", HELLO.sql, [{ waitFor: "name", send: "\uFEFFAda\n" }]);
    expect(result.output).toContain("hello Ada");
    expect(result.output).not.toContain("\uFEFF");
    expect(result.exit, result.output).toBe(0);
  }, 120_000);

  it("reports a language with no toolchain as unavailable instead of trying", async () => {
    const r = await post("/exec/run", { language: "cobol", code: "x" });
    expect(r.status).toBe(422);
  });
});

// ----------------------------------------------------------------- limits

const python = toolchains.has("python");

describe.skipIf(!python)("a running program", () => {
  it("gets end-of-input when the viewer presses Ctrl+D", async () => {
    const r = await converse("python", 'import sys\nprint("ready")\nprint(len(sys.stdin.read()))\n', [{ waitFor: "ready", send: "abc\n" }], { endInput: true });
    expect(r.output).toContain("ready\n4");
    expect(r.exit).toBe(0);
  });

  it("is stopped by STOP and says so with exit code 130", async () => {
    const started = await post("/exec/run", { language: "python", code: 'input("waiting: ")\n' });
    await post(`/exec/run/${started.body.id}/kill`, {});
    let exit = null;
    let from = 0;
    while (exit === null) {
      const batch = JSON.parse((await raw({ path: `/exec/run/${started.body.id}/events?from=${from}`, headers: auth() })).text);
      from = batch.next;
      exit = batch.events.find((e) => e.type === "exit")?.code ?? null;
    }
    expect(exit).toBe(130);
  });

  it("does not inherit the runner's secrets", async () => {
    const r = await converse("python", 'import os\nprint("secret=" + str(os.environ.get("TCC_TEST_SECRET")))\n', []);
    expect(r.output).toContain("secret=None");
  });

  it("shows a compile or syntax error as the language reports it", async () => {
    const r = await converse("python", "def broken(:\n", []);
    expect(r.exit).not.toBe(0);
    expect(r.output).toContain("SyntaxError");
  });

  it("allows only so many at once, and frees the slot when one ends", async () => {
    const ids = [];
    for (let i = 0; i < 3; i++) ids.push((await post("/exec/run", { language: "python", code: 'input("hold: ")\n' })).body.id);
    const fourth = await post("/exec/run", { language: "python", code: "print(1)\n" });
    expect(fourth.status).toBe(429);
    for (const id of ids) await post(`/exec/run/${id}/kill`, {});
    await expect.poll(() => runner.sessions.live, { timeout: 15_000 }).toBe(0);
    expect((await post("/exec/run", { language: "python", code: "print(1)\n" })).status).toBe(200);
    await expect.poll(() => runner.sessions.live, { timeout: 15_000 }).toBe(0);
  }, 40_000);
});

describe.skipIf(!python)("runaway output", () => {
  it("is cut off at the cap instead of filling memory", async () => {
    const small = createRunner({ port: 0, toolchains, limits: { maxOutputBytes: 50_000, pollMs: 2000 } });
    const smallPort = await small.listen();
    const stops = vi.spyOn(small.sessions, "stop");
    let kept = 0;
    try {
      const headers = { "x-tcc-token": small.token, "content-type": "application/json" };
      const start = await fetch(`http://127.0.0.1:${smallPort}/exec/run`, { method: "POST", headers, body: JSON.stringify({ language: "python", code: 'while True:\n    print("x" * 1000)\n' }) });
      const { id } = await start.json();
      let exit = null;
      let from = 0;
      let reason = "";
      while (exit === null) {
        const batch = await (await fetch(`http://127.0.0.1:${smallPort}/exec/run/${id}/events?from=${from}`, { headers })).json();
        from = batch.next;
        for (const event of batch.events) if (event.type === "out") kept += event.text.length;
        const done = batch.events.find((e) => e.type === "exit");
        if (done) {
          exit = done.code;
          reason = done.text ?? "";
        }
      }
      expect(exit).toBe(130);
      expect(reason).toContain("output");
      // What the program prints until it is gone is not kept, and does not ask
      // for the stop over and over.
      expect(kept).toBe(50_000);
      expect(stops).toHaveBeenCalledTimes(1);
    } finally {
      await small.close();
    }
  }, 40_000);
});

describe.skipIf(!python)("closing the runner while a program runs", () => {
  it("ends the program and removes its folder before it says it is closed", async () => {
    const closing = createRunner({ port: 0, toolchains });
    await closing.listen();
    const { id } = await closing.sessions.start({ language: "python", code: 'input("still here: ")\n' });
    const session = closing.sessions.get(id);
    await expect.poll(() => session.events.some((e) => e.type === "out"), { timeout: 20_000 }).toBe(true);
    expect(existsSync(session.dir)).toBe(true);
    await closing.close();
    expect(session.stage).toBe("exited");
    expect(existsSync(session.dir)).toBe(false);
  }, 40_000);
});
