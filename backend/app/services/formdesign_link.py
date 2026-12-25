"""FormDesign on this computer: finding it, its layout core as a program FormBlocks can ask, and opening a document in it."""
from __future__ import annotations

import configparser
import hashlib
import json
import logging
import os
import queue
import re
import shlex
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path

from app import __version__
from app.core import config, settings
from app.services import formportal_paths

log = logging.getLogger("formblocks.formdesign")
ENV = "FORMBLOCKS_FORMDESIGN"
DATA_ENV = "FORMDESIGN_DATA_DIR"
APP_ID = "ai.nodemode.formdesign"
PORT = 8196
EXE = ".exe" if os.name == "nt" else ""
CORE = "formdesign-core" + EXE
APP_NAMES = ("formdesign" + EXE, "FormDesign" + EXE)
ENGINE_FILES = "formdesign-engine-files"
UNINSTALL = r"Software\Microsoft\Windows\CurrentVersion\Uninstall"
LOOK_SECONDS = 0.6
CORE_SECONDS = 300
OPEN_WAIT = 2.5
ANSWER_SECONDS = 120
NO_WINDOW = 0x08000000 if os.name == "nt" else 0
MISSING = "FormDesign was not found on this computer. Install it, or choose where it is in Preferences, Building."
_LOCK = threading.RLock()
_VERSIONS: dict[tuple, str] = {}
_ASKED: dict = {"state": "none", "file": None, "note": ""}


class LinkProblem(RuntimeError):
    pass


@dataclass
class Found:
    how: str
    path: Path
    app: list[str] = field(default_factory=list)
    core: Path | None = None
    image: Path | None = None
    source: Path | None = None


def _home() -> Path:
    return Path(os.environ.get("HOME") or os.environ.get("USERPROFILE") or Path.home())


def data_dir() -> Path:
    raw = os.environ.get(DATA_ENV, "").strip()
    if raw:
        return Path(raw).expanduser()
    new, old = Path.home() / "FormDesign", Path.home() / "Formdes"
    return old if old.is_dir() and not new.exists() else new


def clean_env() -> dict:
    """FormBlocks' own bundled libraries must not reach another program."""
    env = dict(os.environ)
    for name in ("LD_LIBRARY_PATH", "DYLD_LIBRARY_PATH"):
        original = env.pop(name + "_ORIG", None)
        if original is not None:
            env[name] = original
        elif getattr(sys, "frozen", False):
            env.pop(name, None)
    bundle = env.get("APPDIR", "")
    if bundle:
        for name, value in list(env.items()):
            if bundle not in value or name == "PATH":
                continue
            kept = [p for p in value.split(os.pathsep) if bundle not in p]
            if kept:
                env[name] = os.pathsep.join(kept)
            else:
                env.pop(name)
        env.pop("APPIMAGE", None)
        env.pop("ARGV0", None)
    return env


def _runs(path: Path) -> bool:
    try:
        return path.is_file() and (os.name == "nt" or os.access(path, os.X_OK))
    except OSError:
        return False


def _core_in(*folders: Path) -> Path | None:
    return next((f / CORE for f in folders if _runs(f / CORE)), None)


def _source(folder: Path) -> bool:
    return (folder / "backend" / "app" / "cli.py").is_file() and (folder / "native" / "formdesign-core").is_dir()


def resolve(given: Path | str, how: str) -> Found | None:
    """What stands at a place: an app, a folder, an AppImage, a program or FormDesign's source folder."""
    path = Path(given).expanduser()
    try:
        if not path.exists():
            return None
    except OSError:
        return None
    if path.is_dir():
        if path.suffix == ".app":
            core = _core_in(path / "Contents" / "MacOS")
            return Found(how, path, ["open", "-a", str(path)], core) if core or path.name.lower() == "formdesign.app" else None
        if _source(path):
            native = path / "native"
            return Found(how, path, [], _core_in(native / "target" / "release", native / "bin", native / "target" / "debug"), source=path)
        inside = path / "FormDesign.app"
        if inside.is_dir():
            return resolve(inside, how)
        for name in APP_NAMES:
            if _runs(path / name) and _core_in(path):
                return Found(how, path / name, [str(path / name)], path / CORE)
        images = sorted((p for p in path.iterdir() if p.name.lower().startswith("formdesign") and p.name.lower().endswith(".appimage") and _runs(p)), reverse=True)
        if images:
            return Found(how, images[0], [str(images[0])], image=images[0])
        core = _core_in(path, path / "bin", path / "usr" / "bin")
        if core is not None:
            app = next((core.parent / n for n in APP_NAMES if _runs(core.parent / n)), None)
            return Found(how, app or core, [str(app)] if app else [], core)
        return None
    if not path.is_file():
        return None
    if path.name.lower().endswith(".appimage"):
        return Found(how, path, [str(path)], image=path) if _runs(path) else None
    real = path.resolve()
    for part in real.parents:
        if part.suffix == ".app":
            return resolve(part, how)
    if real.stem.lower() == "formdesign" and _source(real.parent):
        return resolve(real.parent, how)
    core = _core_in(real.parent)
    if core is None:
        return None
    if real.stem.lower() == "formdesign":
        return Found(how, path, [str(path)], core)
    app = next((real.parent / n for n in APP_NAMES if _runs(real.parent / n)), None)
    return Found(how, app or core, [str(app)] if app else [], core)


def _registry() -> list[Path]:
    if os.name != "nt":
        return []
    import winreg

    out: list[Path] = []
    for hive in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
        for view in (winreg.KEY_WOW64_64KEY, winreg.KEY_WOW64_32KEY):
            try:
                with winreg.OpenKey(hive, UNINSTALL, 0, winreg.KEY_READ | view) as root:
                    for i in range(winreg.QueryInfoKey(root)[0]):
                        with winreg.OpenKey(root, winreg.EnumKey(root, i)) as entry:
                            try:
                                if not str(winreg.QueryValueEx(entry, "DisplayName")[0]).lower().startswith("formdesign"):
                                    continue
                                out.append(Path(str(winreg.QueryValueEx(entry, "InstallLocation")[0]).strip('" ')))
                            except OSError:
                                continue
            except OSError:
                continue
    return [p for p in out if str(p) not in ("", ".")]


def _entry_program(entry: Path) -> Path | None:
    parser = configparser.RawConfigParser(strict=False, interpolation=None)
    parser.optionxform = str
    try:
        parser.read_string(entry.read_text(encoding="utf-8"))
        section = parser["Desktop Entry"]
        words = [section.get("X-FormAI-AppImage", "")] + shlex.split(section.get("Exec", ""))[:1]
    except (OSError, ValueError, KeyError, configparser.Error):
        return None
    for word in words:
        if word:
            return Path(word) if os.path.isabs(word) else Path(shutil.which(word) or word)
    return None


def _flatpak() -> Found | None:
    for base in (_home() / ".local" / "share" / "flatpak", Path("/var/lib/flatpak")):
        files = base / "app" / APP_ID / "current" / "active" / "files"
        if files.is_dir():
            return Found("installed", files, ["flatpak", "run", "--file-forwarding", APP_ID, "@@"], _core_in(files / "bin"))
    return None


def _install_places() -> list[Path]:
    home = _home()
    if sys.platform == "darwin":
        return [Path("/Applications/FormDesign.app"), home / "Applications" / "FormDesign.app"]
    if os.name == "nt":
        local = os.environ.get("LOCALAPPDATA") or str(home / "AppData" / "Local")
        bases = [local, os.path.join(local, "Programs"), *(os.environ.get(n, "") for n in ("ProgramFiles", "ProgramW6432", "ProgramFiles(x86)"))]
        return [Path(b) / "FormDesign" for b in dict.fromkeys(bases) if b] + _registry()
    places = [Path("/usr/bin/formdesign"), Path("/usr/local/bin/formdesign"), Path("/opt/FormDesign"), Path("/opt/formdesign")]
    share = [os.environ.get("XDG_DATA_HOME") or str(home / ".local" / "share"), *(os.environ.get("XDG_DATA_DIRS") or "/usr/local/share:/usr/share").split(":")]
    for base in share:
        folder = Path(base) / "applications"
        for name in (APP_ID + ".desktop", "FormDesign.desktop", "formdesign.desktop"):
            if (folder / name).is_file():
                program = _entry_program(folder / name)
                if program is not None:
                    places.append(program)
    return places + [home / "Applications"]


def _running_program() -> Path | None:
    if os.name == "nt":
        return None
    try:
        lock = json.loads((data_dir() / "engine.lock").read_text(encoding="utf-8"))
        pids = [int(lock.get(k) or 0) for k in ("shell", "pid")]
    except (OSError, ValueError, TypeError, AttributeError):
        return None
    for pid in pids:
        if pid <= 1:
            continue
        try:
            if Path("/proc/self").exists():
                where = os.readlink("/proc/%d/exe" % pid)
            else:
                where = subprocess.run(["ps", "-o", "comm=", "-p", str(pid)], capture_output=True, text=True, timeout=5).stdout.strip()
        except (OSError, subprocess.SubprocessError):
            continue
        if where and _core_in(Path(where).parent):
            return Path(where)
    return None


def _bases() -> list[str]:
    given = os.environ.get("FORMDESIGN_ENGINE_URL", "").rstrip("/")
    ports = [PORT]
    try:
        with open(data_dir() / "Logs" / "formdesign-engine.log", "rb") as handle:
            handle.seek(max(0, handle.seek(0, os.SEEK_END) - 65536))
            seen = re.findall(rb"running on http://127\.0\.0\.1:(\d+)", handle.read())
        if seen:
            ports.insert(0, int(seen[-1]))
    except OSError:
        pass
    return ([given] if given else []) + ["http://127.0.0.1:%d" % p for p in dict.fromkeys(ports)]


def running() -> dict | None:
    """The address and version of the FormDesign that is open now, or None."""
    for base in _bases():
        try:
            with urllib.request.urlopen(base + "/api/version", timeout=LOOK_SECONDS) as answer:
                data = json.loads(answer.read(65536))
        except (OSError, ValueError):
            continue
        if isinstance(data, dict) and data.get("app") == "formdesign":
            return {"url": base, "version": str(data.get("version") or "")}
    return None


def _candidates(chosen: str | None):
    if chosen:
        yield resolve(chosen, "setting")
    if os.environ.get(ENV):
        yield resolve(os.environ[ENV], "variable")
    active = _running_program()
    if active is not None:
        yield resolve(active, "running")
    portal = formportal_paths.program("formdesign", ("formdesign", "FormDesign"))
    if portal is not None:
        yield resolve(portal, "installed")
    for place in _install_places():
        yield resolve(place, "installed")
    if sys.platform.startswith("linux"):
        yield _flatpak()
    if not getattr(sys, "frozen", False):
        for folder in (config.REPO_DIR.parent / "formdesign", _home() / "formdesign"):
            yield resolve(folder, "source")
    on_path = shutil.which("formdesign")
    if on_path:
        yield resolve(on_path, "path")


def chosen_place() -> str | None:
    return settings.store().get().get("formdesign_path")


def mobile() -> bool:
    return bool(getattr(config, "is_mobile", config.is_android)())


def find(chosen: str | None = None) -> Found | None:
    if mobile():
        return None
    partial = None
    for found in _candidates(chosen if chosen is not None else chosen_place()):
        if found is None:
            continue
        if found.core or found.image:
            return found
        partial = partial or found
    return partial


def core_of(found: Found) -> Path:
    """The layout core FormDesign carries; from an AppImage it is copied out once for each version of the file."""
    if found.core is not None:
        return found.core
    if found.image is None:
        if found.source is not None:
            raise LinkProblem("FormDesign's source folder %s has no built layout core. Run ./formdesign install-core there, then try again." % found.source)
        raise LinkProblem("FormDesign at %s has no layout core beside it, so FormBlocks cannot use it. Install FormDesign again." % found.path)
    info = found.image.stat()
    key = hashlib.sha256(("%s|%d|%d" % (found.image.resolve(), info.st_size, info.st_mtime_ns)).encode()).hexdigest()[:16]
    shelf = config.data_dir() / "formdesign-core"
    kept = shelf / key / CORE
    if _runs(kept):
        return kept
    with tempfile.TemporaryDirectory(prefix="formblocks-fd-") as work:
        try:
            subprocess.run([str(found.image), "--appimage-extract", "usr/bin/" + CORE], cwd=work, env=clean_env(), stdin=subprocess.DEVNULL,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120, check=False)
        except (OSError, subprocess.SubprocessError) as err:
            raise LinkProblem("FormDesign's AppImage could not be read: %s." % err) from None
        out = Path(work) / "squashfs-root" / "usr" / "bin" / CORE
        if not out.is_file():
            raise LinkProblem("FormDesign's AppImage %s holds no layout core. Download FormDesign again." % found.image)
        shutil.rmtree(shelf, ignore_errors=True)
        kept.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(out, kept)
        kept.chmod(0o755)
    return kept


def version_of(core: Path) -> str:
    info = core.stat()
    key = (str(core), info.st_size, info.st_mtime_ns)
    if key not in _VERSIONS:
        try:
            done = subprocess.run([str(core), "--version"], capture_output=True, text=True, timeout=20, env=clean_env(), stdin=subprocess.DEVNULL, creationflags=NO_WINDOW)
        except (OSError, subprocess.SubprocessError) as err:
            raise LinkProblem("FormDesign's layout core did not start: %s." % err) from None
        text = done.stdout.strip()
        if done.returncode != 0 or not re.match(r"^\d+\.\d+", text):
            raise LinkProblem("FormDesign's layout core did not start: %s" % ((done.stderr.strip().splitlines() or ["no answer"])[-1][:200]))
        _VERSIONS[key] = text.split()[0]
    return _VERSIONS[key]


def status(chosen: str | None = None) -> dict:
    setting = chosen if chosen is not None else chosen_place()
    out = {"found": False, "how": None, "path": None, "version": None, "running": False, "can_make": False, "can_open": False, "reason": None, "problem": None,
           "setting": setting, "data_folder": str(data_dir()), "opening": asked()}
    if mobile():
        return out | {"reason": "mobile", "problem": config.not_on_android("Laying out a manual with FormDesign")}
    live = running()
    found = find(chosen)
    if setting and (found is None or found.how != "setting"):
        given = resolve(setting, "setting")
        if given is None:
            out |= {"reason": "setting", "problem": "%s is not FormDesign. Choose the FormDesign app, its folder or its program, or clear the choice." % setting}
        else:
            try:
                core_of(given)
            except (LinkProblem, OSError) as err:
                out |= {"reason": "core", "problem": str(err)}
    if live:
        out |= {"running": True, "version": live["version"], "can_open": True}
    if found is None:
        if not out["problem"]:
            out |= {"reason": "missing", "problem": "FormDesign is open, but its program was not found. Choose where it is in Preferences, Building." if live else MISSING}
        return out | {"found": bool(live), "how": "running" if live else None}
    out |= {"found": True, "how": found.how, "path": str(found.path), "can_open": bool(live or found.app)}
    try:
        out["version"] = version_of(core_of(found))
        out["can_make"] = True
    except (LinkProblem, OSError) as err:
        out |= {"reason": "core", "problem": str(err)}
    return out


def font_dirs(found: Found) -> list[Path]:
    root = data_dir()
    dirs = [root / "Fonts", root / "Cloud Fonts"]
    if found.source is not None:
        dirs.append(found.source / "backend" / "app" / "fonts")
    if found.core is not None:
        dirs.append(found.core.parent / ENGINE_FILES / "fonts")
    return [d for d in dirs if d.is_dir()]


class Core:
    """One run of FormDesign's layout core: a JSON request a line, and an answer that may carry bytes."""

    def __init__(self, found: Found) -> None:
        env = clean_env()
        env["FORMDESIGN_FONT_DIRS"] = os.pathsep.join(str(d) for d in font_dirs(found))
        program = core_of(found)
        try:
            self.proc = subprocess.Popen([str(program)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env=env, creationflags=NO_WINDOW)
        except OSError as err:
            raise LinkProblem("FormDesign's layout core did not start: %s." % err) from None
        self.answers: queue.Queue = queue.Queue()
        self.last = 0
        threading.Thread(target=self._read, name="formdesign-core", daemon=True).start()

    def _read(self) -> None:
        try:
            while True:
                line = self.proc.stdout.readline()
                if not line:
                    break
                head = json.loads(line)
                size = int(head.get("bin") or 0)
                self.answers.put((head, self.proc.stdout.read(size) if size else b""))
        except (OSError, ValueError):
            pass
        self.answers.put(None)

    def call(self, method: str, params: dict | None = None, timeout: float = CORE_SECONDS) -> tuple:
        self.last += 1
        try:
            self.proc.stdin.write(json.dumps({"id": self.last, "method": method, "params": params or {}}).encode("utf-8") + b"\n")
            self.proc.stdin.flush()
            got = self.answers.get(timeout=timeout)
        except (OSError, ValueError):
            raise LinkProblem("FormDesign's layout core stopped while making the manual.") from None
        except queue.Empty:
            raise LinkProblem("FormDesign's layout core did not answer in %d seconds." % timeout) from None
        if got is None:
            self.answers.put(None)
            raise LinkProblem("FormDesign's layout core stopped while making the manual.")
        head, data = got
        if not head.get("ok"):
            raise LinkProblem("FormDesign refused a step of the layout: %s" % str(head.get("error") or method)[:300])
        return head.get("result"), data

    def run(self, command: str, params: dict | None = None):
        return self.call("exec", {"command": command, "params": params or {}})[0]

    def batch(self, commands: list[dict]) -> list:
        return self.call("batch", {"commands": commands, "atomic": False})[0]["results"]

    def close(self) -> None:
        try:
            self.proc.stdin.close()
            self.proc.wait(3)
        except (OSError, subprocess.SubprocessError):
            self.proc.kill()

    def __enter__(self) -> "Core":
        return self

    def __exit__(self, *_exc) -> None:
        self.close()


def _agent_key() -> str:
    try:
        return (data_dir() / "mcp-agent.key").read_text(encoding="utf-8").strip()
    except OSError:
        return ""


def _request(url: str, body: dict | None, session: str | None = None, timeout: float = ANSWER_SECONDS) -> tuple[dict, str | None]:
    headers = {"Content-Type": "application/json", "Accept": "application/json", "User-Agent": "FormBlocks/%s" % __version__}
    if _agent_key():
        headers["Authorization"] = "Bearer " + _agent_key()
    if session:
        headers["Mcp-Session-Id"] = session
    request = urllib.request.Request(url, data=json.dumps(body).encode("utf-8") if body is not None else None, headers=headers, method="POST" if body is not None else "GET")
    try:
        with urllib.request.urlopen(request, timeout=timeout) as answer:
            return json.loads(answer.read()), answer.headers.get("Mcp-Session-Id")
    except urllib.error.HTTPError as err:
        if err.code in (401, 403):
            raise LinkProblem("FormDesign is open but did not accept FormBlocks. Close FormDesign and open it again, then try once more.") from None
        raise LinkProblem("FormDesign answered with error %d." % err.code) from None
    except (OSError, ValueError) as err:
        raise LinkProblem("FormDesign stopped answering: %s." % err) from None


def read(path: str) -> dict | None:
    """One of the pages FormDesign lets another program read while it is open."""
    live = running()
    if live is None:
        return None
    try:
        return _request(live["url"] + path, None, timeout=10)[0]
    except LinkProblem:
        return None


def _ask_running(url: str, path: Path) -> None:
    hello = {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-11-25", "capabilities": {}, "clientInfo": {"name": "FormBlocks", "version": __version__}}}
    _answer, session = _request(url + "/mcp", hello, timeout=20)
    asked_for = {"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": "open_document", "arguments": {"path": str(path)}}}
    answer, _ = _request(url + "/mcp", asked_for, session)
    result = answer.get("result") or {}
    text = " ".join(str(c.get("text") or "") for c in result.get("content") or [] if isinstance(c, dict))
    if "No FormDesign window is open" in text:
        raise LinkProblem("FormDesign is running without its window. Open FormDesign, then try again.")
    if "did not approve" in text or "did not allow" in text:
        raise LinkProblem("FormDesign did not open the manual: its question was refused or not answered. The manual is %s." % path)
    if answer.get("error") or result.get("isError"):
        raise LinkProblem("FormDesign did not open the manual: %s" % (text or str((answer.get("error") or {}).get("message") or "no reason given"))[:300])


def asked() -> dict:
    with _LOCK:
        return dict(_ASKED)


def _note(state: str, path: Path | None, note: str = "") -> None:
    with _LOCK:
        _ASKED.update(state=state, file=str(path) if path else None, note=note)


def _start(command: list[str]) -> None:
    kwargs: dict = {"stdin": subprocess.DEVNULL, "stdout": subprocess.DEVNULL, "stderr": subprocess.DEVNULL, "env": clean_env()}
    if os.name == "nt":
        kwargs["creationflags"] = getattr(subprocess, "DETACHED_PROCESS", 0) | getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
    else:
        kwargs["start_new_session"] = True
    try:
        subprocess.Popen(command, **kwargs)
    except OSError as err:
        raise LinkProblem("FormDesign could not be started: %s." % err) from None


def open_document(path: Path) -> dict:
    """Opens path in FormDesign: the one that is open, which asks the person first, else the app started with the file."""
    if mobile():
        raise LinkProblem(config.not_on_android("Opening a manual in FormDesign"))
    found = find()
    live = running()
    if found is not None and found.app and (live is None or sys.platform == "darwin"):
        _start(found.app + [str(path)] + (["@@"] if "@@" in found.app else []))
        _note("opened", path)
        return {"state": "opened", "file": str(path), "note": "FormDesign is opening the manual."}
    if live is None:
        raise LinkProblem(MISSING if found is None else "This FormDesign has no app to start. Open FormDesign yourself, then open %s in it." % path)
    _note("waiting", path, "FormDesign asks whether FormBlocks may open the manual. Answer in FormDesign's window.")
    problem: list[str] = []

    def work() -> None:
        try:
            _ask_running(live["url"], path)
            _note("opened", path)
        except LinkProblem as err:
            problem.append(str(err))
            _note("failed", path, str(err))
        except Exception as err:
            log.exception("asking FormDesign to open a manual failed")
            problem.append(str(err))
            _note("failed", path, str(err))

    worker = threading.Thread(target=work, name="formdesign-open", daemon=True)
    worker.start()
    limit = time.monotonic() + OPEN_WAIT
    while worker.is_alive() and time.monotonic() < limit:
        time.sleep(0.05)
    if problem:
        raise LinkProblem(problem[0])
    return asked() | {"note": asked()["note"] or "The manual is open in FormDesign."}
