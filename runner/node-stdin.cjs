/*
 * node-stdin.cjs — preloaded (node --require) for Node programs on Windows.
 *
 * In a terminal, a Node program ends when it has nothing left to do, even if
 * it read from the keyboard earlier. Started from a web page its input is a
 * pipe, and on Windows a pipe that has been read from keeps the process alive
 * until it is closed: a script that asks one question and closes its readline
 * interface would sit there until the viewer pressed Ctrl+D.
 *
 * This file restores the terminal behaviour: while the program is not reading
 * its input, the input no longer holds the process open. The program's own
 * source is run exactly as written.
 */
"use strict";
const stdin = process.stdin;
if (stdin && typeof stdin.unref === "function") {
  stdin.on("pause", () => stdin.unref());
  stdin.on("resume", () => stdin.ref());
}