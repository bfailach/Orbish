#!/usr/bin/env python3
"""Draws the README's banner, feature grid and roadmap as SVG, in the style of
the app, in a dark and a light version.

Text is turned into paths with the app's own font (Schibsted Grotesk), so the
images look the same on every machine and GitHub needs no web fonts.

    python3 tools/readme_art.py          # writes docs/images/*.svg

Requires fontTools and brotli (pip install fonttools brotli).
"""

import base64
import math
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "windows" / "web"
OUT = ROOT / "docs" / "images"


# --- Text as paths -------------------------------------------------------------

class Face:
    def __init__(self, weight):
        self.font = instantiateVariableFont(TTFont(WEB / "fonts" / "schibsted.woff2"), {"wght": weight})
        self.glyphs = self.font.getGlyphSet()
        self.cmap = self.font.getBestCmap()
        self.upm = self.font["head"].unitsPerEm
        self.hmtx = self.font["hmtx"]

    def width(self, text, size, tracking=0.0):
        return sum(self.hmtx[self.cmap[ord(c)]][0] for c in text) * size / self.upm + tracking * max(0, len(text) - 1)

    def path(self, text, x, y, size, anchor="start", tracking=0.0):
        w = self.width(text, size, tracking)
        x -= {"start": 0, "middle": w / 2, "end": w}[anchor]
        scale = size / self.upm
        pen = SVGPathPen(self.glyphs, ntos=lambda v: f"{v:.1f}".rstrip("0").rstrip("."))
        for c in text:
            name = self.cmap[ord(c)]
            self.glyphs[name].draw(TransformPen(pen, (scale, 0, 0, -scale, x, y)))
            x += self.hmtx[name][0] * scale + tracking
        return pen.getCommands()


REGULAR, MEDIUM = Face(400), Face(600)


def text(s, x, y, size, fill, face=REGULAR, anchor="start", tracking=0.0, halo=None):
    outline = f' stroke="{halo}" stroke-width="6" stroke-linejoin="round" paint-order="stroke"' if halo else ""
    return f'<path d="{face.path(s, x, y, size, anchor, tracking)}" fill="{fill}"{outline}/>'


# --- Palettes: the black of the app and the light of the orb (windows/web/shop.js) ---

THEMES = {
    "dark": dict(
        bg="#08070d", card="#121019", outline="#2a2636", box="#1b1826", grid="#1d1a28",
        text="#ffffff", secondary="#a3a5b1", faint="#7b7d8a", rest="#8b8d9b", edge="#3d3a4c",
        lit="#9a8cff", veil=(("#40209a", 0.55), ("#b5359f", 0.34)),
        colors=("#9a8cff", "#c77dff", "#f06ab8", "#ff8f8a", "#ffb27a"),
    ),
    "light": dict(
        bg="#f7f5fc", card="#ffffff", outline="#e3dff0", box="#f4f1fb", grid="#e8e4f3",
        text="#15121f", secondary="#5b5869", faint="#777386", rest="#8f8ba0", edge="#c8c3d8",
        lit="#6a4fe0", veil=(("#9a8cff", 0.35), ("#ff9fc0", 0.35)),
        colors=("#6a4fe0", "#9a35cc", "#cf2f86", "#d8485a", "#c2611c"),
    ),
}


def svg(width, height, label, body, defs=""):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}" '
            f'role="img" aria-label="{label}"><title>{label}</title><defs>{defs}</defs>{"".join(body)}</svg>')


# --- Banner ---------------------------------------------------------------------

# The happy face and the curve of the glass, as in windows/web/stage.js.
HAPPY = [(4, ["..##.......##..", ".#..#.....#..#."]), (10, ["..#.........#..", "...##.....##...", ".....#####....."])]


def face_path():
    radius, cell, aside, half = 1.6, 0.135, 0.12, 0.135 * 0.42
    distance, tilt, zoom = math.hypot(11, 0.3), math.atan2(0.3, 11), 95 / 36 / 0.84

    def project(x, z):
        y = math.sqrt(radius ** 2 - x ** 2 - z ** 2)
        up = z * math.cos(tilt) - y * math.sin(tilt)
        near = y * math.cos(tilt) + z * math.sin(tilt)
        scale = zoom / (distance - near) * 1000
        return f"{500 + x * scale:.1f} {500 - up * scale:.1f}"

    out = []
    for top, rows in HAPPY:
        for r, row in enumerate(rows):
            for c, lit in enumerate(row):
                if lit == "#":
                    cx, cz = (c - 7) * cell + aside, (7 - top - r) * cell
                    corners = ((-half, half), (half, half), (half, -half), (-half, -half))
                    out.append("M" + "L".join(project(cx + dx, cz + dz) for dx, dz in corners) + "Z")
    return "".join(out)


def banner_svg(t):
    width, height = 1500, 500
    (cool, a), (warm, b) = t["veil"]
    orb = base64.b64encode((WEB / "orb-dawn.webp").read_bytes()).decode()
    defs = (f'<radialGradient id="cool"><stop offset="0" stop-color="{cool}" stop-opacity="{a}"/><stop offset="1" stop-color="{cool}" stop-opacity="0"/></radialGradient>'
            f'<radialGradient id="warm"><stop offset="0" stop-color="{warm}" stop-opacity="{b}"/><stop offset="1" stop-color="{warm}" stop-opacity="0"/></radialGradient>'
            f'<clipPath id="card"><rect width="{width}" height="{height}" rx="28"/></clipPath>')
    return svg(width, height, "Orbish: learn a language by speaking it", [
        f'<g clip-path="url(#card)"><rect width="{width}" height="{height}" fill="{t["bg"]}"/>',
        '<ellipse cx="300" cy="150" rx="620" ry="430" fill="url(#cool)"/><ellipse cx="520" cy="520" rx="640" ry="330" fill="url(#warm)"/>',
        f'<svg x="130" y="45" width="410" height="410" viewBox="0 0 1000 1000"><image width="1000" height="1000" href="data:image/webp;base64,{orb}"/>',
        f'<path d="{face_path()}" fill="#f4f9ff"/></svg>',
        text("orbish", 600, 282, 176, t["text"], MEDIUM, tracking=-7),
        text("Learn a language by speaking it", 612, 352, 35, t["secondary"]),
        "</g>"], defs)


# --- Icons: stroke drawings in an 18 x 18 box ------------------------------------

def icon(name, colour):
    s = f'fill="none" stroke="{colour}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"'
    line = lambda d: f'<path d="{d}" {s}/>'
    dot = lambda x, y, r=1.4: f'<circle cx="{x}" cy="{y}" r="{r}" fill="{colour}"/>'
    ring = lambda x, y, r: f'<circle cx="{x}" cy="{y}" r="{r}" {s}/>'
    return {
        "mic": line("M9 1.8A2.6 2.6 0 0 0 6.4 4.4V8.4A2.6 2.6 0 0 0 11.6 8.4V4.4A2.6 2.6 0 0 0 9 1.8ZM3.6 8.2A5.4 5.4 0 0 0 14.4 8.2M9 13.6V16.4"),
        "fix": line("M2 5H10M2 13H6.5M9 13L11.5 15.5L16 10.5M1.4 5H10.6") + line("M13 5H16"),
        "path": line("M3.6 14H7L11 9H13.2M11 9L8 4.5") + ring(2.6, 14, 1.5) + dot(7.4, 3.6, 1.9) + ring(15, 9, 1.8),
        "book": line("M9 4.5C7 3 4.5 2.8 2 3V14C4.5 13.8 7 14 9 15.5C11 14 13.5 13.8 16 14V3C13.5 2.8 11 3 9 4.5ZM9 4.5V15.5"),
        "card": f'<rect x="2" y="5.5" width="11" height="10" rx="2" {s}/>' + line("M6 2.5H14A2 2 0 0 1 16 4.5V12"),
        "again": line("M15 9A6 6 0 1 1 13 4.5M13.4 1.6V4.8H10.2") + dot(9, 9, 1.7),
        "tone": line("M2 4H6.5M8.5 9.5L12 3.5M2 11L4.2 14.5L6.5 10.5M11.5 10L15.5 15"),
        "memory": line("M3 3H15A1.3 1.3 0 0 1 16.3 4.3V11.7A1.3 1.3 0 0 1 15 13H9L5.5 16V13H3A1.3 1.3 0 0 1 1.7 11.7V4.3A1.3 1.3 0 0 1 3 3Z") + dot(5.8, 8) + dot(9, 8) + dot(12.2, 8),
        "lock": f'<rect x="3" y="8" width="12" height="8" rx="2" {s}/>' + line("M5.7 8V5.3A3.3 3.3 0 0 1 12.3 5.3V8") + dot(9, 12),
        "spark": f'<path d="M9 1.5Q9.8 8.2 16.5 9Q9.8 9.8 9 16.5Q8.2 9.8 1.5 9Q8.2 8.2 9 1.5Z" fill="{colour}"/>',
    }[name]


# --- Feature grid ---------------------------------------------------------------

FEATURES = [
    ("mic", "Talk with Orby", ["About anything, or act out", "an everyday situation."], "ITALIAN · FRENCH · CHINESE"),
    ("fix", "Corrections", ["See what was wrong and why,", "then say it again."], "WHILE YOU TALK"),
    ("path", "40 lessons", ["One path for each language,", "with topics branching off."], "A0 · A1 · A2 · B1 · B2"),
    ("book", "60 stories", ["Listen, read along, then tell", "it in your own words."], "IN EACH LANGUAGE"),
    ("card", "Spoken review", ["Say the answer aloud. Cards", "return just in time."], "1 · 3 · 7 · 16 · 35 · 80 DAYS"),
    ("again", "Mistake practice", ["What keeps going wrong gets", "exercises of its own."], "4 OF 5 TO PASS"),
    ("tone", "Mandarin tones", ["Your pitch beside Orby's,", "syllable by syllable."], "PINYIN · PITCH"),
    ("memory", "Orby remembers", ["Your dog, your work, your", "plans for Saturday."], "YOURS TO EDIT"),
    ("lock", "On your PC", ["The model, the voices and the", "listening all run locally."], "NO ACCOUNT · NO KEY"),
    ("spark", "Sparks", ["Learning earns them, and", "they buy looks for Orby."], "NO REAL MONEY"),
]


def features_svg(t):
    tile, gap, cols = 284, 20, 5
    body = []
    for i, (name, title, lines, tag) in enumerate(FEATURES):
        colour = t["colors"][i % cols]
        body += [
            f'<g transform="translate({i % cols * (tile + gap)} {i // cols * (tile + gap)})">',
            f'<rect x="0.5" y="0.5" width="{tile - 1}" height="{tile - 1}" rx="28" fill="{t["card"]}" stroke="{t["outline"]}"/>',
            f'<circle cx="60" cy="60" r="26" fill="{colour}" opacity="0.28" filter="url(#glow)"/>',
            f'<rect x="28" y="28" width="64" height="64" rx="20" fill="{t["box"]}" stroke="{t["outline"]}"/>',
            f'<g transform="translate(60 60) scale(1.9) translate(-9 -9)">{icon(name, colour)}</g>',
            text(title, 28, 142, 24, t["text"], MEDIUM, tracking=-0.5),
            *(text(line, 28, 175 + j * 24, 17, t["secondary"]) for j, line in enumerate(lines)),
            f'<circle cx="32" cy="{tile - 37}" r="3.5" fill="{colour}"/>',
            text(tag, 44, tile - 32, 12.5, t["faint"], tracking=0.7),
            "</g>"]
    label = "Orbish features: " + ", ".join(f[1] for f in FEATURES)
    return svg(cols * tile + (cols - 1) * gap, 2 * tile + gap, label, body,
               '<filter id="glow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="9"/></filter>')


# --- Roadmap, drawn like the map of the lessons ------------------------------------

COLS = {"shipped": 190, "now": 430, "next": 640, "then": 900, "later": 1160, "end": 1385}
ROWS = [165, 295, 425, 555]
MID = (ROWS[0] + ROWS[-1]) / 2
LANES = [  # theme, then what is shipped, next, then and later, each with a detail
    ("WORDS", ("60 stories", "in each language"), ("Click any word", "meaning, sound, new card"), ("Your card list", "search, edit, add"), ("C1", "lessons and stories")),
    ("CORRECTION", ("Corrections", "and mistake practice"), ("Everyday speech", "fewer false alarms"), ("Ask why", "with two examples"), ("Grammar pages", "linked to lessons")),
    ("MEMORY", ("Orby remembers", "you and your plans"), ("Conversation history", "kept on your PC"), ("Listening cards", "hear it, say what it means"), ("Adaptive reviews", "instead of fixed days")),
    ("SPEECH", ("Voices, listening", "both on your PC"), ("Faster listening", "in long answers"), ("Daily reminder", "in Windows"), ("Pronunciation", "single sounds, a trial")),
]


def roadmap_svg(t):
    width, height = 1500, 680
    halo = t["bg"]
    body = [f'<rect width="{width}" height="{height}" rx="28" fill="{t["bg"]}"/>']
    for label, key in (("SHIPPED", "shipped"), ("NOW", "now"), ("NEXT", "next"), ("THEN", "then"), ("LATER", "later"), ("PUBLIC RELEASE", "end")):
        body += [f'<path d="M{COLS[key]} 58V{height - 72}" stroke="{t["grid"]}"/>',
                 text(label, COLS[key], 42, 13, t["text"] if key == "now" else t["faint"], anchor="middle", tracking=1.2)]

    def track(x1, y1, x2, y2, stroke, extra=""):
        # Straight, then diagonal, then straight, as between two lessons.
        slope = min(abs(y2 - y1) * 0.5, (x2 - x1) * 0.7)
        a = (x1 + x2 - slope) / 2
        return f'<path d="M{x1} {y1}H{a:.1f}L{a + slope:.1f} {y2}H{x2}" fill="none" stroke="{stroke}" stroke-width="2" stroke-linejoin="round" {extra}/>'

    nodes = []
    for (name, *steps), y, colour in zip(LANES, ROWS, t["colors"]):
        xs = [COLS[k] for k in ("shipped", "next", "then", "later")]
        body.append(text(name, 36, y + 4.5, 12, t["faint"], tracking=1.0))
        body.append(track(xs[0], y, COLS["now"], MID, colour))
        body.append(track(COLS["now"], MID, xs[1], y, t["edge"]))
        body.append(track(xs[1], y, xs[3], y, t["edge"]))
        body.append(track(xs[3], y, COLS["end"], MID, t["edge"], 'stroke-dasharray="2 7" stroke-linecap="round"'))
        for i, (x, (title, detail)) in enumerate(zip(xs, steps)):
            if i == 0:
                nodes += [f'<circle cx="{x}" cy="{y}" r="18" fill="{colour}" opacity="0.5" filter="url(#glow)"/>',
                          f'<circle cx="{x}" cy="{y}" r="12" fill="{colour}"/>',
                          f'<path d="M{x - 4.5} {y}L{x - 1.2} {y + 3.6}L{x + 5} {y - 3.8}" fill="none" stroke="{t["bg"]}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>']
            else:
                nodes.append(f'<circle cx="{x}" cy="{y}" r="9" fill="{t["bg"]}" stroke="{t["rest"]}" stroke-width="2"/>')
            nodes += [text(title, x, y - 40, 18, t["text"], MEDIUM, "middle", halo=halo),
                      text(detail, x, y - 21, 14, t["secondary"], anchor="middle", halo=halo)]
    for key, title, lines in (("now", "0.26", ["you are here"]), ("end", "For everyone", ["signed, licensed,", "easy to update"])):
        x = COLS[key]
        lit = t["lit"] if key == "now" else t["rest"]
        if key == "now":
            nodes.append(f'<circle cx="{x}" cy="{MID}" r="24" fill="{lit}" opacity="0.4" filter="url(#glow)">'
                         '<animate attributeName="opacity" values="0.25;0.65;0.25" dur="2.4s" repeatCount="indefinite"/></circle>')
        nodes += [f'<circle cx="{x}" cy="{MID}" r="17" fill="{t["bg"]}" stroke="{lit}" stroke-width="2"/>',
                  f'<circle cx="{x}" cy="{MID}" r="10" fill="{lit}"/>',
                  text(title, x, MID + 44, 18, t["text"], MEDIUM, "middle", halo=halo),
                  *(text(line, x, MID + 64 + i * 18, 14, t["secondary"], anchor="middle", halo=halo) for i, line in enumerate(lines))]
    body += nodes
    body.append(text("Ideas, not promises: the order may change.", width - 40, height - 30, 14, t["faint"], anchor="end"))
    return svg(width, height, "Orbish roadmap: what is shipped in 0.26, and ideas for next, then and later", body,
               '<filter id="glow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="7"/></filter>')


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for mode, theme in THEMES.items():
        for name, draw in (("banner", banner_svg), ("features", features_svg), ("roadmap", roadmap_svg)):
            (OUT / f"{name}-{mode}.svg").write_text(draw(theme), encoding="utf-8")
    print("Wrote banner, features and roadmap to", OUT.relative_to(ROOT))


if __name__ == "__main__":
    main()
