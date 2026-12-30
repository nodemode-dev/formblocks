from __future__ import annotations

import os
import sys
from dataclasses import dataclass, field
from pathlib import Path

from app.flex.store import Store

ENV_VAR = "FORMBLOCKS_LDRAW_DIR"
CONFIG_FILE = "ldconfig.ldr"
MANAGED_FOLDER = ("library", "ldraw")
OWN_FOLDER = "my-parts"
EXPLICIT = frozenset({"setting", "environment"})


def child(folder: Path, name: str) -> Path | None:
    exact = folder / name
    if exact.exists():
        return exact
    wanted = name.lower()
    try:
        with os.scandir(folder) as entries:
            for entry in entries:
                if entry.name.lower() == wanted:
                    return folder / entry.name
    except OSError:
        return None
    return None


@dataclass(slots=True)
class LibraryCheck:
    root: Path
    parts: Path | None = None
    primitives: Path | None = None
    config: Path | None = None
    subparts: Path | None = None
    low_res: Path | None = None
    high_res: Path | None = None
    models: Path | None = None
    own_parts: Path | None = None
    own_primitives: Path | None = None
    made: Store | None = None

    @property
    def complete(self) -> bool:
        return self.parts is not None and self.primitives is not None and self.config is not None

    @property
    def missing(self) -> list[str]:
        wanted = (("parts", self.parts), ("p", self.primitives), ("LDConfig.ldr", self.config))
        return [name for name, path in wanted if path is None]

    def as_dict(self) -> dict[str, object]:
        return {
            "root": str(self.root),
            "complete": self.complete,
            "missing": self.missing,
            "subparts": self.subparts is not None,
            "low_res": self.low_res is not None,
            "high_res": self.high_res is not None,
            "models": self.models is not None,
            "own_parts": self.own_parts is not None,
        }


def _dir(folder: Path | None, name: str) -> Path | None:
    if folder is None:
        return None
    found = child(folder, name)
    return found if found is not None and found.is_dir() else None


def check_folder(folder: Path | str) -> LibraryCheck:
    root = Path(folder).expanduser()
    check = LibraryCheck(root=root)
    if not root.is_dir():
        return check
    check.parts = _dir(root, "parts")
    check.primitives = _dir(root, "p")
    config = child(root, CONFIG_FILE)
    check.config = config if config is not None and config.is_file() else None
    check.subparts = _dir(check.parts, "s")
    check.low_res = _dir(check.primitives, "8")
    check.high_res = _dir(check.primitives, "48")
    check.models = _dir(root, "models")
    return check


def check_folder_or_inner(folder: Path | str) -> LibraryCheck:
    check = check_folder(folder)
    if check.complete:
        return check
    inner = child(Path(folder).expanduser(), "ldraw")
    if inner is not None and inner.is_dir():
        nested = check_folder(inner)
        if nested.complete:
            return nested
    return check


def managed_folder(data_dir: Path) -> Path:
    return Path(data_dir).joinpath(*MANAGED_FOLDER)


def own_folder(data_dir: Path) -> Path:
    return Path(data_dir) / OWN_FOLDER


def add_own(check: LibraryCheck, data_dir: Path) -> LibraryCheck:
    own = own_folder(data_dir)
    check.own_parts = _dir(own, "parts")
    check.own_primitives = _dir(own, "p")
    if check.made is None:
        check.made = Store(data_dir)
    return check


def usual_places() -> list[Path]:
    home = Path.home()
    places = [home / "ldraw", home / "LDraw", home / "Documents" / "LDraw", home / ".local" / "share" / "ldraw"]
    if sys.platform.startswith("win"):
        places.append(Path(os.environ.get("SystemDrive", "C:") + "\\") / "LDraw")
        public = os.environ.get("PUBLIC")
        if public:
            places.append(Path(public) / "Documents" / "LDraw")
    elif sys.platform == "darwin":
        places.append(Path("/Applications/LDraw"))
        places.append(Path("/Library/LDraw"))
    else:
        places.extend([Path("/usr/share/ldraw"), Path("/usr/local/share/ldraw"), Path("/opt/ldraw")])
    return places


@dataclass(slots=True)
class Candidate:
    path: Path
    source: str


@dataclass(slots=True)
class LocateResult:
    found: LibraryCheck | None
    source: str = ""
    tried: list[dict[str, object]] = field(default_factory=list)

    def as_dict(self) -> dict[str, object]:
        return {
            "found": self.found.as_dict() if self.found else None,
            "source": self.source,
            "tried": self.tried,
        }


def candidates(data_dir: Path | None, setting: Path | str | None = None, environ: dict[str, str] | None = None) -> list[Candidate]:
    env = os.environ if environ is None else environ
    listed: list[Candidate] = []
    if setting:
        listed.append(Candidate(Path(setting).expanduser(), "setting"))
    if env.get(ENV_VAR):
        listed.append(Candidate(Path(env[ENV_VAR]).expanduser(), "environment"))
    if data_dir is not None:
        listed.append(Candidate(managed_folder(Path(data_dir)), "fetched"))
    listed.extend(Candidate(place, "usual place") for place in usual_places())
    return listed


def locate(data_dir: Path | None, setting: Path | str | None = None, environ: dict[str, str] | None = None) -> LocateResult:
    result = LocateResult(found=None)
    seen: set[str] = set()
    for candidate in candidates(data_dir, setting, environ):
        key = os.path.normcase(str(candidate.path))
        if key in seen:
            continue
        seen.add(key)
        check = check_folder_or_inner(candidate.path)
        result.tried.append({"path": str(candidate.path), "source": candidate.source, "missing": check.missing})
        if check.complete:
            result.found = check
            result.source = candidate.source
            return result
        if candidate.source in EXPLICIT:
            return result
    return result
