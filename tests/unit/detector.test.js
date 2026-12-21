// Which language the "Upload Your Code" tab takes a file or a paste to be.
// The runner has offered SQL since 3.1.0, and the Language Info window lists
// it, but the page had no way to arrive at it: a .sql file and a pasted query
// were run as Python, and `create function` as JavaScript.

import { describe, it, expect } from "vitest";
import { detectLanguage, getLanguageDisplayName, getSupportedLanguages } from "../../src/languageDetector.js";
import siteLanguages from "../../src/data/languages.json";

const key = (code, filename = "") => detectLanguage(code, filename).key;

describe("SQL", () => {
  it("is known by its file name", () => {
    expect(detectLanguage("SELECT 1;", "query.sql")).toMatchObject({ key: "sql", confidence: 100, method: "extension" });
    expect(key("anything at all", "REPORT.SQL")).toBe("sql");
    expect(getLanguageDisplayName("sql")).toBe("SQL");
    expect(getSupportedLanguages()).toContain("sql");
  });

  it("is known by how a pasted script starts", () => {
    for (const script of [
      "SELECT 1;",
      "select name from people where id = 1;",
      "-- who is here\nSELECT * FROM people;",
      "/* setup */\nCREATE TABLE people (id int, name text);",
      "create function double(n int) returns int as $$ select n * 2 $$ language sql;",
      "CREATE OR REPLACE FUNCTION f() RETURNS int AS $$ SELECT 1 $$ LANGUAGE sql;",
      "INSERT INTO people VALUES (1, 'Ada');",
      "UPDATE people SET name = 'Grace' WHERE id = 1;",
      "DELETE FROM people WHERE id = 1;",
      "WITH t AS (SELECT 1 AS n) SELECT n FROM t;",
      "DO $$ BEGIN RAISE NOTICE 'hi'; END $$;",
      "BEGIN;\nSELECT 1;\nCOMMIT;",
      "\\prompt 'Name: ' who\nSELECT :'who' AS said;",
    ]) {
      expect(detectLanguage(script), script).toMatchObject({ key: "sql", method: "pattern" });
    }
  });

  it("is a language the site says the runner offers", () => {
    expect(siteLanguages.runner.map((entry) => entry.language)).toContain("sql");
  });
});

describe("what SQL must not take from the other languages", () => {
  it("leaves programs that only look like a query at first glance", () => {
    expect(key("select = 3\nprint(select)")).toBe("python");
    expect(key("values = [1, 2]\nprint(values)")).toBe("python");
    expect(key("with open('notes.txt') as f:\n    print(f.read())")).toBe("python");
    expect(key("def update(table):\n    return table")).toBe("python");
    expect(key("const select = (x) => x;\nconsole.log(select(1));")).toBe("javascript");
    expect(key("function create() { return 1; }\nconsole.log(create());")).toBe("javascript");
    // A shell menu, which is not a language the page detects: it must not become SQL.
    expect(key("select opt in a b c; do echo $opt; done")).not.toBe("sql");
  });

  it("still knows the languages it knew", () => {
    expect(key("import java.util.Scanner;\npublic class Main { public static void main(String[] a) {} }")).toBe("java");
    expect(key("#include <iostream>\nint main() { std::cout << 1; }")).toBe("cpp");
    expect(key("#include <stdio.h>\nint main(void) { return 0; }")).toBe("c");
    expect(key('fn main() { println!("hi"); }')).toBe("rust");
    expect(key("console.log('hi')")).toBe("javascript");
    expect(key("const n: number = 1;\nconsole.log(n);")).toBe("typescript");
    expect(key("print('hi')")).toBe("python");
    expect(key("++++[>++++<-]>.")).toBe("brainfuck");
    expect(key("nothing recognisable")).toBe("python");
    expect(key("SELECT 1;", "main.py")).toBe("python");
  });
});
