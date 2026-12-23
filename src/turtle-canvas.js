/**
 * turtle-canvas.js — paints the drawing commands sent by the Python turtle
 * stand-in (src/live/turtle_shim.py) into a floating window.
 *
 * Each turtle keeps its own list of drawn items so that `t.clear()` removes
 * only that turtle's drawing, as in the standard library. Coordinates follow
 * turtle conventions: origin at the centre, y pointing up.
 *
 * A canvas is only pixels to a screen reader, so the words the program writes
 * into its drawing (the clock's time, a score) are also kept as text in
 * `description`, which the canvas points at.
 *
 * `returnFocus` is called when the window closes and the keyboard has to go
 * somewhere else: CLOSE was pressed, or had the focus when the program closed
 * the window itself.
 */

export function createTurtleWindow({ root, canvas, title, closeButton, description, onClose, returnFocus }) {
  const ctx = canvas.getContext("2d");
  const items = new Map(); // turtle id -> drawing commands
  let width = 400;
  let height = 400;
  let background = "white";
  let open = false;
  let frame = 0;

  function resize(w, h) {
    width = w;
    height = h;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    scheduleDraw();
  }

  const sx = (x) => width / 2 + x;
  const sy = (y) => height / 2 - y;

  function draw() {
    frame = 0;
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const words = [];
    for (const list of items.values()) {
      for (const c of list) {
        paint(c);
        if (c.op === "text" && c.text.trim()) words.push(c.text.trim());
      }
    }
    describe(words.join(", "));
  }

  function describe(text) {
    if (description && description.textContent !== text) description.textContent = text;
  }

  function paint(c) {
    switch (c.op) {
      case "line":
        ctx.strokeStyle = c.color;
        ctx.lineWidth = c.width;
        ctx.beginPath();
        ctx.moveTo(sx(c.x1), sy(c.y1));
        ctx.lineTo(sx(c.x2), sy(c.y2));
        ctx.stroke();
        break;
      case "fill":
        ctx.fillStyle = c.color;
        ctx.beginPath();
        c.points.forEach(([x, y], i) => (i ? ctx.lineTo(sx(x), sy(y)) : ctx.moveTo(sx(x), sy(y))));
        ctx.closePath();
        ctx.fill();
        break;
      case "dot":
        ctx.fillStyle = c.color;
        ctx.beginPath();
        ctx.arc(sx(c.x), sy(c.y), c.size / 2, 0, Math.PI * 2);
        ctx.fill();
        break;
      case "text": {
        const weight = /bold/i.test(c.style) ? "bold " : "";
        const italic = /italic/i.test(c.style) ? "italic " : "";
        ctx.font = `${italic}${weight}${c.size}px ${c.family}, monospace`;
        ctx.fillStyle = c.color;
        ctx.textAlign = c.align === "center" ? "center" : c.align === "right" ? "right" : "left";
        ctx.textBaseline = "alphabetic";
        ctx.fillText(c.text, sx(c.x), sy(c.y));
        break;
      }
    }
  }

  function scheduleDraw() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function show() {
    if (open) return;
    open = true;
    root.classList.add("active");
    root.setAttribute("aria-hidden", "false");
  }

  function hide(pressed = false) {
    open = false;
    const hadFocus = pressed || closeButton.ownerDocument?.activeElement === closeButton;
    closeButton.blur(); // the keyboard must not stay on a button that is gone
    root.classList.remove("active");
    root.setAttribute("aria-hidden", "true");
    if (hadFocus) returnFocus?.();
  }

  closeButton.addEventListener("click", () => {
    hide(true);
    onClose?.();
  });

  return {
    get isOpen() {
      return open;
    },
    reset() {
      items.clear();
      background = "white";
      describe("");
      hide();
    },
    handle(cmd) {
      switch (cmd.op) {
        case "open":
          items.clear();
          background = "white";
          title.textContent = cmd.title;
          resize(cmd.width, cmd.height);
          show();
          break;
        case "title":
          title.textContent = cmd.title;
          break;
        case "size":
          resize(cmd.width, cmd.height);
          break;
        case "bg":
          background = cmd.color;
          scheduleDraw();
          break;
        case "clear":
          items.delete(cmd.t);
          scheduleDraw();
          break;
        case "close":
          hide();
          break;
        default:
          if (!items.has(cmd.t)) items.set(cmd.t, []);
          items.get(cmd.t).push(cmd);
          scheduleDraw();
      }
    },
    hide: () => hide(),
  };
}
