"""Fetches and stages the Python parts of FormBlocks for iPhone and iPad. setup/ios runs it.

  python3 setup/ios_wheels.py python     ios/Frameworks/Python.xcframework, from the pinned support package
  python3 setup/ios_wheels.py packages   ios/staged/app_packages.iphoneos and .iphonesimulator, from
                                         backend/requirements_ios.txt
  python3 setup/ios_wheels.py compile    the .pyc files of ios/staged/app
  python3 setup/ios_wheels.py check      says now whether pydantic-core can be built here
      --prebuilt                         fetch a ready-made pydantic-core instead of building it (packages, check)

Every download is checked against a SHA-256 kept in this repository and is kept in ios/downloads. pydantic-core is the
one package PyPI has no iPhone wheel for, so it is built from PyPI's source archive with Rust and maturin, once.
"""
import argparse
import base64
import csv
import hashlib
import io
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
REQUIREMENTS = REPO / "backend" / "requirements_ios.txt"
IOS = REPO / "ios"
DOWNLOADS = IOS / "downloads"
WHEELS = IOS / "wheels"
PYTHON = "3.13"
PYTHON_FULL = "3.13.18"
SUPPORT = ("https://github.com/beeware/Python-Apple-support/releases/download/3.13-b20/Python-3.13-iOS-support.b20.tar.gz",
           "817b564fc4cc89be39ae1b165c8e1840efcbbfa3dfdd4e66dc2937319ce229a5")
CORE = "pydantic-core"
CORE_READY = {
    "iphoneos": ("https://pypi.flet.dev/-/ver_1xBEkw/pydantic_core-2.50.4-1-cp313-cp313-ios_13_0_arm64_iphoneos.whl",
                 "5f3c92675bb78527714af6ed9448a87c8d5f0717e9f666fd1234eac10952af2c"),
    "iphonesimulator": ("https://pypi.flet.dev/-/ver_27iJTJ/pydantic_core-2.50.4-1-cp313-cp313-ios_13_0_arm64_iphonesimulator.whl",
                        "16ca8a45d93a711ac77f3cddecab1cf4222417eda08baa5009bc02777aa87617"),
}
CORE_SOURCE = ("https://files.pythonhosted.org/packages/9c/0f/34f9ce4ba701dd0b815033ef94d99b56f66200e578ee6052aa3ac26f064e/pydantic_core-2.50.4.tar.gz",
               "aead3b74b68396bf0feab5d57e050b730ded7df55853c1e048a87e00aaf033c6")
MATURIN = "maturin==1.16.0 --hash=sha256:131fcc17ddb3ccc48aa183d2172ebf994c322b858e1b9694fb8744d783df66f6"
TARGET_OS = "17.0"
SLICES = {
    "iphoneos": ("aarch64-apple-ios", "ios-arm64"),
    "iphonesimulator": ("aarch64-apple-ios-sim", "ios-arm64_x86_64-simulator"),
}
NOT_SHIPPED = ("test", "idlelib", "tkinter", "turtledemo", "turtle.py", "ensurepip", "venv", "lib2to3", "pydoc_data")
TEST_MODULE = re.compile(r"^(_test|_ctypes_test|_xxtestfuzz|xxlimited|xxsubtype)")
BUILD_ONLY = (".a", ".h", ".c", ".pxd", ".pyx", ".pyi")
RUST_HELP = ("Rust is needed, with its rustup command, to build one of the engine's packages (pydantic-core). Install it with\n"
             "    curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh\n"
             "    rustup target add aarch64-apple-ios aarch64-apple-ios-sim\n"
             "Run the second line in a new terminal, then ./formblocks ios again.")
PREBUILT_MEANS = ("--prebuilt: pydantic-core comes ready-made from a third party's package index; it is always the same file, "
                  "but nobody at FormBlocks can check what was compiled into it, and it runs inside the app that holds your keys")


class Gone(Exception):
    pass


def say(text: str) -> None:
    print(f"   {text}", flush=True)


def fetch(url: str, sha256: str, tries: int = 4) -> Path:
    target = DOWNLOADS / url.rsplit("/", 1)[-1]
    if target.is_file() and hashlib.sha256(target.read_bytes()).hexdigest() == sha256:
        return target
    DOWNLOADS.mkdir(parents=True, exist_ok=True)
    data = b""
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(url, timeout=300) as response:
                data = response.read()
            break
        except urllib.error.HTTPError as err:
            if err.code not in (429, 500, 502, 503, 504) or attempt == tries - 1:
                raise Gone(f"{url} answered {err.code}") from None
        except OSError as err:
            data = with_curl(url)
            if data:
                break
            if attempt == tries - 1:
                raise Gone(f"{url} could not be reached: {getattr(err, 'reason', err)}") from None
        time.sleep(3 * (attempt + 1))
    got = hashlib.sha256(data).hexdigest()
    if got != sha256:
        raise Gone(f"{url} is not the file FormBlocks was checked with (its SHA-256 is {got}); it was not used")
    part = target.with_name(target.name + ".part")
    part.write_bytes(data)
    os.replace(part, target)
    return target


def with_curl(url: str) -> bytes:
    """Some Python installs on a Mac have no certificates of their own; curl uses the system's."""
    if not shutil.which("curl"):
        return b""
    return subprocess.run(["curl", "-fsSL", "--proto", "=https", "--proto-redir", "=https", url], capture_output=True).stdout


def stamp(*parts: str) -> str:
    return hashlib.sha256("\n".join(parts).encode()).hexdigest()


def is_current(folder: Path, mark: str) -> bool:
    try:
        return folder.with_name(folder.name + ".stamp").read_text(encoding="utf-8") == mark
    except OSError:
        return False


def put_in_place(made: Path, folder: Path, mark: str) -> None:
    note = folder.with_name(folder.name + ".stamp")
    note.unlink(missing_ok=True)
    shutil.rmtree(folder, ignore_errors=True)
    folder.parent.mkdir(parents=True, exist_ok=True)
    shutil.move(str(made), str(folder))
    note.write_text(mark, encoding="utf-8")


def compiler() -> str | None:
    if sys.version_info[:2] == (3, 13):
        return sys.executable
    return shutil.which(f"python{PYTHON}")


def compile_all(folder: Path) -> None:
    """Python files are compiled here because the app's own folder cannot be written on the phone."""
    tool = compiler()
    if tool is None:
        say(f"python{PYTHON} is not on this computer, so the app starts more slowly (brew install python@{PYTHON} changes that)")
        return
    subprocess.run([tool, "-I", "-m", "compileall", "-q", "-j", "0", "--invalidation-mode", "unchecked-hash", "-s", str(folder), str(folder)],
                   check=False)


def python_framework() -> None:
    url, sha256 = SUPPORT
    target = IOS / "Frameworks" / "Python.xcframework"
    mark = stamp(sha256, *NOT_SHIPPED, TEST_MODULE.pattern, str(bool(compiler())))
    if is_current(target, mark):
        say(f"Python {PYTHON_FULL} is already in place")
        return
    try:
        archive = fetch(url, sha256)
    except Gone as err:
        raise SystemExit(f"Python for iOS could not be fetched: {err}. Check the connection and run ./formblocks ios again.") from None
    with tempfile.TemporaryDirectory(prefix="python-", dir=DOWNLOADS) as temp:
        with tarfile.open(archive) as bundle:
            wanted = [m for m in bundle.getmembers() if m.name.removeprefix("./").startswith("Python.xcframework")]
            bundle.extractall(temp, members=wanted, filter="data")
        made = Path(temp) / "Python.xcframework"
        library = made / "lib" / f"python{PYTHON}"
        if not (library / "os.py").is_file() or not (made / "build" / "utils.sh").is_file():
            raise SystemExit("the Python support package does not have the layout FormBlocks expects")
        for name in NOT_SHIPPED:
            path = library / name
            shutil.rmtree(path) if path.is_dir() else path.unlink(missing_ok=True)
        for module in made.glob(f"*/lib-*/python{PYTHON}/lib-dynload/*.so"):
            if TEST_MODULE.match(module.name):
                module.unlink()
        compile_all(library)
        put_in_place(made, target, mark)
    say(f"Python {PYTHON_FULL} is in ios/Frameworks")


def requirements() -> list[str]:
    lines = [line.split("   #")[0].strip() for line in REQUIREMENTS.read_text(encoding="utf-8").splitlines()]
    return [line for line in lines if line and not line.startswith("#")]


def pinned(name: str) -> str:
    for line in requirements():
        if line.startswith(f"{name}=="):
            return line.split()[0].split("==")[1]
    raise SystemExit(f"{name} is not pinned in {REQUIREMENTS}")


def pip(*args: str) -> None:
    done = subprocess.run([sys.executable, "-m", "pip", "--disable-pip-version-check", *args])
    if done.returncode:
        raise SystemExit("pip stopped (its lines above say why). Check the connection and run ./formblocks ios again.")


def core_ready(slice_name: str) -> Path | None:
    url, sha256 = CORE_READY[slice_name]
    if f"-{pinned(CORE)}-" not in url:
        say(f"no ready-made {CORE} {pinned(CORE)} is pinned; building it")
        return None
    try:
        return fetch(url, sha256)
    except Gone as err:
        say(f"the ready-made {CORE} cannot be used: {err}")
        return None


def built_before(slice_name: str) -> Path | None:
    return next(iter(sorted(WHEELS.glob(f"pydantic_core-{pinned(CORE)}-*{slice_name}.whl"))), None)


def check(prebuilt: bool) -> None:
    """Run before anything slow, so what is missing is said at once."""
    if prebuilt:
        say(PREBUILT_MEANS)
        return
    needed = [SLICES[name][0] for name in SLICES if not built_before(name)]
    if not needed:
        return
    if sys.platform != "darwin":
        raise SystemExit(f"{CORE} can be built for iPhone only on a Mac with Xcode. To stage on another computer, add --prebuilt")
    if not shutil.which("cargo") or not shutil.which("rustup"):
        raise SystemExit(RUST_HELP)
    installed = subprocess.run(["rustup", "target", "list", "--installed"], capture_output=True, text=True).stdout.split()
    missing = [triple for triple in needed if triple not in installed]
    if not missing:
        return
    line = "rustup target add " + " ".join(missing)
    say(f"Rust cannot build for iPhone yet; adding that with: {line}")
    if subprocess.run(line.split()).returncode:
        raise SystemExit(f"Rust could not add its iPhone targets. Check the connection, then run\n    {line}\nand ./formblocks ios again.")


def core_built(slice_name: str) -> Path:
    triple, folder = SLICES[slice_name]
    have = built_before(slice_name)
    if have:
        say(f"{CORE} {pinned(CORE)} for {slice_name} was built before")
        return have
    check(False)
    try:
        archive = fetch(*CORE_SOURCE)
    except Gone as err:
        raise SystemExit(f"the source of {CORE} could not be fetched: {err}") from None
    say(f"building {CORE} for {slice_name}; this takes a few minutes, once")
    libraries = IOS / "Frameworks" / "Python.xcframework" / folder / "lib"
    if not (libraries / f"libpython{PYTHON}.dylib").exists():
        raise SystemExit("run setup/ios_wheels.py python first")
    with tempfile.TemporaryDirectory(prefix="core-", dir=DOWNLOADS) as temp:
        work = Path(temp)
        with tarfile.open(archive) as bundle:
            bundle.extractall(work, filter="data")
        source = next(p for p in work.iterdir() if p.is_dir())
        tool = work / "maturin.txt"
        tool.write_text(MATURIN + "\n", encoding="utf-8")
        pip("install", "-q", "--require-hashes", "-r", str(tool))
        config = work / "pyo3.cfg"
        config.write_text("\n".join(["implementation=CPython", f"version={PYTHON}", "shared=true", "abi3=false",
                                     f"lib_name=python{PYTHON}", f"lib_dir={libraries}", "pointer_width=64", "build_flags=",
                                     f"ext_suffix=.cpython-313-{slice_name}.so",
                                     "suppress_build_script_link_lines=false"]) + "\n", encoding="utf-8")
        env = dict(os.environ, PYO3_CONFIG_FILE=str(config), IPHONEOS_DEPLOYMENT_TARGET=TARGET_OS)
        done = subprocess.run([sys.executable, "-m", "maturin", "build", "--release", "--locked", "--target", triple, "-i", f"python{PYTHON}",
                               "-o", str(work / "made")], cwd=source, env=env)
        if done.returncode:
            raise SystemExit(f"{CORE} did not build (the lines above say why). Check that Xcode opens and that its licence is accepted.")
        made = next((work / "made").glob("*.whl"))
        WHEELS.mkdir(parents=True, exist_ok=True)
        target = WHEELS / f"pydantic_core-{pinned(CORE)}-cp313-cp313-ios_{TARGET_OS.replace('.', '_')}_arm64_{slice_name}.whl"
        renamed(made, target, slice_name)
    return target


def renamed(made: Path, target: Path, slice_name: str) -> None:
    """The module is given the file ending iOS' Python looks for; everything else is copied as it is."""
    with zipfile.ZipFile(made) as old:
        items = [(re.sub(r"(_pydantic_core)\.[^/]*so$", rf"\1.cpython-313-{slice_name}.so", info.filename), old.read(info))
                 for info in old.infolist()]
    record = next(name for name, _ in items if name.endswith(".dist-info/RECORD"))
    items = [(name, data) for name, data in items if name != record]
    rows = [(name, "sha256=" + base64.urlsafe_b64encode(hashlib.sha256(data).digest()).rstrip(b"=").decode(), str(len(data)))
            for name, data in items]
    out = io.StringIO()
    csv.writer(out, lineterminator="\n").writerows(rows + [(record, "", "")])
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as new:
        for name, data in [*items, (record, out.getvalue().encode())]:
            new.writestr(name, data)


def packages(prebuilt: bool) -> None:
    lines = requirements()
    for slice_name in SLICES:
        folder = IOS / "staged" / f"app_packages.{slice_name}"
        mark = stamp(REQUIREMENTS.read_text(encoding="utf-8"), Path(__file__).read_text(encoding="utf-8"), f"prebuilt {prebuilt}", str(bool(compiler())))
        if is_current(folder, mark):
            say(f"the packages for {slice_name} are already in place")
            continue
        core = core_ready(slice_name) if prebuilt else None
        core = core or core_built(slice_name)
        DOWNLOADS.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(prefix="packages-", dir=DOWNLOADS) as temp:
            made = Path(temp) / "made"
            listed = Path(temp) / "requirements.txt"
            listed.write_text("\n".join(line for line in lines if not line.startswith(f"{CORE}==")) + "\n", encoding="utf-8")
            where = ["install", "-q", "--target", str(made), "--no-compile", "--no-deps", "--only-binary=:all:", "--python-version", PYTHON,
                     "--implementation", "cp", "--abi", "cp313", "--abi", "none", "--platform", f"ios_17_0_arm64_{slice_name}",
                     "--platform", f"ios_13_0_arm64_{slice_name}"]
            pip(*where, "--require-hashes", "-r", str(listed))
            pip(*where, "--no-index", str(core))
            slim(made)
            compile_all(made)
            put_in_place(made, folder, mark)
        say(f"the packages for {slice_name} are in ios/staged")


def slim(folder: Path) -> None:
    shutil.rmtree(folder / "bin", ignore_errors=True)
    for path in sorted(folder.rglob("*"), reverse=True):
        if path.is_dir() and path.name in ("tests", "_examples", "include", "f2py", "_pyinstaller", "pkgconfig") and "numpy" in path.parts:
            shutil.rmtree(path)
        elif path.is_file() and path.name.endswith(BUILD_ONLY):
            path.unlink()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("what", choices=("python", "packages", "compile", "check"))
    parser.add_argument("--prebuilt", action="store_true")
    args = parser.parse_args()
    if args.what == "python":
        python_framework()
    elif args.what == "packages":
        packages(args.prebuilt)
    elif args.what == "check":
        check(args.prebuilt)
    else:
        compile_all(IOS / "staged" / "app")
    return 0


if __name__ == "__main__":
    sys.exit(main())
