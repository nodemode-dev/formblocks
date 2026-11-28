#!/usr/bin/env python3
import hashlib
import json
import re
import subprocess
import sys
import sysconfig
import textwrap
from importlib import metadata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src-tauri" / "licenses"
NAMED = re.compile(r"^(licen[cs]e|licen[cs]es|copying|notice|copyright|unlicen[cs]e)([-_. ].*)?$", re.I)
TOOLS = {"pip", "setuptools", "wheel", "pyinstaller", "pyinstaller-hooks-contrib", "altgraph", "packaging"}
WIDE = 400


def norm(name: str) -> str:
    return re.sub(r"[-_.]+", "-", name).lower()


def tidy(text: str) -> str:
    lines = []
    for line in text.replace("\r\n", "\n").replace("\r", "\n").replace("\t", "    ").replace(chr(0x2014), "--").replace(chr(0x2013), "-").splitlines():
        line = line.rstrip()
        if len(line) <= WIDE:
            lines.append(line)
            continue
        lead = line[: len(line) - len(line.lstrip())]
        lines += textwrap.wrap(line, 100, initial_indent=lead, subsequent_indent=lead, break_long_words=True, break_on_hyphens=False)
    return "\n".join(lines).strip("\n") + "\n"


class Book:
    def __init__(self, title: str, intro: str) -> None:
        self.parts = [title, "", *textwrap.wrap(intro, 100), ""]
        self.seen: dict[str, str] = {}
        self.missing: list[str] = []

    def entry(self, name: str, version: str, licence: str, files: list[tuple[str, Path]]) -> None:
        self.parts += ["=" * 100, f"{name} {version}", f"Licence: {licence or 'not stated in its metadata'}", ""]
        if not files:
            self.missing.append(f"{name} {version}")
            self.parts += ["No licence file comes with this package; its licence is the one named above.", ""]
        for label, path in files:
            try:
                text = tidy(path.read_text(encoding="utf-8", errors="replace"))
            except OSError:
                continue
            digest = hashlib.sha256(text.encode("utf-8")).hexdigest()
            if digest in self.seen:
                self.parts += [f"{label}: the same text as {self.seen[digest]} above.", ""]
                continue
            self.seen[digest] = f"{label} of {name} {version}"
            self.parts += [f"{label}:", "", text]

    def write(self, name: str) -> None:
        OUT.mkdir(parents=True, exist_ok=True)
        (OUT / name).write_text("\n".join(self.parts).rstrip("\n") + "\n", encoding="utf-8", newline="\n")
        print(f"{name}: {len(self.seen)} texts; no licence file for: {', '.join(self.missing) or 'none'}")


def requirement_names(path: Path) -> list[str]:
    names = []
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.split("#", 1)[0].strip()
        if line and not line.startswith("-"):
            names.append(line)
    return names


def python_closure(lines: list[str]) -> dict:
    from pip._vendor.packaging.requirements import Requirement

    seen: dict = {}
    todo = [Requirement(line) for line in lines]
    while todo:
        req = todo.pop()
        key = norm(req.name)
        if key in TOOLS:
            continue
        try:
            dist = metadata.distribution(req.name)
        except metadata.PackageNotFoundError:
            seen.setdefault(key, None)
            continue
        extras = set(req.extras)
        have = seen.get(key)
        if have is not None and extras <= have[1]:
            continue
        seen[key] = (dist, extras | (have[1] if have else set()))
        for text in dist.requires or []:
            sub = Requirement(text)
            if sub.marker is None or any(sub.marker.evaluate({"extra": e}) for e in extras | {""}):
                sub.marker = None
                todo.append(sub)
    return seen


def dist_files(dist) -> list[tuple[str, Path]]:
    found = []
    for f in dist.files or []:
        parts = f.parts
        if not parts[0].endswith(".dist-info") or len(parts) < 2:
            continue
        if parts[1] == "licenses" and len(parts) > 2:
            found.append(("/".join(parts[2:]), Path(str(dist.locate_file(f)))))
        elif len(parts) == 2 and NAMED.match(parts[1]):
            found.append((parts[1], Path(str(dist.locate_file(f)))))
    return [(label, path) for label, path in sorted(found) if path.is_file()]


def do_python() -> None:
    book = Book("Licences of the engine's Python packages and of Python itself",
                "FormBlocks' engine is frozen with PyInstaller from backend/requirements.txt. These are the licence texts of "
                "the packages that freeze carries, as each package ships them, and of the Python interpreter inside it. "
                "Written by setup/collect_licenses.py; do not edit by hand.")
    stdlib = Path(sysconfig.get_paths()["stdlib"])
    own = [p for p in (stdlib / "LICENSE.txt", stdlib.parent / "LICENSE.txt", Path(sys.base_prefix) / "LICENSE.txt") if p.is_file()]
    book.entry("Python", ".".join(map(str, sys.version_info[:3])), "PSF-2.0", [("LICENSE.txt", own[0])] if own else [])
    absent = []
    for key, value in sorted(python_closure(requirement_names(ROOT / "backend" / "requirements.txt")).items()):
        if value is None:
            absent.append(key)
            book.parts += ["=" * 100, key, "Not installed on the computer that wrote this file (it is for another system); NOTICE.md names its licence.", ""]
            continue
        dist = value[0]
        meta = dist.metadata
        book.entry(meta["Name"], dist.version, meta.get("License-Expression") or meta.get("License") or "", dist_files(dist))
    book.write("python.txt")
    print("python: named but not installed in this Python:", ", ".join(absent) or "none")


def do_npm() -> None:
    book = Book("Licences of the window's npm packages",
                "The packages in the dependencies of frontend/package.json and what they depend on: the code the window's "
                "build carries. Build tools are not shipped and are not listed. Written by setup/collect_licenses.py; do not edit by hand.")
    modules = ROOT / "frontend" / "node_modules"
    todo = sorted(json.loads((ROOT / "frontend" / "package.json").read_text(encoding="utf-8")).get("dependencies", {}), reverse=True)
    seen = set()
    while todo:
        name = todo.pop()
        if name in seen:
            continue
        seen.add(name)
        meta_path = modules / name / "package.json"
        if not meta_path.is_file():
            book.missing.append(f"{name} (not installed)")
            continue
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        todo += sorted(meta.get("dependencies", {}), reverse=True)
        files = [(p.name, p) for p in sorted((modules / name).iterdir()) if p.is_file() and NAMED.match(p.name)]
        book.entry(name, meta.get("version", ""), str(meta.get("license", "")), files)
    book.write("npm.txt")


def do_rust() -> None:
    book = Book("Licences of the desktop shell's Rust crates",
                "Every crate src-tauri/Cargo.lock names for any platform, as cargo metadata lists them, with the licence files "
                "each crate ships. Written by setup/collect_licenses.py; do not edit by hand.")
    out = subprocess.run(["cargo", "metadata", "--format-version", "1", "--locked", "--manifest-path", str(ROOT / "src-tauri" / "Cargo.toml")],
                         check=True, capture_output=True, text=True).stdout
    for pkg in sorted(json.loads(out)["packages"], key=lambda p: (p["name"], p["version"])):
        if pkg.get("source") is None:
            continue
        folder = Path(pkg["manifest_path"]).parent
        files = [(p.name, p) for p in sorted(folder.iterdir()) if p.is_file() and NAMED.match(p.name)]
        if pkg.get("license_file") and not files:
            path = folder / pkg["license_file"]
            files = [(pkg["license_file"], path)] if path.is_file() else []
        book.entry(pkg["name"], pkg["version"], pkg.get("license") or "", files)
    book.write("rust.txt")


def main(argv: list[str]) -> int:
    steps = {"python": do_python, "npm": do_npm, "rust": do_rust}
    chosen = argv or list(steps)
    unknown = [s for s in chosen if s not in steps]
    if unknown:
        print(f"usage: collect_licenses.py [{'|'.join(steps)}] ...; unknown: {', '.join(unknown)}", file=sys.stderr)
        return 2
    for step in chosen:
        steps[step]()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
