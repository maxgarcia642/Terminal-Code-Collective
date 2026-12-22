import { EditorView, basicSetup } from "codemirror";
import { EditorState } from "@codemirror/state";
import { python } from "@codemirror/lang-python";
import { java } from "@codemirror/lang-java";
import { cpp } from "@codemirror/lang-cpp";
import { javascript } from "@codemirror/lang-javascript";
import { oneDark } from "@codemirror/theme-one-dark";
import { pythonCode, javaCode, cppCode, collectiveManifest } from "./codeData.js";
import { initMatrix } from "./matrix.js";
import { detectLanguage, getLanguageDisplayName } from "./languageDetector.js";
import { createTerminal, CYAN, DIM, RED, YELLOW } from "./terminal.js";
import { createTurtleWindow } from "./turtle-canvas.js";
import { LiveSession } from "./live/session.js";
import { connectRunner } from "./live/runner.js";
import { runBatch, batchConfigured, fetchRuntimes } from "./batch.js";
import { analyze, formatReport } from "./analysis/analyze.js";
import { runMode } from "./runMode.js";
import { idleInputAction, latestOnly, queuedLineLabel, settledWithin } from "./inputBox.js";
import {
  BUILT_IN,
  DEPLOYMENT_FILE,
  ENFORCED,
  HELD,
  SITE_DEFAULT,
  SITE_SETTINGS,
  STORAGE_KEY,
  TERMINAL_COLORS,
  describeRange,
  keepChange,
  loadDeployment,
  motionOn,
  readSaved,
  resolveSiteSettings,
  writeSaved,
} from "./siteSettings.js";
import languages from "./data/languages.json";

// The C++ collective is compiled ahead of time; see scripts/build-cpp-wasm.sh.
const CPP_WASM_URL = "/wasm/cpp_collective.wasm";

// How each program runs:
//   live-python  Pyodide in this page            live-wasm  precompiled WebAssembly
//   live-script  JavaScript / Brainfuck worker   runner     a real toolchain on this computer
const TABS = {
  python: { label: "Python collective", filename: "garcia_python_collective.py", language: "python", run: "live-python" },
  java: { label: "Java collective", filename: "Main.java", language: "java", run: "runner" },
  cpp: { label: "C++ collective", filename: "garcia_cpp_collective.cpp", language: "cpp", run: "live-wasm" },
  custom: { label: "your code", filename: null, language: null, run: "detect" },
};

// The runner answers within milliseconds: it is on this computer. A click on
// EXECUTE waits no longer than this for an answer that does not come.
const RUNNER_WAIT_MS = 5000;

let editors = {};
let terminal;
let session;
let turtle;
let runner = null; // the local runner, when this page was served by it
let runnerReady = null; // settles once it is known whether there is one
let runnerKnown = false;
let takeBack = null; // set while an EXECUTE waits for that: calling it takes the click back
let batchQueue = [];
let batchRunning = false;

// The person's settings (siteSettings.js): what this browser keeps, what the
// deployment's tcc-settings.json says, and the values those make.
let rain; // the Matrix rain's { start, stop, running }
let reducedMotion = null; // the system's "reduce motion" preference, when the browser reports one
let effectsOn = true;
let savedSettings = {};
// False once the browser did not keep one of this tab's changes: from then on
// this tab's copy, which has that change, is the one to build on.
let savedKept = true;
let deployment = null;
let settingsProblems = [];
let siteSettings = resolveSiteSettings();
// The parts of the page made inert while SETTINGS is open, so focus stays in it.
let settingsBackground = [];

// ---------------------------------------------------------------- effects
// Unchanged from the original site, except that the settings can turn them off.

function triggerGlitch() {
  if (!effectsOn) return;
  const container = document.querySelector(".main-container");
  if (container) {
    container.classList.add("glitch-effect");
    setTimeout(() => container.classList.remove("glitch-effect"), 200);
  }
}

function triggerShake(element) {
  if (element && effectsOn) {
    element.classList.add("shake-effect");
    setTimeout(() => element.classList.remove("shake-effect"), 300);
  }
}

function createSpark(x, y) {
  const spark = document.createElement("div");
  spark.className = "spark";
  spark.style.left = x + "px";
  spark.style.top = y + "px";
  document.body.appendChild(spark);

  const angle = Math.random() * Math.PI * 2;
  const distance = 50 + Math.random() * 100;
  const endX = x + Math.cos(angle) * distance;
  const endY = y + Math.sin(angle) * distance;

  spark.animate(
    [
      { transform: "translate(0, 0) scale(1)", opacity: 1 },
      { transform: `translate(${endX - x}px, ${endY - y}px) scale(0)`, opacity: 0 },
    ],
    { duration: 600 + Math.random() * 400, easing: "cubic-bezier(0, 0.5, 0.5, 1)" },
  ).onfinish = () => spark.remove();
}

function createSparkBurst(element) {
  if (!element || !effectsOn) return;
  const rect = element.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  for (let i = 0; i < 12; i++) setTimeout(() => createSpark(centerX, centerY), i * 30);
}

// --------------------------------------------------------------- helpers

const $ = (id) => document.getElementById(id);
const activeTab = () => document.querySelector(".tab.active").dataset.tab;

function setStatus(text) {
  $("output-status").textContent = text;
}

function showHexagonMonitor() {
  $("hexagon-monitor").classList.add("active");
  // xterm measures its container; it was invisible until now.
  requestAnimationFrame(() => terminal.refit());
}

function hideHexagonMonitor() {
  $("hexagon-monitor").classList.remove("active");
}

function setExecuteLabel(running) {
  const btn = $("execute-btn");
  btn.querySelector(".btn-icon").innerHTML = running ? "&#9632;" : "&#9654;";
  btn.querySelector(".btn-text").textContent = running ? "STOP" : "EXECUTE";
  btn.classList.toggle("running", running);
}

function banner(text) {
  terminal.write(CYAN(`\r\n${"=".repeat(50)}\r\n${text}\r\n${"=".repeat(50)}\r\n\r\n`));
}

function updateInputPlaceholder() {
  const input = $("terminal-input");
  if (session.running) {
    input.placeholder = "Type here or in the terminal, then press Enter";
  } else if (batchQueue.length) {
    input.placeholder = `${batchQueue.length} line(s) queued for the hosted engine — add more or press EXECUTE`;
  } else {
    input.placeholder = "Press EXECUTE, then type when the program asks";
  }
}

/** Where a language runs right now: in the page, on the runner, on a hosted engine, or nowhere. */
const runModeFor = (language) => runMode(language, { runner, batchConfigured });

function currentSource() {
  const tab = activeTab();
  const code = editors[tab].state.doc.toString();
  if (tab !== "custom") {
    const entry = TABS[tab];
    return { tab, code, ...entry, run: entry.run === "runner" ? runModeFor(entry.language) : entry.run };
  }
  const filename = $("current-filename")?.textContent || "";
  const detected = detectLanguage(code, filename === "No file selected" ? "" : filename);
  return {
    tab,
    code,
    label: getLanguageDisplayName(detected.key),
    filename: filename === "No file selected" ? `main.${detected.key}` : filename,
    language: detected.key,
    detected,
    run: runModeFor(detected.key),
  };
}

// --------------------------------------------------------------- running

async function executeCode() {
  const btn = $("execute-btn");
  triggerShake(btn);

  if (session.running) {
    session.interrupt();
    return;
  }
  if (takeBack) return takeBack();
  if (batchRunning) return;
  if (!runnerKnown && !currentSource().run.startsWith("live-") && !(await runnerAnswered())) return;

  const src = currentSource();
  showHexagonMonitor();
  terminal.focus();

  if (src.run === "live-python" || src.run === "live-wasm" || src.run === "live-script") {
    if (!session.available) {
      terminal.write(
        YELLOW(
          "\r\nLive mode needs cross-origin isolation, and this page was served without it,\r\n" +
            "so input cannot block. Serve with the headers in vercel.json (or use npm run dev).\r\n",
        ),
      );
      if (runner?.find(src.language)) return runOnThisComputer(src);
      return;
    }
    setExecuteLabel(true);
    updateInputPlaceholder();
    banner(`LIVE · ${src.label} — type when the program asks; Ctrl+C stops it`);
    createSparkBurst($("output-display"));
    if (src.run === "live-python") await session.runPython(src.code, src.filename);
    else if (src.run === "live-wasm") await session.runWasi(CPP_WASM_URL, "C++ 17");
    else await session.runScript(src.language, src.code, src.filename, src.label);
    setExecuteLabel(false);
    updateInputPlaceholder();
    return;
  }

  if (src.run === "runner") return runOnThisComputer(src);
  if (src.run === "batch") return runOnBackend(src);

  banner(`${src.label} needs the local runner`);
  terminal.write(
    YELLOW(
      `${src.label} cannot run inside a browser page, so it runs on your own computer with the\r\n` +
        "compiler or interpreter you already have. Get the code, then in its folder:\r\n\r\n" +
        "    npm ci\r\n    npm run local\r\n\r\n" +
        "and open the address it prints. You then type into this terminal as usual.\r\n" +
        "(Python, JavaScript and the C++ collective need nothing: they run right here.)\r\n",
    ),
  );
  setStatus("Needs the local runner");
}

/**
 * Waits until it is known whether there is a runner. A click in the moment
 * before the runner has answered used to be told that Java needs the runner
 * that was about to connect, or had its program sent to the hosted engine.
 * False when the click was taken back meanwhile: the button says STOP as long
 * as this lasts, and going to another tab does it too, whose program would have
 * been started in place of the one that was asked for.
 */
async function runnerAnswered() {
  setStatus("Looking for the local runner…");
  setExecuteLabel(true);
  const takenBack = await Promise.race([
    new Promise((resolve) => (takeBack = () => resolve(true))),
    settledWithin(runnerReady, RUNNER_WAIT_MS).then(() => false),
  ]);
  takeBack = null;
  setExecuteLabel(false);
  if (takenBack) setStatus("Stopped");
  return !takenBack;
}

/** Stops the program that runs, or takes back the EXECUTE that still waits for the runner. */
function stopRunning() {
  if (session.running) session.interrupt();
  else takeBack?.();
}

/** A real process on this computer, through the local runner. Input is typed live. */
async function runOnThisComputer(src) {
  const tool = runner.find(src.language);
  setExecuteLabel(true);
  updateInputPlaceholder();
  banner(`LIVE · ${src.label} on this computer (${tool.version}) — type when the program asks; Ctrl+C stops it`);
  createSparkBurst($("output-display"));
  await session.runRemote(runner, tool.id, src.code, src.label);
  setExecuteLabel(false);
  updateInputPlaceholder();
}

async function runOnBackend(src) {
  const language = src.language === "cpp" ? "c++" : src.language;
  banner(`HOSTED ENGINE · ${src.label} — this path takes its input up front`);

  const stdin = batchQueue.length ? batchQueue.join("\n") + "\n" : "";
  terminal.write(DIM(`stdin: ${batchQueue.length} line(s)${batchQueue.length ? " — " + batchQueue.map(queuedLineLabel).join(" | ") : ""}\r\n\r\n`));
  batchQueue = [];
  batchRunning = true;
  $("execute-btn").disabled = true;
  setStatus("Running on the backend…");
  try {
    const r = await runBatch({ language, code: src.code, stdin });
    createSparkBurst($("output-display"));
    if (r.compileError) terminal.write(RED(`COMPILE ERROR\r\n${r.compileError}\r\n`));
    if (r.stdout) terminal.write(r.stdout);
    if (r.stderr) terminal.write(RED(r.stderr));
    if (r.truncated) terminal.write(YELLOW("\r\n[output truncated at the 256 KB cap]\r\n"));
    terminal.write(DIM(`\r\n[${r.provider} · exit ${r.exitCode ?? "?"} · ${r.timeMs} ms]\r\n`));
    setStatus(r.ok ? "Complete" : "Finished with errors");
  } catch (err) {
    terminal.write(RED(`${err.message}\r\n`));
    setStatus("Error");
  } finally {
    batchRunning = false;
    $("execute-btn").disabled = false;
    updateInputPlaceholder();
  }
}

function handleInputBox() {
  const input = $("terminal-input");
  const value = input.value;
  input.value = "";
  triggerGlitch();
  triggerShake(document.querySelector(".terminal-input-container"));

  if (session.running) {
    terminal.submitLine(value);
    return;
  }
  // Only a hosted engine needs its input before the program starts. Everything
  // else is typed while the program runs, so there is nothing to queue.
  const action = idleInputAction(value, currentSource().run);
  if (action === "ignore") return;
  showHexagonMonitor();
  if (action === "explain") {
    terminal.write(DIM("(nothing is running — press EXECUTE, then type when the program asks)\r\n"));
    return;
  }
  batchQueue.push(value);
  terminal.write(DIM(`[queued for the hosted engine] ${queuedLineLabel(value)}\r\n`));
  updateInputPlaceholder();
}

async function runAnalysis() {
  const btn = $("analyze-btn");
  triggerShake(btn);
  const src = currentSource();
  const language = src.language === "c++" ? "cpp" : src.language;
  showHexagonMonitor();
  btn.disabled = true;
  const previous = $("output-status").textContent;
  setStatus("Analyzing… (first run loads the analyzers)");
  try {
    const report = await analyze({ code: src.code, language, filename: src.filename });
    terminal.write(formatReport(report));
    setStatus("Analysis complete");
  } catch (err) {
    terminal.write(RED(`\r\nAnalysis failed: ${err.message}\r\n`));
    setStatus(previous);
  } finally {
    btn.disabled = false;
  }
}

// ---------------------------------------------------------------- editors

function createEditor(parent, code, language, readOnly = true) {
  const langExtension = { python: python(), java: java(), cpp: cpp(), javascript: javascript() }[language] || python();

  const customTheme = EditorView.theme(
    {
      "&": { height: "450px" },
      ".cm-scroller": { overflow: "auto" },
      ".cm-content": { caretColor: "#0f0", fontFamily: "'Courier New', monospace" },
      ".cm-cursor": { borderLeftColor: "#0f0" },
      "&.cm-focused .cm-selectionBackground, .cm-selectionBackground": { backgroundColor: "rgba(0, 255, 0, 0.3)" },
      ".cm-activeLine": { backgroundColor: "rgba(0, 255, 0, 0.1)" },
      ".cm-activeLineGutter": { backgroundColor: "rgba(0, 255, 0, 0.15)" },
    },
    { dark: false },
  );

  const state = EditorState.create({
    doc: code,
    extensions: [
      basicSetup,
      langExtension,
      oneDark,
      EditorView.editable.of(!readOnly),
      customTheme,
      EditorView.updateListener.of((u) => {
        if (u.docChanged && !readOnly) handleCodeChange();
      }),
    ],
  });
  return new EditorView({ state, parent });
}

function switchTab(tabName) {
  stopRunning();
  document.querySelectorAll(".tab").forEach((tab) => tab.classList.remove("active"));
  document.querySelectorAll(".code-panel").forEach((panel) => panel.classList.remove("active"));
  const selectedTab = document.querySelector(`[data-tab="${tabName}"]`);
  const selectedPanel = $(`${tabName}-panel`);
  if (selectedTab && selectedPanel) {
    selectedTab.classList.add("active");
    selectedPanel.classList.add("active");
  }
  batchQueue = [];
  updateInputPlaceholder();
  hideHexagonMonitor();
}

function showDetected(detected, withMethod) {
  const langDisplay = $("detected-language");
  if (!langDisplay) return;
  const displayName = getLanguageDisplayName(detected.key);
  const cls = detected.confidence >= 90 ? "high" : detected.confidence >= 70 ? "medium" : "low";
  const mode = { "live-python": "live, in this page", "live-script": "live, in this page", runner: "live, on this computer", batch: "hosted engine", unavailable: "needs the local runner" }[
    runModeFor(detected.key)
  ];
  const how = withMethod ? ` via ${detected.method}` : "";
  langDisplay.innerHTML = `<span class="lang-badge ${cls}">${displayName}</span> <span class="confidence">(${detected.confidence}%${how} · ${mode})</span>`;
}

const nextUpload = latestOnly();

function handleFileUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  // Without this the browser does not report the same file chosen again, so a
  // program edited on disk could not be loaded a second time.
  event.target.value = "";
  // Two files chosen quickly can finish reading out of order; the later choice
  // is the one to keep. The name changes together with the text, because the
  // name decides which language the text is run as.
  const isLatest = nextUpload();
  const reader = new FileReader();
  reader.onload = (e) => {
    if (!isLatest()) return;
    const content = e.target.result;
    $("current-filename").textContent = file.name;
    editors.custom.dispatch({ changes: { from: 0, to: editors.custom.state.doc.length, insert: content } });
    showDetected(detectLanguage(content, file.name), true);
  };
  reader.onerror = () => {
    if (isLatest()) setStatus(`Could not read ${file.name}`);
  };
  reader.readAsText(file);
}

function handleCodeChange() {
  const code = editors.custom.state.doc.toString();
  const filename = $("current-filename")?.textContent || "";
  showDetected(detectLanguage(code, filename === "No file selected" ? "" : filename), false);
}

function addCodeInteractivity() {
  document.querySelectorAll(".cm-editor").forEach((editor) => {
    editor.addEventListener("click", () => {
      editor.style.boxShadow = "0 0 40px rgba(0, 255, 0, 0.6), inset 0 0 20px rgba(0, 255, 0, 0.1)";
      setTimeout(() => (editor.style.boxShadow = ""), 300);
    });
  });
}

// ------------------------------------------------------- language popup

/** An element holding `parts`: strings become text, never markup. */
function element(tag, ...parts) {
  const node = document.createElement(tag);
  node.append(...parts.map((part) => (part instanceof Node ? part : String(part ?? ""))));
  return node;
}

/** A list item: a name in bold, then text. What the runner or an engine reports is only ever text. */
const listItem = (name, rest) => (name === null ? element("li", rest) : element("li", element("strong", name), rest));

function describeRunner() {
  const status = $("runner-status");
  const list = $("runner-language-list");
  if (!runner) {
    status.replaceChildren(
      "This page was not opened through the local runner, so these languages are off. Get the code and run ",
      element("code", "npm ci"),
      ", then ",
      element("code", "npm run local"),
      ": it opens this same terminal with them switched on.",
    );
    list.replaceChildren(...languages.runner.map((l) => listItem(l.label, ` — reads ${l.input}`)));
    return;
  }
  const found = runner.languages.filter((l) => l.available);
  const missing = runner.languages.filter((l) => !l.available && !l.off).map((l) => l.label);
  const off = runner.languages.filter((l) => l.off).map((l) => l.label);
  status.textContent = `The local runner is connected. Found on this computer: ${found.length} of ${runner.languages.length}.`;
  list.replaceChildren(
    ...found.map((l) => listItem(l.label, ` — ${l.version}; reads ${l.input}`)),
    ...(missing.length ? [listItem(null, `Not installed here: ${missing.join(", ")}`)] : []),
    ...(off.length ? [listItem(null, `Turned off in the runner's settings: ${off.join(", ")}`)] : []),
  );
}

// --------------------------------------------------------------- settings

/** localStorage, or null where the browser does not offer it to this page. */
function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Put the current settings into effect: terminal, editors, rain and effects. */
function applySiteSettings() {
  const values = siteSettings.values;
  terminal.configure({
    fontSize: values.terminalFontSize,
    colors: TERMINAL_COLORS[values.terminalColor],
    scrollback: values.scrollback,
    cursorBlink: values.cursorBlink,
  });
  // Without a choice the stylesheet's sizes apply, which shrink on small screens.
  const root = document.documentElement;
  const editorSet = siteSettings.sources.editorFontSize !== BUILT_IN;
  root.classList.toggle("tcc-editor-size-set", editorSet);
  if (editorSet) root.style.setProperty("--tcc-editor-font-size", `${values.editorFontSize}px`);
  else root.style.removeProperty("--tcc-editor-font-size");
  const reduced = Boolean(reducedMotion?.matches);
  if (motionOn(values.matrixRain, reduced)) rain.start();
  else rain.stop();
  effectsOn = motionOn(values.effects, reduced);
}

const CHOICE_NAMES = {
  auto: "auto (still when the system asks for less motion)",
  on: "on",
  off: "off",
};

const SOURCE_NAMES = {
  [BUILT_IN]: "built-in",
  [SITE_DEFAULT]: "this site's default",
  yours: "yours",
  [ENFORCED]: "set by this site",
  [HELD]: "held by this site (the value it sets is not valid)",
};

function settingsChanged() {
  siteSettings = resolveSiteSettings({ deployment, saved: savedSettings });
  applySiteSettings();
  renderSettingsForm();
}

function showSettingsProblems(extra = []) {
  const box = $("settings-problems");
  const all = [...settingsProblems, ...siteSettings.problems, ...extra];
  box.hidden = all.length === 0;
  box.textContent = all.length ? `Not used: ${all.join("; ")}.` : "";
}

function changeFromForm(setting, input) {
  const raw = setting.kind === "bool" ? input.checked : input.value;
  let result;
  try {
    // Made to what the browser keeps now, so a change made in another tab stays.
    result = keepChange(browserStorage(), savedSettings, setting.key, raw, siteSettings, { fromStorage: savedKept });
  } catch (error) {
    renderSettingsForm();
    showSettingsProblems([error.message]);
    return;
  }
  savedSettings = result.saved;
  savedKept = result.kept;
  settingsChanged();
  if (!result.kept) showSettingsProblems(["this browser did not keep the change, so it lasts until the page is closed"]);
}

/** Forget every choice of yours. Says so when the browser does not forget them. */
function resetSettings() {
  savedSettings = {};
  savedKept = writeSaved(browserStorage(), savedSettings);
  settingsChanged();
  if (!savedKept) showSettingsProblems(["this browser did not forget your settings, so they come back when the page is opened again"]);
}

/** Another tab changed the settings this browser keeps: take its values, as a reload would. */
function settingsChangedElsewhere(event) {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  const latest = readSaved(browserStorage());
  if (latest.problem) return;
  savedSettings = latest.saved;
  savedKept = true;
  settingsChanged();
}

function openSettings() {
  const popup = $("settings-popup");
  if (popup.classList.contains("active")) return;
  renderSettingsForm();
  // Everything else is inert while the window is open: Tab and the screen
  // reader stay inside it, as aria-modal says they do.
  settingsBackground = [...document.body.children].filter((node) => node !== popup && !node.inert);
  for (const node of settingsBackground) node.inert = true;
  popup.classList.add("active");
  $("settings-form").querySelector("input:not(:disabled), select:not(:disabled)")?.focus();
}

/** Tab from the window's last field goes to its first, and Shift+Tab from the first to the last. */
function keepFocusInSettings(event) {
  const stops = [...$("settings-popup").querySelectorAll("button, input, select, textarea, a[href]")].filter((node) => !node.disabled && node.getClientRects().length > 0);
  if (stops.length === 0) return;
  const first = stops[0];
  const last = stops[stops.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function closeSettings() {
  const popup = $("settings-popup");
  if (!popup.classList.contains("active")) return;
  popup.classList.remove("active");
  for (const node of settingsBackground) node.inert = false;
  settingsBackground = [];
  // Back where the person was: the button that opened the window.
  $("settings-btn").focus();
}

/** The form in the SETTINGS window, drawn from SITE_SETTINGS. */
function renderSettingsForm() {
  const form = $("settings-form");
  if (!form) return;
  // Drawn again after every change: the field that had focus keeps it.
  const focused = form.contains(document.activeElement) ? document.activeElement.id : null;
  form.replaceChildren(
    ...SITE_SETTINGS.map((setting) => {
      const row = document.createElement("label");
      row.className = "settings-row";
      const name = document.createElement("span");
      name.className = "settings-label";
      name.textContent = setting.label;
      let input;
      if (setting.kind === "choice") {
        input = document.createElement("select");
        for (const choice of setting.choices) {
          const option = document.createElement("option");
          option.value = choice;
          option.textContent = CHOICE_NAMES[choice] ?? choice;
          input.append(option);
        }
        input.value = siteSettings.values[setting.key];
      } else if (setting.kind === "bool") {
        input = document.createElement("input");
        input.type = "checkbox";
        input.checked = siteSettings.values[setting.key];
      } else {
        input = document.createElement("input");
        input.type = "number";
        input.min = String(setting.min);
        input.max = String(setting.max);
        input.step = "1";
        input.value = String(siteSettings.values[setting.key]);
        input.title = `Takes ${describeRange(setting)}.`;
      }
      input.id = `setting-${setting.key}`;
      input.name = setting.key;
      input.disabled = siteSettings.locked.includes(setting.key);
      input.addEventListener("change", () => changeFromForm(setting, input));
      const source = document.createElement("span");
      source.className = "settings-source";
      source.id = `setting-${setting.key}-source`;
      source.textContent = SOURCE_NAMES[siteSettings.sources[setting.key]] ?? siteSettings.sources[setting.key];
      row.append(name, input, source);
      return row;
    }),
  );
  if (focused) {
    const again = document.getElementById(focused);
    if (again && !again.disabled) again.focus();
  }
  showSettingsProblems();
}

/** Read what this browser keeps now, and the deployment's file when it answers. */
function startSettings() {
  reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)") ?? null;
  const kept = readSaved(browserStorage());
  savedSettings = kept.saved;
  if (kept.problem) settingsProblems.push(kept.problem);
  siteSettings = resolveSiteSettings({ saved: savedSettings });
  applySiteSettings();
  reducedMotion?.addEventListener?.("change", applySiteSettings);
  window.addEventListener("storage", settingsChangedElsewhere);
  return loadDeployment(window.fetch.bind(window), new URL(DEPLOYMENT_FILE, document.baseURI).href).then((loaded) => {
    deployment = loaded.deployment;
    if (loaded.problem) settingsProblems.push(loaded.problem);
    settingsChanged();
    for (const problem of [...settingsProblems, ...siteSettings.problems]) console.warn(`[settings] ${problem} (not used)`);
    return siteSettings.values;
  });
}

function updateSupportedLine() {
  const here = languages.live.map((l) => l.short).join(" · ");
  const local = runner ? runner.languages.filter((l) => l.available).map((l) => l.label.split(" ")[0]) : [];
  $("supported-langs").textContent = local.length ? `In this page: ${here}  |  On this computer: ${[...new Set(local)].join(" · ")}` : `In this page: ${here}`;
}

async function fillLanguagePopup() {
  $("live-language-list").replaceChildren(...languages.live.map((l) => listItem(l.label, ` — ${l.how}; reads ${l.input}`)));
  describeRunner();
  const section = $("batch-section");
  const status = $("batch-status");
  const list = $("batch-language-list");
  // A hosted engine is an optional extra for whoever deploys this site. With
  // none configured the page does not mention it at all.
  section.hidden = !batchConfigured;
  if (!batchConfigured) return;
  try {
    const runtimes = await fetchRuntimes();
    const names = [...new Set(runtimes.languages.map((r) => r.language))].sort();
    status.textContent = `${names.length} languages reported by the engines right now (${runtimes.providers.join(", ")}):`;
    list.replaceChildren(listItem(null, names.join(", ")));
  } catch (err) {
    status.textContent = `The hosted engine did not answer (${err.message}).`;
    list.replaceChildren();
  }
}

// --------------------------------------------------------------- startup

function initializeApp() {
  // Started, or not, by the settings below.
  rain = initMatrix({ start: false });

  terminal = createTerminal($("output-display"));
  const settingsReady = startSettings();
  turtle = createTurtleWindow({
    root: $("turtle-window"),
    canvas: $("turtle-canvas"),
    title: $("turtle-title"),
    closeButton: $("turtle-close"),
    description: $("turtle-text"),
    onClose: () => session.closeTurtleWindow(),
    // The program usually asks for something next.
    returnFocus: () => terminal.focus(),
  });
  session = new LiveSession({ terminal, turtle, onStatus: setStatus });

  const cppSha = collectiveManifest.find((m) => m.export === "cppCode")?.sha256 ?? "";
  terminal.write(CYAN("CODING TERMINAL COLLECTIVE\r\n"));
  terminal.write(DIM(`Python, JavaScript and the C++ collective run live in your browser. Press EXECUTE to start.\r\n`));
  terminal.write(DIM(`Embedded sources: python ${collectiveManifest[0]?.sha256 ?? "?"} · java ${collectiveManifest[1]?.sha256 ?? "?"} · cpp ${cppSha}\r\n`));
  if (!session.available) {
    terminal.write(YELLOW("Live input is unavailable: this page is not cross-origin isolated.\r\n"));
  }

  editors.python = createEditor($("python-editor"), pythonCode, "python", true);
  editors.java = createEditor($("java-editor"), javaCode, "java", true);
  editors.cpp = createEditor($("cpp-editor"), cppCode, "cpp", true);
  editors.custom = createEditor(
    $("custom-editor"),
    '# Write or upload your code here, in the language you wrote it in.\n# It runs as written and waits for you to type, like a real terminal.\n\nname = input("What is your name? ")\nprint(f"Hello, {name}!")\n',
    "python",
    false,
  );

  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      triggerShake(tab);
      switchTab(tab.dataset.tab);
    });
  });

  $("execute-btn").addEventListener("click", executeCode);
  $("analyze-btn").addEventListener("click", runAnalysis);

  $("upload-btn").addEventListener("click", () => {
    triggerShake($("upload-btn"));
    $("file-input").click();
  });
  $("file-input").addEventListener("change", handleFileUpload);
  $("close-hexagon").addEventListener("click", hideHexagonMonitor);

  $("clear-output-btn").addEventListener("click", () => {
    terminal.clear();
    batchQueue = [];
    if (!session.running) setStatus("Standby");
    updateInputPlaceholder();
  });

  $("info-btn").addEventListener("click", () => {
    triggerShake($("info-btn"));
    $("info-popup").classList.add("active");
    fillLanguagePopup();
  });
  $("close-popup").addEventListener("click", () => $("info-popup").classList.remove("active"));
  $("info-popup").addEventListener("click", (e) => {
    if (e.target === $("info-popup")) $("info-popup").classList.remove("active");
  });

  $("settings-btn").addEventListener("click", () => {
    triggerShake($("settings-btn"));
    openSettings();
  });
  $("close-settings").addEventListener("click", closeSettings);
  // Each field applies on change; there is nothing to submit.
  $("settings-form").addEventListener("submit", (e) => e.preventDefault());
  $("settings-popup").addEventListener("click", (e) => {
    if (e.target === $("settings-popup")) closeSettings();
  });
  $("settings-popup").addEventListener("keydown", (e) => {
    if (e.key === "Escape") return closeSettings();
    if (e.key === "Tab") keepFocusInSettings(e);
  });
  $("settings-reset").addEventListener("click", resetSettings);

  $("close-terminal").addEventListener("click", () => {
    triggerShake($("close-terminal"));
    stopRunning();
    $("triangle-terminal").classList.add("off");
    hideHexagonMonitor();
    setTimeout(() => $("terminal-off-overlay").classList.add("active"), 500);
  });

  $("power-on-btn").addEventListener("click", () => {
    triggerShake($("power-on-btn"));
    $("terminal-off-overlay").classList.remove("active");
    setTimeout(() => $("triangle-terminal").classList.remove("off"), 100);
  });

  $("footer-toggle").addEventListener("click", () => {
    triggerShake($("footer-toggle"));
    $("footer").classList.toggle("collapsed");
  });

  $("send-input-btn").addEventListener("click", () => {
    triggerShake($("send-input-btn"));
    handleInputBox();
  });
  $("terminal-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter") handleInputBox();
  });

  updateInputPlaceholder();
  handleCodeChange();
  updateSupportedLine();
  setTimeout(addCodeInteractivity, 500);

  // The local runner answers only when it served this page. Until it does (and
  // on the hosted site, where it never will) the page offers what runs here.
  runnerReady = connectRunner().then((found) => {
    runner = found;
    runnerKnown = true;
    if (runner) {
      const names = runner.languages.filter((l) => l.available).map((l) => l.label.split(" ")[0]);
      terminal.write(DIM(`Local runner connected: ${[...new Set(names)].join(", ")} run on this computer with live input.\r\n`));
    }
    updateSupportedLine();
    handleCodeChange();
    return Boolean(runner);
  });

  // A read-only window into the terminal, for the end-to-end tests and for
  // anyone debugging in the console. It cannot run or change anything.
  window.__tcc = Object.freeze({
    readTerminal: () => terminal.readAll(),
    isolated: session.available,
    status: () => $("output-status").textContent,
    runnerReady,
    settingsReady,
    settings: () => ({ ...siteSettings.values }),
    settingSources: () => ({ ...siteSettings.sources }),
    terminalOptions: () => terminal.settings(),
    rainRunning: () => rain.running(),
  });

  console.log("%c CODING TERMINAL COLLECTIVE", "color: #0ff; font-size: 20px; font-weight: bold;");
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initializeApp);
else initializeApp();
