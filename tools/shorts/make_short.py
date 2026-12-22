#!/usr/bin/env python3
"""Open Abundance short-video template.

Scenario JSON in -> vertical 9:16 mp4 out.
Look: notebook paper, pencil doodles that draw themselves and "boil",
big bouncing words with a marker highlight, burned-in subtitles,
offline voice-over (Piper, CC0 voice), procedural music and sound effects.

Usage:
  python3 make_short.py scenarios/mark_17_messages.json out.mp4 [--preview]

Needs: python3 with Pillow + numpy, ffmpeg, piper-tts (pip install piper-tts)
and the voice files in voices/ (see README.md). No paid services, no network.
"""
import json, math, os, random, subprocess, sys, tempfile, wave
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
W, H = 1080, 1920
SR = 44100

COLORS = {
    "paper": (247, 243, 234), "ink": (38, 38, 42), "pencil": (70, 70, 78),
    "red": (222, 64, 70), "green": (36, 150, 100), "blue": (47, 91, 211),
    "marker": (255, 226, 80), "white": (255, 255, 255), "grey": (150, 150, 158),
    "mint": (190, 236, 212), "pink": (255, 205, 210),
    "bubble": (255, 255, 255), "bubble2": (190, 236, 212), "bubble_text": (38, 38, 42),
}
THEME = {"name": "paper"}

THEMES = {
    # school chalkboard: chalk colours on a dark green board, grain applied to everything drawn
    "chalk": {"paper": (40, 58, 50), "ink": (240, 241, 234), "pencil": (220, 222, 215), "grey": (165, 182, 172),
              "red": (255, 146, 138), "green": (160, 235, 180), "blue": (150, 205, 255), "marker": (250, 226, 112),
              "mint": (150, 235, 200), "bubble": (40, 58, 50), "bubble2": (52, 74, 63), "bubble_text": (240, 241, 234)},
}

def apply_theme(name):
    THEME["name"] = name or "paper"
    COLORS.update(THEMES.get(name, {}))

def col(c):
    if isinstance(c, (list, tuple)):
        return tuple(c)
    return COLORS.get(c, COLORS["ink"])

def font(kind, size):
    path = {"big": "Rubik.ttf", "hand": "Caveat.ttf", "sub": "Rubik.ttf"}[kind]
    f = ImageFont.truetype(os.path.join(HERE, "fonts", path), size)
    try:
        f.set_variation_by_name("Bold")
    except Exception:
        pass
    return f

# ---------------------------------------------------------------- easing
def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))

def ease_out_back(t, s=1.9):
    t = clamp(t) - 1
    return t * t * ((s + 1) * t + s) + 1

def ease_in_out(t):
    t = clamp(t)
    return t * t * (3 - 2 * t)

# ---------------------------------------------------------------- doodles
def arc(cx, cy, rx, ry, a0, a1, n=40):
    return [(cx + rx * math.cos(a0 + (a1 - a0) * i / n), cy + ry * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]

def rrect(x0, y0, x1, y1, r):
    p = []
    p += arc(x1 - r, y0 + r, r, r, -math.pi / 2, 0, 8)
    p += arc(x1 - r, y1 - r, r, r, 0, math.pi / 2, 8)
    p += arc(x0 + r, y1 - r, r, r, math.pi / 2, math.pi, 8)
    p += arc(x0 + r, y0 + r, r, r, math.pi, 1.5 * math.pi, 8)
    p.append(p[0])
    return p

def wave_line(x0, x1, y, amp, n=3):
    return [(x0 + (x1 - x0) * i / 40, y + amp * math.sin(i / 40 * n * 2 * math.pi)) for i in range(41)]

def shape_strokes(name):
    """Strokes in a unit box (-0.5..0.5), y down. Each: (points, colour or None)."""
    if name == "laptop":
        s = [(rrect(-0.42, -0.36, 0.42, 0.16, 0.03), None),
             ([(-0.52, 0.16), (0.52, 0.16), (0.58, 0.26), (-0.58, 0.26), (-0.52, 0.16)], None)]
        for i, (a, b) in enumerate([(-0.32, 0.05), (-0.25, 0.22), (-0.32, -0.02), (-0.25, 0.3), (-0.32, 0.12)]):
            y = -0.26 + i * 0.075
            s.append(([(a, y), (b, y)], "grey"))
        return s
    if name == "phone":
        return [(rrect(-0.24, -0.5, 0.24, 0.5, 0.06), None),
                ([(-0.06, -0.44), (0.06, -0.44)], None),
                (arc(0, 0.43, 0.035, 0.035, 0, 2 * math.pi, 16), None)]
    if name == "cup":
        return [([(-0.3, -0.2), (-0.22, 0.38), (0.22, 0.38), (0.3, -0.2), (-0.3, -0.2)], None),
                (arc(0.33, 0.05, 0.13, 0.15, -1.4, 1.6, 20), None),
                (wave_line(-0.12, -0.12, -0.3, 0, 1)[:1] + [(-0.12 + 0.04 * math.sin(i), -0.28 - i * 0.045) for i in range(6)], "grey"),
                ([(0.06 + 0.04 * math.sin(i + 1), -0.28 - i * 0.045) for i in range(6)], "grey")]
    if name == "arrow":
        body = [(-0.5 + i / 30, 0.15 * math.sin(i / 30 * math.pi) * -1) for i in range(31)]
        return [(body, None), ([(0.36, -0.1), (0.5, 0.0), (0.34, 0.1)], None)]
    if name == "arrow_down":
        body = [(0.12 * math.sin(i / 30 * math.pi), -0.5 + i / 30) for i in range(31)]
        return [(body, None), ([(-0.1, 0.36), (0.0, 0.5), (0.1, 0.36)], None)]
    if name == "cross":
        return [([(-0.5, -0.5), (0.5, 0.5)], "red"), ([(0.5, -0.5), (-0.5, 0.5)], "red")]
    if name == "circle":
        return [(arc(0, 0, 0.5, 0.42, -2.6, -2.6 + 2.2 * math.pi, 60), "red")]
    if name == "underline":
        return [(wave_line(-0.5, 0.5, 0, 0.03, 2), "red")]
    if name == "person":
        return [(arc(0, -0.34, 0.14, 0.14, 0, 2 * math.pi, 24), None),
                ([(0, -0.2), (0, 0.18)], None), ([(-0.25, -0.02), (0, -0.1), (0.25, -0.02)], None),
                ([(-0.18, 0.5), (0, 0.18), (0.18, 0.5)], None)]
    if name == "sparks":
        s = []
        for a in range(8):
            ang = a * math.pi / 4
            s.append(([(0.25 * math.cos(ang), 0.25 * math.sin(ang)), (0.5 * math.cos(ang), 0.5 * math.sin(ang))], "marker"))
        return s
    if name == "divider":
        return [([(-0.5, 0), (0.5, 0)], "grey")]
    if name == "sweat":
        return [([(0, -0.5), (0.25, 0.1), (0, 0.5), (-0.25, 0.1), (0, -0.5)], "blue")]
    if name == "chart_down":
        line = [(-0.42, -0.3), (-0.25, -0.22), (-0.12, -0.28), (0.02, -0.05), (0.15, -0.1), (0.3, 0.15), (0.44, 0.32)]
        return [([(-0.48, -0.45), (-0.48, 0.42), (0.5, 0.42)], None), (line, "red"),
                ([(0.32, 0.31), (0.45, 0.34), (0.43, 0.2)], "red")]
    if name == "robot":
        return [(rrect(-0.28, -0.42, 0.28, -0.05, 0.06), None),
                (arc(-0.12, -0.25, 0.05, 0.05, 0, 2 * math.pi, 12), "blue"), (arc(0.12, -0.25, 0.05, 0.05, 0, 2 * math.pi, 12), "blue"),
                ([(-0.1, -0.13), (0.1, -0.13)], None), ([(0, -0.42), (0, -0.52)], None), (arc(0, -0.55, 0.03, 0.03, 0, 2 * math.pi, 10), "red"),
                (rrect(-0.34, 0.0, 0.34, 0.42, 0.06), None), ([(-0.34, 0.1), (-0.5, 0.3)], None), ([(0.34, 0.1), (0.5, -0.05)], None)]
    if name == "tree":
        s = [([(0, 0.5), (0, -0.05)], None), ([(0, 0.15), (-0.2, -0.05)], None), ([(0, 0.05), (0.22, -0.12)], None)]
        s.append((arc(0, -0.2, 0.42, 0.3, 0, 2 * math.pi, 40), "green"))
        for (lx, ly) in [(-0.2, -0.25), (0.05, -0.32), (0.25, -0.18), (-0.05, -0.12), (0.15, -0.38)]:
            s.append((arc(lx, ly, 0.035, 0.035, 0, 2 * math.pi, 10), "marker"))
        return s
    if name == "card":
        return [(rrect(-0.5, -0.32, 0.5, 0.32, 0.05), None)]
    if name == "stairs":
        pts = [(-0.5, 0.4)]
        for k in range(5):
            x, y = pts[-1]
            pts += [(x, y - 0.17), (x + 0.2, y - 0.17)]
        return [(pts, None)]
    if name == "wallet":
        return [(rrect(-0.5, -0.32, 0.5, 0.36, 0.08), None),
                ([(-0.5, -0.12), (0.18, -0.12)], "grey"),
                (rrect(0.18, -0.06, 0.58, 0.2, 0.05), None),
                (arc(0.33, 0.07, 0.05, 0.05, 0, 2 * math.pi, 14), None)]
    if name == "moth":
        return [(arc(0, 0.05, 0.06, 0.28, 0, 2 * math.pi, 20), None),
                (arc(-0.25, -0.05, 0.25, 0.2, -0.3, 2 * math.pi - 0.3, 26), "grey"),
                (arc(0.25, -0.05, 0.25, 0.2, math.pi + 0.3, 3 * math.pi + 0.3, 26), "grey"),
                ([(-0.03, -0.2), (-0.15, -0.45)], None), ([(0.03, -0.2), (0.15, -0.45)], None)]
    if name == "bulb":
        s = [(arc(0, -0.12, 0.3, 0.3, 0.75 * math.pi, 2.25 * math.pi, 36), None),
             ([(-0.15, 0.25), (-0.12, 0.38), (0.12, 0.38), (0.15, 0.25)], None),
             ([(-0.12, 0.45), (0.12, 0.45)], None)]
        for a in range(5):
            ang = math.pi + a * math.pi / 4
            s.append(([(0.42 * math.cos(ang), -0.12 + 0.42 * math.sin(ang)), (0.55 * math.cos(ang), -0.12 + 0.55 * math.sin(ang))], "marker"))
        return s
    if name == "coin":
        return [(arc(0, 0, 0.5, 0.5, 0, 2 * math.pi, 36), "marker"), (arc(0, 0, 0.36, 0.36, 0, 2 * math.pi, 30), "marker")]
    raise ValueError("unknown shape " + name)

class Noise:
    def __init__(self, seed):
        r = random.Random(seed)
        self.v = [r.uniform(-1, 1) for _ in range(4096)]
    def __call__(self, i):
        return self.v[i % 4096]

def stroke_len(pts):
    return [0.0] + list(np.cumsum([math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1)]))

def partial(pts, frac):
    if frac >= 1:
        return pts
    L = stroke_len(pts)
    target = L[-1] * frac
    out = [pts[0]]
    for i in range(1, len(pts)):
        if L[i] <= target:
            out.append(pts[i])
        else:
            seg = L[i] - L[i - 1]
            k = (target - L[i - 1]) / seg if seg else 0
            out.append((pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k))
            break
    return out

def densify(pts, step=0.02):
    out = [pts[0]]
    for a, b in zip(pts, pts[1:]):
        n = max(1, int(math.dist(a, b) / step))
        for k in range(1, n + 1):
            out.append((a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n))
    return out

# ---------------------------------------------------------------- text cache
_text_cache = {}

def text_image(text, kind, size, color, max_w=None, stroke=0, stroke_color=None, align="center"):
    key = (text, kind, size, color, max_w, stroke, stroke_color)
    if key in _text_cache:
        return _text_cache[key]
    f = font(kind, size)
    lines = wrap(text, f, max_w) if max_w else text.split("\n")
    dummy = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
    lh = int(size * (1.12 if kind != "hand" else 1.0))
    widths = [dummy.textlength(l, font=f) for l in lines]
    w = int(max(widths) + 2 * stroke + 20)
    h = int(lh * len(lines) + size * 0.35 + 2 * stroke)
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for i, l in enumerate(lines):
        x = (w - widths[i]) / 2 if align == "center" else stroke + 10
        d.text((x, stroke + i * lh), l, font=f, fill=col(color) + (255,),
               stroke_width=stroke, stroke_fill=col(stroke_color or "paper") + (255,))
    _text_cache[key] = im
    return im

def wrap(text, f, max_w):
    d = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
    out = []
    for para in text.split("\n"):
        line = ""
        for word in para.split(" "):
            t = (line + " " + word).strip()
            if d.textlength(t, font=f) <= max_w or not line:
                line = t
            else:
                out.append(line)
                line = word
        out.append(line)
    return out

def paste_center(canvas, im, cx, cy, scale=1.0, alpha=1.0, rot=0.0):
    if scale <= 0.01 or alpha <= 0.01:
        return
    if abs(scale - 1) > 0.005:
        im = im.resize((max(1, int(im.width * scale)), max(1, int(im.height * scale))), Image.BILINEAR)
    if abs(rot) > 0.1:
        im = im.rotate(rot, resample=Image.BILINEAR, expand=True)
    if alpha < 0.999:
        a = im.getchannel("A").point(lambda v: int(v * alpha))
        im = im.copy()
        im.putalpha(a)
    canvas.alpha_composite(im, (int(cx - im.width / 2), int(cy - im.height / 2)))

# ---------------------------------------------------------------- paper
def make_paper(seed=3):
    rng = np.random.default_rng(seed)
    base = np.array(COLORS["paper"], dtype=np.float32)[None, None, :] * np.ones((H, W, 1), np.float32)
    grain = rng.normal(0, 4.0, (H // 4, W // 4)).astype(np.float32)
    grain = np.array(Image.fromarray(grain).resize((W, H), Image.BILINEAR))
    base += grain[..., None]
    im = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)).convert("RGBA")
    d = ImageDraw.Draw(im)
    for y in range(160, H, 64):  # notebook lines
        d.line([(0, y), (W, y)], fill=(205, 214, 230, 255), width=2)
    d.line([(110, 0), (110, H)], fill=(240, 170, 170, 255), width=3)  # margin
    return im

def make_board(seed=5):
    rng = np.random.default_rng(seed)
    base = np.array(COLORS["paper"], dtype=np.float32)[None, None, :] * np.ones((H, W, 1), np.float32)
    def blur_noise(scale, amp):
        n = rng.normal(0, 1, (max(2, H // scale), max(2, W // scale))).astype(np.float32)
        return np.array(Image.fromarray(n).resize((W, H), Image.BICUBIC)) * amp
    smudge = blur_noise(160, 7) + blur_noise(40, 3) + blur_noise(3, 2.5)
    base += smudge[..., None]
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    vign = 1 - 0.28 * (((xx - W / 2) / (W * 0.75)) ** 2 + ((yy - H / 2) / (H * 0.75)) ** 2)
    base *= vign[..., None]
    im = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)).convert("RGBA")
    # faint eraser swirls left from earlier lessons
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    r = random.Random(seed)
    for _ in range(7):
        cx, cy, rx = r.uniform(100, W - 100), r.uniform(200, H - 300), r.uniform(120, 300)
        pts = [(cx + rx * math.cos(a / 10) * (1 + 0.15 * math.sin(a / 3)), cy + rx * 0.4 * math.sin(a / 10)) for a in range(0, 130)]
        d.line(pts, fill=(255, 255, 255, 14), width=int(r.uniform(30, 70)), joint="curve")
    im.alpha_composite(layer.filter(ImageFilter.GaussianBlur(18)))
    return im

_grain = {}

def chalk_grain():
    """Static alpha mask: chalk leaves tiny gaps where the board shows through."""
    if "g" not in _grain:
        rng = np.random.default_rng(11)
        g = rng.random((H, W)).astype(np.float32)
        coarse = np.array(Image.fromarray(rng.random((H // 3, W // 3)).astype(np.float32)).resize((W, H), Image.BILINEAR))
        mask = np.clip(0.55 + 0.45 * coarse + 0.25 * (g - 0.5), 0, 1)
        mask[g < 0.12] *= 0.35
        _grain["g"] = mask
    return _grain["g"]

# ---------------------------------------------------------------- scene elements
class Ctx:
    def __init__(self, fps):
        self.fps = fps
        self.sfx = []  # (time, kind, duration)

def el_time(el):
    return float(el.get("at", 0))

def render_doodle(canvas, el, t, frame):
    at = el_time(el)
    dur = float(el.get("draw", 0.8))
    if t < at:
        return
    prog = clamp((t - at) / dur)
    cx, cy = el["x"] * W, el["y"] * H
    if "to" in el:  # fly somewhere, wobbling like a moth: {"to": [x, y], "move_at": s, "move_dur": s}
        mt = ease_in_out((t - float(el.get("move_at", at + dur))) / float(el.get("move_dur", 1.0)))
        cx += (el["to"][0] * W - cx) * mt + math.sin(t * 13) * 26 * mt
        cy += (el["to"][1] * H - cy) * mt + math.cos(t * 9) * 18 * mt
    size = el.get("size", 0.3) * W
    sx = size * el.get("sx", 1.0)
    sy = size * el.get("sy", 1.0)
    strokes = [(s["points"], s.get("color")) for s in el["strokes"]] if "strokes" in el else shape_strokes(el["shape"])
    total = sum(stroke_len(densify(p))[-1] for p, _ in strokes) or 1
    drawn = prog * total
    boil = frame // 3  # redraw jitter every 3 frames: hand-drawn "boil"
    d = ImageDraw.Draw(canvas)
    width = int(el.get("width", 9))
    seed = hash(el.get("id", el.get("shape", "x"))) & 0xFFFF
    for si, (pts, c) in enumerate(strokes):
        pts = densify(pts)
        L = stroke_len(pts)[-1]
        if drawn <= 0:
            break
        frac = clamp(drawn / L) if L else 1
        drawn -= L
        part = partial(pts, frac)
        if len(part) < 2:
            continue
        n = Noise(seed + si * 31 + boil * 7)
        jit = el.get("jitter", 3.5)
        rot = math.radians(el.get("rot", 0))
        cr, sr_ = math.cos(rot), math.sin(rot)
        P = [(cx + (x * sx * cr - y * sy * sr_) + jit * n(i * 2), cy + (x * sx * sr_ + y * sy * cr) + jit * n(i * 2 + 1)) for i, (x, y) in enumerate(part)]
        color = col(c or el.get("color", "ink"))
        light = tuple(int(v + (255 - v) * 0.45) for v in color)
        d.line([(x + 2.5, y + 1.5) for x, y in P], fill=light + (255,), width=max(2, width - 4), joint="curve")
        d.line(P, fill=color + (255,), width=width, joint="curve")
        if frac < 1 and el.get("pencil", True) and THEME["name"] == "chalk":  # chalk stick
            x, y = P[-1]
            d.polygon([(x - 6, y + 4), (x + 6, y - 6), (x + 40, y - 60), (x + 26, y - 70)], fill=(250, 250, 245, 255))
        elif frac < 1 and el.get("pencil", True):  # pencil tip
            x, y = P[-1]
            d.polygon([(x, y), (x + 28, y - 70), (x + 52, y - 58)], fill=(240, 200, 120, 255), outline=col("ink") + (255,))
            d.polygon([(x, y), (x + 9, y - 22), (x + 17, y - 19)], fill=col("ink") + (255,))

def render_text(canvas, el, t, frame):
    at = el_time(el)
    if t < at:
        return
    kind = el.get("style", "big")
    size = int(el.get("size", 120))
    color = el.get("color", "ink")
    cx, cy = el["x"] * W, el["y"] * H
    max_w = el.get("max_w", 0.84) * W
    im = text_image(el["text"], kind, size, color, max_w=max_w, stroke=el.get("stroke", 0), stroke_color=el.get("stroke_color"))
    pt = (t - at) / 0.35
    scale = ease_out_back(pt) if el.get("pop", True) else 1.0
    alpha = clamp(pt * 2)
    rot = el.get("rot", 0) + (math.sin(frame * 0.9) * 0.6 if el.get("wiggle") else 0)
    if el.get("marker"):  # highlighter stroke behind the text
        mp = ease_in_out((t - at - 0.15) / 0.4)
        if mp > 0:
            d = ImageDraw.Draw(canvas)
            w = im.width * 0.96 * mp
            h = im.height * 0.62
            x0 = cx - im.width * 0.48
            y0 = cy - h / 2 + size * 0.12
            n = Noise(frame // 3 + 11)
            poly = [(x0 + 6 * n(1), y0 + 5 * n(2)), (x0 + w + 6 * n(3), y0 - 4 + 5 * n(4)),
                    (x0 + w + 6 * n(5), y0 + h + 5 * n(6)), (x0 + 6 * n(7), y0 + h + 4 + 5 * n(8))]
            if THEME["name"] == "chalk":
                yb = cy + im.height * 0.36
                pts = [(x0 + w * k / 30, yb + 7 * math.sin(k * 1.7) + 3 * n(k)) for k in range(31)]
                d.line(pts, fill=col(el.get("marker_color", "marker")) + (255,), width=14, joint="curve")
            else:
                d.polygon(poly, fill=col(el.get("marker_color", "marker")) + (255,))
    paste_center(canvas, im, cx, cy, scale, alpha, rot)

def render_chat(canvas, el, t, frame):
    """Messages arriving one by one in a phone-like column; scrolls up."""
    x0, y_bottom = el["x"] * W, el["y"] * H
    width = el.get("w", 0.6) * W
    gap = 18
    shown = [m for m in el["messages"] if t >= float(m["at"])]
    if not shown:
        return
    f = font("big", int(el.get("size", 44)))
    d = ImageDraw.Draw(canvas)
    y = y_bottom
    top_limit = el.get("top", 0.2) * H
    for m in reversed(shown):
        age = t - float(m["at"])
        lines = wrap(m["text"], f, width - 60)
        lh = int(f.size * 1.2)
        bh = lh * len(lines) + 34
        tw = max(d.textlength(l, font=f) for l in lines) + 56
        slide = 1 - ease_out_back(age / 0.3, 1.4)
        yy = y - bh + slide * 60
        if yy < top_limit:
            break
        left = m.get("side", "left") == "left"
        bx0 = x0 - width / 2 if left else x0 + width / 2 - tw
        fill = col(m.get("color", "bubble" if left else "bubble2"))
        if THEME["name"] != "chalk":
            d.rounded_rectangle([bx0 + 5, yy + 6, bx0 + tw + 5, yy + bh + 6], 28, fill=(0, 0, 0, 40))
        d.rounded_rectangle([bx0, yy, bx0 + tw, yy + bh], 28, fill=fill + (255,), outline=col("ink") + (255,), width=4)
        for i, l in enumerate(lines):
            d.text((bx0 + 28, yy + 14 + i * lh), l, font=f, fill=col("bubble_text") + (255,))
        y = yy - gap

def render_counter(canvas, el, t, frame):
    at = el_time(el)
    if t < at:
        return
    dur = float(el.get("dur", 1.5))
    v = int(round(el.get("from", 0) + (el["to"] - el.get("from", 0)) * ease_in_out((t - at) / dur)))
    txt = f"{v}{el.get('suffix', '')}"
    size = int(el.get("size", 260))
    im = text_image(txt, "big", size, el.get("color", "red"), stroke=8, stroke_color="paper")
    bump = 1 + 0.08 * max(0.0, math.cos((t - at) * 20)) * (1 if t - at < dur else 0)
    paste_center(canvas, im, el["x"] * W, el["y"] * H, ease_out_back((t - at) / 0.3) * bump)

def render_label(canvas, el, t, frame):
    """Small persistent tag (who is speaking, disclosure, brand)."""
    at = el_time(el)
    if t < at:
        return
    f = font("big", int(el.get("size", 36)))
    d = ImageDraw.Draw(canvas)
    tw = d.textlength(el["text"], font=f)
    x, y = el["x"] * W, el["y"] * H
    pad = 22
    a = int(255 * clamp((t - at) / 0.3))
    d.rounded_rectangle([x - tw / 2 - pad, y - f.size * 0.75, x + tw / 2 + pad, y + f.size * 0.75], 40,
                        fill=col(el.get("bg", "ink")) + (a,))
    d.text((x - tw / 2, y - f.size * 0.62), el["text"], font=f, fill=col(el.get("color", "white")) + (a,))

RENDERERS = {"doodle": render_doodle, "text": render_text, "chat": render_chat,
             "counter": render_counter, "label": render_label}

# ---------------------------------------------------------------- voice
_vosk = {}

def tts(text, out_wav, scn):
    """Cached by text + voice settings: Vosk is not deterministic, and a 3D background is timed to the voice."""
    import hashlib
    cache = os.path.join(HERE, "out", "tts_cache")
    os.makedirs(cache, exist_ok=True)
    keys = {k: scn.get(k) for k in ("engine", "voice", "speaker", "speech_rate", "length_scale", "noise_scale", "noise_w", "pitch", "voice_gain")}
    h = hashlib.sha1(json.dumps([text, keys], sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:16]
    path = os.path.join(cache, h + ".npy")
    if os.path.exists(path):
        return np.load(path)
    data = _tts(text, out_wav, scn)
    np.save(path, data)
    return data

def _tts(text, out_wav, scn):
    """Voice-over for one scene. scn keys: engine (piper|vosk), voice, speaker, length_scale,
    noise_scale, noise_w, pitch (1.0 = as is; 1.04 = a bit brighter, same tempo), voice_gain."""
    engine = scn.get("engine", "piper")
    if engine == "vosk":
        from vosk_tts import Model, Synth
        key = scn.get("voice", "vosk-model-tts-ru-0.9-multi")
        if key not in _vosk:
            _vosk[key] = Synth(Model(model_path=os.path.join(HERE, "voices", key)))
        text = text.replace("«", "").replace("»", "").replace("—", ",").replace("–", ",").replace("\"", "")
        _vosk[key].synth(text, out_wav, speaker_id=int(scn.get("speaker", 4)),
                         speech_rate=float(scn.get("speech_rate", 1.1)))
    else:
        model = os.path.join(HERE, "voices", scn.get("voice", "ru_RU-denis-medium") + ".onnx")
        subprocess.run([sys.executable, "-m", "piper", "-m", model, "-f", out_wav,
                        "--length-scale", str(scn.get("length_scale", 0.88)),
                        "--noise-scale", str(scn.get("noise_scale", 0.667)),
                        "--noise-w-scale", str(scn.get("noise_w", 0.8)),
                        "--sentence-silence", "0.12"],
                       input=text.encode("utf-8"), check=True, capture_output=True)
    pitch = float(scn.get("pitch", 1.0))
    filters = []
    if abs(pitch - 1) > 0.001:
        with wave.open(out_wav) as w:
            in_sr = w.getframerate()
        filters.append(f"asetrate={int(in_sr * pitch)},aresample={SR},atempo={1 / pitch:.5f}")
    # light presence boost + compression: sounds closer and more energetic
    filters.append("highpass=f=90,equalizer=f=3000:t=q:w=1:g=3,acompressor=threshold=-20dB:ratio=3:attack=5:release=80")
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", out_wav, "-af", ",".join(filters), "-ac", "1", "-ar", str(SR),
                          "-f", "s16le", "-"], capture_output=True, check=True).stdout
    data = np.frombuffer(raw, np.int16).astype(np.float32) / 32768
    peak = float(np.max(np.abs(data))) or 1.0
    return (data / peak * 0.85 * float(scn.get("voice_gain", 1.0))).astype(np.float32)

# ---------------------------------------------------------------- procedural audio
def env(n, a=0.005, r=0.2):
    t = np.arange(n) / SR
    e = np.minimum(1, t / a) * np.exp(-t / r)
    return e

def synth_music(total, bpm, rng, key_root=220.0):
    n = int(total * SR)
    out = np.zeros(n, np.float32)
    beat = 60.0 / bpm
    scale = [0, 3, 5, 7, 10, 12, 15]  # minor pentatonic + octave
    chords = [[0, 7, 15], [-4, 3, 12], [-7, 0, 8], [-2, 5, 14]]  # i - VI - iv(ish) - VII
    t_all = np.arange(n) / SR
    step = 0
    tt = 0.0
    while tt < total:
        i0 = int(tt * SR)
        bar = int(tt / (beat * 4)) % 4
        # soft kick on 1 and 3
        if step % 4 in (0, 2):
            m = int(0.25 * SR)
            k = np.arange(m) / SR
            f = 50 + 70 * np.exp(-k * 30)
            kick = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-k * 14) * 0.55
            out[i0:i0 + m] += kick[: max(0, min(m, n - i0))]
        # hat on off-beats
        if step % 2 == 1:
            m = int(0.05 * SR)
            hat = rng.normal(0, 1, m) * env(m, 0.001, 0.012) * 0.07
            hat = np.diff(hat, prepend=0)
            out[i0:i0 + m] += hat[: max(0, min(m, n - i0))]
        # pluck melody on 8ths
        for half in (0, 0.5):
            if rng.random() < 0.55:
                semi = chords[bar][rng.integers(0, 3)] + (12 if rng.random() < 0.3 else 0)
                fr = key_root * 2 ** (semi / 12)
                m = int(0.5 * SR)
                k = np.arange(m) / SR
                pl = (np.sin(2 * np.pi * fr * k) + 0.3 * np.sin(4 * np.pi * fr * k)) * env(m, 0.003, 0.16) * 0.12
                j = i0 + int(half * beat * SR)
                if j < n:
                    out[j:j + m] += pl[: min(m, n - j)]
        step += 1
        tt += beat
    # pad: chord per bar
    bar_len = beat * 4
    for b in range(int(total / bar_len) + 1):
        i0 = int(b * bar_len * SR)
        m = int(bar_len * SR)
        k = np.arange(m) / SR
        pad = np.zeros(m)
        for semi in chords[b % 4]:
            fr = key_root / 2 * 2 ** (semi / 12)
            pad += np.sin(2 * np.pi * fr * k + np.sin(2 * np.pi * 0.3 * k))
        pad *= np.minimum(1, k / 0.4) * np.minimum(1, (bar_len - k) / 0.4) * 0.035
        e = min(m, n - i0)
        if e > 0:
            out[i0:i0 + e] += pad[:e]
    return out

def sfx(kind, dur, rng):
    if kind == "scratch":  # pencil on paper: band noise with stroke-rate amplitude wobble
        m = int(dur * SR)
        nz = rng.normal(0, 1, m)
        nz = np.diff(np.diff(nz, prepend=0), prepend=0)  # tilt to high freqs
        k = np.arange(m) / SR
        am = 0.5 + 0.5 * np.abs(np.sin(2 * np.pi * 5.5 * k + rng.random() * 3))
        fade = np.minimum(1, np.minimum(k / 0.03, (dur - k) / 0.05))
        return (nz * am * fade * 0.035).astype(np.float32)
    if kind == "pop":
        m = int(0.12 * SR)
        k = np.arange(m) / SR
        f = 900 * np.exp(-k * 25) + 250
        return (np.sin(2 * np.pi * np.cumsum(f) / SR) * env(m, 0.002, 0.04) * 0.35).astype(np.float32)
    if kind == "ding":
        m = int(0.5 * SR)
        k = np.arange(m) / SR
        s = np.sin(2 * np.pi * 1318 * k) + 0.5 * np.sin(2 * np.pi * 1976 * k)
        return (s * env(m, 0.002, 0.12) * 0.16).astype(np.float32)
    if kind == "tick":
        m = int(0.03 * SR)
        k = np.arange(m) / SR
        return (np.sin(2 * np.pi * 2400 * k) * env(m, 0.001, 0.006) * 0.2).astype(np.float32)
    if kind == "whoosh":
        m = int(0.35 * SR)
        k = np.arange(m) / SR
        nz = rng.normal(0, 1, m)
        nz = np.convolve(nz, np.ones(12) / 12, "same")
        e = np.sin(np.pi * k / 0.35) ** 2
        return (nz * e * 0.25).astype(np.float32)
    if kind == "boing":  # comic "fail" sound
        m = int(0.6 * SR)
        k = np.arange(m) / SR
        f = 220 * (1 - 0.5 * k / 0.6) * (1 + 0.06 * np.sin(2 * np.pi * 14 * k))
        return (np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * env(m, 0.005, 0.25) * 0.08).astype(np.float32)
    raise ValueError(kind)

def mix_into(buf, clip, t):
    i = int(t * SR)
    if i >= len(buf):
        return
    e = min(len(clip), len(buf) - i)
    buf[i:i + e] += clip[:e]

# ---------------------------------------------------------------- subtitles
def subtitle_chunks(text, t0, dur, words_per_chunk=4):
    words = text.split()
    chunks = [" ".join(words[i:i + words_per_chunk]) for i in range(0, len(words), words_per_chunk)]
    total = sum(len(c) + 3 for c in chunks)
    out, t = [], t0
    for c in chunks:
        d = dur * (len(c) + 3) / total
        out.append((t, t + d, c))
        t += d
    return out

def render_subtitle(canvas, subs, t):
    for a, b, txt in subs:
        if a <= t < b:
            im = text_image(txt, "sub", 54, "white", max_w=W * 0.8)
            sc = 1 + 0.06 * (1 - ease_out_back((t - a) / 0.2))
            pill = Image.new("RGBA", (im.width + 36, im.height + 10), (0, 0, 0, 0))
            ImageDraw.Draw(pill).rounded_rectangle([0, 0, pill.width - 1, pill.height - 1], 30, fill=(30, 30, 34, 215))
            pill.alpha_composite(im, (18, 12))
            paste_center(canvas, pill, W / 2, H * 0.765, sc)
            return

# ---------------------------------------------------------------- main
def build(scn_path, out_path, preview=False, timeline_out=None):
    scn = json.load(open(scn_path, encoding="utf-8"))
    apply_theme(scn.get("theme"))
    fps = int(scn.get("fps", 30))
    voice = scn.get("voice", "ru_RU-denis-medium")
    rng = np.random.default_rng(scn.get("seed", 7))
    tmp = tempfile.mkdtemp(prefix="oa_short_")

    # 1) voice per scene -> scene durations
    timeline, t = [], 0.0
    voice_clips = []
    subs = []
    for i, s in enumerate(scn["scenes"]):
        vo = None
        if s.get("say") and scn.get("voiceover", True):
            vo = tts(s.get("say_tts", s["say"]), os.path.join(tmp, f"vo{i}.wav"), scn)
        lead = float(s.get("voice_at", 0.15))
        vdur = len(vo) / SR if vo is not None else 0
        dur = max(float(s.get("min_dur", 2.0)), lead + vdur + float(s.get("tail", 0.35)))
        timeline.append((t, dur, s))
        if vo is not None:
            voice_clips.append((t + lead, vo))
        if s.get("say") and s.get("subs", True):
            subs += subtitle_chunks(s.get("sub", s["say"]), t + lead, vdur if vdur else dur - lead)
        t += dur
    total = t
    print(f"duration {total:.1f}s, {len(timeline)} scenes")
    if timeline_out:
        json.dump({"fps": fps, "total": total, "scenes": [[st, dur] for st, dur, _ in timeline]}, open(timeline_out, "w"))
        print("timeline", timeline_out)
        return

    # 2) audio: music + voice (with ducking) + sfx
    music = synth_music(total + 1, scn.get("bpm", 104), rng)[: int(total * SR)]
    voice_bus = np.zeros(int(total * SR), np.float32)
    for st, clip in voice_clips:
        mix_into(voice_bus, clip * 0.95, st)
    vol = np.convolve(np.abs(voice_bus), np.ones(4410) / 4410, "same")
    duck = 1 - 0.6 * np.clip(vol * 12, 0, 1)
    fx = np.zeros_like(voice_bus)
    for (st, dur, s) in timeline:
        mix_into(fx, sfx("whoosh", 0, rng), max(0, st - 0.12))
        for el in s.get("elements", []):
            a = st + el_time(el)
            ty = el["type"]
            if ty == "doodle":
                mix_into(fx, sfx("scratch", float(el.get("draw", 0.8)), rng), a)
            elif ty == "text":
                mix_into(fx, sfx("pop", 0, rng), a)
            elif ty == "chat":
                for m in el["messages"]:
                    mix_into(fx, sfx("ding", 0, rng), st + float(m["at"]))
            elif ty == "counter":
                d = float(el.get("dur", 1.5))
                for k in range(int(el["to"] - el.get("from", 0))):
                    frac = (k + 1) / (el["to"] - el.get("from", 0))
                    # invert ease to find tick time roughly
                    mix_into(fx, sfx("tick", 0, rng), a + d * (0.15 + 0.7 * frac))
            for extra in el.get("sfx", []):
                mix_into(fx, sfx(extra, 0, rng), a)
    master = music * duck * scn.get("music_volume", 0.8) + voice_bus + fx
    master = np.tanh(master * 1.1) * 0.9
    fade = np.minimum(1, np.minimum(np.arange(len(master)) / (0.05 * SR), (len(master) - np.arange(len(master))) / (0.6 * SR)))
    master *= fade
    audio_path = os.path.join(tmp, "mix.wav")
    with wave.open(audio_path, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.clip(master, -1, 1) * 32767).astype(np.int16).tobytes())

    # 3) video frames -> ffmpeg
    paper = make_board() if THEME["name"] == "chalk" else make_paper()
    bg_frames = scn.get("bg_frames")
    if bg_frames and not os.path.isabs(bg_frames):
        bg_frames = os.path.join(os.path.dirname(os.path.abspath(scn_path)), bg_frames)
    nframes = int(total * fps)
    if preview:
        out_dir = out_path
        os.makedirs(out_dir, exist_ok=True)
    else:
        os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
        ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
                               "-s", f"{W}x{H}", "-r", str(fps), "-i", "-", "-i", audio_path,
                               "-c:v", "libx264", "-preset", "slow", "-crf", "25", "-maxrate", "2500k", "-bufsize", "5000k", "-pix_fmt", "yuv420p",
                               "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", "-shortest", out_path],
                              stdin=subprocess.PIPE)
    persistent = scn.get("overlay", [])
    preview_times = set()
    if preview:
        for (st, dur, s) in timeline:
            for k in (0.3, 0.65, 0.95):
                preview_times.add(int((st + dur * k) * fps))
    for fr in range(nframes):
        if preview and fr not in preview_times:
            continue
        tsec = fr / fps
        idx = max(i for i, (st, _, _) in enumerate(timeline) if st <= tsec + 1e-9)
        st, dur, s = timeline[idx]
        lt = tsec - st
        if fr < 2 and not preview:  # poster frame: the finished first scene, so feeds show a real thumbnail
            lt = dur * 0.85
        if bg_frames:
            canvas = Image.open(os.path.join(bg_frames, f"f{fr:05d}.jpg")).convert("RGBA").resize((W, H))
        else:
            canvas = paper.copy()
        if THEME["name"] == "chalk":
            layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            for el in s.get("elements", []):
                RENDERERS[el["type"]](layer, el, lt, fr)
            a = np.asarray(layer).copy()
            a[..., 3] = (a[..., 3].astype(np.float32) * chalk_grain()).astype(np.uint8)
            canvas.alpha_composite(Image.fromarray(a))
        else:
            for el in s.get("elements", []):
                RENDERERS[el["type"]](canvas, el, lt, fr)
        # gentle push-in camera per scene (off for rendered 3D backgrounds: they have their own camera)
        z = 1 + 0.035 * ease_in_out(lt / dur) if scn.get("camera", not bg_frames) else 1
        if z > 1.001:
            cw, ch = W / z, H / z
            canvas = canvas.crop((int((W - cw) / 2), int((H - ch) / 2), int((W + cw) / 2), int((H + ch) / 2))).resize((W, H), Image.BILINEAR)
        for el in persistent:
            RENDERERS[el["type"]](canvas, el, tsec, fr)
        render_subtitle(canvas, subs, tsec)
        # quick flash-wipe at scene start
        if lt < 0.12 and idx > 0 and scn.get("transition", "none" if bg_frames else "flash") == "flash":
            a = 1 - lt / 0.12
            flash = (255, 255, 255, 255) if THEME["name"] != "chalk" else COLORS["paper"] + (255,)
            canvas = Image.blend(canvas, Image.new("RGBA", (W, H), flash), a * 0.55)
        rgb = canvas.convert("RGB")
        if preview:
            rgb.save(os.path.join(out_dir, f"t{tsec:05.2f}_s{idx + 1:02d}.png"))
        else:
            ff.stdin.write(rgb.tobytes())
        if fr % 60 == 0:
            print(f"  frame {fr}/{nframes}", flush=True)
    if not preview:
        ff.stdin.close()
        ff.wait()
        print("wrote", out_path)
        write_poster(scn, timeline, paper, bg_frames, fps, os.path.splitext(out_path)[0] + ".jpg")
    else:
        files = sorted(f for f in os.listdir(out_dir) if f.startswith("t") and f.endswith(".png"))
        thumbs = [Image.open(os.path.join(out_dir, f)).resize((270, 480)) for f in files]
        cols = 6
        sheet = Image.new("RGB", (cols * 280, ((len(thumbs) + cols - 1) // cols) * 490), "black")
        for i, t in enumerate(thumbs):
            sheet.paste(t, ((i % cols) * 280, (i // cols) * 490))
        sheet.save(os.path.join(out_dir, "contact_sheet.png"))
        print("contact sheet", os.path.join(out_dir, "contact_sheet.png"))

def write_poster(scn, timeline, paper, bg_frames, fps, path):
    """Cover image for feeds and players: one finished scene frame (scenario "poster": {"scene", "at"}),
    optionally without its own texts and with one big hook line ("text") so it reads in a small tile."""
    cfg = scn.get("poster", {})
    idx = int(cfg.get("scene", 0))
    st, dur, s = timeline[idx]
    lt = dur * float(cfg.get("at", 0.95))
    fr = int((st + lt) * fps)
    hook = cfg.get("text")
    hide = cfg.get("hide", ["text", "label", "chat", "counter"] if hook else [])
    elements = [e for e in s.get("elements", []) if e["type"] not in hide]
    if bg_frames:
        canvas = Image.open(os.path.join(bg_frames, f"f{fr:05d}.jpg")).convert("RGBA").resize((W, H))
    else:
        canvas = paper.copy()
    target = Image.new("RGBA", (W, H), (0, 0, 0, 0)) if THEME["name"] == "chalk" else canvas
    for el in elements:
        RENDERERS[el["type"]](target, el, lt, fr)
    if hook:
        style = {"type": "text", "text": hook, "style": "big", "size": int(cfg.get("size", 128)), "x": 0.5,
                 "y": float(cfg.get("y", 0.2)), "at": -10, "max_w": 0.9, "pop": False}
        style.update(cfg.get("style", {}))
        RENDERERS["text"](target, style, 0, fr)
    if THEME["name"] == "chalk":
        a = np.asarray(target).copy()
        a[..., 3] = (a[..., 3].astype(np.float32) * chalk_grain()).astype(np.uint8)
        canvas.alpha_composite(Image.fromarray(a))
    for el in scn.get("overlay", []):
        RENDERERS[el["type"]](canvas, el, 99, fr)
    # light enough for a feed tile (~60-120 KB): 720x1280 progressive JPEG
    canvas.convert("RGB").resize((720, 1280), Image.LANCZOS).save(path, quality=80, optimize=True, progressive=True)
    print("poster", path)

if __name__ == "__main__":
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    # --timeline: only write scene start/duration json to out_path (to time a 3D background, see bg3d/)
    tl = "--timeline" in sys.argv
    build(sys.argv[1], sys.argv[2], preview="--preview" in sys.argv, timeline_out=sys.argv[2] if tl else None)
