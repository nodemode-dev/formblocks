import json
import os
import sys

import engine_start

PORT_NAME = "engine.port"


def resource_dir() -> str:
    return getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))


def selfcheck() -> int:
    info = {"python": sys.version.split()[0]}
    for name in ("fastapi", "uvicorn", "pydantic", "numpy", "keyring", "cryptography", "winpty" if os.name == "nt" else "ptyprocess"):
        try:
            module = __import__(name)
            info[name] = getattr(module, "__version__", "ok")
        except Exception as exc:
            info[name] = f"missing: {exc}"
    from app import __version__

    info["formblocks"] = __version__
    info["dist_bundled"] = os.path.isdir(os.path.join(resource_dir(), "frontend_dist"))
    try:
        import importlib

        import app.main
        from app.automation import mcp
        from app.cmd import registry

        for path, _prefix in app.main.ROUTERS:
            importlib.import_module(path)
        info["app"] = "ok"
        info["routers"] = len(app.main.ROUTERS)
        info["commands"] = len(registry.catalogue())
        info["tools"] = len(mcp.tool_list())
        from app.connect import overrides
        from app.connect.kinds import axle, clip, hinge, pin, stud
        from app.library import categories

        gone = [str(p) for p in (stud.DATA_FILE, clip.DATA_FILE, hinge.DATA_FILE, pin.DATA_FILE, axle.DATA_FILE, overrides.DEFAULT_PATH, categories.DATA_FILE) if not p.is_file()]
        from app.services import environments, materials, sharpen

        gone += [str(sharpen.DATA)] if not sharpen.DATA.is_file() else []
        gone += [i for i in materials.presets() if not (materials.picture(i) or materials.DATA / "none").is_file()][:5]
        gone += [i for i in environments.names() if not all(environments.file_of(i, what).is_file() for what in environments.FILES)]
        info["materials"], info["environments"] = len(materials.presets()), len(environments.names())
        info["data_files"] = "missing: " + ", ".join(gone) if gone else "ok"
        import pkgutil

        import app as package

        broken = []
        for module in pkgutil.walk_packages(package.__path__, "app."):
            try:
                importlib.import_module(module.name)
            except Exception as exc:
                broken.append(f"{module.name}: {exc}")
        info["modules"] = "missing: " + "; ".join(broken)[:800] if broken else "ok"
    except Exception as exc:
        info["app"] = f"failed: {exc!r}"
        print(json.dumps(info))
        return 1
    print(json.dumps(info))
    missing = [k for k, v in info.items() if isinstance(v, str) and v.startswith("missing")]
    return 1 if missing else 0


def watch_parent() -> None:
    if os.name != "posix":
        return
    shell = os.environ.get("FORMBLOCKS_SHELL_PID", "")
    watched = int(shell) if shell.isdigit() and int(shell) > 0 else 0
    parent = os.getppid()
    if not watched and parent <= 1:
        return
    import shutil
    import threading
    import time

    def alive(pid: int) -> bool:
        try:
            os.kill(pid, 0)
        except ProcessLookupError:
            return False
        except PermissionError:
            return True
        return True

    def run() -> None:
        if watched:
            while alive(watched):
                time.sleep(2)
        else:
            while os.getppid() == parent:
                time.sleep(2)
        unpacked = getattr(sys, "_MEIPASS", "")
        if os.path.basename(unpacked).startswith("_MEI"):
            shutil.rmtree(unpacked, ignore_errors=True)
        os._exit(0)

    threading.Thread(target=run, name="formblocks-parent-watch", daemon=True).start()


START_ERROR = "formblocks-start-error: "


def start_error(text: str, code: int) -> int:
    print(START_ERROR + " ".join(text.split()), file=sys.stderr, flush=True)
    return code


def port_free(host: str, port: int) -> bool:
    import socket

    try:
        with socket.socket(socket.AF_INET6 if ":" in host else socket.AF_INET, socket.SOCK_STREAM) as probe:
            if os.name == "posix":
                probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            probe.bind((host, port))
    except OSError:
        return False
    return True


def run_cli(argv: list[str]) -> int:
    from app.automation import cli

    return cli.main(argv)


def announce_port(server, data) -> None:
    import threading
    import time

    def run() -> None:
        for _ in range(600):
            if server.started and server.servers:
                break
            time.sleep(0.1)
        else:
            return
        try:
            port = server.servers[0].sockets[0].getsockname()[1]
            (data / PORT_NAME).write_text(json.dumps({"pid": os.getpid(), "port": port}), encoding="utf-8")
        except (OSError, IndexError):
            return

    threading.Thread(target=run, name="formblocks-port-file", daemon=True).start()


def main() -> int:
    if engine_start.prepare():
        return run_cli(sys.argv[1:])
    if len(sys.argv) > 1 and not sys.argv[1].startswith("-"):
        return run_cli(sys.argv[1:])
    if len(sys.argv) > 1 and sys.argv[1] in ("--help", "-h", "--version"):
        return run_cli(sys.argv[1:])
    if "--selfcheck" in sys.argv:
        return selfcheck()
    from app.core import runtime

    runtime.apply_switches(sys.argv[1:])
    from app.core import config

    unwritable = "FormBlocks cannot write its data folder {} ({}). Make that folder writable, or start FormBlocks with --user-data-dir naming a folder you can write."
    try:
        data = config.data_dir()
    except OSError as err:
        return start_error(unwritable.format(err.filename or os.environ.get("FORMBLOCKS_DATA_DIR") or "", err.strerror or err), 4)
    try:
        probe = data / f".write-check-{os.getpid()}"
        probe.write_text("", encoding="utf-8")
        probe.unlink()
        runtime.claim(data)
    except runtime.AlreadyRunning as err:
        return start_error(f"{err} Close that copy first, or start this one with --user-data-dir naming another folder.", 2)
    except OSError as err:
        return start_error(unwritable.format(data, err.strerror or err), 4)
    runtime.start_logging(data)
    starting = engine_start.watch_start("formblocks")
    watch_parent()
    bundled = os.path.join(resource_dir(), "frontend_dist")
    if os.path.isdir(bundled):
        os.environ.setdefault("FORMBLOCKS_DIST", bundled)
    os.environ.setdefault("FORMBLOCKS_DESKTOP", "1")
    port = int(os.environ.get("FORMBLOCKS_PORT", "0") or 0)
    host = os.environ.get("FORMBLOCKS_HOST", "127.0.0.1").strip() or "127.0.0.1"
    if host.lower() not in ("127.0.0.1", "localhost", "::1"):
        runtime.release(data)
        return start_error(f"FORMBLOCKS_HOST is {host}, but the FormBlocks engine listens on this computer only. Unset FORMBLOCKS_HOST, or set it to 127.0.0.1.", 6)
    if port and not port_free(host, port):
        runtime.release(data)
        return start_error(f"Port {port} on {host} is taken by another program, perhaps another FormBlocks. Close it, or set FORMBLOCKS_PORT to a free port (0 lets the engine choose one).", 3)
    try:
        import uvicorn

        from app.core import guard
        from app.main import app as fastapi_app
    except Exception as err:
        runtime.release(data)
        return start_error(f"The FormBlocks engine could not load ({err.__class__.__name__}: {err}). Reinstall FormBlocks.", 5)

    if guard.stdout_mode():
        print(guard.KEY_LINE + guard.WINDOW_KEY, flush=True)
    server = uvicorn.Server(uvicorn.Config(fastapi_app, host=host, port=port, log_level="info"))
    announce_port(server, data)
    starting.set()
    try:
        server.run()
    finally:
        try:
            if json.loads((data / PORT_NAME).read_text(encoding="utf-8")).get("pid") == os.getpid():
                (data / PORT_NAME).unlink()
        except (OSError, ValueError, AttributeError):
            pass
        runtime.release(data)
    return 0 if server.started else 3


if __name__ == "__main__":
    import multiprocessing

    multiprocessing.freeze_support()
    sys.exit(main())
