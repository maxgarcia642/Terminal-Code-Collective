/**
 * sql-run.mjs — runs a .sql file in PostgreSQL compiled to WebAssembly
 * (PGlite), the way `psql -v ON_ERROR_STOP=1 -f main.sql` runs a script:
 * statement after statement, each result printed as a table, and the first
 * error printed with its line, ending the run with exit code 1.
 *
 * Typed input works as in psql:
 *
 *   \prompt 'name: ' name     prints "name: ", waits for a line, keeps it in name
 *   :'name'                   later SQL gets it as a quoted literal ('Ada')
 *   :"name"                   or as a quoted identifier ("Ada")
 *
 * A value is always quoted, never pasted in raw, so typed text cannot become
 * SQL. A line that starts with a backslash is one of psql's own commands: only
 * \prompt and \echo are understood here, and any other is an error that says so.
 *
 * The database lives in memory and is gone when the run ends. pgTAP, pgcrypto
 * and uuid-ossp can be switched on with CREATE EXTENSION.
 *
 *   node runner/sql-run.mjs main.sql
 */

import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { createInterface } from "node:readline";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { uuid_ossp } from "@electric-sql/pglite/contrib/uuid_ossp";
import { pgtap } from "@electric-sql/pglite-pgtap";

// Type ids of the number types, which psql aligns to the right.
const NUMERIC_TYPES = new Set([20, 21, 23, 26, 700, 701, 1700]);
const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

class ScriptError extends Error {}

/** Typed lines, handed out one at a time; null once the input has ended. */
function typedLines() {
  const lines = createInterface({ input: process.stdin, terminal: false });
  const typed = [];
  const waiting = [];
  let ended = false;
  let first = true;
  lines.on("line", (raw) => {
    // Windows PowerShell puts a byte-order mark in front of what it pipes in.
    const line = first ? raw.replace(/^\uFEFF/, "") : raw;
    first = false;
    if (waiting.length > 0) waiting.shift()(line);
    else typed.push(line);
  });
  lines.on("close", () => {
    ended = true;
    for (const resolve of waiting.splice(0)) resolve(null);
  });
  return {
    next: () => (typed.length > 0 ? Promise.resolve(typed.shift()) : ended ? Promise.resolve(null) : new Promise((resolve) => waiting.push(resolve))),
    close: () => {
      lines.close();
      process.stdin.destroy();
    },
  };
}

// $$ or $tag$. A tag is a name: digits after the first character, any letter.
const DOLLAR_TAG = /\$(?:[A-Za-z_\u0080-\uffff][A-Za-z0-9_\u0080-\uffff]*)?\$/y;
const VARIABLE = /:(['"])([A-Za-z_][A-Za-z0-9_]*)\1/y;

/** Where the block comment that starts at `i` ends. In PostgreSQL they nest. */
function endOfBlockComment(sql, i) {
  let depth = 0;
  while (i < sql.length) {
    const two = sql.slice(i, i + 2);
    if (two === "/*") depth += 1;
    else if (two === "*/") depth -= 1;
    else {
      i += 1;
      continue;
    }
    i += 2;
    if (depth === 0) return i;
  }
  return sql.length;
}

/**
 * Where the comment, string, quoted name or dollar-quoted body that starts at
 * `i` ends; -1 when none starts there. (E'...' backslash escapes are not
 * followed: a \' inside one ends the string early here.)
 */
function endOfQuoted(sql, i) {
  const c = sql[i];
  if (c === "-" && sql[i + 1] === "-") {
    const end = sql.indexOf("\n", i);
    return end < 0 ? sql.length : end;
  }
  if (c === "/" && sql[i + 1] === "*") return endOfBlockComment(sql, i);
  if (c === "'" || c === '"') {
    let j = i + 1;
    while (j < sql.length && !(sql[j] === c && sql[j + 1] !== c)) j += sql[j] === c ? 2 : 1;
    return Math.min(j + 1, sql.length);
  }
  if (c === "$") {
    DOLLAR_TAG.lastIndex = i;
    const tag = DOLLAR_TAG.exec(sql)?.[0];
    if (tag) {
      const end = sql.indexOf(tag, i + tag.length);
      return end < 0 ? sql.length : end + tag.length;
    }
  }
  return -1;
}

/**
 * Puts :'name' and :"name" in, quoted, everywhere except inside strings,
 * quoted names, dollar-quoted bodies and comments. A cast such as '1'::int is
 * left alone, and so is :name without quotes.
 */
export function interpolate(sql, values, where) {
  let out = "";
  let i = 0;
  while (i < sql.length) {
    const end = endOfQuoted(sql, i);
    if (end >= 0) {
      out += sql.slice(i, end);
      i = end;
      continue;
    }
    if (sql[i] === ":" && sql[i - 1] !== ":") {
      VARIABLE.lastIndex = i;
      const found = VARIABLE.exec(sql);
      if (found) {
        const [whole, quote, name] = found;
        if (!Object.hasOwn(values, name)) throw new ScriptError(`${where}: :${quote}${name}${quote} names no variable; give it a value with \\prompt first.`);
        out += quote === "'" ? `'${values[name].replaceAll("'", "''")}'` : `"${values[name].replaceAll('"', '""')}"`;
        i += whole.length;
        continue;
      }
    }
    out += sql[i];
    i += 1;
  }
  return out;
}

/** The first place at or after `i` that is neither white space nor inside a comment; `end` when all of it is. */
function firstWord(sql, i, end) {
  while (i < end) {
    const two = sql.slice(i, i + 2);
    if (two === "--" || two === "/*") i = endOfQuoted(sql, i);
    else if (/\s/.test(sql[i])) i += 1;
    else return i;
  }
  return end;
}

/**
 * The statements of a stretch of SQL, cut at each semicolon outside strings,
 * quoted names, dollar-quoted bodies and comments. Each starts at its first
 * word, past the comments above it, and comes with the line that word is on
 * (counting from `firstLine`): PostgreSQL gives the place of an error as a
 * distance from the start of what it was sent.
 */
export function splitStatements(sql, firstLine = 1) {
  const statements = [];
  let start = 0;
  let line = firstLine;
  let counted = 0;
  const add = (end) => {
    const from = firstWord(sql, start, end);
    if (from < end) {
      for (; counted < from; counted += 1) if (sql[counted] === "\n") line += 1;
      statements.push({ text: sql.slice(from, end).trim(), line });
    }
    start = end;
  };
  let i = 0;
  while (i < sql.length) {
    const end = endOfQuoted(sql, i);
    if (end >= 0) {
      i = end;
      continue;
    }
    if (sql[i] === ";") add(i + 1);
    i += 1;
  }
  add(sql.length);
  return statements;
}

const show = (value) => {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "t" : "f";
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Uint8Array) return `\\x${Buffer.from(value).toString("hex")}`;
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

/** One result as psql prints it in its aligned format. */
export function formatTable(fields, rows) {
  const cells = rows.map((row) => fields.map((_, index) => show(row[index]).split("\n")));
  const widths = fields.map((field, index) =>
    Math.max(field.name.length, ...cells.map((row) => Math.max(...row[index].map((line) => line.length)))),
  );
  const right = fields.map((field) => NUMERIC_TYPES.has(field.dataTypeID));
  const centre = (text, width) => {
    const left = Math.floor((width - text.length) / 2);
    return " ".repeat(left) + text + " ".repeat(width - text.length - left);
  };
  const lines = [
    ` ${fields.map((field, index) => centre(field.name, widths[index])).join(" | ")} `.trimEnd(),
    widths.map((width) => "-".repeat(width + 2)).join("+"),
  ];
  for (const row of cells) {
    const height = Math.max(1, ...row.map((cell) => cell.length));
    for (let k = 0; k < height; k += 1) {
      const parts = row.map((cell, index) => {
        const text = cell[k] ?? "";
        return right[index] ? text.padStart(widths[index]) : text.padEnd(widths[index]);
      });
      lines.push(` ${parts.join(" | ")} `.trimEnd());
    }
  }
  lines.push(`(${rows.length} ${rows.length === 1 ? "row" : "rows"})`, "");
  return lines.join("\n");
}

/** \prompt [text] name, as psql reads it. */
function parsePrompt(args, where) {
  const quoted = /^'((?:[^']|'')*)'\s+(\S+)$/.exec(args);
  const [text, name] = quoted
    ? [quoted[1].replaceAll("''", "'"), quoted[2]]
    : args.split(/\s+/).length === 2
      ? args.split(/\s+/)
      : ["", args];
  if (!NAME.test(name ?? "")) throw new ScriptError(`${where}: \\prompt needs a variable name: \\prompt 'text: ' name`);
  return { text, name };
}


async function main(file) {
  const label = basename(file);
  const source = readFileSync(file, "utf8").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const input = typedLines();
  const values = {};
  const db = new PGlite({ extensions: { pgtap, pgcrypto, uuid_ossp } });
  let chunk = [];
  let chunkStart = 1;

  const runChunk = async () => {
    const sql = chunk.join("\n");
    chunk = [];
    for (const statement of splitStatements(sql, chunkStart)) {
      const text = interpolate(statement.text, values, `${label}:${statement.line}`);
      try {
        const results = await db.exec(text, { rowMode: "array" });
        for (const result of results) {
          if (result.fields.length > 0) process.stdout.write(`${formatTable(result.fields, result.rows)}\n`);
        }
      } catch (error) {
        const position = Number(error.position);
        const before = Number.isInteger(position) && position > 0 ? text.slice(0, position - 1) : "";
        const line = statement.line + (before.match(/\n/g)?.length ?? 0);
        const lines = [`${label}:${line}: ERROR:  ${error.message}`];
        if (error.detail) lines.push(`DETAIL:  ${error.detail}`);
        if (error.hint) lines.push(`HINT:  ${error.hint}`);
        throw new ScriptError(lines.join("\n"));
      }
    }
  };

  try {
    const lines = source.split("\n");
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      const meta = /^\s*\\([A-Za-z]+)\s*(.*?)\s*$/.exec(line);
      if (!meta) {
        if (chunk.length === 0) chunkStart = index + 1;
        chunk.push(line);
        continue;
      }
      await runChunk();
      const where = `${label}:${index + 1}`;
      const [, command, args] = meta;
      if (command === "prompt") {
        const { text, name } = parsePrompt(args, where);
        process.stdout.write(text);
        const answer = await input.next();
        if (answer === null) throw new ScriptError(`${where}: the input ended before \\prompt ${name} got a line.`);
        values[name] = answer;
      } else if (command === "echo") {
        const quoted = /^'((?:[^']|'')*)'$/.exec(args);
        process.stdout.write(`${quoted ? quoted[1].replaceAll("''", "'") : args}\n`);
      } else {
        throw new ScriptError(`${where}: \\${command} is a psql command this runner does not have; it understands \\prompt and \\echo.`);
      }
    }
    await runChunk();
    process.exitCode = 0;
  } catch (error) {
    process.stderr.write(`${error instanceof ScriptError ? error.message : error.stack ?? error}\n`);
    process.exitCode = 1;
  } finally {
    input.close();
    await db.close();
  }
}

if (process.argv[1] && import.meta.url.endsWith(basename(process.argv[1]))) {
  const file = process.argv[2];
  if (!file) {
    process.stderr.write("usage: node sql-run.mjs <file.sql>\n");
    process.exitCode = 2;
  } else {
    await main(file);
  }
}
