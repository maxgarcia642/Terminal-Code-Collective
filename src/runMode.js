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

const plainName = (label) => label.replace(/ \(.*$/, "");
const inWords = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names.join(""));

/**
 * What to tell someone whose program is "unavailable". How to start the runner
 * helps only while there is none: with one connected, the page says why this
 * one leaves the language out. A language that no runner has is not promised one.
 *
 * @param {string} language
 * @param {string} label  the program's own name, "Java collective" for one
 * @param {{ languages: { id: string, off?: boolean, needs?: string }[] } | null} runner
 * @returns {{ badge: string, status: string, title: string, lines: string[] }}
 */
export function whyUnavailable(language, label, runner = null) {
  const offered = languages.runner.find((entry) => entry.language === language);
  if (!offered) {
    const here = languages.live.filter((entry) => Object.hasOwn(IN_BROWSER, entry.language)).map((entry) => entry.short);
    const added = languages.runner.filter((entry) => !Object.hasOwn(IN_BROWSER, entry.language)).map((entry) => plainName(entry.label));
    return {
      badge: "cannot run here",
      status: "Cannot run here",
      title: `${label} cannot run here`,
      lines: [`Neither this page nor the local runner has ${label}.`, `This page runs ${inWords(here)}; the local runner adds`, `${inWords(added)}.`],
    };
  }
  if (!runner) {
    return {
      badge: "needs the local runner",
      status: "Needs the local runner",
      title: `${label} needs the local runner`,
      lines: [
        `${label} cannot run inside a browser page, so it runs on your own computer with the`,
        "compiler or interpreter you already have. Get the code, then in its folder:",
        "",
        "    npm ci",
        "    npm run local",
        "",
        "and open the address it prints. You then type into this terminal as usual.",
        "(Python, JavaScript and the C++ collective need nothing: they run right here.)",
      ],
    };
  }
  const name = plainName(offered.label);
  const entry = runner.languages.find((known) => known.id === language);
  if (entry?.off) {
    return {
      badge: "turned off in the runner's settings",
      status: "Turned off in the runner's settings",
      title: `${name} is turned off in the runner's settings`,
      lines: [
        `The local runner is connected, but its "languages" setting leaves ${name} out.`,
        "This says where the setting comes from:",
        "",
        "    npm run runner -- --print-config",
        "",
        "Start the runner again once it is changed.",
      ],
    };
  }
  return {
    badge: "not found on this computer",
    status: "Not found on this computer",
    title: `${name} was not found on this computer`,
    lines: [
      `The local runner is connected, but it did not find what ${name} needs:`,
      `${entry?.needs ?? "its compiler or interpreter"}.`,
      "Install that and start the runner again: it looks once, when it starts.",
    ],
  };
}
