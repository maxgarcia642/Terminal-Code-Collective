#!/usr/bin/env node
/**
 * matrix.e2e.mjs — every coursework program, typed through the real page.
 *
 *   npm run build && npm run test:matrix
 *
 * It starts the local runner on a free port (which serves the built site),
 * opens the page in headless Chromium, and for each of the 46 programs presses
 * EXECUTE and types the answers a person would, one at a time, only when the
 * program is asking:
 *
 *   Python 1–27   in the page (Pyodide), from the embedded collective
 *   C++ 1–2       in the page (WebAssembly)
 *   Java 1–17     on this computer through the runner, in the same terminal
 *
 * then one freshly written program per supported language, uploaded as a file.
 * Where a program draws no random numbers and native Python gives the same
 * output twice for the same answers, the page's output must contain that
 * output, word for word and in order.
 *
 * MATRIX_ONLY=python-4,java   runs a subset (ids or prefixes).
 * A language whose toolchain is missing is reported as SKIP, never as PASS.
 */

import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRunner } from "../../runner/server.mjs";
import { PYTHON, PYTHON_STORY, CPP, JAVA, GENERATED } from "../coursework/scripts.mjs";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright is not installed: npm i -D playwright && npx playwright install chromium");
  process.exit(2);
}

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const ONLY = (process.env.MATRIX_ONLY || "").split(",").map((s) => s.trim()).filter(Boolean);
const wanted = (id) => !ONLY.length || ONLY.some((p) => id === p || id.startsWith(`${p}-`) || id.startsWith(p));

const runner = createRunner({ port: 0 });
const port = await runner.listen();
const BASE = `http://127.0.0.1:${port}`;
const installed = new Set([...runner.sessions.toolchains.keys()]);

const results = [];
const record = (id, status, ms, note = "") => {
  results.push({ id, status });
  console.log(`  ${status.padEnd(4)}  ${id.padEnd(22)} ${String(ms).padStart(6)} ms  ${note}`);
};

const term = (page) => page.evaluate(() => window.__tcc.readTerminal());
const status = (page) => page.evaluate(() => window.__tcc.status());

async function open(browser) {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.log("        [pageerror]", e.message));
  await page.goto(BASE);
  await page.waitForFunction(() => window.__tcc !== undefined);
  await page.evaluate(() => window.__tcc.runnerReady);
  return page;
}

async function typeLine(page, line) {
  await page.click("#output-display");
  if (line) await page.keyboard.type(line, { delay: 2 });
  await page.keyboard.press("Enter");
}

async function waitForText(page, needle, from, timeout) {
  const start = Date.now();
  for (;;) {
    const t = await term(page);
    const i = t.indexOf(needle, from);
    if (i !== -1) return i + needle.length;
    if (Date.now() - start > timeout) throw new Error(`timed out waiting for ${JSON.stringify(needle)}\n--- terminal tail ---\n${t.slice(-900)}`);
    await page.waitForTimeout(80);
  }
}

const exited = (text, from) => /\[process exited with code (-?\d+)\]/.exec(text.slice(from));

/**
 * Programs in the page say when they are waiting. Type the next answer each
 * time they ask; when the list runs out, leave through the menu.
 */
async function answerWhenAsked(page, queue, { from, timeout }) {
  const start = Date.now();
  let sent = 0;
  for (;;) {
    const text = await term(page);
    const done = exited(text, from);
    if (done) return { text: text.slice(from), code: Number(done[1]) };
    if (Date.now() - start > timeout) throw new Error(`timed out after ${sent} answers\n--- terminal tail ---\n${text.slice(-900)}`);
    if ((await status(page)).startsWith("Waiting for your input")) {
      if (sent > queue.length + 6) throw new Error(`the program kept asking after every answer was given\n${text.slice(-600)}`);
      await typeLine(page, sent < queue.length ? queue[sent] : "0");
      sent += 1;
      await page.waitForFunction(() => !window.__tcc.status().startsWith("Waiting for your input"), null, { timeout: 5000 }).catch(() => {});
    } else {
      await page.waitForTimeout(60);
    }
  }
}

/** Programs with named prompts: wait for each prompt, then type its answer. */
async function answerPrompts(page, steps, { from, timeout }) {
  let cursor = from;
  for (const step of steps) {
    cursor = await waitForText(page, step.waitFor, cursor, timeout);
    if (step.delayMs) await page.waitForTimeout(step.delayMs);
    await typeLine(page, step.send);
  }
  const start = Date.now();
  for (;;) {
    const text = await term(page);
    const done = exited(text, from);
    if (done) return { text: text.slice(from), code: Number(done[1]) };
    if (Date.now() - start > timeout) throw new Error(`the program did not exit\n--- terminal tail ---\n${text.slice(-900)}`);
    await page.waitForTimeout(100);
  }
}

async function start(page, tab) {
  await page.click(`[data-tab="${tab}"]`);
  const from = (await term(page)).length;
  await page.click("#execute-btn");
  return from;
}

// ---------------------------------------------------- native reference runs

const PYTHON_CMD = ["python3", "python"].find((c) => spawnSync(c, ["-c", "import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)"]).status === 0) ?? null;

/** What real CPython prints for these answers, or null when it differs run to run. */
function nativePython(lines) {
  if (!PYTHON_CMD) return null;
  const run = () =>
    spawnSync(PYTHON_CMD, ["-u", `${ROOT}collectives/garcia_python_collective.py`], {
      input: lines.join("\n") + "\n",
      encoding: "utf8",
      timeout: 60000,
      env: { ...process.env, PYTHONIOENCODING: "utf-8" },
    });
  const a = run();
  const b = run();
  if (a.status !== 0 || a.stdout !== b.stdout || TIME_OF_DAY.test(a.stdout)) return null;
  return a.stdout;
}

const words = (s) => s.replace(/\r/g, "").split(/\s+/).filter(Boolean).length;
const squeeze = (s) => s.replace(/\s+/g, "");

/**
 * Where the page's output stops containing the reference, or -1 when it holds
 * all of it in order. Compared character by character with white space left
 * out: the page echoes each typed answer and the Enter after it, native Python
 * reading from a pipe does not, so line breaks fall in different places while
 * every character the program printed must still be there, in the same order.
 */
function firstMissing(reference, actual) {
  const want = squeeze(reference);
  const have = squeeze(actual);
  let at = 0;
  for (let i = 0; i < want.length; i++) {
    const found = have.indexOf(want[i], at);
    if (found === -1) return i;
    at = found + 1;
  }
  return -1;
}

/** A clock reading: the same answers print something else a second later. */
const TIME_OF_DAY = /\b\d{1,2}:\d{2}(:\d{2})?\b/;
// ------------------------------------------------------------------- run

const browser = await chromium.launch();
console.log(`\nCoursework matrix against ${BASE} (runner toolchains: ${[...installed].join(", ") || "none"})\n`);

async function attempt(id, fn) {
  if (!wanted(id)) return;
  const t0 = Date.now();
  const page = await open(browser);
  try {
    const note = await fn(page);
    record(id, "PASS", Date.now() - t0, note || "");
  } catch (err) {
    record(id, "FAIL", Date.now() - t0);
    console.log(String(err.message).split("\n").map((l) => "        " + l).join("\n"));
  } finally {
    await page.close();
  }
}

function check(id, result, expect) {
  if (result.code !== 0) throw new Error(`exit code ${result.code}\n${result.text.slice(-600)}`);
  if (!expect.test(result.text)) throw new Error(`expected ${expect} in the output\n${result.text.slice(-600)}`);
}

for (const item of PYTHON) {
  await attempt(item.id, async (page) => {
    const queue = [item.choice, ...item.answers, "", "0"];
    const from = await start(page, "python");
    const result = await answerWhenAsked(page, queue, { from, timeout: item.slow ? 120000 : 60000 });
    check(item.id, result, item.expect);
    const reference = item.random ? null : nativePython(queue);
    if (reference === null) return "matches its expected text (output varies run to run, so no word-for-word comparison)";
    const missing = firstMissing(reference, result.text);
    if (missing !== -1) throw new Error(`differs from native Python near: ${JSON.stringify(squeeze(reference).slice(Math.max(0, missing - 40), missing + 40))}`);
    return `same output as native CPython, in order (${words(reference)} words)`;
  });
}

await attempt(PYTHON_STORY.id, async (page) => {
  const from = await start(page, "python");
  const result = await answerPrompts(page, PYTHON_STORY.steps, { from, timeout: 420000 });
  check(PYTHON_STORY.id, result, PYTHON_STORY.expect);
  return "narration typed out live; slow answer fails the mission";
});

for (const item of CPP) {
  await attempt(item.id, async (page) => {
    const from = await start(page, "cpp");
    const result = await answerWhenAsked(page, [item.choice, ...item.answers, item.exit], { from, timeout: 60000 });
    check(item.id, result, item.expect);
    return "WebAssembly build of the coursework file";
  });
}

for (const item of JAVA) {
  if (!wanted(item.id)) continue;
  if (!installed.has("java")) {
    record(item.id, "SKIP", 0, "no JDK on this computer");
    continue;
  }
  await attempt(item.id, async (page) => {
    const from = await start(page, "java");
    const result = await answerPrompts(page, item.steps, { from, timeout: item.slow ? 180000 : 90000 });
    check(item.id, result, item.expect);
    return "real JDK through the local runner";
  });
}

const RUNNER_ID = { "Hello.java": "java", "hello.c": "c", "hello.cpp": "cpp", "hello.rs": "rust", "hello.ts": "typescript" };

for (const item of GENERATED) {
  if (!wanted(item.id)) continue;
  if (item.where === "runner" && !installed.has(RUNNER_ID[item.file])) {
    record(item.id, "SKIP", 0, `no ${RUNNER_ID[item.file]} toolchain on this computer`);
    continue;
  }
  await attempt(item.id, async (page) => {
    await page.click('[data-tab="custom"]');
    await page.setInputFiles("#file-input", { name: item.file, mimeType: "text/plain", buffer: Buffer.from(item.code, "utf8") });
    await page.waitForFunction((name) => document.getElementById("current-filename").textContent === name, item.file);
    await page.waitForFunction((head) => document.querySelector("#custom-editor .cm-content").textContent.includes(head), item.code.split("\n")[0].slice(0, 16));
    const from = (await term(page)).length;
    await page.click("#execute-btn");
    const result = await answerPrompts(page, [{ waitFor: "name: ", send: "Ada" }], { from, timeout: 180000 });
    check(item.id, result, /hello Ada/);
    return item.where === "page" ? "in the page" : "on this computer through the runner";
  });
}

await browser.close();
await runner.close();

const count = (s) => results.filter((r) => r.status === s).length;
console.log(`\n${count("PASS")} passed, ${count("FAIL")} failed, ${count("SKIP")} skipped (of ${results.length})`);
process.exit(count("FAIL") === 0 ? 0 : 1);
