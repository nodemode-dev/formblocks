import json
import secrets
import struct
import threading

from app.doc import events, files

SIGNATURE = b"\x89PNG\r\n\x1a\n"
SIDE_MIN = 16
SIDE_MAX = 8192
WAIT_SECONDS = 90.0
POLL_SECONDS = 0.5
NO_WINDOW = "No FormBlocks window is open, and the engine cannot draw by itself: start the app with ./formblocks, then ask again."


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
        return events.windows() > 0

    def ask(self, spec: dict, wait: float = WAIT_SECONDS) -> bytes:
        if not self.window_open():
            raise PictureProblem(NO_WINDOW)
        rid = secrets.token_hex(8)
        slot = {"done": threading.Event(), "data": None, "error": None}
        with self.lock:
            self.waiting[rid] = slot
        try:
            events.to_windows({"type": "picture", "id": rid, "spec": spec})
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

    def ask_json(self, spec: dict, wait: float = 20.0) -> dict:
        data = self.ask({**spec, "info": True}, wait)
        try:
            found = json.loads(data.decode("utf-8"))
        except (UnicodeDecodeError, ValueError):
            raise PictureProblem("The window's answer was not readable.") from None
        if not isinstance(found, dict):
            raise PictureProblem("The window's answer was not readable.")
        return found

    def answer(self, rid: str, data: bytes | None, error: str | None) -> bool:
        with self.lock:
            slot = self.waiting.get(rid)
        if slot is None or slot["done"].is_set():
            return False
        slot["data"], slot["error"] = data, error
        slot["done"].set()
        return True


broker = Broker()
