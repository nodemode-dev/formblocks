from app.cmd import registry

PREFIX = "cmd_"
TYPES = {"string": str, "integer": int, "number": (int, float), "boolean": bool, "object": dict, "array": list}
GATED = " An outside agent waits for the person to allow it in the window."
KIND_WORDS = {
    "read": " Only reads.",
    "view": " Changes only the view (the selection, the step shown or the submodel being edited); no undo step.",
    "change": " Changes the model; one undo step." + GATED,
    "file": " Opens, starts or writes a model file; not an undo step." + GATED,
    "setting": " Changes a setting the person keeps; not an undo step." + GATED,
}
KIND_HINTS = {
    "read": {"read_only": True, "destructive": False, "idempotent": True},
    "view": {"read_only": False, "destructive": False, "idempotent": False},
    "change": {"read_only": False, "destructive": False, "idempotent": False},
    "file": {"read_only": False, "destructive": True, "idempotent": False},
    "setting": {"read_only": False, "destructive": True, "idempotent": True},
}


def tool_name(command: str) -> str:
    return PREFIX + command.replace(".", "_").replace("-", "_")


def command_of(tool: str) -> str | None:
    if not tool.startswith(PREFIX):
        return None
    for entry in registry.commands():
        if tool_name(entry.name) == tool:
            return entry.name
    return None


def hints(*, title: str, read_only: bool, destructive: bool, idempotent: bool, open_world: bool) -> dict:
    given = {"readOnlyHint": read_only, "destructiveHint": destructive, "idempotentHint": idempotent, "openWorldHint": open_world}
    for name, value in given.items():
        if not isinstance(value, bool):
            raise TypeError("The tool %r declares %s as %r; every hint is true or false." % (title, name, value))
    if not isinstance(title, str) or not title.strip():
        raise ValueError("Every tool needs a human title.")
    if read_only and destructive:
        raise ValueError("The tool %r is declared read-only and destructive; it cannot be both." % title)
    return {"title": title, **given}


def command_hints(entry) -> dict:
    base = KIND_HINTS.get(entry.kind, KIND_HINTS["file"])
    return hints(title=entry.title, read_only=base["read_only"], destructive=base["destructive"], idempotent=base["idempotent"], open_world=False)


def command_tools() -> list[dict]:
    out = []
    for entry in registry.commands():
        note = KIND_WORDS.get(entry.kind, KIND_WORDS["change"])
        out.append({
            "name": tool_name(entry.name),
            "title": entry.title,
            "description": entry.summary + note,
            "inputSchema": entry.schema(),
            "annotations": command_hints(entry),
        })
    return out


def takes(schema: dict) -> str:
    props = sorted(schema.get("properties", {}))
    required = schema.get("required", [])
    if not props:
        return "This tool takes no arguments."
    words = "This tool takes %s." % ", ".join(props)
    return words + (" Required: %s." % ", ".join(required) if required else "")


def validate(args: dict, schema: dict) -> str:
    props = schema.get("properties", {})
    for name in schema.get("required", []):
        if name not in args:
            return "Missing required argument %s." % name
    if schema.get("additionalProperties") is False:
        extra = sorted(set(args) - set(props))
        if extra:
            return "Unknown argument %s." % ", ".join(extra)
    for name, value in args.items():
        kind = (props.get(name) or {}).get("type")
        if kind is None:
            continue
        if kind != "boolean" and isinstance(value, bool) or not isinstance(value, TYPES.get(kind, object)):
            return "Argument %s must be a %s." % (name, kind)
        limit = props[name].get("maxLength")
        if limit and isinstance(value, str) and len(value) > limit:
            return "Argument %s is at most %d characters." % (name, limit)
        low = props[name].get("minimum")
        if low is not None and isinstance(value, (int, float)) and value < low:
            return "Argument %s is at least %s." % (name, low)
        high = props[name].get("maximum")
        if high is not None and isinstance(value, (int, float)) and value > high:
            return "Argument %s is at most %s." % (name, high)
    return ""
