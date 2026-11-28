from collections import Counter

from app.cmd.registry import CommandError, Param, command
from app.core import settings
from app.doc import partslist
from app.services import model_info


def _used(doc) -> list[tuple[int, int]]:
    m = doc.model
    counted = Counter(p.colour for p in partslist.walk(m, m.main))
    for pid in m.all_ids():
        code = m.placement(pid)["colour"]
        if code not in counted:
            counted[code] = 0
    return sorted(((code, n) for code, n in counted.items() if code not in settings.NOT_SWATCHES), key=lambda item: (-item[1], item[0]))


@command(
    "colours.used",
    "Colours Used",
    "List the colours used in the open model, most used first: each colour's number, name, value, how many parts of the whole model are in it, and whether the library defines it.",
    kind="read",
)
def used(doc) -> dict:
    labels = model_info.Labels()
    rows = []
    for code, count in _used(doc):
        known = labels.colours is not None and labels.colours.get(code) is not None
        named = labels.colour(code)
        rows.append({"code": code, "name": named["colourName"], "value": named["colourValue"], "count": count, "known": known})
    return {"count": len(rows), "colours": rows}


@command(
    "colours.current",
    "Current Colour",
    "Choose the colour the next placed part gets, and put it at the front of the recent colours. Kept as the person's setting; it recolours nothing.",
    params=(Param("colour", "integer", "An LDraw colour code from 0, such as 4 for red; not 16 or 24, which are not colours of their own."),),
    kind="view",
)
def current(doc, colour: int) -> dict:
    held = settings.store()
    recent = [code for code in held.get()["recent_colours"] if code != colour]
    try:
        now = held.update({"current_colour": colour, "recent_colours": [colour, *recent][: settings.RECENT_COLOURS]})
    except settings.SettingsError as exc:
        raise CommandError(str(exc).replace("current_colour", "colour", 1)) from None
    return {"current_colour": now["current_colour"], "recent_colours": now["recent_colours"]}


@command(
    "colours.favourite",
    "Favourite Colour",
    "Star or unstar a colour: a starred colour is listed among the favourite colours, newest first. Left out, on turns the star the other way. Kept as the person's setting; it changes no model.",
    params=(
        Param("colour", "integer", "An LDraw colour code from 0, such as 4 for red; not 16 or 24."),
        Param("on", "boolean", "true to star, false to unstar; left out, the star is turned the other way.", False),
    ),
    kind="view",
)
def favourite(doc, colour: int, on: bool | None = None) -> dict:
    if colour in settings.NOT_SWATCHES:
        raise CommandError("Colours 16 and 24 stand for the colour of whatever uses a part and are never starred.")
    held = settings.store()
    kept = [code for code in held.get()["favourite_colours"] if code != colour]
    star = colour not in held.get()["favourite_colours"] if on is None else on
    try:
        now = held.update({"favourite_colours": [colour, *kept] if star else kept})
    except settings.SettingsError as exc:
        raise CommandError(str(exc).replace("favourite_colours", "colour", 1)) from None
    return {"colour": colour, "on": star, "favourite_colours": now["favourite_colours"]}
