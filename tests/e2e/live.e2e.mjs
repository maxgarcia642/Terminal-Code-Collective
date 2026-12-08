#!/usr/bin/env node
/**
 * live.e2e.mjs — drives the built site in headless Chromium and checks the
 * things unit tests cannot: real blocking input, Ctrl+C, typewriter pacing,
 * the turtle window, the C++ binary in a worker, ANALYZE, and SETTINGS.
 *
 *   npm run build && npm run preview   (in one terminal)
 *   npm run test:e2e                   (in another)
 *
 * Needs Playwright with Chromium:  npm i -D playwright && npx playwright install chromium
 * TCC_URL overrides the address (default http://localhost:4173).
 */

import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright is not installed: npm i -D playwright && npx playwright install chromium");
  process.exit(2);
}

const BASE = process.env.TCC_URL || "http://localhost:4173";
const results = [];

async function text(page) {
  return page.evaluate(() => window.__tcc.readTerminal());
}

/** Wait until the terminal contains `needle` after position `from`. */
async function waitFor(page, needle, { from = 0, timeout = 30000 } = {}) {
  const start = Date.now();
  for (;;) {
    const t = await text(page);
    const i = t.indexOf(needle, from);
    if (i !== -1) return i + needle.length;
    if (Date.now() - start > timeout) {
      throw new Error(`timed out waiting for ${JSON.stringify(needle)}\n--- terminal tail ---\n${t.slice(-1500)}`);
    }
    await page.waitForTimeout(100);
  }
}

async function typeLine(page, line) {
  await page.click("#output-display");
  if (line) await page.keyboard.type(line, { delay: 5 });
  await page.keyboard.press("Enter");
}

const ONLY = process.env.TCC_ONLY;

async function check(name, fn) {
  if (ONLY && !name.toLowerCase().includes(ONLY.toLowerCase())) return;
  const t0 = Date.now();
  try {
    await fn();
    results.push({ name, ok: true, ms: Date.now() - t0 });
    console.log(`  PASS  ${name}  (${Date.now() - t0} ms)`);
  } catch (err) {
    results.push({ name, ok: false });
    console.log(`  FAIL  ${name}\n${String(err.message).split("\n").map((l) => "        " + l).join("\n")}`);
  }
}

async function fresh(browser) {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.log("        [pageerror]", e.message));
  await page.goto(BASE);
  await page.waitForFunction(() => window.__tcc !== undefined);
  return page;
}

/** Put a program in the "Upload Your Code" tab the way a visitor does: as a file. */
async function setCustomCode(page, code, filename = "main.js") {
  await page.setInputFiles("#file-input", { name: filename, mimeType: "text/plain", buffer: Buffer.from(code, "utf8") });
  await page.waitForFunction((name) => document.getElementById("current-filename").textContent === name, filename);
  await page.waitForFunction((head) => document.querySelector("#custom-editor .cm-content").textContent.includes(head), code.trim().split("\n")[0].slice(0, 20));
}

const browser = await chromium.launch();
console.log(`\nE2E against ${BASE}\n`);

await check("page is cross-origin isolated (SharedArrayBuffer available)", async () => {
  const page = await fresh(browser);
  const ok = await page.evaluate(() => crossOriginIsolated && window.__tcc.isolated);
  if (!ok) throw new Error("crossOriginIsolated is false — COOP/COEP headers missing");
  await page.close();
});

await check("Python: input() blocks until you type (challenge 4)", async () => {
  const page = await fresh(browser);
  await page.click("#execute-btn");
  let at = await waitFor(page, "Enter your challenge number (0 to exit):", { timeout: 60000 });
  await typeLine(page, "4");
  at = await waitFor(page, "What is your name:", { from: at });
  await typeLine(page, "Max");
  at = await waitFor(page, "What is your age:", { from: at });
  await typeLine(page, "20");
  at = await waitFor(page, "What was the year you were born?:", { from: at });
  await typeLine(page, "2006");
  at = await waitFor(page, "2098", { from: at });
  // Every 2018 challenge ends by waiting for Enter before the menu returns.
  at = await waitFor(page, "Press Enter to return to the main menu...", { from: at });
  await typeLine(page, "");
  at = await waitFor(page, "Enter your challenge number (0 to exit):", { from: at });
  await typeLine(page, "0");
  await waitFor(page, "[process exited with code 0]", { from: at });
  await page.close();
});

await check("Python: Ctrl+C reaches the stopwatch's own KeyboardInterrupt handler", async () => {
  const page = await fresh(browser);
  await page.click("#execute-btn");
  let at = await waitFor(page, "Enter your challenge number (0 to exit):", { timeout: 60000 });
  await typeLine(page, "18");
  at = await waitFor(page, "Enter your mode", { from: at });
  await typeLine(page, "stopwatch");
  at = await waitFor(page, "Press Enter to start the stopwatch", { from: at });
  await typeLine(page, "");
  at = await waitFor(page, "Elapsed time: 1.", { from: at, timeout: 5000 });
  await page.keyboard.press("Control+C");
  at = await waitFor(page, "Stopwatch stopped.", { from: at, timeout: 5000 });
  // The program caught the interrupt and carried on: it is asking for Enter.
  at = await waitFor(page, "Press Enter to return to the main menu...", { from: at, timeout: 5000 });
  await page.waitForTimeout(3500); // longer than the forced-stop timer
  const t = await text(page);
  if (t.includes("forced stop")) throw new Error("the forced-stop timer killed a program that had recovered");
  await typeLine(page, "");
  at = await waitFor(page, "Enter your challenge number (0 to exit):", { from: at, timeout: 5000 });
  await typeLine(page, "0");
  await waitFor(page, "[process exited with code 0]", { from: at });
  await page.close();
});

await check("Python: typewriter narration is paced live, and Ctrl+C stops it (challenge 27)", async () => {
  const page = await fresh(browser);
  await page.click("#execute-btn");
  let at = await waitFor(page, "Enter your challenge number (0 to exit):", { timeout: 60000 });
  await typeLine(page, "27");
  await page.waitForTimeout(2000);
  const partial = (await text(page)).slice(at);
  // At 0.1 s per character, two seconds is roughly 20 characters, not 2,324.
  if (partial.length > 400) throw new Error(`narration was not paced: ${partial.length} chars after 2 s`);
  await page.keyboard.press("Control+C");
  await waitFor(page, "[process exited with code 130]", { from: at, timeout: 6000 });
  await page.close();
});

await check("Python: turtle clock draws on the canvas and CLOSE returns to the menu", async () => {
  const page = await fresh(browser);
  await page.click("#execute-btn");
  let at = await waitFor(page, "Enter your challenge number (0 to exit):", { timeout: 60000 });
  await typeLine(page, "18");
  at = await waitFor(page, "Enter your mode", { from: at });
  await typeLine(page, "turtle");
  await page.waitForSelector("#turtle-window.active", { timeout: 8000 });
  await page.waitForTimeout(1500);
  const inked = await page.evaluate(() => {
    const c = document.getElementById("turtle-canvas");
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let dark = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 128 && d[i + 1] < 128 && d[i + 2] < 128) dark++;
    return dark;
  });
  if (inked < 50) throw new Error(`turtle canvas looks blank (${inked} dark pixels)`);
  await page.click("#turtle-close");
  // Closing the window ends mainloop(); the 2018 program then asks for Enter.
  at = await waitFor(page, "Press Enter to return to the main menu...", { from: at, timeout: 6000 });
  await typeLine(page, "");
  at = await waitFor(page, "Enter your challenge number (0 to exit):", { from: at, timeout: 6000 });
  await typeLine(page, "0");
  await waitFor(page, "[process exited with code 0]", { from: at });
  await page.close();
});

await check("C++: the PF1 collective runs as WebAssembly with live cin", async () => {
  const page = await fresh(browser);
  await page.click('[data-tab="cpp"]');
  await page.click("#execute-btn");
  let at = await waitFor(page, "Enter your choice (1-3) >>", { timeout: 15000 });
  await typeLine(page, "1");
  at = await waitFor(page, "length of the race in km >>", { from: at });
  await typeLine(page, "42");
  at = await waitFor(page, "number of participants >>", { from: at });
  await typeLine(page, "100");
  at = await waitFor(page, "Happy racing!", { from: at });
  const t = await text(page);
  for (const s of ["You will need to supply 4 water stations", "Net profit: $"]) {
    if (!t.includes(s)) throw new Error(`missing: ${s}`);
  }
  at = await waitFor(page, "Enter your choice (1-3) >>", { from: at });
  await typeLine(page, "3");
  await waitFor(page, "[process exited with code 0]", { from: at });
  await page.close();
});

await check("C++: Ctrl+D (end of input) exits cleanly instead of looping (D5)", async () => {
  const page = await fresh(browser);
  await page.click('[data-tab="cpp"]');
  await page.click("#execute-btn");
  const at = await waitFor(page, "Enter your choice (1-3) >>", { timeout: 15000 });
  await page.click("#output-display");
  await page.keyboard.press("Control+D");
  await waitFor(page, "input exhausted", { from: at, timeout: 5000 });
  await waitFor(page, "[process exited with code 0]", { from: at, timeout: 5000 });
  await page.close();
});

await check("Custom tab: pasted Python runs live", async () => {
  const page = await fresh(browser);
  await page.click('[data-tab="custom"]');
  await page.click("#execute-btn");
  const at = await waitFor(page, "What is your name?", { timeout: 60000 });
  await typeLine(page, "Ada");
  await waitFor(page, "Hello, Ada!", { from: at });
  await waitFor(page, "[process exited with code 0]", { from: at });
  await page.close();
});

await check("Java tab without the local runner says how to get live input, instead of failing silently", async () => {
  const page = await fresh(browser);
  await page.click('[data-tab="java"]');
  await page.click("#execute-btn");
  await waitFor(page, "needs the local runner", { timeout: 5000 });
  await waitFor(page, "npm run local", { timeout: 5000 });
  await page.close();
});

await check("JavaScript: prompt() blocks until you type, in the page", async () => {
  const page = await fresh(browser);
  await page.click('[data-tab="custom"]');
  await setCustomCode(page, 'const name = prompt("name: ");\nconsole.log("hello " + name);\n');
  await page.click("#execute-btn");
  const at = await waitFor(page, "name: ");
  await page.waitForFunction(() => window.__tcc.status().startsWith("Waiting for your input"));
  await typeLine(page, "Ada");
  await waitFor(page, "hello Ada", { from: at });
  await waitFor(page, "[process exited with code 0]", { from: at });
  await page.close();
});

await check("JavaScript: Node's readline works unchanged (question, then line events until Ctrl+D)", async () => {
  const page = await fresh(browser);
  await page.click('[data-tab="custom"]');
  await setCustomCode(
    page,
    [
      'const readline = require("readline");',
      "const rl = readline.createInterface({ input: process.stdin, output: process.stdout });",
      "let total = 0;",
      'rl.question("first number: ", (first) => {',
      "  total = Number(first);",
      '  rl.on("line", (line) => { total += Number(line); console.log("running total " + total); });',
      '  rl.on("close", () => console.log("final " + total));',
      "});",
      "",
    ].join("\n"),
  );
  await page.click("#execute-btn");
  const at = await waitFor(page, "first number: ");
  await typeLine(page, "5");
  await typeLine(page, "7");
  await waitFor(page, "running total 12", { from: at });
  await page.waitForFunction(() => window.__tcc.status().startsWith("Waiting for your input"));
  await page.click("#output-display");
  await page.keyboard.press("Control+d");
  await waitFor(page, "final 12", { from: at });
  await waitFor(page, "[process exited with code 0]", { from: at });
  await page.close();
});

await check("Brainfuck: the , command reads what you type", async () => {
  const page = await fresh(browser);
  await page.click('[data-tab="custom"]');
  // Reads characters up to the newline and prints each one back, twice.
  await setCustomCode(page, ",----------[++++++++++..,----------]", "echo.bf");
  await page.click("#execute-btn");
  await page.waitForFunction(() => window.__tcc.status().startsWith("Waiting for your input"));
  const at = (await text(page)).length;
  await typeLine(page, "ab");
  await waitFor(page, "aabb", { from: at - 1 });
  await page.close();
});

await check("ANALYZE: Ruff and Lizard report on the Python collective, no network", async () => {
  const page = await fresh(browser);
  const external = [];
  page.on("request", (r) => {
    if (!r.url().startsWith(BASE)) external.push(r.url());
  });
  await page.click("#analyze-btn");
  const at = await waitFor(page, "Deterministic report", { timeout: 90000 });
  const t = await text(page);
  for (const s of ["Ruff 0.", "Lizard 1.26.1", "F401", "CCN"]) {
    if (!t.includes(s)) throw new Error(`report is missing ${s}`);
  }
  if (t.includes("B007")) throw new Error("B007 is back: the stopwatch repair reintroduced an unused loop variable");
  if (external.length) throw new Error(`analysis made external requests: ${external.join(", ")}`);
  void at;
  await page.close();
});

await check("SETTINGS: the site's defaults apply, your change is kept after a reload, and a value the site enforces is locked", async () => {
  // What a deployment's tcc-settings.json would say, served for this page only.
  const context = await browser.newContext();
  await context.route("**/tcc-settings.json", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ defaults: { terminalFontSize: 18 }, enforced: { matrixRain: "off" } }) }),
  );
  const page = await context.newPage();
  page.on("pageerror", (e) => console.log("        [pageerror]", e.message));
  await page.goto(BASE);
  await page.waitForFunction(() => window.__tcc !== undefined);
  await page.evaluate(() => window.__tcc.settingsReady);
  let settings = await page.evaluate(() => window.__tcc.settings());
  if (settings.terminalFontSize !== 18) throw new Error(`the site's default text size was not used: ${settings.terminalFontSize}`);
  if ((await page.evaluate(() => window.__tcc.terminalOptions())).fontSize !== 18) throw new Error("the terminal did not take the site's text size");
  if (await page.evaluate(() => window.__tcc.rainRunning())) throw new Error("the rain runs although the site turned it off");

  await page.click("#settings-btn");
  await page.waitForSelector("#settings-popup.active");
  if (!(await page.isDisabled("#setting-matrixRain"))) throw new Error("the enforced setting can be changed");
  if ((await page.textContent("#setting-matrixRain-source")) !== "set by this site") throw new Error("the enforced setting does not say who set it");
  await page.fill("#setting-terminalFontSize", "22");
  await page.press("#setting-terminalFontSize", "Tab");
  await page.selectOption("#setting-terminalColor", "amber");
  await page.waitForFunction(() => window.__tcc.terminalOptions().fontSize === 22 && window.__tcc.terminalOptions().foreground === "#ffb000");

  await page.reload();
  await page.waitForFunction(() => window.__tcc !== undefined);
  await page.evaluate(() => window.__tcc.settingsReady);
  settings = await page.evaluate(() => window.__tcc.settings());
  const sources = await page.evaluate(() => window.__tcc.settingSources());
  if (settings.terminalFontSize !== 22 || sources.terminalFontSize !== "yours") throw new Error(`your text size was not kept: ${JSON.stringify({ settings, sources })}`);
  if (settings.terminalColor !== "amber") throw new Error("your color was not kept");
  if (settings.matrixRain !== "off" || sources.matrixRain !== "set by this site") throw new Error("the site's enforced value did not hold");

  await page.click("#settings-btn");
  await page.click("#settings-reset");
  await page.waitForFunction(() => window.__tcc.settings().terminalFontSize === 18);
  await context.close();
});

await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} end-to-end checks passed\n`);
process.exit(failed ? 1 : 0);
