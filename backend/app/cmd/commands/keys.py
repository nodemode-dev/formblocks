from app.cmd.registry import CommandError, Param, command
from app.core import settings

NO_WINDOW = "No FormBlocks window has given its keys yet, so only the keys the person changed are listed; open the window once and ask again."


def _state() -> tuple[list[dict], dict]:
    return settings.first_keys(), dict(settings.store().get()["keys"])


def _present(first: list[dict], changed: dict) -> dict:
    out = {c["id"]: list(changed.get(c["id"], c["keys"])) for c in first}
    for name, chords in changed.items():
        out.setdefault(name, list(chords))
    return out


def _holder(present: dict, chord: str, besides: str) -> str | None:
    return next((name for name, chords in present.items() if name != besides and chord in chords), None)


def _keep(changed: dict, firsts: dict, name: str, chords: list[str]) -> None:
    if chords == firsts.get(name):
        changed.pop(name, None)
    else:
        changed[name] = chords


def _save(changed: dict) -> None:
    try:
        settings.store().update({"keys": changed})
    except settings.SettingsError as exc:
        raise CommandError("keys: " + str(exc)) from None


def _rows(first: list[dict], changed: dict) -> list[dict]:
    titles = {c["id"]: c["title"] for c in first}
    firsts = {c["id"]: c["keys"] for c in first}
    return [{"command": name, "title": titles.get(name, ""), "keys": chords, "first": firsts.get(name), "changed": name in changed} for name, chords in _present(first, changed).items()]


@command(
    "keys.list",
    "Keys",
    "List every window command with the keys it answers to now, its first keys and whether the person changed them. Keys are written as the window writes them: Mod is Ctrl, or Cmd on a Mac; Alt is Option on a Mac.",
    read_only=True,
)
def list_keys(doc) -> dict:
    first, changed = _state()
    return {"keys": _rows(first, changed), "known": bool(first), "note": "" if first else NO_WINDOW}


@command(
    "keys.set",
    "Change a Key",
    "Give a window command the keys listed, written like Mod+Shift+S, or no key with an empty list. A key another command has is refused unless swap is true, which gives that command this one's present key. Kept as the person's setting; the window applies it at once.",
    params=(
        Param("command", "string", "The window command's id, as keys.list gives it, such as file.save.", True, 80),
        Param("keys", "array", "The keys, at most four; an empty list leaves the command with no key.", True, 4, "string", 0),
        Param("swap", "boolean", "true to give a command that already has one of these keys this command's present key instead.", False),
    ),
    kind="setting",
)
def set_keys(doc, command: str, keys: list, swap: bool | None = None) -> dict:
    first, changed = _state()
    firsts = {c["id"]: c["keys"] for c in first}
    if first and command not in firsts:
        raise CommandError("command: %s is not a window command; keys.list lists them." % command)
    try:
        chords = [settings._chord("keys", k) for k in keys]
    except settings.SettingsError as exc:
        raise CommandError(str(exc)) from None
    if len(set(chords)) != len(chords):
        raise CommandError("keys: the same key is listed twice.")
    present = _present(first, changed)
    mine = present.get(command, [])
    swapped = []
    for chord in chords:
        other = _holder(present, chord, command)
        if chord in settings.WINDOW_KEYS and chord not in mine:
            raise CommandError("keys: %s moves the focus, opens a menu, reloads the window or opens the agent dock, so no command may have it; choose another key." % chord)
        if not other:
            continue
        if not swap:
            raise CommandError("keys: %s is already the key of %s; choose another key, or pass swap true to give %s the present key of %s." % (chord, other, other, command))
        given = mine[0] if mine and mine[0] not in present[other] and mine[0] not in chords else None
        theirs = [k for k in (given if k == chord else k for k in present[other]) if k]
        present[other] = theirs
        _keep(changed, firsts, other, theirs)
        swapped.append(other)
    _keep(changed, firsts, command, chords)
    _save(changed)
    return {"command": command, "keys": chords, "swapped": swapped, "changed": command in changed}


@command(
    "keys.reset",
    "Reset Keys",
    "Put a window command's first keys back, or every command's when no command is named. Refused when another command now has one of that command's first keys; change that one first.",
    params=(Param("command", "string", "The window command's id; leave it out to put every first key back.", False, 80),),
    kind="setting",
)
def reset_keys(doc, command: str | None = None) -> dict:
    first, changed = _state()
    if not command:
        _save({})
        return {"reset": "all", "count": len(changed)}
    if command not in changed:
        return {"reset": command, "count": 0}
    firsts = {c["id"]: c["keys"] for c in first}
    present = _present(first, changed)
    for chord in firsts.get(command, []):
        other = _holder(present, chord, command)
        if other:
            raise CommandError("command: %s, a first key of %s, now belongs to %s; change %s first, or reset every key." % (chord, command, other, other))
    changed.pop(command)
    _save(changed)
    return {"reset": command, "count": 1}
