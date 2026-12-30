from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import FileResponse
from starlette.concurrency import run_in_threadpool

from app import form_patina, form_patina_routes
from app.doc import events
from app.routers.library import asked_by
from app.services import environments, materials

FOR_GOOD = {"cache-control": "private, max-age=31536000, immutable"}
AGENT_REFUSAL = "Only the person can download or remove FormMaterials or change its presets, in its window. An agent can use every preset without it."


def _person(request: Request) -> None:
    if asked_by(request) == "agent":
        raise HTTPException(403, AGENT_REFUSAL)


router = APIRouter(tags=["materials"])
router.include_router(form_patina_routes.make_router(_person, materials.unavailable, lambda job: events.publish({"type": "patina.job"} | job)))


@router.get("/api/materials")
async def listed() -> dict:
    """Every preset in one answer, so the window searches without asking again."""
    rows = await run_in_threadpool(lambda: [*materials.yours(), *materials.presets().values()])
    return {"materials": [[r["id"], r["name"], r["about"], r["shelf"], *materials.look_of(r["id"])] for r in rows], "shelves": materials.shelves()}


@router.get("/api/materials/drawn")
async def drawn(id: str = Query(max_length=120)) -> dict:
    """The maps of a material if FormMaterials drew them before, and whether it is here to draw them."""
    found = await run_in_threadpool(materials.drawn, id)
    colour, gain, metal = materials.look_of(id)
    can = not materials.unavailable() and form_patina.ready() is not None
    return {"id": id, "colour": colour, "gain": gain, "metal": metal, "can_draw": can, "size": materials.MAPS, "drawn": None if found is None else {k: found.get(k) for k in ("key", "maps", "size_m", "relief_m")}}


@router.get("/api/materials/picture")
async def picture(id: str = Query(max_length=120)) -> FileResponse:
    path = await run_in_threadpool(materials.picture, id)
    if path is None or not path.is_file():
        raise HTTPException(404, "That material has no picture.")
    return FileResponse(path, media_type="image/webp" if path.suffix == ".webp" else "image/png", headers=FOR_GOOD if path.suffix == ".webp" else {"cache-control": "no-cache"})


@router.get("/api/environments")
def every() -> dict:
    return {"environments": environments.listed()}


@router.get("/api/environments/{identity}/{what}")
def environment(identity: str, what: str) -> FileResponse:
    path = environments.file_of(identity, what == "picture") if what in ("picture", "light") else None
    if path is None or not path.is_file():
        raise HTTPException(404, "There is no such environment.")
    return FileResponse(path, media_type="image/jpeg" if what == "picture" else "image/vnd.radiance", headers=FOR_GOOD)
