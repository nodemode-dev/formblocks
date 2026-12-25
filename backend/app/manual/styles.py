from __future__ import annotations

LETTER = (612.0, 792.0)
LETTER_WIDE = (792.0, 612.0)
A4 = (595.0, 842.0)
A6 = (298.0, 420.0)
SQUARE = (612.0, 612.0)
SCREEN = (960.0, 540.0)

SANS = ("Inter", "'Inter', 'Helvetica Neue', Arial, sans-serif")
SANS3 = ("Source Sans 3", "'Source Sans 3', 'Segoe UI', Arial, sans-serif")
SERIF = ("Source Serif 4", "'Source Serif 4', Georgia, 'Times New Roman', serif")
MONO = ("JetBrains Mono", "'JetBrains Mono', 'SFMono-Regular', Menlo, Consolas, monospace")
LISTED = ("technical", "minimal", "editorial", "eco")


def _style(sid, name, description, page, *, per_page=1, columns=1, callout="top-left", number="big", palette, display=SANS, text=SANS, theme="swiss",
           tone=("minimal",), background="white", fade=True, rules=False, grid=False, cover="hero", scale=1.0, part_numbers=False, margin=36.0, corner=6.0, frame=False,
           projection="orthographic", outline=True, highlight="#e3000b", look="shaded", explode=True, final_views=True, callout_look=None,
           view="corner", angle=None, flat=False, auto_details=False, heavy=False, layout=None):
    return {
        "id": sid, "name": name, "description": description, "page": page, "per_page": per_page, "columns": columns,
        "callout": callout, "number": number, "palette": palette, "display": display, "text": text, "theme": theme, "tone": list(tone),
        "background": background, "fade": fade, "rules": rules, "grid": grid, "cover": cover, "scale": scale,
        "part_numbers": part_numbers, "margin": margin, "corner": corner, "frame": frame,
        "projection": projection, "outline": outline, "highlight": highlight, "look": look, "explode": explode, "final_views": final_views,
        "callout_look": callout_look or ("list" if sid in LISTED else "pictures"),
        "view": view, "angle": angle, "flat": flat, "auto_details": auto_details, "heavy": heavy, "layout": layout or {},
    }


def _palette(paper, ink, accent, accent2, muted, tint, dark, light):
    return {"paper": paper, "ink": ink, "accent": accent, "accent2": accent2, "muted": muted, "tint": tint, "dark": dark, "light": light}


STYLES = [
    _style("instruction", "Instruction", "White landscape pages with a large black step number, the step's parts as pictures with their counts in a light blue box, new parts outlined in red, red insertion arrows, sub-assemblies built first on a cream panel, flat orthographic pictures and the finished model from three sides.",
           LETTER_WIDE, palette=_palette("#ffffff", "#111111", "#e3000b", "#111111", "#5c6670", "#d9ecfb", "#111111", "#fff6dc"),
           theme="classic", tone=("corporate",), fade=False, look="flat", frame=True, corner=3.0, scale=1.05, cover="hero", auto_details=True),
    _style("classic", "Classic Booklet", "One step a page with a large step number and the step's parts in a tinted box at the top left of the picture, the layout most building booklets use.",
           LETTER, palette=_palette("#ffffff", "#1b1b1b", "#1f6feb", "#ffb000", "#6b6b6b", "#e8f1ff", "#1b1b1b", "#ffffff"), theme="classic", tone=("corporate",), look="flat", auto_details=True, fade=False),
    _style("blueprint", "Blueprint", "Landscape sheets on blueprint blue with a drafting grid, white type in a monospace face and the parts listed down the right.",
           LETTER_WIDE, callout="right", number="label", palette=_palette("#0b3d91", "#e8f0ff", "#ffffff", "#9cc3ff", "#9cb6e6", "#164ea8", "#072a66", "#ffffff"),
           display=MONO, text=MONO, theme="tech", tone=("tech", "dark"), background="transparent", grid=True, rules=True, cover="framed", corner=0.0,
           layout={"details": {"shape": "square"}, "outline": {"halo": "on"}}),
    _style("minimal", "Minimal", "A quiet A4 page: small grey step numbers, hairline rules and the parts in a single line under the picture.",
           A4, callout="bottom", number="small", palette=_palette("#ffffff", "#222222", "#8a8a8a", "#222222", "#9a9a9a", "#f5f5f5", "#222222", "#ffffff"),
           theme="swiss", rules=True, cover="minimal", corner=0.0),
    _style("playful", "Playful", "Square pages on warm cream with round coloured step badges and big friendly type, one step a page, for young builders.",
           SQUARE, number="circle", palette=_palette("#fff8e1", "#2b2b2b", "#ff5a36", "#2bb3ff", "#8d6e63", "#ffe08a", "#2b2b2b", "#ffffff"),
           display=SANS3, text=SANS3, theme="playful", tone=("playful", "warm"), background="transparent", scale=1.15, corner=14.0,
           layout={"page_number": {"look": "progress"}, "outline": {"width": 2.0}, "number": {"size": 58.0}}),
    _style("technical", "Technical Sheet", "Two steps a page on A4 with numbered labels, rules and every part's number in the list, for checking a build part by part.",
           A4, per_page=2, callout="left", number="label", palette=_palette("#ffffff", "#111111", "#c40000", "#111111", "#666666", "#f4f4f4", "#111111", "#ffffff"),
           display=SANS, text=SANS, theme="swiss", tone=("corporate", "tech"), rules=True, part_numbers=True, cover="minimal", corner=0.0, scale=0.9,
           layout={"parts": {"size": 34, "count": 11.0}, "details": {"shape": "square"}, "outline": {"width": 1.3}}),
    _style("night", "Night", "Dark landscape pages with a mint accent and the parts down the right, for reading on a screen.",
           LETTER_WIDE, callout="right", palette=_palette("#111318", "#e6e6e6", "#7cf0c4", "#5aa9ff", "#8b93a3", "#1c2029", "#0b0c10", "#ffffff"),
           theme="studio-dark", tone=("dark", "tech"), background="transparent", cover="band", auto_details=True,
           layout={"page_number": {"look": "progress"}, "outline": {"halo": "on"}}),
    _style("editorial", "Editorial", "A magazine page: serif type on warm paper, a large serif step number and the parts set as a caption beneath the picture.",
           A4, callout="bottom", number="serif", palette=_palette("#fbf8f2", "#1a1a1a", "#b23a1e", "#1a1a1a", "#7a7166", "#f1ebdf", "#1a1a1a", "#ffffff"),
           display=SERIF, text=SERIF, theme="editorial", tone=("elegant",), background="transparent", rules=True, cover="framed", corner=0.0),
    _style("retro", "Retro Print", "Two colours on cream, like an old printed leaflet: red step badges, navy type, two steps a page.",
           LETTER, per_page=2, number="badge", palette=_palette("#f4ecd8", "#2a2a6a", "#d7262e", "#2a2a6a", "#6d6a8f", "#ecdcb8", "#2a2a6a", "#f4ecd8"),
           display=SANS3, text=SANS3, theme="retro", tone=("vintage", "warm"), background="transparent", frame=True, corner=2.0),
    _style("widescreen", "Widescreen", "Sixteen by nine pages to show on a screen or a projector, the picture large and the parts at the right.",
           SCREEN, callout="right", palette=_palette("#ffffff", "#1d2327", "#00897b", "#ffb300", "#6b7780", "#e0f2f1", "#1d2327", "#ffffff"),
           theme="geometric", tone=("bold",), cover="band", margin=28.0, scale=1.1, auto_details=True, fade=False,
           layout={"page_number": {"look": "progress"}, "parts": {"picture": 64.0, "count": 14.0}}),
    _style("pocket", "Pocket", "A small A6 booklet to print and fold, one step a page with compact type and the parts under the picture.",
           A6, callout="bottom", number="badge", palette=_palette("#ffffff", "#212121", "#6a1b9a", "#ffb300", "#757575", "#f3e5f5", "#212121", "#ffffff"),
           theme="fresh", tone=("playful",), margin=18.0, scale=0.72, corner=4.0,
           layout={"picture": {"size": 96}, "outline": {"width": 1.0}, "number": {"size": 30.0}}),
    _style("overview", "Overview Sheet", "Four steps a page in a grid, a quick reference that puts a whole build on a few sheets.",
           LETTER, per_page=4, columns=2, callout="bottom", number="badge", palette=_palette("#ffffff", "#263238", "#455a64", "#ff7043", "#78909c", "#eceff1", "#263238", "#ffffff"),
           theme="corporate", tone=("corporate",), scale=0.78, cover="minimal", frame=True, corner=4.0,
           layout={"padding": 10.0, "gap": 10.0, "picture": {"size": 94, "gap": 8.0}, "parts": {"padding": 7.0, "gap": 7.0, "picture": 34.0, "count": 9.0}, "outline": {"width": 1.1}}),
    _style("contrast", "High Contrast", "Black on white with yellow panels, heavy borders and large type, for easy reading and for low vision.",
           LETTER, number="big", palette=_palette("#ffffff", "#000000", "#000000", "#ffd400", "#000000", "#ffd400", "#000000", "#ffffff"),
           theme="bold-sans", tone=("bold",), scale=1.3, frame=True, corner=0.0, heavy=True, fade=False, auto_details=True,
           layout={"outline": {"width": 2.6, "halo": "on"}, "number": {"size": 64.0}}),
    _style("eco", "Ink Saver", "Grey and black only, white pictures and two steps a page, to print a long build with little ink and paper.",
           A4, per_page=2, callout="right", number="label", palette=_palette("#ffffff", "#000000", "#555555", "#000000", "#777777", "#ffffff", "#000000", "#ffffff"),
           theme="swiss", tone=("minimal",), fade=False, rules=True, cover="minimal", corner=0.0, scale=0.85, outline=False, highlight="#000000", final_views=False,
           layout={"parts": {"size": 34, "count": 11.0}}),
]

BY_ID = {s["id"]: s for s in STYLES}
IDS = tuple(s["id"] for s in STYLES)


def get(sid: str) -> dict | None:
    return BY_ID.get((sid or "").strip().lower())
