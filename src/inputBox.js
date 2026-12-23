/**
 * inputBox.js — the small decisions behind the input box and the upload
 * button, kept apart from main.js so that they can be tested without a page.
 */

/**
 * What Enter in the input box does while no program is running.
 *
 *   "queue"    the hosted engine takes all of its input up front, so the line
 *              waits for the next run. A blank line waits too: a program that
 *              says "Press Enter to continue" reads one.
 *   "ignore"   a blank line with nowhere to go
 *   "explain"  a line typed too early for a program that reads while it runs
 */
export function idleInputAction(value, runMode) {
  if (runMode === "batch") return "queue";
  return value === "" ? "ignore" : "explain";
}

/** A queued line as the terminal shows it. */
export const queuedLineLabel = (value) => (value === "" ? "(a blank line)" : value);

/**
 * For work that can finish out of order, such as reading two uploaded files:
 * each call hands out a ticket, and a ticket answers true only while it is the
 * newest one. A slow first read then cannot overwrite a quick second one.
 */
export function latestOnly() {
  let newest = 0;
  return () => {
    const mine = ++newest;
    return () => mine === newest;
  };
}

/**
 * Waits for `promise`, but no longer than `ms`. Resolves to what the promise
 * gave, or to `fallback` when it took too long or failed.
 */
export function settledWithin(promise, ms, fallback = null) {
  let timer;
  const late = new Promise((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  return Promise.race([Promise.resolve(promise).catch(() => fallback), late]).finally(() => clearTimeout(timer));
}
