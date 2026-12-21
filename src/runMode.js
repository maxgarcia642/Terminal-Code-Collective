/**
 * runMode.js — where a language runs: in the page, on this computer through
 * the local runner, on a hosted engine, or nowhere from here. Kept apart from
 * main.js so that it can be tested without a page.
 */

import languages from "./data/languages.json";

/** Languages this page runs by itself, with no runner and no server. */
export const IN_BROWSER = { python: "live-python", javascript: "live-script", brainfuck: "live-script" };

// What only the runner has, SQL today. A hosted engine would just answer that
// it lacks the language, and that hides the way that does work.
const hosted = new Set(languages.batch.map((entry) => entry.language));
const hostedName = (language) => (language === "cpp" ? "c++" : language);
const RUNNER_ONLY = new Set(languages.runner.map((entry) => entry.language).filter((language) => !hosted.has(hostedName(language))));

/**
 * @param {string} language
 * @param {{ runner?: { find(language: string): unknown } | null, batchConfigured?: boolean }} where
 * @returns {"live-python" | "live-script" | "runner" | "batch" | "unavailable"}
 */
export function runMode(language, { runner = null, batchConfigured = false } = {}) {
  if (Object.hasOwn(IN_BROWSER, language)) return IN_BROWSER[language];
  if (runner?.find(language)) return "runner";
  if (batchConfigured && !RUNNER_ONLY.has(language)) return "batch";
  return "unavailable";
}
