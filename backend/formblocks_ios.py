"""The engine inside FormBlocks for iPhone and iPad: the Swift app imports this module and calls start().

The same FastAPI service as the desktop, on 127.0.0.1 for the app's web view. start() and resume() answer the address
and the window key on two lines. iOS may close the listening socket while the app is in the background, so the app calls
resume() each time it comes back.
"""

import http.client
import json
import logging
import os
import socket
import threading
import time
from pathlib import Path

HOST = "127.0.0.1"
START_LIMIT = 120.0
STOP_LIMIT = 6.0
ANSWER_LIMIT = 3.0
PORT_FILE = "ios-port.txt"
FETCHED = ("library", "shadow", "meshes", "Logs")
log = logging.getLogger("formblocks.ios")
_LOCK = threading.RLock()
_HELD: dict = {}


def _environment(home: str, documents: str) -> Path:
    data = Path(home) / "FormBlocks"
    os.environ["FORMBLOCKS_DATA_DIR"] = str(data)
    os.environ["FORMBLOCKS_PLATFORM"] = "ios"
    os.environ["FORMBLOCKS_DESKTOP"] = "1"
    os.environ["FORMBLOCKS_WINDOW_KEY_STDOUT"] = "1"
    if documents:
        Path(documents).mkdir(parents=True, exist_ok=True)
        os.environ["FORMBLOCKS_DOCUMENTS_DIR"] = documents
        os.environ["HOME"] = str(Path(documents).parent)
    else:
        os.environ["HOME"] = home
    dist = Path(__file__).resolve().parent / "formblocks_dist"
    if (dist / "index.html").is_file():
        os.environ["FORMBLOCKS_DIST"] = str(dist)
    data.mkdir(parents=True, exist_ok=True)
    return data


def _certificates() -> None:
    import certifi

    os.environ["SSL_CERT_FILE"] = certifi.where()


def _leave_out_of_backups(data: Path) -> None:
    from app.core import ios_system

    for name in FETCHED:
        folder = data / name
        folder.mkdir(exist_ok=True)
        ios_system.keep_out_of_backup(folder)


def _last_port(data: Path) -> int:
    try:
        port = int((data / PORT_FILE).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return 0
    return port if 1024 <= port <= 65535 else 0


def _listen(data: Path, wanted: int) -> socket.socket:
    """The port used before when it is free, because the window keeps its own settings by address."""
    for port in dict.fromkeys((wanted, 0)):
        listener = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            listener.bind((HOST, port))
            break
        except OSError:
            listener.close()
            if port == 0:
                raise
    got = listener.getsockname()[1]
    try:
        (data / PORT_FILE).write_text(str(got), encoding="utf-8")
    except OSError:
        log.warning("the port could not be written down for the next start")
    return listener


def _serve(data: Path, wanted: int) -> None:
    import uvicorn

    from app.core import runtime
    from app.main import app

    runtime.claim(data)
    listener = _listen(data, wanted)
    port = listener.getsockname()[1]
    server = uvicorn.Server(uvicorn.Config(app, host=HOST, port=port, loop="asyncio", http="h11", ws="wsproto", lifespan="on",
                                           log_level="info", access_log=False, timeout_graceful_shutdown=2))
    failure: list[BaseException] = []

    def work() -> None:
        try:
            server.run(sockets=[listener])
        except BaseException as err:
            failure.append(err)
            log.exception("the engine stopped on an error")
        finally:
            listener.close()
            runtime.release(data)

    thread = threading.Thread(target=work, name="formblocks-engine", daemon=True)
    thread.start()
    deadline = time.monotonic() + START_LIMIT
    while not server.started:
        if failure or not thread.is_alive():
            raise RuntimeError(f"FormBlocks could not start its engine: {failure[0] if failure else 'it gave no reason'}")
        if time.monotonic() > deadline:
            server.should_exit = True
            raise RuntimeError(f"FormBlocks' engine did not start within {int(START_LIMIT)} seconds.")
        time.sleep(0.05)
    _HELD.update(server=server, thread=thread, port=port, data=data)
    log.info("engine serving on %s:%s with data in %s", HOST, port, data)


def _address() -> str:
    from app.core import guard

    return f"http://{HOST}:{_HELD['port']}\n{guard.WINDOW_KEY}"


def _alive() -> bool:
    thread = _HELD.get("thread")
    return thread is not None and thread.is_alive()


def _answers() -> bool:
    """A refused or broken connection means nobody listens any more. A slow answer may be a busy engine: ask once more."""
    for limit in (ANSWER_LIMIT, 3 * ANSWER_LIMIT):
        call = http.client.HTTPConnection(HOST, _HELD["port"], timeout=limit)
        try:
            call.request("GET", "/api/health")
            return call.getresponse().status == 200
        except TimeoutError:
            continue
        except (OSError, http.client.HTTPException):
            return False
        finally:
            call.close()
    return False


def start(home: str, documents: str = "", options_json: str = "{}") -> str:
    """home: the app's Application Support folder. documents: its Documents folder. options_json may hold port, the one
    to use when it is free."""
    with _LOCK:
        if _alive():
            return resume()
        try:
            options = json.loads(options_json or "{}")
        except ValueError:
            options = {}
        options = options if isinstance(options, dict) else {}
        data = _environment(str(home), str(documents or ""))

        from app.core import runtime

        runtime.start_logging(data)
        try:
            _certificates()
            _leave_out_of_backups(data)
            asked = options.get("port")
            _serve(data, asked if isinstance(asked, int) and 1024 <= asked <= 65535 else _last_port(data))
        except BaseException:
            log.exception("the engine did not start")
            raise
        return _address()


def resume() -> str:
    """After the background: the same address when the engine still listens, else a new listener on the same port."""
    with _LOCK:
        if not _HELD.get("data"):
            raise RuntimeError("FormBlocks' engine has not been started yet.")
        if _alive() and _answers():
            return _address()
        log.info("iOS closed the engine's port in the background; opening it again")
        data, port = _HELD["data"], _HELD["port"]
        _finish()
        _serve(data, port)
        return _address()


def _finish() -> None:
    server, thread = _HELD.get("server"), _HELD.get("thread")
    if server is None or thread is None:
        return
    server.should_exit = True
    thread.join(STOP_LIMIT)
    if thread.is_alive():
        server.force_exit = True
        thread.join(STOP_LIMIT)
    if thread.is_alive():
        raise RuntimeError("FormBlocks' engine is busy and could not be opened again. Close the app and open it once more.")


def stop() -> None:
    with _LOCK:
        _finish()
        _HELD.clear()
