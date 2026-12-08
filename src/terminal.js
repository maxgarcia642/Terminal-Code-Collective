/**
 * terminal.js — xterm.js in the hexagon output panel, with a small line editor.
 *
 * A real terminal echoes what you type and hands the program a whole line when
 * you press Enter; that job (the "line discipline") normally lives in the
 * operating system. In the browser there is no OS, so this file does it:
 * printable keys are echoed and collected, Backspace edits, Enter sends the
 * line, Ctrl+C interrupts, Ctrl+D sends end-of-input on an empty line.
 */

import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";

const THEME = {
  background: "#000000",
  foreground: "#00ffff",
  cursor: "#00ff41",
  cursorAccent: "#000000",
  selectionBackground: "rgba(0, 255, 65, 0.3)",
  brightBlack: "#3a6b46",
  red: "#ff5555",
  yellow: "#ffd866",
  cyan: "#00e5ff",
};

export const DIM = (s) => `\x1b[90m${s}\x1b[0m`;
export const CYAN = (s) => `\x1b[36m${s}\x1b[0m`;
export const YELLOW = (s) => `\x1b[33m${s}\x1b[0m`;
export const RED = (s) => `\x1b[31m${s}\x1b[0m`;

export function createTerminal(container) {
  const term = new Terminal({
    convertEol: true,
    cursorBlink: true,
    fontFamily: "'Courier New', Courier, monospace",
    fontSize: 14,
    lineHeight: 1.15,
    scrollback: 5000,
    theme: THEME,
    allowProposedApi: false,
  });
  const fit = new FitAddon();
  term.loadAddon(fit);
  term.open(container);

  const refit = () => {
    try {
      fit.fit();
    } catch {
      /* container hidden; fit again when it is shown */
    }
  };
  refit();
  new ResizeObserver(refit).observe(container);

  let line = "";
  let accepting = false;
  let hinted = false;
  const handlers = { line: null, interrupt: null, eof: null, idleKey: null };

  term.onData((data) => {
    if (data.startsWith("\x1b")) return; // arrow keys, function keys: ignored
    for (let i = 0; i < data.length; i++) {
      const ch = data[i];
      if (ch === "\x03") {
        // Ctrl+C works even when nothing is waiting for input.
        term.write("^C");
        line = "";
        handlers.interrupt?.();
        continue;
      }
      if (!accepting) {
        if (!hinted && handlers.idleKey) {
          hinted = true;
          handlers.idleKey();
        }
        continue;
      }
      if (ch === "\r" || ch === "\n") {
        if (ch === "\n" && data[i - 1] === "\r") continue;
        term.write("\r\n");
        const submitted = line;
        line = "";
        handlers.line?.(submitted);
      } else if (ch === "\x7f" || ch === "\b") {
        if (line.length) {
          const chars = Array.from(line);
          chars.pop();
          line = chars.join("");
          term.write("\b \b");
        }
      } else if (ch === "\x04") {
        if (line === "") {
          term.write("^D\r\n");
          handlers.eof?.();
        }
      } else if (ch >= " " || ch === "\t") {
        line += ch;
        term.write(ch);
      }
    }
  });

  return {
    term,
    refit,
    write: (text) => term.write(text),
    writeln: (text) => term.write(text + "\r\n"),
    clear: () => {
      term.reset();
      line = "";
    },
    focus: () => term.focus(),
    /**
     * The person's settings (siteSettings.js): text size, text color, lines
     * kept and cursor blink. `colors` is one of TERMINAL_COLORS.
     */
    configure({ fontSize, colors, scrollback, cursorBlink }) {
      term.options.fontSize = fontSize;
      term.options.theme = { ...THEME, ...colors };
      term.options.scrollback = scrollback;
      term.options.cursorBlink = cursorBlink;
      refit();
    },
    /** The options in force, for the end-to-end tests. */
    settings: () => ({
      fontSize: term.options.fontSize,
      foreground: term.options.theme?.foreground,
      scrollback: term.options.scrollback,
      cursorBlink: term.options.cursorBlink,
    }),
    /** While true, keystrokes are collected into lines for the running program. */
    setAccepting(on) {
      accepting = on;
      if (on) hinted = false;
      if (!on) line = "";
    },
    /** Type a line on the viewer's behalf (used by the input box under the terminal). */
    submitLine(text) {
      term.write(text + "\r\n");
      line = "";
      handlers.line?.(text);
    },
    onLine: (fn) => (handlers.line = fn),
    onInterrupt: (fn) => (handlers.interrupt = fn),
    onEOF: (fn) => (handlers.eof = fn),
    onIdleKey: (fn) => (handlers.idleKey = fn),
    /** Plain text of the whole buffer, scrollback included. Used by the tests. */
    readAll() {
      const buf = term.buffer.active;
      const rows = [];
      for (let y = 0; y < buf.length; y++) {
        rows.push(buf.getLine(y)?.translateToString(true) ?? "");
      }
      return rows.join("\n").replace(/\n+$/, "");
    },
  };
}
