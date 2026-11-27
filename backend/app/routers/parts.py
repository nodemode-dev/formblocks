import hashlib

from fastapi import APIRouter, HTTPException, Query, Request, Response
from fastapi.concurrency import run_in_threadpool

from app.core import settings
from app.library import NoLibrary
from app.services import library_host

router = APIRouter(tags=["parts"])
NO_LIBRARY = "No LDraw parts library is installed: find a library folder or fetch the library from the library card."


def no_library() -> HTTPException:
    return HTTPException(status_code=409, detail=NO_LIBRARY)


def categories(include_printed: bool) -> dict:
    values = settings.store().get()
    held = library_host.require()
    index = held.index()
    listed = held.categories(include_printed, values["category_order"], values["starred_categories"])
    return {"update": index.release or "unknown", "include_printed": include_printed, "categories": listed}


@router.get("/categories")
async def read_categories(include_printed: bool = False) -> dict:
    try:
        return await run_in_threadpool(categories, include_printed)
    except NoLibrary:
        raise no_library()


LISTS = {"favourites": "favourite_parts", "recent": "recent_parts", "hidden": "hidden_parts"}


def hit_row(hit) -> dict:
    entry = hit.entry
    row = {"name": entry.number, "description": " ".join(entry.description.split()), "category": entry.category, "keywords": list(entry.keywords)}
    if hit.target is not None and hit.target is not entry:
        row["moved_to"] = hit.target.number
        row["target_description"] = " ".join(hit.target.description.split())
    return row


def search(text: str, category: str = "", within: str = "", printed: bool = False, limit: int = 50, offset: int = 0) -> dict:
    values = settings.store().get()
    held = library_host.require()
    chosen = values[LISTS[within]] if within else None
    hidden = values["hidden_parts"] if within != "hidden" else None
    hits = held.search(text, category=category, within=chosen, exclude=hidden, include_printed=printed, limit=None)
    page = hits[offset:offset + limit]
    return {
        "query": text,
        "category": category,
        "list": within or "all",
        "total": len(hits),
        "offset": offset,
        "limit": limit,
        "hits": [hit_row(hit) for hit in page],
    }


@router.get("/search")
async def read_search(
    q: str = Query("", max_length=200),
    category: str = Query("", max_length=200),
    list: str = Query("", pattern="^(|favourites|recent|hidden)$"),
    printed: bool = False,
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
) -> dict:
    try:
        return await run_in_threadpool(search, q, category, list, printed, limit, offset)
    except NoLibrary:
        raise no_library()


def show(name: str) -> dict | None:
    held = library_host.require()
    index = held.index()
    entry = index.get(name)
    if entry is None:
        return None
    shown = entry.as_dict()
    shown["name"] = entry.number
    final = index.follow(name)
    if final is not None and final is not entry:
        shown["follows"] = final.number
        shown["target_entry"] = final.as_dict()
    values = settings.store().get()
    shown["favourite"] = entry.number.lower() in {n.lower() for n in values["favourite_parts"]}
    shown["hidden"] = entry.number.lower() in {n.lower() for n in values["hidden_parts"]}
    return shown


@router.get("/{name}")
async def read_part(name: str) -> dict:
    try:
        shown = await run_in_threadpool(show, name)
    except NoLibrary:
        raise no_library()
    if shown is None:
        raise HTTPException(status_code=404, detail=f"There is no part {name} in this library.")
    return shown


MESH_MISSING = "Part meshes are not in this build of the engine yet: the module app.mesh is missing."


def mesh_module():
    try:
        import app.mesh as module
    except ModuleNotFoundError as exc:
        if exc.name and (exc.name == "app.mesh" or exc.name.startswith("app.mesh.")):
            raise HTTPException(status_code=503, detail=MESH_MISSING)
        raise
    if not hasattr(module, "part_mesh"):
        raise HTTPException(status_code=503, detail=MESH_MISSING)
    return module


def mesh_tag(name: str, quality: str) -> str:
    held = library_host.require()
    index = held.index()
    stamp = index.fingerprint or index.release or "unknown"
    digest = hashlib.sha256(f"{stamp}|{quality}|{name.lower()}".encode("utf-8")).hexdigest()[:32]
    return f'"{index.release or "unknown"}-{digest}"'


def mesh_bytes(module, name: str, quality: str) -> bytes:
    held = library_host.require()
    file = name if name.lower().endswith((".dat", ".ldr", ".mpd")) else name + ".dat"
    if held.index().get(name) is None and held.resolve(file, from_library=True) is None:
        raise LookupError(name)
    return module.part_mesh(held, name, quality).to_bytes()


@router.get("/{name}/mesh")
async def read_mesh(request: Request, name: str, quality: str = Query("standard", pattern="^(standard|low|high)$")) -> Response:
    module = mesh_module()
    try:
        tag = await run_in_threadpool(mesh_tag, name, quality)
        if request.headers.get("if-none-match") == tag:
            return Response(status_code=304, headers={"ETag": tag})
        body = await run_in_threadpool(mesh_bytes, module, name, quality)
    except NoLibrary:
        raise no_library()
    except LookupError:
        raise HTTPException(status_code=404, detail=f"There is no part {name} in this library.")
    except getattr(module, "MeshError", ()) as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    return Response(content=body, media_type="application/octet-stream", headers={"ETag": tag, "Cache-Control": "no-cache"})
