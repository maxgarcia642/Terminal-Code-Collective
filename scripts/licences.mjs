/**
 * licences.mjs — the licence allowlist of docs/PROJECT-PLAN.md (milestone M0,
 * §9), applied to the CycloneDX SBOM that scripts/sbom.mjs writes.
 *
 * Every shipped component (all but npm's development dependencies) must carry
 * an allowed licence: MIT, BSD-*, Apache-2.0, ISC, 0BSD, Unlicense, CC0-1.0 or
 * Zlib, or MPL-2.0 for a component used unchanged, named in MPL_UNCHANGED with
 * how it is used. AGPL, SSPL, BUSL, FSL, Elastic and Commons Clause are
 * blocked.
 *
 * A licence expression is read as SPDX: OR passes when one side passes, AND
 * when both do, and "X WITH exception" is judged as X (an exception only adds
 * rights; a Commons Clause one is blocked). Several licence entries on one
 * component must all pass. A shipped component without a licence fails.
 * Development dependencies are listed with their verdict but never fail the
 * check: they are not in the built site.
 */

export const ALLOWED = ["MIT", "BSD-*", "Apache-2.0", "ISC", "0BSD", "Unlicense", "CC0-1.0", "Zlib"];
export const BLOCKED_NAMES = ["AGPL", "SSPL", "BUSL", "FSL", "Elastic", "Commons Clause"];
const ALLOWED_IDS = new Set(["mit", "apache-2.0", "isc", "0bsd", "unlicense", "cc0-1.0", "zlib"]);
const BLOCKED = [/^AGPL-/i, /^SSPL-/i, /^BUSL-/i, /^FSL-/i, /^Elastic-/i, /commons[-_ ]?clause/i];

/** MPL-2.0 components that ship unchanged, keyed "<purl type>:<name>". */
export const MPL_UNCHANGED = {
  "npm:pyodide":
    "copied unchanged from node_modules/pyodide into public/pyodide/ by scripts/copy-pyodide.mjs, and loaded from there at run time",
  "pypi:pathspec": "a hash-pinned wheel from PyPI, served unchanged (scripts/wheels.mjs)",
};

const DEV = "cdx:npm:package:development";

/** True for what npm marks as a development dependency. */
export function isDevelopment(component) {
  return (component?.properties ?? []).some((p) => p.name === DEV && p.value === "true");
}

function fullName(component) {
  return component.group ? `${component.group}/${component.name}` : String(component.name ?? "");
}

/** "<purl type>:<name>", the key of MPL_UNCHANGED. */
export function componentKey(component) {
  const type = String(component.purl ?? "").match(/^pkg:([a-z0-9.+-]+)\//i)?.[1];
  return `${type ? type.toLowerCase() : component.type ?? "component"}:${fullName(component)}`;
}

/** Parse an SPDX licence expression into { id, exception? }, { and: [a, b] } and { or: [a, b] } nodes. */
export function parseSpdx(expression) {
  const tokens = String(expression).replace(/\(/g, " ( ").replace(/\)/g, " ) ").trim().split(/\s+/).filter(Boolean);
  let at = 0;
  const word = (token, value) => typeof token === "string" && token.toUpperCase() === value;
  const fail = (why) => {
    throw new Error(`cannot read the licence expression "${expression}": ${why}`);
  };
  function primary() {
    const token = tokens[at++];
    if (token === undefined) fail("it ends too early");
    if (token === "(") {
      const node = either();
      if (tokens[at++] !== ")") fail("a bracket is not closed");
      return node;
    }
    if (token === ")" || word(token, "AND") || word(token, "OR") || word(token, "WITH")) fail(`"${token}" is out of place`);
    if (word(tokens[at], "WITH")) {
      at += 1;
      const exception = tokens[at++];
      if (exception === undefined || exception === "(" || exception === ")") fail("WITH names no exception");
      return { id: token, exception };
    }
    return { id: token };
  }
  function both() {
    let node = primary();
    while (word(tokens[at], "AND")) {
      at += 1;
      node = { and: [node, primary()] };
    }
    return node;
  }
  function either() {
    let node = both();
    while (word(tokens[at], "OR")) {
      at += 1;
      node = { or: [node, both()] };
    }
    return node;
  }
  if (!tokens.length) fail("it is empty");
  const node = either();
  if (at !== tokens.length) fail(`"${tokens[at]}" is out of place`);
  return node;
}

function passes(node, allow) {
  if (node.or) return node.or.some((part) => passes(part, allow));
  if (node.and) return node.and.every((part) => passes(part, allow));
  return allow(node.id, node.exception);
}

function namesIn(node, into = []) {
  if (node.or || node.and) for (const part of node.or ?? node.and) namesIn(part, into);
  else into.push(node.id, ...(node.exception ? [node.exception] : []));
  return into;
}

function entriesOf(component) {
  return (component.licenses ?? [])
    .map((entry) => {
      if (entry?.expression) return { text: entry.expression, node: parseSpdx(entry.expression) };
      const id = entry?.license?.id ?? entry?.license?.name;
      return id ? { text: id, node: { id } } : null;
    })
    .filter(Boolean);
}

const isMpl = (id) => id.replace(/\+$/, "").toLowerCase() === "mpl-2.0";

/** The verdict on one SBOM component. */
export function judge(component) {
  const key = componentKey(component);
  const shipped = !isDevelopment(component);
  const row = { name: fullName(component), version: String(component.version ?? ""), key, shipped };
  let entries;
  try {
    entries = entriesOf(component);
  } catch (err) {
    return { ...row, licence: "(unreadable)", ok: false, reason: err.message };
  }
  if (!entries.length) return { ...row, licence: "(none)", ok: false, reason: "no licence declared" };
  const licence = entries.map((entry) => entry.text).join(" AND ");
  const unchanged = Object.hasOwn(MPL_UNCHANGED, key);
  const allow = (id, exception) => {
    const plain = String(id).replace(/\+$/, "");
    if (BLOCKED.some((re) => re.test(plain) || (exception !== undefined && re.test(exception)))) return false;
    if (ALLOWED_IDS.has(plain.toLowerCase()) || /^bsd-[0-9a-z.-]+$/i.test(plain)) return true;
    return isMpl(plain) && unchanged;
  };
  const names = entries.flatMap((entry) => namesIn(entry.node));
  if (entries.every((entry) => passes(entry.node, allow))) {
    const reason = unchanged && names.some(isMpl) ? `MPL-2.0, used unchanged: ${MPL_UNCHANGED[key]}` : "";
    return { ...row, licence, ok: true, reason };
  }
  const blocked = names.filter((name) => BLOCKED.some((re) => re.test(name)));
  let reason = "not on the allowlist";
  if (blocked.length) reason = `blocked licence: ${[...new Set(blocked)].join(", ")}`;
  else if (names.some(isMpl)) reason = "MPL-2.0 is allowed only for a component used unchanged, and this one is not in MPL_UNCHANGED (scripts/licences.mjs)";
  return { ...row, licence, ok: false, reason };
}

/** Judge every component of an SBOM. `problems` are the shipped ones that fail. */
export function checkSbom(sbom) {
  const rows = (sbom?.components ?? []).map(judge).sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
  return {
    rows,
    problems: rows.filter((row) => row.shipped && !row.ok),
    shipped: rows.filter((row) => row.shipped).length,
    development: rows.filter((row) => !row.shipped).length,
  };
}

/** The ledger written to build-reports/licences.txt. */
export function formatLedger(result) {
  const line = (row, mark) =>
    `  ${mark.padEnd(5)} ${row.licence.padEnd(24)} ${row.name}@${row.version}${row.reason ? `  (${row.reason})` : ""}`;
  const out = [
    "Licence check (docs/PROJECT-PLAN.md M0; scripts/check-licences.mjs)",
    `Allowed: ${ALLOWED.join(", ")}; MPL-2.0 only for a component used unchanged:`,
    ...Object.entries(MPL_UNCHANGED).map(([key, how]) => `  ${key}: ${how}`),
    `Blocked: ${BLOCKED_NAMES.join(", ")}`,
    "",
    `Shipped (${result.shipped})`,
    ...result.rows.filter((row) => row.shipped).map((row) => line(row, row.ok ? "ok" : "FAIL")),
    "",
    `Development only (${result.development}): not in the built site, never a failure`,
    ...result.rows.filter((row) => !row.shipped).map((row) => line(row, row.ok ? "ok" : "note")),
    "",
    result.problems.length
      ? `Result: FAIL, ${result.problems.length} shipped component(s) not on the allowlist`
      : `Result: PASS, all ${result.shipped} shipped components on the allowlist`,
  ];
  return `${out.join("\n")}\n`;
}
