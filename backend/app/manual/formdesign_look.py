"""The colours, type and page size of a FormDesign Brand or template, read the way FormDesign 0.99 reads them (its templates/spec.py and _themes.json, Apache-2.0)."""
from __future__ import annotations

import re

ROLES = ("ink", "paper", "accent", "accent2", "muted", "tint", "dark", "light")
HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
UNITS = {"pt": 1.0, "px": 1.0, "mm": 72 / 25.4, "in": 72.0, "cm": 72 / 2.54, "pc": 12.0}
PAGES = {"letter": (612, 792), "legal": (612, 1008), "tabloid": (792, 1224), "a3": (841.89, 1190.55), "a4": (595.28, 841.89), "a5": (419.53, 595.28), "a6": (297.64, 419.53),
         "b5": (498.9, 708.66), "digest": (396, 612), "trade": (432, 648)}
PAGE_LEAST, PAGE_MOST = 144, 2400
FIRST = "editorial"
THEMES = {
    "editorial": ("#1b1a1f #ffffff #d9481c #2b4c7e #6e6a66 #f4efe7 #1b1a1f #faf8f4", "Playfair Display", "Bold", "Newsreader", "Regular"),
    "swiss": ("#111111 #ffffff #e30613 #0057b8 #737373 #f2f2f2 #111111 #ffffff", "Inter Tight", "Bold", "Inter", "Regular"),
    "modern-serif": ("#22201c #fbf8f2 #c2410c #3f6212 #7a7268 #efe7da #22201c #fbf8f2", "Fraunces", "Black", "Source Serif 4", "Regular"),
    "classic": ("#1f1d1a #fdfbf6 #7f1d1d #1e3a5f #77716a #f1ebdf #1f1d1a #fdfbf6", "Libre Baskerville", "Bold", "EB Garamond", "Regular"),
    "bold-sans": ("#0d0d0d #ffffff #ff4d1c #1c3fff #5f5f5f #f5f1ea #0d0d0d #ffffff", "Archivo", "Black", "Archivo", "Regular"),
    "geometric": ("#14213d #ffffff #fca311 #2a9d8f #6b7280 #eef1f6 #14213d #ffffff", "Montserrat", "Black", "Lora", "Regular"),
    "tech": ("#0f172a #ffffff #6d28d9 #0ea5e9 #64748b #f1f5f9 #0b1020 #e2e8f0", "Space Grotesk", "Bold", "IBM Plex Sans", "Regular"),
    "warm": ("#2b2118 #fdf6ec #e07a2f #6b8f71 #8a7a68 #f4e6d2 #2b2118 #fdf6ec", "DM Serif Display", "Regular", "Work Sans", "Regular"),
    "luxury": ("#1a1714 #f8f5f0 #a8834a #3b3530 #8c847b #ece5da #141210 #f8f5f0", "Cormorant Garamond", "Bold", "Cormorant Garamond", "Regular"),
    "news": ("#121212 #ffffff #b91c1c #1d4ed8 #5c5c5c #f3f3f1 #121212 #ffffff", "Newsreader", "Bold", "Newsreader", "Regular"),
    "poster": ("#101010 #f5f0e6 #ff3b30 #ffcc00 #6b6b6b #e9e1d2 #101010 #f5f0e6", "Bebas Neue", "Regular", "Barlow", "Regular"),
    "playful": ("#1e1b4b #fffdf7 #ff5ca8 #14b8a6 #6b6b8a #fff1c2 #1e1b4b #fffdf7", "Syne", "Bold", "Outfit", "Regular"),
    "corporate": ("#1f2937 #ffffff #0b5cab #14b8a6 #6b7280 #eef4fb #0b2545 #ffffff", "IBM Plex Sans", "Bold", "IBM Plex Sans", "Regular"),
    "literary": ("#262421 #fbf9f4 #5b4636 #556b2f #857d72 #efe9dd #262421 #fbf9f4", "EB Garamond", "Regular", "EB Garamond", "Regular"),
    "retro": ("#2d1e2f #f7efe2 #e4572e #29335c #7d6b5d #f3dfc1 #2d1e2f #f7efe2", "Abril Fatface", "Regular", "Josefin Sans", "Regular"),
    "studio-dark": ("#f4f4f5 #111113 #f97316 #a78bfa #a1a1aa #1c1c20 #09090b #f4f4f5", "Inter Tight", "Black", "Inter", "Regular"),
    "fresh": ("#14332b #ffffff #16a34a #f59e0b #5f7a72 #ecf8f1 #0f2a23 #ffffff", "Figtree", "Black", "Figtree", "Regular"),
    "condensed-news": ("#151515 #ffffff #0057ff #ff2e63 #666666 #f0f0f0 #151515 #ffffff", "Oswald", "Bold", "Merriweather", "Regular"),
}


def palette(data: dict, template: bool) -> dict:
    out = {}
    if template:
        out = dict(zip(ROLES, THEMES.get(str(data.get("theme") or FIRST), THEMES[FIRST])[0].split()))
    given = data.get("palette")
    for role, value in (given.items() if isinstance(given, dict) else ()):
        if role in ROLES and isinstance(value, str) and HEX.match(value):
            out[role] = value.lower()
    return out


def fonts(data: dict, template: bool) -> dict:
    out = {}
    if template:
        theme = THEMES.get(str(data.get("theme") or FIRST), THEMES[FIRST])
        out = {"display": [theme[1], theme[2]], "text": [theme[3], theme[4]]}
    given = data.get("fonts")
    for role, face in (given.items() if isinstance(given, dict) else ()):
        if role not in ("display", "text") or not face:
            continue
        if isinstance(face, (list, tuple)):
            out[role] = [str(face[0]), str(face[1]) if len(face) > 1 else "Regular"]
        elif isinstance(face, str):
            out[role] = [face, "Regular"]
    return out


def page(data: dict) -> list[float] | None:
    spec = data.get("page")
    if not isinstance(spec, dict):
        return None
    size = spec.get("size", "Letter")
    if isinstance(size, str):
        w, h = PAGES.get(size.lower(), PAGES["letter"])
        if spec.get("orientation") == "landscape":
            w, h = h, w
    elif isinstance(size, (list, tuple)) and len(size) == 2 and all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in size):
        unit = UNITS.get(str(spec.get("unit") or "pt"), 1.0)
        w, h = size[0] * unit, size[1] * unit
    else:
        return None
    return [round(float(w), 2), round(float(h), 2)] if all(PAGE_LEAST <= v <= PAGE_MOST for v in (w, h)) else None


def values(data: dict, template: bool) -> dict:
    out: dict = {}
    colours = palette(data, template)
    if colours:
        out["palette"] = colours
        if "accent" in colours:
            out["highlight"] = colours["accent"]
    out |= fonts(data, template)
    size = page(data)
    if size:
        out["page"] = size
    return out
