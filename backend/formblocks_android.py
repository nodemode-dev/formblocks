"""The engine inside FormBlocks for Android: Chaquopy imports this module and Engine.kt calls start().

The same FastAPI service as the desktop, served on 127.0.0.1 for the app's WebView, on the last start's port when it is free.start() answers the
address and the window key on two lines; nothing is printed and no other program is started.
"""

import logging
import os
import threading
import time
from pathlib import Path

START_LIMIT = 120.0
_HELD: dict = {}


def _environment(home: str, here: Path) -> Path:
    data = Path(home) / "FormBlocks"
    os.environ["HOME"] = home
    os.environ["FORMBLOCKS_DATA_DIR"] = str(data)
    os.environ["FORMBLOCKS_PLATFORM"] = "android"
    os.environ["FORMBLOCKS_DESKTOP"] = "1"
    os.environ["FORMBLOCKS_WINDOW_KEY_STDOUT"] = "1"
    os.environ.setdefault("TMPDIR", str(Path(home) / "tmp"))
    Path(os.environ["TMPDIR"]).mkdir(parents=True, exist_ok=True)
    dist = here / "formblocks_dist"
    if (dist / "index.html").is_file():
        os.environ["FORMBLOCKS_DIST"] = str(dist)
    return data


def start(home: str, secret_key=None, documents: str = "", access: bool = False) -> str:
    """secret_key: the data key FormSecretKey.load unwrapped with the Android Keystore. It stays in this process; it is
    never put in os.environ or handed to another program. documents is Documents/FormBlocks on shared storage and
    access whether Android has given the app All files access; together they say where the library is kept."""
    if _HELD.get("address"):
        return _HELD["address"]
    if secret_key is None:
        raise RuntimeError("the app gave the engine no data key from the Android Keystore, so saved keys cannot be opened")
    here = Path(__file__).resolve().parent
    data = _environment(home, here)
    data.mkdir(parents=True, exist_ok=True)

    import uvicorn

    from app.core import guard, runtime
    from app.services import keys, library_place

    runtime.claim(data)
    port = runtime.steady_port(data)
    library_place.choose(data, str(documents or ""), bool(access))
    keys.start(android_key=bytes(secret_key))
    log = logging.getLogger("formblocks")
    from app.main import app

    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, loop="asyncio", http="h11", ws="wsproto",
                                           lifespan="on", log_level="info", access_log=False))
    failure: list[BaseException] = []

    def serve() -> None:
        try:
            server.run()
        except BaseException as err:
            failure.append(err)
            log.exception("the engine stopped on an error")
        finally:
            runtime.release(data)

    thread = threading.Thread(target=serve, name="formblocks-engine", daemon=True)
    thread.start()
    deadline = time.monotonic() + START_LIMIT
    while not server.started:
        if failure or not thread.is_alive():
            raise RuntimeError(f"the engine stopped before it served: {failure[0] if failure else 'no reason given'}")
        if time.monotonic() > deadline:
            server.should_exit = True
            raise RuntimeError(f"the engine did not start within {int(START_LIMIT)} seconds")
        time.sleep(0.05)
    log.info("android engine serving on 127.0.0.1:%s with data in %s", port, data)
    _HELD.update(server=server, thread=thread, data=data, address=f"http://127.0.0.1:{port}\n{guard.WINDOW_KEY}")
    return _HELD["address"]


def window_script() -> str:
    """What the app runs at document start in each new web view, before the page's own scripts: it puts the window's
    saved settings back and sends later changes to the engine. Empty while no engine runs."""
    if not _HELD.get("address"):
        return ""
    from app.services import window_store

    return window_store.script(_HELD["data"], _HELD["address"].split("\n", 1)[0])


def stop() -> None:
    server = _HELD.get("server")
    if server is not None:
        server.should_exit = True


def wait() -> None:
    thread = _HELD.get("thread")
    if thread is not None:
        thread.join()
    _HELD.pop("address", None)
