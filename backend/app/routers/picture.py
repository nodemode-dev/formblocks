import secrets
import struct
import threading

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.concurrency import run_in_threadpool

from app.doc import files
from app.routers.live import hub

router = APIRouter(tags=["picture"])

SIGNATURE = b"\x89PNG\r\n\x1a\n"
SIDE_MIN = 16
SIDE_MAX = 8192
BODY_MAX = 256 * 1024 * 1024
WAIT_SECONDS = 90.0
POLL_SECONDS = 0.5


class PictureProblem(ValueError):
    pass


def png_size(data: bytes) -> tuple[int, int]:
    if len(data) < 33 or not data.startswith(SIGNATURE) or data[12:16] != b"IHDR":
        raise PictureProblem("The picture is not a PNG file.")
    width, height = struct.unpack(">II", data[16:24])
    if not (SIDE_MIN <= width <= SIDE_MAX and SIDE_MIN <= height <= SIDE_MAX):
        raise PictureProblem("A picture is %d to %d pixels on each side, not %d by %d." % (SIDE_MIN, SIDE_MAX, width, height))
    return width, height


def png_path(given: str, field: str = "path"):
    target = files.resolve(given, field)
    if target.suffix.lower() != ".png":
        raise PictureProblem("%s must end in .png, not %s." % (field, target.suffix or "no extension"))
    return target


def write_png(given: str, data: bytes, field: str = "path") -> dict:
    width, height = png_size(data)
    target = png_path(given, field)
    files.write(target, data, field)
    return {"written": str(target), "width": width, "height": height, "bytes": len(data)}


class Broker:
    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.waiting: dict[str, dict] = {}

    def window_open(self) -> bool:
        return hub.loop is not None and not hub.loop.is_closed() and bool(hub.clients)

    def ask(self, spec: dict, wait: float = WAIT_SECONDS) -> bytes:
        if not self.window_open():
            raise PictureProblem("No FormBlocks window is open, and the engine cannot draw by itself: start the app with ./formblocks, then ask again.")
        rid = secrets.token_hex(8)
        slot = {"done": threading.Event(), "data": None, "error": None}
        with self.lock:
            self.waiting[rid] = slot
        try:
            hub.publish({"type": "picture", "id": rid, "spec": spec})
            waited = 0.0
            while not slot["done"].wait(POLL_SECONDS):
                waited += POLL_SECONDS
                if not self.window_open():
                    raise PictureProblem("The FormBlocks window closed before it finished the picture; nothing was written.")
                if waited >= wait:
                    raise PictureProblem("The window did not finish the picture within %d seconds; nothing was written." % int(wait))
        finally:
            with self.lock:
                self.waiting.pop(rid, None)
        if slot["error"]:
            raise PictureProblem("The window could not draw the picture: %s" % slot["error"])
        return slot["data"]

    def answer(self, rid: str, data: bytes | None, error: str | None) -> bool:
        with self.lock:
            slot = self.waiting.get(rid)
        if slot is None or slot["done"].is_set():
            return False
        slot["data"], slot["error"] = data, error
        slot["done"].set()
        return True


broker = Broker()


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


@router.get("/window")
def window() -> dict:
    return {"open": broker.window_open(), "windows": len(hub.clients)}
