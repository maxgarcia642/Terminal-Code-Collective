// The page's own small decisions: where a language runs, what the input box
// does with a line, which upload is kept, how long EXECUTE waits for the local
// runner, and what the turtle window says to someone who cannot see it.

import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { ROOT } from "./_env.js";
import { IN_BROWSER, runMode, whyUnavailable } from "../../src/runMode.js";
import { idleInputAction, latestOnly, queuedLineLabel, settledWithin } from "../../src/inputBox.js";
import { createTurtleWindow } from "../../src/turtle-canvas.js";
import siteLanguages from "../../src/data/languages.json";

const runnerWith = (...ids) => ({ find: (language) => (ids.includes(language) ? { id: language } : null) });

describe("the page's pictures", () => {
  const html = readFileSync(`${ROOT}index.html`, "utf8");
  const named = new Set([...html.matchAll(/(?:src|href)="(\/[^"]+\.(?:png|jpg))"/g)].map((m) => m[1]));

  it("are in public/ and are what their names say", () => {
    expect([...named].sort()).toEqual(["/keystone-logo.png", "/terminal-matrix-icon.png", "/terminal-matrix-logo.jpg"]);
    for (const path of named) {
      const start = readFileSync(`${ROOT}public${path}`).subarray(0, 3).toString("hex");
      expect(start, path).toBe(path.endsWith(".png") ? "89504e" : "ffd8ff");
    }
  });

  it("have their words beside them", () => {
    const pictures = html.match(/<img\b[^>]*>/g);
    expect(pictures).toHaveLength(3);
    for (const picture of pictures) expect(picture).toMatch(/\balt="[^"]+"/);
  });

  it("load the large one only when the screen that shows it opens", () => {
    expect(/<img class="power-logo"[^>]*>/.exec(html)[0]).toContain('loading="lazy"');
  });
});

describe("where a language runs", () => {
  it("is this page for what the page runs itself, whatever else there is", () => {
    for (const language of Object.keys(IN_BROWSER)) {
      expect(runMode(language, { runner: runnerWith(language), batchConfigured: true }), language).toBe(IN_BROWSER[language]);
    }
  });

  it("is the local runner before a hosted engine, and nowhere without either", () => {
    expect(runMode("java", { runner: runnerWith("java"), batchConfigured: true })).toBe("runner");
    expect(runMode("java", { runner: runnerWith("rust"), batchConfigured: true })).toBe("batch");
    expect(runMode("java", { runner: runnerWith("rust") })).toBe("unavailable");
    expect(runMode("java")).toBe("unavailable");
  });

  it("never sends SQL to a hosted engine, which does not have it: the page says it needs the runner", () => {
    expect(siteLanguages.batch.map((entry) => entry.language)).not.toContain("sql");
    expect(runMode("sql", { batchConfigured: true })).toBe("unavailable");
    expect(runMode("sql", { runner: runnerWith("sql"), batchConfigured: true })).toBe("runner");
  });

  it("still sends the hosted engine every other language it shares with the runner, C++ by either name", () => {
    for (const { language } of siteLanguages.runner) {
      if (language === "sql" || Object.hasOwn(IN_BROWSER, language)) continue;
      expect(runMode(language, { batchConfigured: true }), language).toBe("batch");
    }
  });
});

describe("a language that cannot run from here", () => {
  /** A connected runner that reports these languages. */
  const connected = (...entries) => ({ languages: entries, find: (language) => entries.find((l) => l.id === language && l.available) ?? null });
  const told = (...args) => {
    const why = whyUnavailable(...args);
    return `${why.title}\n${why.lines.join("\n")}`;
  };

  it("needs the local runner, and is told how to start it, while there is none", () => {
    for (const { language } of siteLanguages.runner) {
      if (Object.hasOwn(IN_BROWSER, language)) continue;
      expect(runMode(language), language).toBe("unavailable");
      expect(whyUnavailable(language, "Your code"), language).toMatchObject({ badge: "needs the local runner", status: "Needs the local runner", title: "Your code needs the local runner" });
      expect(told(language, "Your code"), language).toContain("npm run local");
    }
  });

  it("is told what to install when the runner is there and did not find it, not to start the runner", () => {
    const runner = connected({ id: "java", label: "Java", available: false, needs: "a JDK, both javac and java" });
    expect(runMode("java", { runner })).toBe("unavailable");
    expect(whyUnavailable("java", "Java collective", runner)).toMatchObject({ badge: "not found on this computer", title: "Java was not found on this computer" });
    expect(told("java", "Java collective", runner)).toContain("a JDK, both javac and java");
    expect(told("java", "Java collective", runner)).not.toMatch(/npm|needs the local runner/);
    // A runner that does not list the language at all.
    expect(whyUnavailable("sql", "SQL", runner)).toMatchObject({ badge: "not found on this computer", title: "SQL was not found on this computer" });
  });

  it("is told of the setting when the runner's settings leave it out", () => {
    const runner = connected({ id: "rust", label: "Rust", available: false, off: true, needs: "Rust's compiler, rustc" });
    expect(whyUnavailable("rust", "Rust", runner).badge).toBe("turned off in the runner's settings");
    expect(told("rust", "Rust", runner)).toMatch(/"languages" setting leaves Rust out[^]*--print-config/);
  });

  it("is not promised a compiler that no runner has", () => {
    for (const runner of [null, connected({ id: "java", label: "Java", available: true })]) {
      expect(runMode("go", { runner })).toBe("unavailable");
      expect(whyUnavailable("go", "Go", runner)).toMatchObject({ badge: "cannot run here", title: "Go cannot run here" });
      expect(told("go", "Go", runner)).toContain("This page runs Python, JavaScript and Brainfuck; the local runner adds\nJava, C, C++, Rust, TypeScript and SQL.");
      expect(told("go", "Go", runner)).not.toContain("npm");
    }
  });
});

describe("Enter in the input box while nothing runs", () => {
  it("queues every line for a hosted engine, blank ones too", () => {
    expect(idleInputAction("Ada", "batch")).toBe("queue");
    expect(idleInputAction("", "batch")).toBe("queue");
    expect(queuedLineLabel("Ada")).toBe("Ada");
    expect(queuedLineLabel("")).toBe("(a blank line)");
  });

  it("explains a line typed too early for a program that reads while it runs, and passes over a blank one", () => {
    for (const mode of ["live-python", "live-script", "live-wasm", "runner", "unavailable"]) {
      expect(idleInputAction("Ada", mode), mode).toBe("explain");
      expect(idleInputAction("", mode), mode).toBe("ignore");
    }
  });
});

describe("two uploads that finish reading out of order", () => {
  it("keeps the one chosen last", () => {
    const next = latestOnly();
    const slow = next();
    expect(slow()).toBe(true);
    const quick = next();
    expect(quick()).toBe(true);
    expect(slow()).toBe(false);
  });
});

describe("waiting for the local runner", () => {
  afterEach(() => vi.useRealTimers());

  it("gives what the runner answered, and leaves no timer behind", async () => {
    vi.useFakeTimers();
    expect(await settledWithin(Promise.resolve("connected"), 5000)).toBe("connected");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("goes on without it when it fails or takes too long", async () => {
    expect(await settledWithin(Promise.reject(new Error("no runner")), 5000, false)).toBe(false);
    vi.useFakeTimers();
    const waited = settledWithin(new Promise(() => {}), 5000, "gave up");
    await vi.advanceTimersByTimeAsync(4999);
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await waited).toBe("gave up");
  });
});

/** Just enough of a page for the turtle window: elements that remember, and a canvas that draws nothing. */
function openTurtleWindow() {
  const frames = [];
  vi.stubGlobal("window", { devicePixelRatio: 1 });
  vi.stubGlobal("requestAnimationFrame", (draw) => frames.push(draw));
  const page = { activeElement: null };
  const element = () => {
    const made = {
      textContent: "",
      attributes: {},
      classes: new Set(),
      listeners: {},
      style: {},
      blurred: 0,
      ownerDocument: page,
      setAttribute: (name, value) => (made.attributes[name] = value),
      addEventListener: (type, listener) => (made.listeners[type] = listener),
      focus: () => (page.activeElement = made),
      blur: () => {
        made.blurred += 1;
        if (page.activeElement === made) page.activeElement = null;
      },
    };
    made.classList = { add: (name) => made.classes.add(name), remove: (name) => made.classes.delete(name) };
    return made;
  };
  const [root, canvas, title, closeButton, description] = [element(), element(), element(), element(), element()];
  canvas.getContext = () => new Proxy({}, { get: () => () => {}, set: () => true });
  const onClose = vi.fn();
  const returnFocus = vi.fn();
  const turtle = createTurtleWindow({ root, canvas, title, closeButton, description, onClose, returnFocus });
  const draw = () => {
    for (const frame of frames.splice(0)) frame();
  };
  return { turtle, draw, root, title, closeButton, description, onClose, returnFocus };
}

const writes = (turtleId, text) => ({ op: "text", t: turtleId, x: 0, y: 0, text, color: "black", align: "center", family: "Arial", size: 12, style: "normal" });

describe("the turtle window, for someone who cannot see it", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the words in the drawing as text: written, replaced, and gone with the turtle that wrote them", () => {
    const { turtle, draw, title, description } = openTurtleWindow();
    turtle.handle({ op: "open", title: "Digital Clock", width: 400, height: 400 });
    turtle.handle(writes(1, "10:41:07 PM"));
    turtle.handle({ op: "line", t: 1, x1: 0, y1: 0, x2: 5, y2: 5, color: "red", width: 1 });
    turtle.handle(writes(2, " Monday "));
    turtle.handle(writes(2, "   "));
    draw();
    expect(title.textContent).toBe("Digital Clock");
    expect(description.textContent).toBe("10:41:07 PM, Monday");

    turtle.handle({ op: "clear", t: 1 });
    turtle.handle(writes(1, "10:41:08 PM"));
    draw();
    expect(description.textContent).toBe("Monday, 10:41:08 PM");

    turtle.reset();
    expect(description.textContent).toBe("");
  });

  it("takes the keyboard off its CLOSE button when it closes, by that button or by the program", () => {
    const { turtle, closeButton, root, onClose } = openTurtleWindow();
    turtle.handle({ op: "open", title: "Clock", width: 400, height: 400 });
    expect(root.attributes["aria-hidden"]).toBe("false");
    closeButton.listeners.click();
    expect(closeButton.blurred).toBe(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    turtle.handle({ op: "open", title: "Clock", width: 400, height: 400 });
    turtle.handle({ op: "close" });
    expect(closeButton.blurred).toBe(2);
    expect(root.attributes["aria-hidden"]).toBe("true");
  });

  it("gives the keyboard back when CLOSE had it, however the window is closed, and leaves it alone when it is elsewhere", () => {
    const { turtle, closeButton, returnFocus } = openTurtleWindow();
    const openWindow = () => turtle.handle({ op: "open", title: "Clock", width: 400, height: 400 });
    openWindow();
    closeButton.listeners.click(); // by mouse, in a browser that does not focus a button that is clicked
    expect(returnFocus).toHaveBeenCalledTimes(1);

    // Somebody has gone to CLOSE with Tab, and then the window closes without them.
    for (const [times, close] of [[2, () => turtle.handle({ op: "close" })], [3, () => turtle.hide()], [4, () => turtle.reset()]]) {
      openWindow();
      closeButton.focus();
      close();
      expect(returnFocus).toHaveBeenCalledTimes(times);
    }
    openWindow();
    turtle.handle({ op: "close" }); // while they type in the input box
    expect(returnFocus).toHaveBeenCalledTimes(4);
  });

  it("is named and described in the page, and Tab cannot reach it once it is closed", () => {
    const html = readFileSync(`${ROOT}index.html`, "utf8");
    const canvas = /<canvas id="turtle-canvas"[^>]*>/.exec(html)[0];
    expect(canvas).toContain('role="img"');
    for (const [attribute, id] of [["aria-labelledby", "turtle-title"], ["aria-describedby", "turtle-text"]]) {
      expect(canvas).toContain(`${attribute}="${id}"`);
      expect(html).toContain(`id="${id}"`);
    }
    const css = readFileSync(`${ROOT}src/style.css`, "utf8");
    const rule = (selector) => css.slice(css.indexOf(`\n${selector} {`)).split("}")[0];
    expect(rule(".turtle-window")).toMatch(/\bvisibility: hidden;/);
    expect(rule(".turtle-window.active")).toMatch(/\bvisibility: visible;/);
  });
});
