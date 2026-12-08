/**
 * siteSettings.js — how the page looks, set by the person using it.
 *
 * Every setting has a built-in value, kept here: the page looks as it always
 * has until somebody changes one. Whoever deploys the site may put a
 * tcc-settings.json next to index.html (in public/ before a build, or in the
 * built dist/), with the values everyone starts from and the ones nobody can
 * change:
 *
 *   { "defaults": { "terminalFontSize": 16 }, "enforced": { "matrixRain": "off" } }
 *
 * The strongest place wins:  built-in < site defaults < yours < site enforced.
 * Yours are kept in this browser (localStorage). A value that is not valid is
 * passed over and named in `problems`; it never stops the page.
 *
 * Nothing here touches the page: main.js applies the values. That keeps every
 * rule above testable without a browser.
 */

export const STORAGE_KEY = "tcc-settings";
export const DEPLOYMENT_FILE = "tcc-settings.json";

export const BUILT_IN = "built-in";
export const SITE_DEFAULT = "site default";
export const YOURS = "yours";
export const ENFORCED = "set by this site";

/** Text colors for the terminal. Cyan text with a green cursor is the original look. */
export const TERMINAL_COLORS = Object.freeze({
  cyan: { foreground: "#00ffff", cursor: "#00ff41" },
  green: { foreground: "#00ff41", cursor: "#00ffff" },
  amber: { foreground: "#ffb000", cursor: "#ffd866" },
  white: { foreground: "#e8e8e8", cursor: "#00ff41" },
});

export const SITE_SETTINGS = Object.freeze([
  { key: "terminalFontSize", kind: "int", default: 14, min: 10, max: 28, label: "Terminal text size (px)" },
  { key: "terminalColor", kind: "choice", default: "cyan", choices: Object.keys(TERMINAL_COLORS), label: "Terminal text color" },
  { key: "scrollback", kind: "int", default: 5000, min: 500, max: 100_000, label: "Lines the terminal keeps" },
  { key: "cursorBlink", kind: "bool", default: true, label: "Blinking cursor" },
  { key: "editorFontSize", kind: "int", default: 14, min: 10, max: 28, label: "Editor text size (px)" },
  // "auto" moves unless the system asks for reduced motion.
  { key: "matrixRain", kind: "choice", default: "auto", choices: ["auto", "on", "off"], label: "Matrix rain" },
  { key: "effects", kind: "choice", default: "auto", choices: ["auto", "on", "off"], label: "Glitch, shake and sparks" },
]);

const BY_KEY = new Map(SITE_SETTINGS.map((setting) => [setting.key, setting]));

export function describeRange(setting) {
  if (setting.kind === "int") return `a whole number from ${setting.min} to ${setting.max}`;
  if (setting.kind === "bool") return "true or false";
  return `one of ${setting.choices.join(", ")}`;
}

/** { ok: true, value } or { ok: false, why }. Strings from a form are accepted too. */
export function parseSiteValue(setting, raw) {
  const bad = { ok: false, why: `${setting.key} must be ${describeRange(setting)}, not ${JSON.stringify(raw)}` };
  if (setting.kind === "int") {
    const text = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim() : "";
    const value = /^\d{1,7}$/.test(text) ? Number(text) : NaN;
    return Number.isInteger(value) && value >= setting.min && value <= setting.max ? { ok: true, value } : bad;
  }
  if (setting.kind === "bool") {
    if (raw === true || raw === "true") return { ok: true, value: true };
    if (raw === false || raw === "false") return { ok: true, value: false };
    return bad;
  }
  const value = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return setting.choices.includes(value) ? { ok: true, value } : bad;
}

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

/**
 * Every setting's value and where it came from.
 *
 * `deployment` is the parsed tcc-settings.json (or null), `saved` what this
 * browser keeps (or null). Returns { values, sources, locked, problems }:
 * `locked` lists the settings the site enforces.
 */
export function resolveSiteSettings({ deployment = null, saved = null } = {}) {
  const values = {};
  const sources = {};
  const problems = [];
  for (const setting of SITE_SETTINGS) {
    values[setting.key] = setting.default;
    sources[setting.key] = BUILT_IN;
  }

  function apply(layer, source, where) {
    if (layer === undefined || layer === null) return {};
    if (!isObject(layer)) {
      problems.push(`${where} is not a JSON object`);
      return {};
    }
    const taken = {};
    for (const [key, raw] of Object.entries(layer)) {
      const setting = BY_KEY.get(key);
      if (!setting) {
        problems.push(`${where}: there is no setting called ${key}`);
        continue;
      }
      const parsed = parseSiteValue(setting, raw);
      if (!parsed.ok) {
        problems.push(`${where}: ${parsed.why}`);
        continue;
      }
      taken[key] = parsed.value;
      if (source) {
        values[key] = parsed.value;
        sources[key] = source;
      }
    }
    return taken;
  }

  let enforced = {};
  if (deployment !== null && deployment !== undefined) {
    if (!isObject(deployment)) {
      problems.push(`${DEPLOYMENT_FILE} is not a JSON object`);
    } else {
      for (const key of Object.keys(deployment)) {
        if (key !== "defaults" && key !== "enforced") problems.push(`${DEPLOYMENT_FILE}: "${key}" is neither "defaults" nor "enforced"`);
      }
      apply(deployment.defaults, SITE_DEFAULT, `${DEPLOYMENT_FILE} defaults`);
      // Read now, applied last: nothing below may change an enforced value.
      enforced = apply(deployment.enforced, null, `${DEPLOYMENT_FILE} enforced`);
    }
  }
  apply(saved, YOURS, "your saved settings");
  for (const [key, value] of Object.entries(enforced)) {
    values[key] = value;
    sources[key] = ENFORCED;
  }
  return { values, sources, locked: Object.keys(enforced), problems };
}

/** What this browser keeps, or {} with a problem when it cannot be read. */
export function readSaved(storage) {
  let text;
  try {
    text = storage?.getItem(STORAGE_KEY) ?? null;
  } catch (error) {
    return { saved: {}, problem: `this browser does not let the page keep settings (${error.message})` };
  }
  if (text === null) return { saved: {} };
  try {
    const saved = JSON.parse(text);
    if (isObject(saved)) return { saved };
  } catch {
    // Falls through: the saved text is not JSON.
  }
  return { saved: {}, problem: "your saved settings could not be read, so the others are used" };
}

/** Keep `saved` in this browser. False when the browser refuses. */
export function writeSaved(storage, saved) {
  try {
    if (Object.keys(saved).length) storage.setItem(STORAGE_KEY, JSON.stringify(saved));
    else storage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

/**
 * `saved` with one setting changed. `raw` of null forgets yours, so the site's
 * default or the built-in one applies again. Throws for a setting the site
 * enforces and for a value that is not valid.
 */
export function changeSetting(saved, key, raw, resolved) {
  const setting = BY_KEY.get(key);
  if (!setting) throw new Error(`there is no setting called ${key}`);
  if (resolved?.locked.includes(key)) throw new Error(`${key} is set by this site and cannot be changed here`);
  const next = { ...saved };
  if (raw === null) {
    delete next[key];
    return next;
  }
  const parsed = parseSiteValue(setting, raw);
  if (!parsed.ok) throw new Error(parsed.why);
  next[key] = parsed.value;
  return next;
}

/** Whether something that moves should: "on", or "auto" when the system has not asked for less motion. */
export function motionOn(choice, reducedMotion) {
  return choice === "on" || (choice === "auto" && !reducedMotion);
}

/**
 * The deployment's tcc-settings.json, or null when there is none. A site
 * without the file answers 404, or its index page: neither is an error.
 */
export async function loadDeployment(fetchImpl, url) {
  let response;
  try {
    response = await fetchImpl(url, { cache: "no-store" });
  } catch {
    return { deployment: null };
  }
  if (!response.ok || !String(response.headers.get("content-type") ?? "").includes("json")) return { deployment: null };
  try {
    return { deployment: await response.json() };
  } catch (error) {
    return { deployment: null, problem: `${DEPLOYMENT_FILE} could not be read: ${error.message}` };
  }
}
