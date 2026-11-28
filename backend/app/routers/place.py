import math
from typing import Annotated

from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import AfterValidator, BaseModel, Field

from app.cmd import args, fitting, placing
from app.cmd.registry import CommandError
from app.doc import transform
from app.doc.document import document
from app.services import connect_host, picking, warmer

router = APIRouter(tags=["place"])
warmer.start()


def _finite(values: list[float]) -> list[float]:
    if not all(math.isfinite(v) for v in values):
        raise ValueError("every number must be finite")
    return values


Vector = Annotated[list[float], Field(min_length=3, max_length=3), AfterValidator(_finite)]
Matrix = Annotated[list[float], Field(min_length=9, max_length=9), AfterValidator(_finite)]


class Ray(BaseModel):
    origin: Vector
    dir: Vector


class PreviewBody(BaseModel):
    part: str = Field(min_length=1, max_length=args.NAME_MAX)
    colour: int = Field(ge=0)
    ray: Ray
    rotation: Matrix | None = None
    held: int | None = Field(None, ge=0)
    ids: list[str] = Field(default_factory=list, max_length=args.ID_MAX)
    snap: bool | None = None


class DragBody(BaseModel):
    grab: str = Field(min_length=1, max_length=40)
    ray: Ray
    rotation: Matrix | None = None
    held: int | None = Field(None, ge=0)
    ids: list[str] = Field(default_factory=list, max_length=args.ID_MAX)
    snap: bool | None = None
    copies: bool = Field(False, alias="copy")
    press: Ray | None = None


def drag(body: DragBody) -> dict:
    doc = document()
    with doc.lock:
        press = None if body.press is None else [body.press.origin, body.press.dir]
        found = placing.drag(doc, doc.editing, body.grab, body.ray.origin, body.ray.dir, body.rotation, body.held, body.ids or None, body.snap, stamp=fitting.stamp_of(doc), copy=body.copies, press=press)
        return placing.drag_answer(found) | {"revision": doc.revision}


@router.post("/drag")
async def read_drag(body: DragBody) -> dict:
    try:
        return await run_in_threadpool(drag, body)
    except CommandError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


class PickBody(BaseModel):
    ray: Ray
    ground: bool = True


def preview(body: PreviewBody) -> dict:
    doc = document()
    with doc.lock:
        found = placing.attempt(
            doc,
            doc.editing,
            body.part,
            body.ray.origin,
            body.ray.dir,
            body.rotation,
            body.held,
            body.ids,
            body.snap,
            stamp=fitting.stamp_of(doc),
        )
        return placing.answer(found) | {"colour": body.colour, "revision": doc.revision}


def pick(body: PickBody) -> dict:
    doc = document()
    with doc.lock:
        key = doc.editing
        stamp = fitting.stamp_of(doc)
        found = picking.pick(doc.model, key, body.ray.origin, body.ray.dir, skip=connect_host.hidden(doc.model, key, stamp), stamp=stamp, ground=body.ground)
        return {"hit": None if found is None else found.as_dict(), "revision": doc.revision}


class TurnBody(BaseModel):
    ids: list[str] = Field(min_length=1, max_length=args.ID_MAX)
    axis: Vector
    angle: float = Field(ge=-3600, le=3600)
    about: Vector


def turn(body: TurnBody) -> dict:
    doc = document()
    with doc.lock:
        chosen = args.ids(doc, body.ids)
        try:
            axis = transform.unit(body.axis)
        except ValueError:
            raise CommandError("axis needs a direction that is not zero.") from None
        found = placing.turn(doc, chosen, axis, body.angle, args.position(body.about, "about"), fitting.stamp_of(doc))
        return placing.turn_answer(found) | {"revision": doc.revision}


@router.post("/turn")
async def read_turn(body: TurnBody) -> dict:
    try:
        return await run_in_threadpool(turn, body)
    except CommandError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


class PasteBody(BaseModel):
    text: str = Field(min_length=1, max_length=4_000_000)
    ray: Ray
    rotation: Matrix | None = None
    held: int | None = Field(None, ge=0)
    snap: bool | None = None


def paste(body: PasteBody) -> dict:
    from app.cmd.commands.clipboard import _copied

    doc = document()
    with doc.lock:
        items = _copied(doc, body.text)
        found = placing.paste(doc, doc.editing, items, body.ray.origin, body.ray.dir, body.rotation, body.held, body.snap, fitting.stamp_of(doc))
        return placing.paste_answer(found, items) | {"revision": doc.revision}


@router.post("/paste")
async def read_paste(body: PasteBody) -> dict:
    try:
        return await run_in_threadpool(paste, body)
    except CommandError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@router.post("/preview")
async def read_preview(body: PreviewBody) -> dict:
    try:
        return await run_in_threadpool(preview, body)
    except CommandError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@router.post("/pick")
async def read_pick(body: PickBody) -> dict:
    try:
        return await run_in_threadpool(pick, body)
    except CommandError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
