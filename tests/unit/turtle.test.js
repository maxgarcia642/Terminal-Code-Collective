// The turtle stand-in, run under the system Python with a fake _tcc module.

import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";

const ROOT = new URL("../../", import.meta.url).pathname;
const hasPython = spawnSync("python3", ["--version"]).status === 0;

function runPython(body) {
  const script = `
import sys, json, types, time
sent = []
state = {"closed": False, "ticks": 0}
fake = types.ModuleType("_tcc")
fake.turtle = lambda s: sent.append(json.loads(s))
fake.turtle_closed = lambda: state["closed"]
fake.turtle_reset_closed = lambda: state.update(closed=False)
fake.sleep = lambda s: time.sleep(min(s, 0.01))
sys.modules["_tcc"] = fake
sys.path.insert(0, "${ROOT}src/live")
import importlib.util
spec = importlib.util.spec_from_file_location("turtle", "${ROOT}src/live/turtle_shim.py")
turtle = importlib.util.module_from_spec(spec); sys.modules["turtle"] = turtle; spec.loader.exec_module(turtle)
${body}
print(json.dumps(sent))
`;
  const r = spawnSync("python3", ["-I", "-c", script], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout.trim().split("\n").pop());
}

describe.skipIf(!hasPython)("turtle stand-in", () => {
  it("opens a window and draws lines for forward and left", () => {
    const sent = runPython(`
t = turtle.Turtle()
t.forward(100); t.left(90); t.forward(50)
`);
    expect(sent[0].op).toBe("open");
    const lines = sent.filter((c) => c.op === "line");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ x1: 0, y1: 0, x2: 100, y2: 0 });
    expect(lines[1].x2).toBeCloseTo(100);
    expect(lines[1].y2).toBeCloseTo(50);
  });

  it("does not draw with the pen up, and writes text where the turtle is", () => {
    const sent = runPython(`
t = turtle.Turtle(); t.penup(); t.goto(0, -20)
t.write("12:00:00", align="center", font=("Courier", 24, "normal"))
`);
    expect(sent.filter((c) => c.op === "line")).toHaveLength(0);
    expect(sent.find((c) => c.op === "text")).toMatchObject({ text: "12:00:00", y: -20, align: "center", size: 24 });
  });

  it("circle closes on itself like the standard library's", () => {
    const sent = runPython(`
t = turtle.Turtle(); t.circle(50)
print(json.dumps(t.position()), file=sys.stderr)
`);
    const lines = sent.filter((c) => c.op === "line");
    const last = lines[lines.length - 1];
    expect(Math.hypot(last.x2, last.y2)).toBeLessThan(1e-6);
  });

  it("mainloop runs ontimer callbacks until the window is closed", () => {
    const sent = runPython(`
wn = turtle.Screen(); t = turtle.Turtle()
def tick():
    state["ticks"] += 1
    t.clear(); t.write(str(state["ticks"]))
    if state["ticks"] == 3:
        state["closed"] = True
    else:
        wn.ontimer(tick, 1)
wn.ontimer(tick, 1)
wn.mainloop()
`);
    expect(sent.filter((c) => c.op === "text").map((c) => c.text)).toEqual(["1", "2", "3"]);
    expect(sent.filter((c) => c.op === "clear")).toHaveLength(3);
  });

  it("module-level functions drive an anonymous turtle", () => {
    const sent = runPython(`turtle.forward(10); turtle.right(90); turtle.forward(10)`);
    expect(sent.filter((c) => c.op === "line")).toHaveLength(2);
  });
});
