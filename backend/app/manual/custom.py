from __future__ import annotations

import json
import re
from pathlib import Path
from urllib.parse import quote

from app.core import config
from app.manual import arrange, formdesign, formdesign_look, styles
from app.services import formdesign_link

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
    "view": ("corner", "back-corner", "front", "back", "left", "right", "top", "step", "current"),
}
SWITCHES = ("fade", "outline", "explode", "final_views", "rules", "grid", "frame", "part_numbers", "flat", "auto_details")
SCALED = (("number", "size"), ("parts", "picture"), ("parts", "count"), ("notes", "size"), ("details", "label"), ("page_number", "size"), ("title", "size"))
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
    if not isinstance(data.get("layout"), dict):
        base = styles.get(str(data.get("based_on") or "instruction")) or styles.get("instruction")
        data["layout"] = _moved(base, data, {})
    return data


def _moved(base: dict, made: dict, given: dict) -> dict:
    out = arrange.merged(base.get("layout") or {}, None)
    ratio = float(made.get("scale", 1.0)) / float(base.get("scale", 1.0))
    if abs(ratio - 1) > 1e-6:
        for name, field in SCALED:
            if field in out.get(name, {}):
                low, high = arrange.RANGES["%s.%s" % (name, field)]
                out[name][field] = round(min(high, max(low, out[name][field] * ratio)), 2)
    if made.get("callout") in arrange.CALLOUT and made["callout"] != base.get("callout"):
        out.setdefault("parts", {})["place"] = arrange.CALLOUT[made["callout"]]
    for name, value in given.items():
        if isinstance(value, dict):
            out.setdefault(name, {}).update(value)
        else:
            out[name] = value
    return out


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
    placed: dict = {}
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
        elif field == "layout":
            placed = arrange.checked(value, StyleProblem)
        elif field == "angle":
            if value is not None and not (isinstance(value, dict) and set(value) == {"turn", "tilt"} and all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in value.values()) and -360 <= value["turn"] <= 360 and -90 <= value["tilt"] <= 90):
                raise StyleProblem("values.angle is null, or an object with turn from -360 to 360 and tilt from -90 to 90 degrees.")
            out[field] = None if value is None else {"turn": float(value["turn"]), "tilt": float(value["tilt"])}
        elif field in ("based_on", "margin", "corner"):
            if field == "based_on":
                continue
            low, high = (8.0, 120.0) if field == "margin" else (0.0, 40.0)
            if isinstance(value, bool) or not isinstance(value, (int, float)) or not low <= value <= high:
                raise StyleProblem("values.%s is from %d to %d points." % (field, low, high))
            out[field] = float(value)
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
    if min(out["page"]) < 4 * out["margin"]:
        out["margin"] = round(min(out["page"]) * 0.06, 1)
    if "place" in placed.get("parts", {}):
        out["callout"] = arrange.CALLOUT_OF.get(arrange.nearest(placed["parts"]["place"]), "top-left")
    out["layout"] = _moved(base, out, placed)
    out["id"] = key
    out["name"] = " ".join((name or key).split())[:NAME_MAX]
    if not values or "description" not in values:
        out["description"] = "A custom style made from %s." % base["name"]
    out["based_on"] = base["id"]
    return out


def looked(style: str | None, values: dict | None) -> dict:
    base = get(style or "instruction")
    if base is None:
        raise StyleProblem("style is one of %s." % ", ".join(s["id"] for s in every()))
    if not values:
        return base
    return build("manual-preview", base["name"], base["id"], values) | {"id": base["id"], "custom": bool(base.get("custom"))}


def kept(look: dict | None) -> dict:
    look = look or {}
    sid = look.get("style") if get(look.get("style")) else None
    try:
        return looked(sid, look.get("values"))
    except StyleProblem:
        return looked(sid, None)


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
        if data and (isinstance(data.get("palette"), dict) or isinstance(data.get("fonts"), dict)):
            brands.append({"name": str(data.get("name") or path.stem), "file": path.stem, "palette": formdesign_look.palette(data, False)})
    templates = []
    tpl_root = root / "Templates"
    for path in sorted(tpl_root.rglob("*.json")) if tpl_root.is_dir() else []:
        data = None if path.name.startswith("_") else _json(path)
        if data and data.get("id") and not str(data["id"]).startswith("formblocks-manual-"):
            templates.append({"id": str(data["id"]), "name": str(data.get("name") or data["id"]), "file": str(path.relative_to(tpl_root).as_posix())})
    own = {t["id"] for t in templates}
    for card in (formdesign_link.read("/api/templates") or {}).get("templates") or []:
        if isinstance(card, dict) and card.get("id") and str(card["id"]) not in own and not str(card["id"]).startswith("formblocks-manual-"):
            templates.append({"id": str(card["id"]), "name": str(card.get("name") or card["id"]), "file": None})
    return {"folder": str(root), "found": root.is_dir(), "brands": brands, "templates": templates[:400]}


def _brand(root: Path, name: str) -> dict | None:
    for path in sorted((root / "Brands").glob("*.json")) if (root / "Brands").is_dir() else []:
        data = _json(path)
        if data and (str(data.get("name") or path.stem) == name or path.stem == name):
            return data
    return None


def _template(root: Path, tid: str) -> dict | None:
    for path in (root / "Templates").rglob("*.json") if (root / "Templates").is_dir() else []:
        data = _json(path)
        if data and str(data.get("id")) == tid:
            return data
    return (formdesign_link.read("/api/templates/%s" % quote(tid, safe="")) or {}).get("spec")


def from_formdesign(brand: str | None, template: str | None) -> dict:
    root = formdesign.data_dir()
    if brand:
        data = _brand(root, brand)
        if data is None:
            raise StyleProblem("brand: FormDesign has no Brand %s in %s." % (brand, root / "Brands"))
    elif template:
        data = _template(root, template)
        if data is None:
            raise StyleProblem("template: FormDesign has no template %s in %s. Its own templates can be used while FormDesign is open." % (template, root / "Templates"))
    else:
        raise StyleProblem("Give a FormDesign brand or template.")
    return formdesign_look.values(data, not brand)
