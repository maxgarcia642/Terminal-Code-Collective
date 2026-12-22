/*
 * node-stdin.cjs — preloaded (node --require) for Node programs.
 *
 * In a terminal, a Node program ends when it has nothing left to do, even if
 * it read from the keyboard earlier. Started from a web page its input is a
 * pipe. When a program pauses a pipe inside the answer it just got, as closing
 * a readline interface does, Node reads ahead once more behind that pause, and
 * the waiting read keeps the process alive until the pipe is closed: a script
 * that asks one question would sit there until the viewer pressed Ctrl+D.
 *
 * This file restores the terminal behaviour: while the program is not reading
 * its input, the input no longer holds the process open. The program's own
 * source is run exactly as written.
 *
 * It does nothing until the program asks for process.stdin. Asking opens the
 * input, which on Linux and macOS makes the pipe non-blocking, and a program
 * that reads everything in one go with fs.readFileSync(0) would then fail with
 * EAGAIN unless all of it had been typed already.
 */
"use strict";
const own = Object.getOwnPropertyDescriptor(process, "stdin");
if (own?.get && own.configurable) {
  let opened = false;
  Object.defineProperty(process, "stdin", {
    ...own,
    get() {
      const stdin = own.get.call(process);
      if (!opened) {
        opened = true;
        if (typeof stdin?.unref === "function") {
          stdin.on("pause", () => stdin.unref());
          stdin.on("resume", () => stdin.ref());
        }
      }
      return stdin;
    },
  });
}
