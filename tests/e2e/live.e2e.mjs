#!/usr/bin/env node
/**
 * live.e2e.mjs — drives the built site in headless Chromium and checks the
 * things unit tests cannot: real blocking input, Ctrl+C, a STOP while Python
 * loads, typewriter pacing, the turtle window (by sight, by name and by
 * keyboard), the C++ binary in a worker, uploads, ANALYZE, SETTINGS (focus,
 * other tabs, a reset the browser refuses, the site's file), and the runner:
 * one that answers late, a click on EXECUTE taken back while it does, and its
 * language list shown as text.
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
  // Someone who cannot see the drawing gets its title and the words in it.
  const title = (await page.textContent("#turtle-title")) ?? "";
  if (title === "" || (await page.getByRole("img", { name: title }).count()) !== 1) throw new Error("the drawing has no name for a screen reader");
  const words = (await page.textContent("#turtle-text")) ?? "";
  if (!/\d{1,2}:\d{2}:\d{2}/.test(words)) throw new Error(`the time drawn in the window is not there as text: ${JSON.stringify(words)}`);
  await page.click("#turtle-close");
  // Closing the window ends mainloop(); the 2018 program then asks for Enter.
  at = await waitFor(page, "Press Enter to return to the main menu...", { from: at, timeout: 6000 });
  // Pressed without clicking anywhere first: the keyboard went back to the
  // terminal. It used to stay on the hidden CLOSE button, and press that.
  await page.keyboard.press("Enter");
  at = await waitFor(page, "Enter your challenge number (0 to exit):", { from: at, timeout: 6000 });
  await typeLine(page, "0");
  await waitFor(page, "[process exited with code 0]", { from: at });
  await page.close();
});

await check("Python: STOP while it is still loading ends the run at once, and EXECUTE then runs it", async () => {
  const context = await browser.newContext();
  // The largest file arrives late, as it does on a slow line.
  await context.route("**/pyodide/*.asm.wasm", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 4000));
    await route.continue();
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => console.log("        [pageerror]", e.message));
  await page.goto(BASE);
  await page.waitForFunction(() => window.__tcc !== undefined);
  await page.click('[data-tab="custom"]');
  await setCustomCode(page, 'print("ran to the end")\n', "late.py");
  await page.click("#execute-btn");
  await page.waitForTimeout(700);
  await page.click("#output-display");
  await page.keyboard.press("Control+C");
  let at = await waitFor(page, "[process exited with code 130]", { timeout: 1500 });
  if ((await text(page)).includes("ran to the end")) throw new Error("the stopped program ran");
  await page.waitForTimeout(5000);
  if ((await text(page)).includes("ran to the end")) throw new Error("the stopped program started once Python had loaded");
  await page.click("#execute-btn");
  at = await waitFor(page, "ran to the end", { timeout: 30000 });
  await waitFor(page, "[process exited with code 0]", { from: at });
  await context.close();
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
  await waitFor(page, "npm ci", { timeout: 5000 });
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

await check("JavaScript: lines and Ctrl+D typed before the program asks reach it in order", async () => {
  const page = await fresh(browser);
  await page.click('[data-tab="custom"]');
  await setCustomCode(
    page,
    [
      "const until = Date.now() + 2500; while (Date.now() < until);",
      "const lines = [];",
      'for (let line = prompt(""); line !== null; line = prompt("")) lines.push(line);',
      'console.log("got " + JSON.stringify(lines));',
      "",
    ].join("\n"),
  );
  await page.click("#execute-btn");
  await page.waitForTimeout(400);
  await page.click("#output-display");
  await page.keyboard.type("one");
  await page.keyboard.press("Enter");
  await page.keyboard.type("two");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Control+d");
  const at = await waitFor(page, 'got ["one","two"]', { timeout: 10000 });
  await waitFor(page, "[process exited with code 0]", { from: at });
  await page.close();
});

await check("Upload: a file can be chosen again after it changed, and a .sql file is SQL", async () => {
  const page = await fresh(browser);
  await page.click('[data-tab="custom"]');
  await setCustomCode(page, 'print("first version")\n', "notes.py");
  // A browser reports a file only when the choice changes, so the box is emptied.
  if ((await page.inputValue("#file-input")) !== "") throw new Error("the file box still holds the last choice: the same file chosen again would not be read");
  await setCustomCode(page, 'print("second version")\n', "notes.py");
  await setCustomCode(page, "SELECT 1 AS one;\n", "report.sql");
  const shown = (await page.textContent("#detected-language")) ?? "";
  if (!shown.includes("SQL")) throw new Error(`a .sql file was taken for: ${shown}`);
  await page.click("#execute-btn");
  await waitFor(page, "needs the local runner", { timeout: 5000 });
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

/** A page in `context`, with its settings read. */
async function settled(context) {
  const page = await context.newPage();
  page.on("pageerror", (e) => console.log("        [pageerror]", e.message));
  await page.goto(BASE);
  await page.waitForFunction(() => window.__tcc !== undefined);
  await page.evaluate(() => window.__tcc.settingsReady);
  return page;
}

await check("SETTINGS: Tab stays inside the open window, and closing it gives focus back to the SETTINGS button", async () => {
  const context = await browser.newContext();
  const page = await settled(context);
  await page.focus("#settings-btn");
  await page.keyboard.press("Enter");
  await page.waitForSelector("#settings-popup.active");
  const where = () => page.evaluate(() => (document.activeElement?.closest("#settings-popup") ? "inside" : document.activeElement?.id || document.activeElement?.tagName));
  if ((await where()) !== "inside") throw new Error("opening SETTINGS did not move focus into it");
  if (!(await page.evaluate(() => document.getElementById("main-container").inert))) throw new Error("the page behind SETTINGS can still be reached");
  // The small "where it came from" text reads at 4.5:1 or better on the window's
  // background, at the lightest point of its gradient, once the window has faded in.
  await page.waitForFunction(() => document.getElementById("settings-popup").getAnimations().every((a) => a.playState !== "running"));
  const contrast = await page.evaluate(() => {
    const rgba = (color) => {
      const [r, g, b, a = 1] = (color.match(/[\d.]+/g) ?? []).map(Number);
      return [r, g, b, a];
    };
    const over = ([r, g, b, a], back) => [r * a + back[0] * (1 - a), g * a + back[1] * (1 - a), b * a + back[2] * (1 - a)];
    const luminance = (rgb) => {
      const [x, y, z] = rgb.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * x + 0.7152 * y + 0.0722 * z;
    };
    const ratio = (p, q) => {
      const [light, dark] = [luminance(p), luminance(q)].sort((m, n) => n - m);
      return (light + 0.05) / (dark + 0.05);
    };
    const label = document.querySelector(".settings-source");
    // What lies behind the text, nearest first: every colour of an element's
    // gradient, then its own colour, down to the first that hides what is behind.
    const layers = [];
    for (let node = label; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      const stops = (style.backgroundImage.match(/rgba?\([^)]*\)/g) ?? []).map(rgba);
      const colour = rgba(style.backgroundColor);
      if (stops.length) layers.push(stops);
      if (colour[3] > 0) layers.push([colour]);
      if (colour[3] >= 1 || (stops.length && stops.every((stop) => stop[3] >= 1))) break;
    }
    // Every background the text can be on: each layer laid over the ones beneath, down to the white canvas.
    let backs = [[255, 255, 255]];
    for (const layer of layers.reverse()) backs = backs.flatMap((back) => layer.map((colour) => over(colour, back)));
    let opacity = 1;
    for (let node = label; node && node !== document.body; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity);
    const [r, g, b, a] = rgba(getComputedStyle(label).color);
    return Math.min(...backs.map((back) => ratio(over([r, g, b, a * opacity], back), back)));
  });
  if (!(contrast >= 4.5)) throw new Error(`the settings' small text is ${contrast.toFixed(2)}:1 on its background, under 4.5:1`);
  // Nine stops in the window: fourteen Tabs go round it once and on.
  for (let i = 1; i <= 14; i++) {
    await page.keyboard.press("Tab");
    const at = await where();
    if (at !== "inside") throw new Error(`Tab ${i} left the window, for ${at}`);
  }
  for (let i = 1; i <= 10; i++) {
    await page.keyboard.press("Shift+Tab");
    const at = await where();
    if (at !== "inside") throw new Error(`Shift+Tab ${i} left the window, for ${at}`);
  }
  // A change redraws the form; the field keeps focus.
  await page.focus("#setting-terminalColor");
  await page.selectOption("#setting-terminalColor", "green");
  await page.waitForFunction(() => window.__tcc.settings().terminalColor === "green");
  if ((await page.evaluate(() => document.activeElement?.id)) !== "setting-terminalColor") throw new Error("a change took focus away from the field");
  await page.keyboard.press("Escape");
  await page.waitForSelector("#settings-popup:not(.active)", { state: "attached" });
  const back = await page.evaluate(() => document.activeElement?.id);
  if (back !== "settings-btn") throw new Error(`closing SETTINGS left focus on ${back || "nothing"}, not the SETTINGS button`);
  if (await page.evaluate(() => document.getElementById("main-container").inert)) throw new Error("the page stayed inert after SETTINGS closed");
  await context.close();
});

await check("SETTINGS: a change made in another tab is not undone, and a reset this browser does not carry out is reported", async () => {
  const context = await browser.newContext();
  const a = await settled(context);
  // Tab B is not told of tab A's change, as when both change something at the same moment.
  const b = await context.newPage();
  await b.addInitScript(() => window.addEventListener("storage", (e) => e.stopImmediatePropagation(), true));
  await b.goto(BASE);
  await b.waitForFunction(() => window.__tcc !== undefined);
  await b.evaluate(() => window.__tcc.settingsReady);
  await a.click("#settings-btn");
  await a.fill("#setting-terminalFontSize", "20");
  await a.press("#setting-terminalFontSize", "Tab");
  await a.waitForFunction(() => window.__tcc.settings().terminalFontSize === 20);
  await b.click("#settings-btn");
  await b.selectOption("#setting-terminalColor", "amber");
  await b.waitForFunction(() => window.__tcc.settings().terminalColor === "amber");
  const kept = await b.evaluate(() => JSON.parse(localStorage.getItem("tcc-settings")));
  if (kept.terminalFontSize !== 20 || kept.terminalColor !== "amber") throw new Error(`tab B undid tab A's change: ${JSON.stringify(kept)}`);
  // Tab A hears of B's change and shows it at once.
  await a.waitForFunction(() => window.__tcc.settings().terminalColor === "amber" && window.__tcc.terminalOptions().foreground === "#ffb000");

  // From here this browser refuses to forget anything.
  await a.evaluate(() => {
    Storage.prototype.removeItem = () => {
      throw new DOMException("refused", "SecurityError");
    };
  });
  await a.click("#settings-reset");
  await a.waitForFunction(() => window.__tcc.settings().terminalFontSize === 14);
  const said = (await a.textContent("#settings-problems")) ?? "";
  if (!said.includes("this browser did not forget your settings, so they come back when the page is opened again")) throw new Error(`the failed reset was not reported: ${JSON.stringify(said)}`);
  await a.reload();
  await a.waitForFunction(() => window.__tcc !== undefined);
  await a.evaluate(() => window.__tcc.settingsReady);
  if ((await a.evaluate(() => window.__tcc.settings().terminalFontSize)) !== 20) throw new Error("the choices did not come back, so the warning was wrong");
  await context.close();
});

await check("SETTINGS: a value the site enforces that is not valid still locks the setting, and a site file that fails is named", async () => {
  const context = await browser.newContext();
  // Application/JSON: a media type in capitals is still JSON.
  await context.route("**/tcc-settings.json", (route) =>
    route.fulfill({ status: 200, contentType: "Application/JSON", body: JSON.stringify({ defaults: { matrixRain: "off" }, enforced: { matrixRain: "sometimes" } }) }),
  );
  const page = await settled(context);
  const sources = await page.evaluate(() => window.__tcc.settingSources());
  if ((await page.evaluate(() => window.__tcc.settings().matrixRain)) !== "off" || sources.matrixRain !== "held by this site") {
    throw new Error(`the held setting did not keep the site's default: ${JSON.stringify(sources)}`);
  }
  if (await page.evaluate(() => window.__tcc.rainRunning())) throw new Error("the rain runs although the site's default turns it off");
  await page.click("#settings-btn");
  if (!(await page.isDisabled("#setting-matrixRain"))) throw new Error("a setting the site enforces could be changed because its value was not valid");
  if ((await page.textContent("#setting-matrixRain-source")) !== "held by this site (the value it sets is not valid)") throw new Error("the held setting does not say why");
  if (!((await page.textContent("#settings-problems")) ?? "").includes("matrixRain keeps this site's default and cannot be changed here")) throw new Error("the window does not explain the held setting");

  await context.unroute("**/tcc-settings.json");
  await context.route("**/tcc-settings.json", (route) => route.fulfill({ status: 500, contentType: "text/plain", body: "down" }));
  await page.reload();
  await page.waitForFunction(() => window.__tcc !== undefined);
  await page.evaluate(() => window.__tcc.settingsReady);
  await page.click("#settings-btn");
  const said = (await page.textContent("#settings-problems")) ?? "";
  if (!said.includes("tcc-settings.json could not be fetched (the site answered 500), so this site's settings are not used")) throw new Error(`a failing site file was passed over in silence: ${JSON.stringify(said)}`);
  await context.close();
});

await check("Python: a turtle window that the program closes itself gives the keyboard back to the terminal", async () => {
  const page = await fresh(browser);
  await page.click('[data-tab="custom"]');
  await setCustomCode(
    page,
    'import turtle\nscreen = turtle.Screen()\nturtle.Turtle().forward(50)\nscreen.ontimer(screen.bye, 2500)\nscreen.mainloop()\nname = input("who? ")\nprint("hello " + name)\n',
    "bye.py",
  );
  await page.click("#execute-btn");
  await page.waitForSelector("#turtle-window.active", { timeout: 60000 });
  await page.focus("#turtle-close"); // as somebody who moves with Tab
  const at = await waitFor(page, "who?", { timeout: 10000 });
  await page.keyboard.type("Ada"); // without clicking anywhere first
  await page.keyboard.press("Enter");
  await waitFor(page, "hello Ada", { from: at, timeout: 5000 });
  await page.close();
});

/** A context in which the page is served as the runner serves it: with a token in it. */
async function servedByRunner() {
  const context = await browser.newContext();
  await context.route(
    (url) => url.pathname === "/" || url.pathname === "/index.html",
    async (route) => {
      const response = await route.fetch();
      const html = (await response.text()).replace("<head>", `<head>\n  <meta name="tcc-runner-token" content="${"t".repeat(32)}">`);
      await route.fulfill({ response, body: html });
    },
  );
  return context;
}

await check("Runner: EXECUTE pressed before the runner has answered waits for it", async () => {
  const context = await servedByRunner();
  const json = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  const java = { id: "java", label: "Java", extensions: ["java"], input: "Scanner", available: true, version: "21", compiled: true };
  await context.route("**/exec/languages", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    await route.fulfill(json({ platform: "test", languages: [java] }));
  });
  await context.route("**/exec/run", (route) => route.fulfill(json({ id: "a".repeat(24), language: "java", label: "Java" })));
  await context.route("**/exec/run/*/events*", (route) =>
    route.fulfill(json({ events: [{ seq: 0, type: "out", text: "ran on the runner\n" }, { seq: 1, type: "exit", code: 0 }], next: 2, done: true })),
  );
  const page = await context.newPage();
  page.on("pageerror", (e) => console.log("        [pageerror]", e.message));
  await page.goto(BASE);
  await page.waitForFunction(() => window.__tcc !== undefined);
  await page.click('[data-tab="java"]');
  await page.click("#execute-btn");
  await page.waitForFunction(() => window.__tcc.status().startsWith("Looking for the local runner"), null, { timeout: 1500 });
  const at = await waitFor(page, "ran on the runner", { timeout: 8000 });
  await waitFor(page, "[process exited with code 0]", { from: at });
  if ((await text(page)).includes("needs the local runner")) throw new Error("the page said that Java needs the runner that was about to answer");
  await context.close();
});

await check("Runner: a click on EXECUTE that still waits for the runner can be taken back", async () => {
  const context = await servedByRunner();
  let answer;
  const answered = new Promise((resolve) => (answer = resolve));
  await context.route("**/exec/languages", async (route) => {
    await answered;
    const java = { id: "java", label: "Java", extensions: ["java"], input: "Scanner", available: true, version: "21", compiled: true };
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ platform: "test", languages: [java] }) });
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => console.log("        [pageerror]", e.message));
  await page.goto(BASE);
  await page.waitForFunction(() => window.__tcc !== undefined);
  const button = () => page.textContent("#execute-btn .btn-text");
  const waits = async () => {
    await page.click('[data-tab="java"]');
    await page.click("#execute-btn");
    await page.waitForFunction(() => window.__tcc.status().startsWith("Looking for the local runner"), null, { timeout: 1500 });
  };
  await waits();
  if ((await button()) !== "STOP") throw new Error("nothing says that the click can be taken back");
  await page.click("#execute-btn");
  await page.waitForFunction(() => window.__tcc.status() === "Stopped", null, { timeout: 1500 });
  if ((await button()) !== "EXECUTE") throw new Error("the button still says STOP");
  // Going to another tab takes it back too: that tab's program was not asked for.
  await waits();
  await page.click('[data-tab="python"]');
  await page.waitForFunction(() => window.__tcc.status() === "Stopped", null, { timeout: 1500 });
  answer();
  await waitFor(page, "Local runner connected", { timeout: 5000 });
  await page.waitForTimeout(500);
  if ((await text(page)).includes("LIVE ·")) throw new Error("a program was started after its click was taken back");
  await context.close();
});

await check("Runner languages: what the runner reports is shown as text, never run as markup", async () => {
  // A runner that answers with markup in its names.
  const context = await servedByRunner();
  const languages = [
    { id: "java", label: 'Java<img src=x onerror="window.__xss=1">', extensions: ["java"], input: "Scanner<b>in</b>", available: true, version: "<script>window.__xss=2</script>21", compiled: true },
    { id: "rust", label: "Rust<i>x</i>", extensions: ["rs"], input: "read_line", available: false, version: null, compiled: null },
    { id: "sql", label: "SQL<u>y</u>", extensions: ["sql"], input: "\\prompt", available: false, off: true, version: null, compiled: null },
  ];
  await context.route("**/exec/languages", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ platform: "test", languages }) }));
  const page = await context.newPage();
  page.on("pageerror", (e) => console.log("        [pageerror]", e.message));
  await page.goto(BASE);
  await page.waitForFunction(() => window.__tcc !== undefined);
  if (!(await page.evaluate(() => window.__tcc.runnerReady))) throw new Error("the stand-in runner was not connected");
  // Language Info is on the "Upload Your Code" tab.
  await page.click('[data-tab="custom"]');
  await page.click("#info-btn");
  await page.waitForSelector("#runner-language-list li");
  const list = await page.evaluate(() => {
    const node = document.getElementById("runner-language-list");
    return { text: node.textContent, markup: node.querySelectorAll("img, script, b, i, u").length };
  });
  if (list.markup !== 0) throw new Error(`the runner's names became ${list.markup} elements`);
  for (const shown of ['Java<img src=x onerror="window.__xss=1">', "<script>window.__xss=2</script>21", "Scanner<b>in</b>", "Not installed here: Rust<i>x</i>", "Turned off in the runner's settings: SQL<u>y</u>"]) {
    if (!list.text.includes(shown)) throw new Error(`not shown as text: ${shown}`);
  }
  if (await page.evaluate(() => window.__xss)) throw new Error("markup from the runner ran in the page");
  await context.close();
});

await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} end-to-end checks passed\n`);
process.exit(failed ? 1 : 0);
