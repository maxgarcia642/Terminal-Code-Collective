// The page's own settings: built-in values that keep today's look, the site's
// defaults, the person's choices, and the values a site enforces.

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  BUILT_IN,
  ENFORCED,
  HELD,
  SITE_DEFAULT,
  SITE_SETTINGS,
  STORAGE_KEY,
  TERMINAL_COLORS,
  YOURS,
  changeSetting,
  keepChange,
  loadDeployment,
  motionOn,
  parseSiteValue,
  readSaved,
  resolveSiteSettings,
  writeSaved,
} from "../../src/siteSettings.js";
import { ROOT } from "./_env.js";

/** A Storage that keeps strings, as the browser's does. */
function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    data,
  };
}

const response = (status, type, body) => ({
  status,
  ok: status >= 200 && status < 300,
  headers: { get: (name) => (name.toLowerCase() === "content-type" ? type : null) },
  json: async () => JSON.parse(body),
});

describe("the page's settings", () => {
  it("are built in as the page has always looked", () => {
    const { values, sources, locked, problems } = resolveSiteSettings();
    expect(values).toEqual({ terminalFontSize: 14, terminalColor: "cyan", scrollback: 5000, cursorBlink: true, editorFontSize: 14, matrixRain: "auto", effects: "auto" });
    expect(Object.values(sources).every((source) => source === BUILT_IN)).toBe(true);
    expect(locked).toEqual([]);
    expect(problems).toEqual([]);
    // The terminal's own defaults, which these replace.
    const terminal = readFileSync(`${ROOT}src/terminal.js`, "utf8");
    expect(terminal).toContain("fontSize: 14,");
    expect(terminal).toContain("scrollback: 5000,");
    expect(terminal).toContain('foreground: "#00ffff"');
    expect(TERMINAL_COLORS.cyan.foreground).toBe("#00ffff");
    expect(readFileSync(`${ROOT}src/style.css`, "utf8")).toMatch(/\.cm-editor \{\s*height: 550px;\s*font-size: 14px;/);
  });

  it("every built-in value is one the setting itself accepts", () => {
    for (const setting of SITE_SETTINGS) expect(parseSiteValue(setting, setting.default).ok, setting.key).toBe(true);
  });

  it("start from the site's defaults, which your choices beat", () => {
    const deployment = { defaults: { terminalFontSize: 18, matrixRain: "off" } };
    let r = resolveSiteSettings({ deployment });
    expect([r.values.terminalFontSize, r.sources.terminalFontSize]).toEqual([18, SITE_DEFAULT]);
    r = resolveSiteSettings({ deployment, saved: { terminalFontSize: 20 } });
    expect([r.values.terminalFontSize, r.sources.terminalFontSize]).toEqual([20, YOURS]);
    expect([r.values.matrixRain, r.sources.matrixRain]).toEqual(["off", SITE_DEFAULT]);
  });

  it("keep a value the site enforces, whatever you chose, and lock it", () => {
    const deployment = { defaults: { effects: "on" }, enforced: { effects: "off", terminalColor: "amber" } };
    const r = resolveSiteSettings({ deployment, saved: { effects: "on", terminalColor: "white", scrollback: 9000 } });
    expect([r.values.effects, r.sources.effects]).toEqual(["off", ENFORCED]);
    expect([r.values.terminalColor, r.sources.terminalColor]).toEqual(["amber", ENFORCED]);
    expect([r.values.scrollback, r.sources.scrollback]).toEqual([9000, YOURS]);
    expect(r.locked.sort()).toEqual(["effects", "terminalColor"]);
    expect(() => changeSetting({}, "effects", "on", r)).toThrow(/set by this site/);
  });

  it("pass over a value that is not valid, name it, and use the one below", () => {
    const deployment = { defaults: { terminalFontSize: 99, cursorBlink: "maybe" }, enforced: { bogus: 1 }, extra: {} };
    const r = resolveSiteSettings({ deployment, saved: { scrollback: -1, matrixRain: "sometimes" } });
    expect(r.values.terminalFontSize).toBe(14);
    expect(r.values.cursorBlink).toBe(true);
    expect(r.values.scrollback).toBe(5000);
    expect(r.values.matrixRain).toBe("auto");
    const said = r.problems.join("\n");
    for (const part of ["terminalFontSize must be a whole number from 10 to 28", "cursorBlink must be true or false", "there is no setting called bogus", '"extra" is neither', "scrollback must be", "matrixRain must be one of auto, on, off"]) {
      expect(said).toContain(part);
    }
    expect(resolveSiteSettings({ deployment: [1, 2] }).problems).toEqual(["tcc-settings.json is not a JSON object"]);
  });

  it("keep a setting the site enforces out of your hands even when the value it enforces is not valid", () => {
    // The site meant to settle matrixRain and effects; a typo must not hand them back to you.
    const deployment = { defaults: { matrixRain: "off" }, enforced: { matrixRain: "of", effects: 3, terminalColor: "amber" } };
    const r = resolveSiteSettings({ deployment, saved: { matrixRain: "on", effects: "on", terminalFontSize: 20 } });
    expect([r.values.matrixRain, r.sources.matrixRain]).toEqual(["off", HELD]);
    expect([r.values.effects, r.sources.effects]).toEqual(["auto", HELD]);
    expect([r.values.terminalColor, r.sources.terminalColor]).toEqual(["amber", ENFORCED]);
    expect([r.values.terminalFontSize, r.sources.terminalFontSize]).toEqual([20, YOURS]);
    expect(r.locked.sort()).toEqual(["effects", "matrixRain", "terminalColor"]);
    expect(() => changeSetting({}, "matrixRain", "on", r)).toThrow(/set by this site/);
    const said = r.problems.join("\n");
    expect(said).toContain("matrixRain must be one of auto, on, off, not \"of\" (so matrixRain keeps this site's default and cannot be changed here)");
    expect(said).toContain("effects must be one of auto, on, off, not 3 (so effects keeps the built-in value and cannot be changed here)");
  });

  it("make a change to what the browser keeps now, so a change made in another tab is not undone", () => {
    const storage = memoryStorage();
    // Two tabs read the same (empty) settings, then each changes a different one.
    const tabA = { saved: readSaved(storage).saved };
    const tabB = { saved: readSaved(storage).saved };
    Object.assign(tabA, keepChange(storage, tabA.saved, "terminalFontSize", "18", resolveSiteSettings({ saved: tabA.saved })));
    Object.assign(tabB, keepChange(storage, tabB.saved, "terminalColor", "amber", resolveSiteSettings({ saved: tabB.saved })));
    expect(tabA.kept && tabB.kept).toBe(true);
    expect(JSON.parse(storage.getItem(STORAGE_KEY))).toEqual({ terminalFontSize: 18, terminalColor: "amber" });
    expect(tabB.saved).toEqual({ terminalFontSize: 18, terminalColor: "amber" });
  });

  it("build on this tab's own copy when the browser did not keep its last change, or cannot be read", () => {
    // Setting refused: the change lives only in this tab, and the next must not lose it.
    const full = { getItem: () => null, setItem: () => { throw new Error("full"); }, removeItem: () => {} };
    let tab = keepChange(full, {}, "terminalFontSize", "18", resolveSiteSettings());
    expect(tab).toEqual({ saved: { terminalFontSize: 18 }, kept: false });
    tab = keepChange(full, tab.saved, "terminalColor", "white", resolveSiteSettings({ saved: tab.saved }), { fromStorage: tab.kept });
    expect(tab.saved).toEqual({ terminalFontSize: 18, terminalColor: "white" });
    const unreadable = { getItem: () => { throw new Error("denied"); }, setItem: () => {}, removeItem: () => {} };
    expect(keepChange(unreadable, { scrollback: 600 }, "cursorBlink", false, resolveSiteSettings()).saved).toEqual({ scrollback: 600, cursorBlink: false });
    expect(keepChange(null, { scrollback: 600 }, "cursorBlink", false, resolveSiteSettings())).toEqual({ saved: { scrollback: 600, cursorBlink: false }, kept: false });
  });

  it("are kept in this browser, and a change or a reset is kept too", () => {
    const storage = memoryStorage();
    expect(readSaved(storage)).toEqual({ saved: {} });
    let saved = changeSetting({}, "terminalFontSize", "16", resolveSiteSettings());
    saved = changeSetting(saved, "cursorBlink", false, resolveSiteSettings({ saved }));
    expect(writeSaved(storage, saved)).toBe(true);
    expect(JSON.parse(storage.getItem(STORAGE_KEY))).toEqual({ terminalFontSize: 16, cursorBlink: false });
    expect(readSaved(storage).saved).toEqual({ terminalFontSize: 16, cursorBlink: false });
    saved = changeSetting(saved, "terminalFontSize", null, resolveSiteSettings({ saved }));
    expect(saved).toEqual({ cursorBlink: false });
    expect(writeSaved(storage, {})).toBe(true);
    expect(storage.data.has(STORAGE_KEY)).toBe(false);
    expect(() => changeSetting({}, "terminalFontSize", "40", resolveSiteSettings())).toThrow(/from 10 to 28/);
  });

  it("never stop the page when the browser will not keep them or kept something else", () => {
    expect(readSaved(memoryStorage({ [STORAGE_KEY]: "{oops" }))).toEqual({ saved: {}, problem: "your saved settings could not be read, so the others are used" });
    const refusing = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("full"); }, removeItem: () => {} };
    expect(readSaved(refusing).problem).toContain("denied");
    expect(writeSaved(refusing, { scrollback: 600 })).toBe(false);
    expect(readSaved(null)).toEqual({ saved: {} });
    expect(writeSaved(null, { scrollback: 600 })).toBe(false);
  });

  it("move only when asked to, and 'auto' stays still when the system asks for less motion", () => {
    expect(motionOn("on", true)).toBe(true);
    expect(motionOn("off", false)).toBe(false);
    expect(motionOn("auto", false)).toBe(true);
    expect(motionOn("auto", true)).toBe(false);
  });

  it("read the site's file when there is one, and treat its absence, or an index page in its place, as none", async () => {
    const file = JSON.stringify({ enforced: { matrixRain: "off" } });
    const parsed = { deployment: { enforced: { matrixRain: "off" } } };
    expect(await loadDeployment(async () => response(200, "application/json; charset=utf-8", file), "x")).toEqual(parsed);
    // Media types are case-insensitive, and a server may name none.
    expect(await loadDeployment(async () => response(200, "Application/JSON", file), "x")).toEqual(parsed);
    expect(await loadDeployment(async () => response(200, null, file), "x")).toEqual(parsed);
    expect(await loadDeployment(async () => response(404, "text/plain", "Not found."), "x")).toEqual({ deployment: null });
    expect(await loadDeployment(async () => response(200, "text/html", "<!DOCTYPE html>"), "x")).toEqual({ deployment: null });
    expect(await loadDeployment(async () => response(200, "Text/HTML; charset=UTF-8", "<!DOCTYPE html>"), "x")).toEqual({ deployment: null });
  });

  it("say when the site's file is there but cannot be fetched or read, instead of passing over it unseen", async () => {
    const offline = await loadDeployment(async () => { throw new TypeError("offline"); }, "x");
    expect(offline).toEqual({ deployment: null, problem: "tcc-settings.json could not be fetched (offline), so this site's settings are not used" });
    for (const status of [403, 500, 503]) {
      const answered = await loadDeployment(async () => response(status, "text/plain", "no"), "x");
      expect(answered.problem).toBe(`tcc-settings.json could not be fetched (the site answered ${status}), so this site's settings are not used`);
    }
    const broken = await loadDeployment(async () => response(200, "application/json", "{nope"), "x");
    expect(broken.deployment).toBeNull();
    expect(broken.problem).toMatch(/^tcc-settings\.json could not be read \(.+\), so this site's settings are not used$/);
    const plain = await loadDeployment(async () => response(200, "text/plain", "not json"), "x");
    expect(plain.problem).toContain("could not be read");
  });
});
