import { describe, expect, it } from "vitest";
import { formatTable, interpolate, splitStatements } from "../../runner/sql-run.mjs";

describe("SQL: typed values (psql's :'name' and :\"name\")", () => {
  it("puts a value in as a quoted literal or a quoted name, doubling the quotes inside", () => {
    const values = { name: "O'Brien", table: 'my "table"' };
    expect(interpolate("SELECT :'name', * FROM :\"table\";", values, "main.sql:1")).toBe(
      "SELECT 'O''Brien', * FROM \"my \"\"table\"\"\";",
    );
  });

  it("cannot be made into SQL by what is typed", () => {
    const sql = interpolate("SELECT :'name' AS said;", { name: "x'; DROP TABLE people; --" }, "main.sql:1");
    expect(sql).toBe("SELECT 'x''; DROP TABLE people; --' AS said;");
  });

  it("leaves casts, strings, quoted names, dollar-quoted bodies and comments alone", () => {
    const sql = [
      "SELECT '1'::int, x::\"Type\", ':''name''' AS s, \":'name'\" AS q;",
      "-- :'name' in a comment",
      "/* :'name' in a block comment */",
      "DO $body$ BEGIN PERFORM :'name'; END $body$;",
      "SELECT :name;",
    ].join("\n");
    expect(interpolate(sql, { name: "Ada" }, "main.sql:1")).toBe(sql);
  });

  it("says which variable is missing, and where", () => {
    expect(() => interpolate("SELECT :'who';", {}, "main.sql:7")).toThrow("main.sql:7: :'who' names no variable");
  });
});

describe("SQL: cutting a script into statements", () => {
  it("cuts at semicolons outside strings, quoted names, bodies and comments, with each statement's line", () => {
    const sql = [
      "-- a comment first",
      "SELECT ';' AS semi;",
      "",
      "CREATE FUNCTION f() RETURNS int AS $$",
      "  SELECT 1; -- inside the body",
      "$$ LANGUAGE sql;",
      'SELECT 1 AS ";"; /* ; */ SELECT 2',
    ].join("\n");
    expect(splitStatements(sql, 10)).toEqual([
      { text: "SELECT ';' AS semi;", line: 11 },
      { text: "CREATE FUNCTION f() RETURNS int AS $$\n  SELECT 1; -- inside the body\n$$ LANGUAGE sql;", line: 13 },
      { text: 'SELECT 1 AS ";";', line: 16 },
      { text: "SELECT 2", line: 16 },
    ]);
  });

  it("starts a statement at its first word, so an error's place counts from the line it is given", () => {
    // Sent with the comments above it, "SELECT nope" was reported three lines
    // too low: once for the line it is on, and once more for each comment.
    const [statement] = splitStatements("-- one\n-- two\n/* three\n   four */\nSELECT 1,\n  nope;\n");
    expect(statement).toEqual({ text: "SELECT 1,\n  nope;", line: 5 });
  });

  it("finds nothing to run in blank lines and comments", () => {
    expect(splitStatements("\n-- only a comment\n\n", 1)).toEqual([]);
    expect(splitStatements("/* a /* b */ still a comment; */\n")).toEqual([]);
    expect(splitStatements("SELECT 1; -- and no more")).toEqual([{ text: "SELECT 1;", line: 1 }]);
  });

  it("lets a block comment hold another, as PostgreSQL does", () => {
    expect(splitStatements("/* off: /* why */ DROP TABLE a; */ SELECT 1; SELECT 2;").map(({ text }) => text)).toEqual(["SELECT 1;", "SELECT 2;"]);
    expect(splitStatements("/***/ SELECT 1; /* never closed /* */ SELECT 2;").map(({ text }) => text)).toEqual(["SELECT 1;"]);
    expect(interpolate("/* /* :'who' */ :'who' */", {}, "main.sql:1")).toBe("/* /* :'who' */ :'who' */");
  });

  it("knows a dollar quote with a number or an accent in its name, and leaves $1 a parameter", () => {
    for (const tag of ["$fn1$", "$_2$", "$été$", "$$"]) {
      const body = `DO ${tag} BEGIN PERFORM 1; END ${tag};`;
      expect(splitStatements(`${body}\nSELECT 2;`), tag).toEqual([{ text: body, line: 1 }, { text: "SELECT 2;", line: 2 }]);
    }
    expect(splitStatements("PREPARE p AS SELECT $1::int + $2::int; EXECUTE p(1, 2);")).toHaveLength(2);
  });
});

describe("SQL: results as psql prints them", () => {
  it("centres the names, aligns numbers right and text left, and counts the rows", () => {
    const fields = [
      { name: "name", dataTypeID: 25 },
      { name: "n", dataTypeID: 23 },
    ];
    expect(formatTable(fields, [["Ada", 7], ["Grace", 1234]])).toBe(
      [" name  |  n", "-------+------", " Ada   |    7", " Grace | 1234", "(2 rows)", ""].join("\n"),
    );
  });

  it("shows NULL as empty, booleans as t and f, and a value over several lines on several lines", () => {
    const fields = [{ name: "a", dataTypeID: 25 }, { name: "ok", dataTypeID: 16 }];
    expect(formatTable(fields, [[null, true], ["one\ntwo", false]])).toBe(
      ["  a  | ok", "-----+----", "     | t", " one | f", " two |", "(2 rows)", ""].join("\n"),
    );
  });
});
