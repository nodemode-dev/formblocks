from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.concurrency import run_in_threadpool

from app.doc import events, files
from app.services.picture import PictureProblem, broker, png_size, write_png
from app.services.play import PlayProblem, write_video

router = APIRouter(tags=["picture"])
BODY_MAX = 256 * 1024 * 1024

async def _body(request: Request) -> bytes:
    size = request.headers.get("content-length")
    if size is not None and size.isdigit() and int(size) > BODY_MAX:
        raise HTTPException(status_code=413, detail="A picture is at most %d MB." % (BODY_MAX // (1024 * 1024)))
    data = bytearray()
    async for chunk in request.stream():
        data.extend(chunk)
        if len(data) > BODY_MAX:
            raise HTTPException(status_code=413, detail="A picture is at most %d MB." % (BODY_MAX // (1024 * 1024)))
    return bytes(data)


@router.post("/file")
async def save_file(request: Request, path: str = Query(min_length=1, max_length=4096)) -> dict:
    data = await _body(request)
    try:
        return await run_in_threadpool(write_png, path, data)
    except (PictureProblem, files.FileProblem) as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@router.post("/answer/{rid}")
async def answer(request: Request, rid: str, error: str | None = Query(None, max_length=400)) -> dict:
    data = await _body(request)
    if error is None:
        try:
            png_size(data)
        except PictureProblem as exc:
            error = str(exc)
    if not broker.answer(rid, None if error else data, error):
        raise HTTPException(status_code=404, detail="No picture with that id is waiting; it may have timed out.")
    return {"ok": error is None}


@router.post("/info/{rid}")
async def info(request: Request, rid: str, error: str | None = Query(None, max_length=400)) -> dict:
    data = await _body(request)
    if not broker.answer(rid, None if error else data, error):
        raise HTTPException(status_code=404, detail="Nothing with that id is waiting; it may have timed out.")
    return {"ok": error is None}


@router.post("/video")
async def save_video(request: Request, path: str = Query(min_length=1, max_length=4096)) -> dict:
    data = await _body(request)
    try:
        return await run_in_threadpool(write_video, path, data)
    except (PlayProblem, files.FileProblem) as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@router.get("/window")
def window() -> dict:
    return {"open": broker.window_open(), "windows": events.windows()}
