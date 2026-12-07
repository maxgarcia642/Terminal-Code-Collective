"""turtle — a small stand-in for Python's turtle module, for the browser.

The standard turtle module draws through tkinter, which does not exist in the
browser. This module keeps the same API for the parts student programs use and
sends each drawing step to the page, which paints it on a canvas window.

Behaviour that matters for the 2018 coursework:
  * Screen().mainloop() blocks until the viewer clicks CLOSE on the turtle
    window, then returns, exactly like closing the Tk window did.
  * ontimer() callbacks run on schedule inside mainloop(), so the turtle clock
    in challenge 18 ticks once a second.
  * Ctrl+C (or STOP) still raises KeyboardInterrupt inside mainloop().

Not implemented: keyboard and mouse events (onkey, onclick) are accepted and
ignored, turtle shapes are not drawn, and speed() has no effect — every move is
instant. Those limits are stated in the README rather than hidden.
"""

import json as _json
import math as _math
import time as _time

import _tcc  # registered by python.worker.js

__all__ = [
    "Screen", "Turtle", "RawTurtle", "Pen", "Terminator", "TurtleGraphicsError",
    "mainloop", "done", "bye", "exitonclick",
]


class Terminator(Exception):
    """Raised by the real turtle when its window is gone; kept for compatibility."""


class TurtleGraphicsError(Exception):
    pass


def _send(op, **fields):
    fields["op"] = op
    _tcc.turtle(_json.dumps(fields))


def _css_color(args, mode):
    """Accept 'red', '#ff0000', (r, g, b) or r, g, b in either colormode."""
    if len(args) == 1:
        args = args[0]
        if isinstance(args, str):
            return args
    if isinstance(args, (tuple, list)) and len(args) == 3:
        r, g, b = args
        if mode == 1.0:
            r, g, b = (round(float(v) * 255) for v in (r, g, b))
        return "rgb({},{},{})".format(int(r), int(g), int(b))
    raise TurtleGraphicsError("bad color arguments: {!r}".format(args))


class _Screen:
    def __init__(self):
        self._timers = []
        self._seq = 0
        self._mode = 1.0
        self._w, self._h = 400, 400
        self._closed = False
        _tcc.turtle_reset_closed()
        _send("open", title="Python Turtle Graphics", width=self._w, height=self._h)

    # -- window -----------------------------------------------------------
    def title(self, text):
        _send("title", title=str(text))

    def setup(self, width=0.5, height=0.75, startx=None, starty=None):
        w = width if isinstance(width, int) else int(float(width) * 800)
        h = height if isinstance(height, int) else int(float(height) * 600)
        self._w, self._h = max(50, w), max(50, h)
        _send("size", width=self._w, height=self._h)

    def screensize(self, canvwidth=None, canvheight=None, bg=None):
        if canvwidth and canvheight:
            self.setup(int(canvwidth), int(canvheight))
        if bg is not None:
            self.bgcolor(bg)
        return self._w, self._h

    def window_width(self):
        return self._w

    def window_height(self):
        return self._h

    def bgcolor(self, *args):
        if not args:
            return None
        _send("bg", color=_css_color(args, self._mode))

    def colormode(self, cmode=None):
        if cmode is None:
            return self._mode
        if cmode not in (1.0, 255):
            raise TurtleGraphicsError("colormode must be 1.0 or 255")
        self._mode = cmode

    def clear(self):
        for t in list(_turtles):
            t.clear()

    def reset(self):
        for t in list(_turtles):
            t.reset()

    # -- animation and events --------------------------------------------
    def tracer(self, n=None, delay=None):
        return 1

    def update(self):
        pass

    def delay(self, delay=None):
        return 0

    def listen(self, xdummy=None, ydummy=None):
        pass

    def onkey(self, fun, key=None):
        pass

    onkeypress = onkeyrelease = onkey

    def onclick(self, fun, btn=1, add=None):
        pass

    onscreenclick = onclick

    def ontimer(self, fun, t=0):
        self._seq += 1
        due = _time.monotonic() + max(0, t) / 1000.0
        self._timers.append((due, self._seq, fun))

    def _is_closed(self):
        if not self._closed and _tcc.turtle_closed():
            self._closed = True
        return self._closed

    def mainloop(self):
        """Run timers until the viewer closes the turtle window."""
        while not self._is_closed():
            now = _time.monotonic()
            if self._timers:
                self._timers.sort()
                due, _, fun = self._timers[0]
                if due <= now:
                    self._timers.pop(0)
                    fun()
                    continue
                wait = min(due - now, 0.25)
            else:
                wait = 0.25
            _time.sleep(wait)  # interruptible: wakes on STOP and on CLOSE
        self._timers.clear()

    done = mainloop

    def exitonclick(self):
        self.mainloop()

    def bye(self):
        self._closed = True
        self._timers.clear()
        _send("close")

    def turtles(self):
        return list(_turtles)


_screen = None
_turtles = []


def Screen():
    """Return the single screen, opening a fresh window if the last was closed."""
    global _screen
    if _screen is None or _screen._is_closed():
        _turtles.clear()
        _screen = _Screen()
    return _screen


class Turtle:
    _next_id = 1

    def __init__(self, shape="classic", undobuffersize=1000, visible=True):
        self.screen = Screen()
        self._id = Turtle._next_id
        Turtle._next_id += 1
        _turtles.append(self)
        self._reset_state()
        self._visible = visible

    def _reset_state(self):
        self._x = 0.0
        self._y = 0.0
        self._heading = 0.0
        self._down = True
        self._pencolor = "black"
        self._fillcolor = "black"
        self._width = 1
        self._filling = False
        self._fill_points = []

    # -- motion -----------------------------------------------------------
    def _move_to(self, x, y):
        x, y = float(x), float(y)
        if self._down:
            _send("line", t=self._id, x1=self._x, y1=self._y, x2=x, y2=y,
                  color=self._pencolor, width=self._width)
        self._x, self._y = x, y
        if self._filling:
            self._fill_points.append((x, y))

    def forward(self, distance):
        rad = _math.radians(self._heading)
        self._move_to(self._x + distance * _math.cos(rad),
                      self._y + distance * _math.sin(rad))

    fd = forward

    def back(self, distance):
        self.forward(-distance)

    backward = bk = back

    def left(self, angle):
        self._heading = (self._heading + angle) % 360

    lt = left

    def right(self, angle):
        self.left(-angle)

    rt = right

    def goto(self, x, y=None):
        if y is None:
            x, y = x
        self._move_to(x, y)

    setpos = setposition = goto

    def setx(self, x):
        self._move_to(x, self._y)

    def sety(self, y):
        self._move_to(self._x, y)

    def setheading(self, to_angle):
        self._heading = float(to_angle) % 360

    seth = setheading

    def home(self):
        self.goto(0, 0)
        self.setheading(0)

    def circle(self, radius, extent=None, steps=None):
        """Same stepping algorithm as the standard library's turtle.circle."""
        if extent is None:
            extent = 360
        if steps is None:
            frac = abs(extent) / 360.0
            steps = 1 + int(min(11 + abs(radius) / 6.0, 59.0) * frac)
        w = 1.0 * extent / steps
        w2 = 0.5 * w
        length = 2.0 * radius * _math.sin(_math.radians(w2))
        if radius < 0:
            length, w, w2 = -length, -w, -w2
        self.left(w2)
        for _ in range(steps):
            self.forward(length)
            self.left(w)
        self.left(-w2)

    # -- state ------------------------------------------------------------
    def position(self):
        return (round(self._x, 10), round(self._y, 10))

    pos = position

    def xcor(self):
        return self._x

    def ycor(self):
        return self._y

    def heading(self):
        return self._heading

    def towards(self, x, y=None):
        if y is None:
            x, y = x
        return _math.degrees(_math.atan2(y - self._y, x - self._x)) % 360

    def distance(self, x, y=None):
        if y is None:
            x, y = x
        return _math.hypot(x - self._x, y - self._y)

    # -- pen --------------------------------------------------------------
    def penup(self):
        self._down = False

    pu = up = penup

    def pendown(self):
        self._down = True

    pd = down = pendown

    def isdown(self):
        return self._down

    def pensize(self, width=None):
        if width is None:
            return self._width
        self._width = max(1, width)

    width = pensize

    def pencolor(self, *args):
        if not args:
            return self._pencolor
        self._pencolor = _css_color(args, self.screen._mode)

    def fillcolor(self, *args):
        if not args:
            return self._fillcolor
        self._fillcolor = _css_color(args, self.screen._mode)

    def color(self, *args):
        if not args:
            return self._pencolor, self._fillcolor
        if len(args) == 2 and all(isinstance(a, (str, tuple, list)) for a in args):
            self.pencolor(args[0])
            self.fillcolor(args[1])
        else:
            self.pencolor(*args)
            self.fillcolor(*args)

    def begin_fill(self):
        self._filling = True
        self._fill_points = [(self._x, self._y)]

    def end_fill(self):
        if self._filling and len(self._fill_points) > 2:
            _send("fill", t=self._id, points=self._fill_points, color=self._fillcolor)
        self._filling = False
        self._fill_points = []

    def filling(self):
        return self._filling

    def dot(self, size=None, *color):
        if size is None:
            size = max(self._width + 4, self._width * 2)
        c = _css_color(color, self.screen._mode) if color else self._pencolor
        _send("dot", t=self._id, x=self._x, y=self._y, size=size, color=c)

    def write(self, arg, move=False, align="left", font=("Arial", 8, "normal")):
        family, size, style = (list(font) + ["Arial", 8, "normal"])[:3]
        _send("text", t=self._id, x=self._x, y=self._y, text=str(arg),
              align=align, family=str(family), size=int(size), style=str(style),
              color=self._pencolor)

    def clear(self):
        _send("clear", t=self._id)

    def reset(self):
        self.clear()
        self._reset_state()

    # -- appearance (accepted, mostly not drawn) -------------------------
    def hideturtle(self):
        self._visible = False

    ht = hideturtle

    def showturtle(self):
        self._visible = True

    st = showturtle

    def isvisible(self):
        return self._visible

    def speed(self, speed=None):
        return 0 if speed is None else None

    def shape(self, name=None):
        return "classic" if name is None else None

    def shapesize(self, *args, **kwargs):
        return None

    turtlesize = shapesize

    def stamp(self):
        return 0

    def getscreen(self):
        return self.screen


RawTurtle = Pen = Turtle

# -- module-level functions drive one anonymous turtle, like the real module --
_pen = None


def _getpen():
    global _pen
    if _pen is None or _pen.screen._is_closed() or _pen not in _turtles:
        _pen = Turtle()
    return _pen


def _make_pen_function(name):
    def fn(*args, **kwargs):
        return getattr(_getpen(), name)(*args, **kwargs)
    fn.__name__ = name
    return fn


def _make_screen_function(name):
    def fn(*args, **kwargs):
        return getattr(Screen(), name)(*args, **kwargs)
    fn.__name__ = name
    return fn


for _name in (
    "forward fd back backward bk left lt right rt goto setpos setposition setx "
    "sety setheading seth home circle position pos xcor ycor heading towards "
    "distance penup pu up pendown pd down isdown pensize width pencolor "
    "fillcolor color begin_fill end_fill filling dot write clear reset "
    "hideturtle ht showturtle st isvisible speed shape shapesize turtlesize stamp"
).split():
    globals()[_name] = _make_pen_function(_name)
    __all__.append(_name)

for _name in (
    "title setup screensize window_width window_height bgcolor colormode tracer "
    "update delay listen onkey onkeypress onkeyrelease onclick onscreenclick ontimer"
).split():
    globals()[_name] = _make_screen_function(_name)
    __all__.append(_name)


def mainloop():
    Screen().mainloop()


done = mainloop


def exitonclick():
    Screen().exitonclick()


def bye():
    Screen().bye()
