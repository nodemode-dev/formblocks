from fastapi import APIRouter, HTTPException, Query
from fastapi.concurrency import run_in_threadpool

from app.core import settings
from app.library import NoLibrary
from app.services import library_host

router = APIRouter(tags=["colours"])
GROUPS = "^(|solid|transparent|chrome|pearl|metallic|rubber|material)$"
SPECIAL = (16, 24)


def row(colour, favourites: set[int]) -> dict:
    return {
        "code": colour.code,
        "name": colour.name,
        "label": colour.label,
        "value": colour.value,
        "edge": colour.edge,
        "alpha": colour.alpha,
        "finish": colour.finish or colour.material or "",
        "group": colour.group,
        "hue": colour.hue,
        "swatch": colour.code not in SPECIAL,
        "favourite": colour.code in favourites,
    }


def colours(group: str = "", hue: str = "", text: str = "") -> dict:
    table = library_host.require().colours()
    favourites = set(settings.store().get()["favourite_colours"])
    chosen = table.swatches(group, hue, text) if group or hue or text else table.all()
    return {"update": table.update, "count": len(chosen), "colours": [row(colour, favourites) for colour in chosen]}


@router.get("")
async def read_colours(
    group: str = Query("", pattern=GROUPS),
    hue: str = Query("", max_length=40),
    q: str = Query("", max_length=200),
) -> dict:
    try:
        return await run_in_threadpool(colours, group, hue, q)
    except NoLibrary:
        raise HTTPException(status_code=409, detail="No LDraw parts library is installed, so there is no colour table yet.")
