import json
import os
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

EXIT_OK, EXIT_FAILED, EXIT_USAGE = 0, 1, 2
HELP = """usage: formblocks-engine <command> [options]

  commands [FILTER]                  print the command catalogue as JSON
  run NAME [PARAMS]                  run a command; PARAMS is a JSON object, or key=value words
  doc                                print the open model, the view and the revision
  undo [N]                           undo the last N changes (1 when omitted)
  redo [N]                           redo N changes undo took back
  mcp [--connect HOST:PORT|auto] [--headless]
                                     MCP server on standard input and output: a bridge to the
                                     running engine when one answers, else headless

  parts search WORDS [--category C] [--list favourites|recent|hidden] [--printed]
                     [--limit N] [--offset N] [--lines]
                                     ranked parts; --lines prints number, description, category
  parts show NAME                    one part, following a moved number
  parts list MODEL [--csv OUT] [--tab] [--by-colour]
                                     the parts a model file needs, read without opening it;
                                     --csv writes the list as a CSV file (tab separated with --tab)
  part-mesh NAME [--quality standard|low|high]
                                     a part's triangles, edges, bounds and whether the cache answered
  library status [--ask-server]      found or not, where, the update, the consent and attribution
  library use FOLDER | --clear       use a library folder you already have, or forget it
  library fetch --i-consent "ADDRESS LICENCE"
                                     fetch the library; only you can give this consent
  library check-update               ask the library's server whether a newer archive is offered
  colours [WORDS] [--group G] [--hue H]
                                     the library's colours

shared: --settings-dir DIR (empty means a throwaway folder), --compact, --version, --help
Each command prints one JSON object. When the engine is running the command goes through it,
so the window shows the change; otherwise it runs here on the same data folder.
exit codes: 0 success, 1 a command failed, 2 usage error
"""


class Usage(Exception):
    pass


class Failed(Exception):
    pass


def err(text: str) -> None:
    sys.stderr.write(text + "\n")
    sys.stderr.flush()


def out(obj, compact: bool = False) -> None:
    text = json.dumps(obj, separators=(",", ":") if compact else None, indent=None if compact else 2, ensure_ascii=False)
    try:
        sys.stdout.write(text + "\n")
        sys.stdout.flush()
    except BrokenPipeError:
        pass


def split(argv: list, valued: tuple = ("--settings-dir", "--connect"), flags: tuple = ("--compact", "--headless")) -> tuple[list, dict]:
    pos, opts = [], {}
    i = 0
    while i < len(argv):
        token = argv[i]
        name, eq, inline = token.partition("=")
        if token == "--":
            pos.extend(argv[i + 1:])
            break
        if name in valued:
            if eq:
                opts[name] = inline
            else:
                i += 1
                if i >= len(argv):
                    raise Usage("The option %s needs a value." % name)
                opts[name] = argv[i]
        elif token in flags:
            opts[token] = True
        elif token.startswith("--"):
            raise Usage("Unknown option %s." % name)
        else:
            pos.append(token)
        i += 1
    return pos, opts


def settings_dir(opts: dict) -> None:
    given = opts.get("--settings-dir")
    if given is None:
        return
    if given == "":
        given = tempfile.mkdtemp(prefix="formblocks-cli-")
    os.environ["FORMBLOCKS_DATA_DIR"] = given


def params_of(words: list) -> dict:
    if not words:
        return {}
    if len(words) == 1 and words[0].lstrip().startswith("{"):
        try:
            value = json.loads(words[0])
        except ValueError as exc:
            raise Usage("PARAMS is not JSON: %s." % exc)
        if not isinstance(value, dict):
            raise Usage("PARAMS is a JSON object.")
        return value
    found = {}
    for word in words:
        key, eq, raw = word.partition("=")
        if not eq or not key:
            raise Usage("Write each parameter as key=value, or give one JSON object.")
        try:
            found[key] = json.loads(raw)
        except ValueError:
            found[key] = raw
    return found


def call(url: str, method: str, path: str, body=None) -> dict:
    from app.automation import stdio

    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url + path, data=data, method=method)
    try:
        req.add_header("X-FormBlocks-Token", stdio.window_key())
    except RuntimeError as exc:
        raise Failed("%s An engine answers at %s, but its window key is not in this data folder; give the engine's folder with --settings-dir or FORMBLOCKS_DATA_DIR." % (exc, url))
    req.add_header("X-FormBlocks-Client", "cli")
    if data is not None:
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=60) as res:
            return json.loads(res.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        try:
            detail = json.loads(exc.read().decode("utf-8")).get("detail")
        except (ValueError, AttributeError):
            detail = None
        raise Failed(detail if isinstance(detail, str) else "The engine answered %d." % exc.code)
    except (urllib.error.URLError, OSError) as exc:
        raise Failed("The engine stopped answering: %s." % exc)


def engine() -> str | None:
    from app.automation import stdio

    return stdio.running_engine()


def cmd_commands(pos: list, opts: dict) -> dict:
    if len(pos) > 1:
        raise Usage("commands takes at most one filter.")
    from app.cmd import registry

    items = registry.catalogue()
    word = pos[0].lower() if pos else ""
    if word:
        items = [i for i in items if word in i["name"].lower() or word in i["title"].lower() or word in i["summary"].lower()]
    return {"commands": items}


def cmd_run(pos: list, opts: dict) -> dict:
    if not pos:
        raise Usage("run needs a command name.")
    name, params = pos[0], params_of(pos[1:])
    given = params.get("path")
    if isinstance(given, str) and given.strip() and not os.path.isabs(os.path.expanduser(given.strip())):
        base = os.environ.get("FORMBLOCKS_CALLER_DIR") or os.getcwd()
        params["path"] = os.path.normpath(os.path.join(base, given.strip()))
    url = engine()
    if url:
        return call(url, "POST", "/api/commands/run", {"name": name, "params": params})
    from app.cmd import registry, runner

    try:
        return runner.run(name, params)
    except (LookupError, registry.CommandError) as exc:
        raise Failed(str(exc))


def cmd_doc(pos: list, opts: dict) -> dict:
    if pos:
        raise Usage("doc takes no arguments.")
    url = engine()
    if url:
        return call(url, "GET", "/api/doc")
    from app.doc.document import document

    return document().snapshot()


def steps_of(pos: list) -> int:
    if len(pos) > 1:
        raise Usage("Give at most one step count.")
    try:
        steps = int(pos[0]) if pos else 1
    except ValueError:
        raise Usage("The step count is a whole number.")
    if not 1 <= steps <= 200:
        raise Usage("The step count is between 1 and 200.")
    return steps


def history(kind: str):
    def handler(pos: list, opts: dict) -> dict:
        steps = steps_of(pos)
        url = engine()
        if url:
            return call(url, "POST", "/api/" + kind, {"steps": steps})
        from app.cmd import runner

        return getattr(runner, kind)(steps)

    return handler


def cmd_mcp(pos: list, opts: dict) -> int:
    if pos:
        raise Usage("mcp takes no positional arguments.")
    from app.automation import stdio

    connect = opts.get("--connect")
    if connect is not None and opts.get("--headless"):
        raise Usage("--connect and --headless cannot be used together.")
    if connect is not None:
        if not connect:
            raise Usage("--connect needs HOST:PORT or auto; it never falls back to headless.")
        try:
            stdio.engine_url(connect)
        except RuntimeError as exc:
            raise Usage(str(exc))
        return stdio.serve_bridge(connect)
    if not opts.get("--headless") and stdio.running_engine():
        return stdio.serve_bridge()
    return stdio.serve_headless()


COMMANDS = {"commands": cmd_commands, "run": cmd_run, "doc": cmd_doc, "undo": history("undo"), "redo": history("redo")}
OPTIONS: dict[str, tuple[tuple, tuple]] = {
    "parts": (("--category", "--list", "--limit", "--offset", "--csv"), ("--printed", "--lines", "--json", "--tab", "--by-colour")),
    "part-mesh": (("--quality",), ()),
    "library": (("--i-consent",), ("--ask-server", "--clear")),
    "colours": (("--group", "--hue"), ()),
}


def through(method: str, path: str, local, body=None, query: dict | None = None):
    url = engine()
    if url:
        if query:
            path += "?" + urllib.parse.urlencode({k: v for k, v in query.items() if v not in (None, "", False)})
        return call(url, method, path, body)
    try:
        return local()
    except Exception as exc:
        from app.library import NoLibrary

        if isinstance(exc, NoLibrary):
            raise Failed("No LDraw parts library is installed: run library use FOLDER, or library fetch with your consent.")
        raise


def whole(opts: dict, name: str, default: int, low: int, high: int) -> int:
    raw = opts.get(name)
    if raw is None:
        return default
    try:
        value = int(raw)
    except ValueError:
        raise Usage("%s is a whole number." % name)
    if not low <= value <= high:
        raise Usage("%s is between %d and %d." % (name, low, high))
    return value


def parts_search(pos: list, opts: dict) -> dict:
    from app.routers import parts

    text = " ".join(pos)
    within = opts.get("--list", "")
    if within not in ("", "favourites", "recent", "hidden"):
        raise Usage("--list is favourites, recent or hidden.")
    limit = whole(opts, "--limit", 20, 1, 500)
    offset = whole(opts, "--offset", 0, 0, 10_000_000)
    category = opts.get("--category", "")
    printed = bool(opts.get("--printed"))
    query = {"q": text, "category": category, "list": within, "printed": "true" if printed else "", "limit": limit, "offset": offset}
    return through("GET", "/api/parts/search", lambda: parts.search(text, category, within, printed, limit, offset), query=query)


def parts_show(pos: list, opts: dict) -> dict:
    if len(pos) != 1:
        raise Usage("parts show needs one part number.")
    from app.routers import parts

    name = pos[0]
    url = engine()
    if url:
        return call(url, "GET", "/api/parts/" + urllib.parse.quote(name, safe=""))
    shown = through("GET", "", lambda: parts.show(name))
    if shown is None:
        raise Failed("There is no part %s in this library." % name)
    return shown


def caller_path(given: str) -> str:
    base = os.environ.get("FORMBLOCKS_CALLER_DIR") or os.getcwd()
    return os.path.normpath(os.path.join(base, os.path.expanduser(given)))


def parts_list(pos: list, opts: dict):
    if len(pos) != 1:
        raise Usage("parts list needs one model file.")
    from pathlib import Path

    from app.doc import files, partslist
    from app.library import NoLibrary
    from app.services import library_host, model_info

    try:
        model, _ = files.read(Path(caller_path(pos[0])), "MODEL")
    except files.FileProblem as exc:
        raise Failed(str(exc))
    try:
        library_host.service().index()
    except NoLibrary:
        pass
    rows = model_info.rows_for(model, model.main, group="colour" if opts.get("--by-colour") else "part")
    target = opts.get("--csv")
    if target is None:
        return {"file": caller_path(pos[0]), "rows": rows, "count": sum(r["count"] for r in rows), "pairs": len(rows)}
    data = partslist.table_text(rows, "tab" if opts.get("--tab") else "comma").encode("utf-8")
    written = Path(caller_path(target))
    try:
        files.write(written, data, "--csv")
    except files.FileProblem as exc:
        raise Failed(str(exc))
    return {"file": caller_path(pos[0]), "written": str(written), "rows": len(rows), "count": sum(r["count"] for r in rows), "bytes": len(data)}


def cmd_parts(pos: list, opts: dict):
    if not pos or pos[0] not in ("search", "show", "list"):
        raise Usage("parts takes search WORDS, show NAME or list MODEL.")
    if pos[0] == "list":
        return parts_list(pos[1:], opts)
    if pos[0] == "search":
        result = parts_search(pos[1:], opts)
        if opts.get("--lines"):
            return "\n".join("%s\t%s\t%s" % (h["name"], h["description"] + (" (moved to %s)" % h["moved_to"] if h.get("moved_to") else ""), h["category"]) for h in result["hits"])
        return result
    return parts_show(pos[1:], opts)


COMMANDS["parts"] = cmd_parts


def mesh_cached(held, name: str, quality: str) -> bool | None:
    try:
        from app.mesh.cache import MeshCache
        from app.mesh.cachekey import library_key
        from app.mesh.sources import part_file

        return MeshCache(held.data_dir).path(library_key(held, held.require()), part_file(name), quality).is_file()
    except Exception:
        return None


def cmd_part_mesh(pos: list, opts: dict) -> dict:
    if len(pos) != 1:
        raise Usage("part-mesh needs one part number.")
    quality = opts.get("--quality", "standard")
    if quality not in ("standard", "low", "high"):
        raise Usage("--quality is standard, low or high.")
    try:
        import app.mesh as meshes
    except ModuleNotFoundError as exc:
        if exc.name and exc.name.startswith("app.mesh"):
            raise Failed("Part meshes are not in this build of the engine yet: the module app.mesh is missing.")
        raise
    from app.library import NoLibrary
    from app.services import library_host

    name = pos[0]
    try:
        held = library_host.require()
        if held.index().get(name) is None:
            raise Failed("There is no part %s in this library." % name)
        cached = mesh_cached(held, name, quality)
        started = time.perf_counter()
        mesh = meshes.part_mesh(held, name, quality)
        took = time.perf_counter() - started
    except NoLibrary:
        raise Failed("No LDraw parts library is installed: run library use FOLDER, or library fetch with your consent.")
    except meshes.MeshError as exc:
        raise Failed(str(exc))
    bounds = [[round(float(v), 3) for v in row] for row in mesh.bounds.tolist()]
    return {
        "name": name,
        "quality": quality,
        "triangles": mesh.triangle_count,
        "edges": mesh.edge_count,
        "bounds": {"min": bounds[0], "max": bounds[1]},
        "from_cache": cached,
        "ms": round(took * 1000, 2),
        "bytes": len(mesh.to_bytes()),
    }


COMMANDS["part-mesh"] = cmd_part_mesh


def library_status(pos: list, opts: dict) -> dict:
    if pos:
        raise Usage("library status takes no arguments.")
    from app.services import library_host

    ask = bool(opts.get("--ask-server"))

    def here() -> dict:
        held = library_host.service()
        if held.library() is not None:
            held.index()
        return library_host.status(ask)

    try:
        return through("GET", "/api/library/status", here, query={"ask_server": "true" if ask else ""})
    except Exception as exc:
        from app.library import FetchError

        if isinstance(exc, FetchError):
            raise Failed("The library's server did not answer: %s." % exc)
        raise


def library_use(pos: list, opts: dict) -> dict:
    clear = bool(opts.get("--clear"))
    if clear == bool(pos) or len(pos) > 1:
        raise Usage("library use takes one FOLDER, or --clear to forget the folder setting.")
    from app.services import library_host

    base = os.environ.get("FORMBLOCKS_CALLER_DIR") or os.getcwd()
    folder = None if clear else os.path.normpath(os.path.join(base, os.path.expanduser(pos[0])))
    try:
        return through("POST", "/api/library/use", lambda: library_host.use(folder), body={"path": folder})
    except library_host.UseError as exc:
        raise Failed(str(exc))


def library_check_update(pos: list, opts: dict) -> dict:
    if pos:
        raise Usage("library check-update takes no arguments.")
    from app.library import FetchError
    from app.services import library_host

    try:
        return through("POST", "/api/library/check_update", library_host.check_update)
    except FetchError as exc:
        raise Failed("The library's server did not answer: %s." % exc)


def follow(read, cancel) -> dict:
    shown = None
    job = read()
    try:
        while job["running"]:
            total = job["total"]
            line = "%s %d%s" % (job["stage"], job["done"], " of %d" % total if total else "")
            if job["stage"] == "download":
                line = "download %d%s MB" % (job["done"] // 1_000_000, " of %d" % (total // 1_000_000) if total else "")
            if line != shown:
                err("[formblocks] " + line)
                shown = line
            time.sleep(0.5)
            job = read()
    except KeyboardInterrupt:
        cancel()
        err("[formblocks] cancelling")
        while job["running"]:
            time.sleep(0.5)
            job = read()
    if job["outcome"] != "done":
        raise Failed(job["error"] or "The fetch was %s." % (job["outcome"] or "stopped"))
    return {"ok": True, "fetch": job}


def library_fetch(pos: list, opts: dict) -> dict:
    if pos:
        raise Usage("library fetch takes no arguments; give your consent with --i-consent.")
    from app.library import LIBRARY_URL, LICENCE, ConsentRequired, FetchConsent
    from app.services import library_host

    if os.environ.get("FORMBLOCKS_TAB_TOKEN"):
        raise Failed("Only the person can agree to fetch the parts library; an agent cannot give that consent.")
    given = (opts.get("--i-consent") or "").strip()
    if not given:
        try:
            text = library_host.card(True)["consent"]
        except Exception:
            text = library_host.card(False)["consent"]
        raise Failed('%s To agree, run: ./formblocks cli library fetch --i-consent "%s %s"' % (text, LIBRARY_URL, LICENCE))
    address, _, licence = given.partition(" ")
    consent = {"address": address, "licence": licence.strip()}
    url = engine()
    if url:
        call(url, "POST", "/api/library/fetch", {"consent": consent})
        return follow(lambda: call(url, "GET", "/api/library/status")["fetch"], lambda: call(url, "POST", "/api/library/cancel"))
    try:
        library_host.fetch(FetchConsent(**consent))
    except ConsentRequired as exc:
        raise Failed("The consent does not match the library card: %s." % exc)
    except library_host.Busy as exc:
        raise Failed(str(exc))
    return follow(library_host.job, library_host.cancel)


LIBRARY = {"status": library_status, "use": library_use, "fetch": library_fetch, "check-update": library_check_update}


def cmd_library(pos: list, opts: dict) -> dict:
    if not pos or pos[0] not in LIBRARY:
        raise Usage("library takes %s." % ", ".join(LIBRARY))
    return LIBRARY[pos[0]](pos[1:], opts)


COMMANDS["library"] = cmd_library


def cmd_colours(pos: list, opts: dict) -> dict:
    from app.routers import colours

    group = opts.get("--group", "")
    if group not in ("", "solid", "transparent", "chrome", "pearl", "metallic", "rubber", "material"):
        raise Usage("--group is solid, transparent, chrome, pearl, metallic, rubber or material.")
    hue = opts.get("--hue", "")
    text = " ".join(pos)
    return through("GET", "/api/colours", lambda: colours.colours(group, hue, text), query={"group": group, "hue": hue, "q": text})


COMMANDS["colours"] = cmd_colours


def main(argv: list) -> int:
    if argv and argv[0] == "cli":
        argv = argv[1:]
    if not argv or argv[0] in ("--help", "-h", "help"):
        sys.stdout.write(HELP)
        return EXIT_OK if argv else EXIT_USAGE
    if argv[0] == "--version":
        from app import __version__

        out({"app": "formblocks", "version": __version__}, True)
        return EXIT_OK
    name = argv[0]
    if name != "mcp" and name not in COMMANDS:
        err("Unknown command %s. Run formblocks-engine --help." % name)
        return EXIT_USAGE
    try:
        valued, flags = OPTIONS.get(name, ((), ()))
        pos, opts = split(argv[1:], ("--settings-dir", "--connect") + valued, ("--compact", "--headless") + flags)
        settings_dir(opts)
        if name == "mcp":
            return cmd_mcp(pos, opts)
        result = COMMANDS[name](pos, opts)
        if isinstance(result, str):
            sys.stdout.write(result + "\n" if result else "")
        else:
            out(result, bool(opts.get("--compact")))
        return EXIT_OK
    except Usage as exc:
        err("formblocks-engine %s: %s" % (name, exc))
        return EXIT_USAGE
    except Failed as exc:
        out({"ok": False, "error": str(exc)}, True)
        return EXIT_FAILED
    except KeyboardInterrupt:
        return 130
