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
 * passed over and named in `problems`; it never stops the page. One thing
 * holds even then: a setting the site enforces stays out of your hands. When
 * the value it enforces is not valid, the setting keeps the site's default (or
 * the built-in value) and still cannot be changed here.
 *
 * A site without the file answers 404, or with its index page: that is no
 * file. Any other failure to fetch or read it is named in `problems`, and the
 * page goes on without the site's settings, since they only change its look.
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
// The site enforces this setting with a value that is not valid: it keeps the
// value below yours, and you cannot change it.
export const HELD = "held by this site";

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
 * `locked` lists the settings the site enforces, including any it holds
 * because the value it enforces is not valid.
 */
export function resolveSiteSettings({ deployment = null, saved = null } = {}) {
  const values = {};
  const sources = {};
  const problems = [];
  for (const setting of SITE_SETTINGS) {
    values[setting.key] = setting.default;
    sources[setting.key] = BUILT_IN;
  }

  /** Apply one place's values. Returns { taken, refused }: the valid values, and the settings whose value was not. */
  function apply(layer, source, where, { hold = false } = {}) {
    if (layer === undefined || layer === null) return { taken: {}, refused: [] };
    if (!isObject(layer)) {
      problems.push(`${where} is not a JSON object`);
      return { taken: {}, refused: [] };
    }
    const taken = {};
    const refused = [];
    for (const [key, raw] of Object.entries(layer)) {
      const setting = BY_KEY.get(key);
      if (!setting) {
        problems.push(`${where}: there is no setting called ${key}`);
        continue;
      }
      const parsed = parseSiteValue(setting, raw);
      if (!parsed.ok) {
        const below = sources[key] === SITE_DEFAULT ? "this site's default" : "the built-in value";
        problems.push(hold ? `${where}: ${parsed.why} (so ${key} keeps ${below} and cannot be changed here)` : `${where}: ${parsed.why}`);
        refused.push(key);
        continue;
      }
      taken[key] = parsed.value;
      if (source) {
        values[key] = parsed.value;
        sources[key] = source;
      }
    }
    return { taken, refused };
  }

  let enforced = {};
  let held = [];
  if (deployment !== null && deployment !== undefined) {
    if (!isObject(deployment)) {
      problems.push(`${DEPLOYMENT_FILE} is not a JSON object`);
    } else {
      for (const key of Object.keys(deployment)) {
        if (key !== "defaults" && key !== "enforced") problems.push(`${DEPLOYMENT_FILE}: "${key}" is neither "defaults" nor "enforced"`);
      }
      apply(deployment.defaults, SITE_DEFAULT, `${DEPLOYMENT_FILE} defaults`);
      // Read now, applied last: nothing below may change an enforced value.
      const read = apply(deployment.enforced, null, `${DEPLOYMENT_FILE} enforced`, { hold: true });
      enforced = read.taken;
      held = read.refused;
    }
  }
  // What a held setting keeps: the value below yours.
  const below = { ...values };
  apply(saved, YOURS, "your saved settings");
  for (const key of held) {
    values[key] = below[key];
    sources[key] = HELD;
  }
  for (const [key, value] of Object.entries(enforced)) {
    values[key] = value;
    sources[key] = ENFORCED;
  }
  return { values, sources, locked: [...Object.keys(enforced), ...held], problems };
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
 * Change one setting and keep it in `storage`. The change is made to what the
 * browser keeps now, not to `saved`: another tab may have changed another
 * setting since this one read them, and writing `saved` back would undo that.
 * `saved` is used instead when the browser cannot be read, or when
 * `fromStorage` is false (it did not keep this tab's last change, so this tab's
 * copy is the one that has it). Returns { saved, kept }; throws as
 * changeSetting does.
 */
export function keepChange(storage, saved, key, raw, resolved, { fromStorage = true } = {}) {
  let base = saved;
  if (fromStorage && storage) {
    const latest = readSaved(storage);
    if (!latest.problem) base = latest.saved;
  }
  const next = changeSetting(base, key, raw, resolved);
  return { saved: next, kept: writeSaved(storage, next) };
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
 * The deployment's tcc-settings.json: { deployment } with the parsed file, or
 * null when there is none. A site without the file answers 404, or with its
 * index page (HTML): neither is an error. Anything else that keeps the file
 * from being used (no answer, another error status, a body that is not JSON)
 * comes back as `problem` too, so the page can say so.
 */
export async function loadDeployment(fetchImpl, url) {
  const notUsed = (why) => ({ deployment: null, problem: `${DEPLOYMENT_FILE} ${why}, so this site's settings are not used` });
  let response;
  try {
    response = await fetchImpl(url, { cache: "no-store" });
  } catch (error) {
    return notUsed(`could not be fetched (${error?.message ?? error})`);
  }
  if (response.status === 404) return { deployment: null };
  if (!response.ok) return notUsed(`could not be fetched (the site answered ${response.status})`);
  // Media types are case-insensitive: Text/HTML is an index page too.
  const type = String(response.headers?.get("content-type") ?? "").toLowerCase();
  if (type.includes("html")) return { deployment: null };
  try {
    return { deployment: await response.json() };
  } catch (error) {
    return notUsed(`could not be read (${error?.message ?? error})`);
  }
}
