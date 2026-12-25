import json
import logging
import os
import re
import socket
import sys
import time
from logging.handlers import RotatingFileHandler
from pathlib import Path

LOG_NAME = "formblocks-engine.log"
LOCK_NAME = "engine.lock"
PORT_NAME = "engine.port"
STEADY_NAME = "window-port.txt"
LOG_BYTES = 1_048_576
LOG_KEEP = 3
STARTED = time.time()
_FORMAT = "%(asctime)s %(levelname)s %(name)s %(message)s"
_LOGGERS = ("formblocks", "uvicorn", "uvicorn.error", "uvicorn.access")


_SECRET = re.compile(r"(token=)[^&\s\"']+")


class Redact(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        text = record.getMessage()
        if "token=" in text:
            record.msg, record.args = _SECRET.sub(r"\1[hidden]", text), ()
        return True


class AlreadyRunning(RuntimeError):
    pass


def apply_switches(argv: list[str]) -> list[str]:
    rest: list[str] = []
    items = list(argv)
    valued = {"--user-data-dir": "FORMBLOCKS_DATA_DIR", "--port": "FORMBLOCKS_PORT", "--log-level": "FORMBLOCKS_LOG_LEVEL"}
    flags = {"--portable": ("FORMBLOCKS_PORTABLE", "1")}
    i = 0
    while i < len(items):
        arg = items[i]
        name, eq, value = arg.partition("=")
        if name in valued:
            if not eq:
                i += 1
                value = items[i] if i < len(items) else ""
            if value:
                os.environ[valued[name]] = value
        elif arg in flags:
            os.environ[flags[arg][0]] = flags[arg][1]
        else:
            rest.append(arg)
        i += 1
    return rest


def log_path(data: Path) -> Path:
    folder = data / "Logs"
    folder.mkdir(parents=True, exist_ok=True)
    return folder / LOG_NAME


def start_logging(data: Path) -> Path:
    path = log_path(data)
    reopened = any(h.get_name() == "formblocks-file" and h.baseFilename == os.path.abspath(path) for h in logging.getLogger("formblocks").handlers)
    stop_logging()
    try:
        size = int(os.environ.get("FORMBLOCKS_LOG_BYTES", "") or LOG_BYTES)
    except ValueError:
        size = LOG_BYTES
    level = getattr(logging, os.environ.get("FORMBLOCKS_LOG_LEVEL", "INFO").upper(), logging.INFO)
    handler = RotatingFileHandler(path, maxBytes=max(size, 1024), backupCount=LOG_KEEP, encoding="utf-8")
    handler.setFormatter(logging.Formatter(_FORMAT))
    handler.addFilter(Redact())
    handler.set_name("formblocks-file")
    for name in _LOGGERS:
        log = logging.getLogger(name)
        log.addHandler(handler)
        if name == "formblocks" or log.level == logging.NOTSET or log.level > level:
            log.setLevel(level)
    if not reopened:
        logging.getLogger("formblocks").info("engine started, pid %s, data folder %s", os.getpid(), data)
    return path


def stop_logging() -> None:
    for name in _LOGGERS:
        log = logging.getLogger(name)
        for handler in list(log.handlers):
            if handler.get_name() == "formblocks-file":
                log.removeHandler(handler)
                handler.close()


def _free(port: int) -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        if port and sys.platform != "win32":
            probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        probe.bind(("127.0.0.1", port))
        return probe.getsockname()[1]


def steady_port(data: Path) -> int:
    """The port of the last start when it is free, else a new free one, kept for the next start."""
    kept = data / STEADY_NAME
    try:
        port = int(kept.read_text(encoding="utf-8"))
        if 1024 <= port <= 65535:
            return _free(port)
    except (OSError, ValueError):
        pass
    port = _free(0)
    try:
        kept.write_text(str(port), encoding="utf-8")
    except OSError:
        pass
    return port


LOCK_AT = 1 << 30
_held: int | None = None


def _take(fd: int) -> bool:
    try:
        if sys.platform == "win32":
            import msvcrt

            os.lseek(fd, LOCK_AT, os.SEEK_SET)
            msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
        else:
            import fcntl

            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        return False
    return True


def _drop(fd: int) -> None:
    try:
        if sys.platform == "win32":
            import msvcrt

            os.lseek(fd, LOCK_AT, os.SEEK_SET)
            msvcrt.locking(fd, msvcrt.LK_UNLCK, 1)
        else:
            import fcntl

            fcntl.flock(fd, fcntl.LOCK_UN)
    except OSError:
        pass
    os.close(fd)


def claim(data: Path) -> Path:
    global _held
    lock = data / LOCK_NAME
    if _held is not None:
        return lock
    fd = os.open(lock, os.O_RDWR | os.O_CREAT, 0o600)
    if not _take(fd):
        try:
            held = int(json.loads(lock.read_text()).get("pid", 0))
        except (OSError, ValueError, AttributeError):
            held = 0
        os.close(fd)
        named = f" (engine process {held})" if held else ""
        raise AlreadyRunning(f"FormBlocks is already running on {data}{named}.")
    os.lseek(fd, 0, os.SEEK_SET)
    os.ftruncate(fd, 0)
    os.write(fd, json.dumps({"pid": os.getpid(), "started": int(STARTED)}).encode())
    _held = fd
    return lock


def release(data: Path) -> None:
    global _held
    try:
        if int(json.loads((data / PORT_NAME).read_text()).get("pid", 0)) == os.getpid():
            (data / PORT_NAME).unlink()
    except (OSError, ValueError, AttributeError):
        pass
    if _held is None:
        return
    fd, _held = _held, None
    try:
        os.ftruncate(fd, 0)
    except OSError:
        pass
    _drop(fd)
