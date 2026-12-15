import asyncio
import json

from fastapi import APIRouter, Body, HTTPException

from app.automation import mcp
from app.services import providers

router = APIRouter(tags=["providers"])
STEPS = 12
LIST_LIMIT = 400
CLIENT = "Assistant"
SYSTEM = ("You are the Assistant inside FormBlocks, an app for building with bricks from the LDraw parts library. Change the open "
          "model only through run_command, which runs one of FormBlocks' own commands (the same ones its menus and agents use); "
          "every change is one undo step and shows in the window. Find commands with list_commands and read one with "
          "describe_command before you run it; start with formblocks_status and cmd_model_tree to see the model. Positions are in "
          "LDU with -Y up: a stud is 20 LDU across, a plate 8 LDU high. Never fetch the parts library: that needs the person's own "
          "consent. Answer in short, plain sentences and say what you changed.")
TOOLS = [
    {"name": "list_commands", "description": "Lists FormBlocks' tools: name and title. Give find to keep only the tools whose name or title contains it.",
     "schema": {"type": "object", "properties": {"find": {"type": "string"}}, "additionalProperties": False}},
    {"name": "describe_command", "description": "Describes one tool: what it does and the arguments it takes, as JSON Schema.",
     "schema": {"type": "object", "properties": {"name": {"type": "string"}}, "required": ["name"], "additionalProperties": False}},
    {"name": "run_command", "description": "Runs one tool with its arguments and returns its result.",
     "schema": {"type": "object", "properties": {"name": {"type": "string"}, "args": {"type": "object"}}, "required": ["name"], "additionalProperties": False}},
]


def _view() -> dict:
    data = providers.load()
    return {"providers": data, "assistant": providers.assistant(), "keys": providers.key_views(data),
            "presets": [{"id": p.id, "name": p.name, "base_url": p.base_url, "local": p.local} for p in providers.PRESETS]}


@router.get("/providers")
def read() -> dict:
    return _view()


@router.put("/providers")
def write(body: dict = Body(...)) -> dict:
    try:
        providers.save(providers.normalised(body["providers"]) if "providers" in body else None,
                       bool(body["assistant"].get("enabled")) if isinstance(body.get("assistant"), dict) else None)
    except (providers.ProviderError, ValueError) as exc:
        raise HTTPException(400, str(exc)) from None
    return _view()


@router.post("/providers/key")
async def set_key(body: dict = Body(...)) -> dict:
    pid = str(body.get("id") or "")
    if not providers.find(providers.load(), pid):
        raise HTTPException(404, "no such provider")
    try:
        if body.get("key"):
            await asyncio.to_thread(providers.key_set, pid, str(body["key"]))
        else:
            await asyncio.to_thread(providers.key_clear, pid)
    except (providers.ProviderError, OSError) as exc:
        raise HTTPException(400, str(exc)) from None
    return _view()


@router.get("/providers/models")
async def list_models(id: str) -> dict:
    p = providers.find(providers.load(), id)
    if p is None:
        raise HTTPException(404, "no such provider")
    try:
        return {"models": await asyncio.to_thread(providers.models, p)}
    except providers.ProviderError as exc:
        raise HTTPException(502, str(exc)) from None


def _listing(find: str) -> list[dict]:
    want = find.lower()
    rows = [{"name": t["name"], "title": t["title"]} for t in mcp.tool_list()]
    return [r for r in rows if not want or want in r["name"].lower() or want in r["title"].lower()][:LIST_LIMIT]


def _use(server: mcp.Server, name: str, args: dict) -> tuple[str, bool]:
    if name == "list_commands":
        return json.dumps(_listing(str(args.get("find") or ""))), True
    tool = next((t for t in mcp.tool_list() if t["name"] == str(args.get("name") or "")), None)
    if tool is None:
        return f"No tool called {args.get('name')!r}; use list_commands to find one.", False
    if name == "describe_command":
        return json.dumps({"name": tool["name"], "title": tool["title"], "description": tool["description"], "arguments": tool["inputSchema"]}), True
    if name == "run_command":
        given = args.get("args") if isinstance(args.get("args"), dict) else {}
        try:
            result = server.call_tool({"name": tool["name"], "arguments": given})
        except mcp.RpcError as exc:
            return f"Error: {exc}", False
        parts = [c.get("text", "") if c.get("type") == "text" else f"[{c.get('type')}]" for c in result.get("content") or [] if isinstance(c, dict)]
        return ("Error: " if result.get("isError") else "") + "\n".join(parts)[:20000], not result.get("isError")
    return f"No tool called {name}.", False


@router.post("/assistant")
async def ask(body: dict = Body(...)) -> dict:
    question = str(body.get("question") or "").strip()
    if not question:
        raise HTTPException(400, "ask a question")
    if not providers.assistant()["enabled"]:
        raise HTTPException(409, "The Assistant is off. Turn it on in Preferences, Providers.")
    p = providers.find(providers.load())
    server = mcp.Server(mcp.TAB, CLIENT)
    done: list[dict] = []
    try:
        talk = providers.Conversation(p, SYSTEM, question[:8000], TOOLS)
        for _ in range(STEPS):
            text, calls = await asyncio.to_thread(talk.step)
            if not calls:
                return {"text": text, "steps": done, "provider": p["name"], "model": p["model"]}
            results = []
            for call in calls:
                said, ok = await asyncio.to_thread(_use, server, call["name"], call["args"])
                done.append({"tool": call["name"], "command": str(call["args"].get("name") or ""), "ok": ok})
                results.append((call, said))
            talk.answer(results)
    except providers.ProviderError as exc:
        raise HTTPException(502, str(exc)) from None
    return {"text": "Stopped after the most steps one question may take; ask again to go on.", "steps": done, "provider": p["name"], "model": p["model"]}
