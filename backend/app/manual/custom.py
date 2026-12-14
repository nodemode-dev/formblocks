from __future__ import annotations

import json
import re
from pathlib import Path

from app.core import config
from app.manual import formdesign, styles

FOLDER = "manual_styles"
ROLES = ("paper", "ink", "accent", "accent2", "muted", "tint", "dark", "light")
HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
NAME_MAX = 60
PAGES = {"letter": styles.LETTER, "letter-wide": styles.LETTER_WIDE, "a4": styles.A4, "a4-wide": (842.0, 595.0), "a6": styles.A6, "square": styles.SQUARE, "screen": styles.SCREEN}
CHOICES = {
    "callout": ("top-left", "left", "right", "bottom"),
    "number": ("big", "serif", "circle", "badge", "label", "small"),
    "projection": ("orthographic", "perspective"),
    "look": ("shaded", "flat"),
    "callout_look": ("pictures", "list"),
    "cover": ("hero", "band", "minimal", "framed"),
}
SWITCHES = ("fade", "outline", "explode", "final_views", "rules", "grid", "frame", "part_numbers")
FACES = {"sans": styles.SANS, "sans3": styles.SANS3, "serif": styles.SERIF, "mono": styles.MONO}


class StyleProblem(ValueError):
    pass


def folder() -> Path:
    return config.data_dir() / FOLDER


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", (text or "").lower()).strip("-")[:40]


def _read(path: Path) -> dict | None:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    if not isinstance(data, dict) or not data.get("id") or not isinstance(data.get("palette"), dict):
        return None
    data["page"] = tuple(data.get("page") or styles.LETTER)
    data["display"] = tuple(data.get("display") or styles.SANS)
    data["text"] = tuple(data.get("text") or styles.SANS)
    data["custom"] = True
    return data


def listing() -> list[dict]:
    where = folder()
    if not where.is_dir():
        return []
    found = [_read(p) for p in sorted(where.glob("*.json"))]
    return [s for s in found if s is not None and s["id"] not in styles.BY_ID]


def every() -> list[dict]:
    return list(styles.STYLES) + listing()


def get(sid: str) -> dict | None:
    key = (sid or "").strip().lower()
    return styles.get(key) or next((s for s in listing() if s["id"] == key), None)


def _face(value) -> tuple:
    if isinstance(value, (list, tuple)) and value:
        family = str(value[0]).strip()[:60]
        return (family, "'%s', 'Helvetica Neue', Arial, sans-serif" % family.replace("'", ""))
    text = str(value or "").strip().lower()
    if text in FACES:
        return FACES[text]
    raise StyleProblem("values: a face is sans, sans3, serif or mono, or [family, weight] from FormDesign.")


def build(sid: str, name: str, based_on: str | None, values: dict | None) -> dict:
    key = slug(sid or name)
    if not key:
        raise StyleProblem("id: give a style id of letters and digits, such as my-booklet.")
    if key in styles.BY_ID:
        raise StyleProblem("id: %s is a built-in style; give the custom style another id." % key)
    base = get(based_on or "instruction")
    if base is None:
        raise StyleProblem("based_on: there is no style %s; manual.styles lists them." % based_on)
    out = {k: (list(v) if isinstance(v, list) else v) for k, v in base.items() if k != "custom"}
    out["palette"] = dict(base["palette"])
    out["tone"] = list(base["tone"])
    for field, value in (values or {}).items():
        if field == "palette":
            if not isinstance(value, dict):
                raise StyleProblem("values.palette is an object of colour roles.")
            for role, colour in value.items():
                if role not in ROLES or not isinstance(colour, str) or not HEX.match(colour):
                    raise StyleProblem("values.palette: %s is one of %s, each a colour like #1f6feb." % (role, ", ".join(ROLES)))
                out["palette"][role] = colour.lower()
        elif field == "page":
            if isinstance(value, str) and value.lower() in PAGES:
                out["page"] = PAGES[value.lower()]
            elif isinstance(value, (list, tuple)) and len(value) == 2 and all(isinstance(v, (int, float)) and 144 <= v <= 2400 for v in value):
                out["page"] = (float(value[0]), float(value[1]))
            else:
                raise StyleProblem("values.page is one of %s, or [width, height] in points from 144 to 2400." % ", ".join(PAGES))
        elif field in ("per_page", "columns"):
            if not isinstance(value, int) or not 1 <= value <= (6 if field == "per_page" else 3):
                raise StyleProblem("values.%s is a whole number from 1 to %d." % (field, 6 if field == "per_page" else 3))
            out[field] = value
        elif field in CHOICES:
            if value not in CHOICES[field]:
                raise StyleProblem("values.%s is one of %s." % (field, ", ".join(CHOICES[field])))
            out[field] = value
        elif field in SWITCHES:
            if not isinstance(value, bool):
                raise StyleProblem("values.%s is true or false." % field)
            out[field] = value
        elif field == "highlight":
            if not isinstance(value, str) or not HEX.match(value):
                raise StyleProblem("values.highlight is a colour like #e3000b.")
            out[field] = value.lower()
        elif field in ("display", "text"):
            out[field] = _face(value)
        elif field == "scale":
            if not isinstance(value, (int, float)) or not 0.5 <= value <= 2.0:
                raise StyleProblem("values.scale is from 0.5 to 2.")
            out[field] = float(value)
        elif field == "background":
            if value not in ("white", "transparent"):
                raise StyleProblem("values.background is white or transparent.")
            out[field] = value
        elif field == "description":
            out[field] = " ".join(str(value).split())[:300]
        else:
            raise StyleProblem("values: %s is not a field of a manual style." % field)
    if out["per_page"] < out["columns"]:
        out["columns"] = out["per_page"]
    out["id"] = key
    out["name"] = " ".join((name or key).split())[:NAME_MAX]
    if not values or "description" not in values:
        out["description"] = "A custom style made from %s." % base["name"]
    out["based_on"] = base["id"]
    return out


def save(style: dict) -> Path:
    where = folder()
    where.mkdir(parents=True, exist_ok=True)
    target = where / ("%s.json" % style["id"])
    kept = {k: (list(v) if isinstance(v, tuple) else v) for k, v in style.items() if k != "custom"}
    target.write_text(json.dumps(kept, indent=1), encoding="utf-8")
    return target


def delete(sid: str) -> bool:
    key = slug(sid)
    if key in styles.BY_ID:
        raise StyleProblem("id: %s is a built-in style and cannot be deleted." % key)
    target = folder() / ("%s.json" % key)
    if not target.is_file():
        return False
    target.unlink()
    return True


def _json(path: Path) -> dict | None:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return data if isinstance(data, dict) else None


def sources() -> dict:
    root = formdesign.data_dir()
    brands = []
    for path in sorted((root / "Brands").glob("*.json")) if (root / "Brands").is_dir() else []:
        data = _json(path)
        if data and isinstance(data.get("palette"), dict):
            brands.append({"name": str(data.get("name") or path.stem), "file": path.stem, "palette": {k: v for k, v in data["palette"].items() if k in ROLES}})
    templates = []
    tpl_root = root / "Templates"
    for path in sorted(tpl_root.rglob("*.json")) if tpl_root.is_dir() else []:
        data = _json(path)
        if data and isinstance(data.get("palette"), dict) and data.get("id"):
            templates.append({"id": str(data["id"]), "name": str(data.get("name") or data["id"]), "file": str(path.relative_to(tpl_root).as_posix())})
    return {"folder": str(root), "found": root.is_dir(), "brands": brands, "templates": templates[:400]}


def from_formdesign(brand: str | None, template: str | None) -> dict:
    root = formdesign.data_dir()
    data = None
    if brand:
        path = root / "Brands" / ("%s.json" % slug(brand))
        data = _json(path) if path.is_file() else None
        if data is None:
            raise StyleProblem("brand: FormDesign has no Brand %s in %s." % (brand, root / "Brands"))
    elif template:
        tpl_root = root / "Templates"
        for path in tpl_root.rglob("*.json") if tpl_root.is_dir() else []:
            got = _json(path)
            if got and str(got.get("id")) == template:
                data = got
                break
        if data is None:
            raise StyleProblem("template: FormDesign has no template %s in %s." % (template, tpl_root))
    else:
        raise StyleProblem("Give a FormDesign brand or template.")
    values: dict = {}
    palette = {k: v.lower() for k, v in (data.get("palette") or {}).items() if k in ROLES and isinstance(v, str) and HEX.match(v)}
    if palette:
        values["palette"] = palette
        if "accent" in palette:
            values["highlight"] = palette["accent"]
    fonts = data.get("fonts") or {}
    for role in ("display", "text"):
        face = fonts.get(role)
        if isinstance(face, (list, tuple)) and face:
            values[role] = [str(face[0]), str(face[1]) if len(face) > 1 else "Regular"]
        elif isinstance(face, str) and face:
            values[role] = [face, "Regular"]
    page = (data.get("page") or {}).get("size") if isinstance(data.get("page"), dict) else None
    if isinstance(page, list) and len(page) == 2 and (data.get("page") or {}).get("unit", "pt") == "pt" and all(isinstance(v, (int, float)) and 144 <= v <= 2400 for v in page):
        values["page"] = [float(page[0]), float(page[1])]
    return values
