"""FormBlocks MCP checks: kinds and hints, granted folders, log redaction.

Run from backend/: python -m pytest -q tests
"""
import logging
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.automation import mcp  # noqa: E402
from app.cmd import registry  # noqa: E402
from app.core import runtime  # noqa: E402


def tools() -> dict:
    mcp._tools_cache = None
    return {t["name"]: t for t in mcp.tool_list()}


def by_command(name: str) -> dict:
    for t in tools().values():
        if t["name"].endswith(name.replace(".", "_")):
            return t
    raise AssertionError(name)


@pytest.mark.parametrize("name", ["keys.set", "keys.reset"])
def test_key_settings_are_not_read_only(name):
    hints = by_command(name)["annotations"]
    assert hints["readOnlyHint"] is False
    assert hints["destructiveHint"] is True


def test_view_commands_are_not_read_only():
    views = [c for c in registry.commands() if c.kind == "view"]
    assert views
    for c in views:
        hints = by_command(c.name)["annotations"]
        assert hints["readOnlyHint"] is False, c.name
        assert hints["destructiveHint"] is False, c.name


def test_file_commands_are_destructive():
    files = [c for c in registry.commands() if c.kind == "file"]
    assert files
    for c in files:
        assert by_command(c.name)["annotations"]["destructiveHint"] is True, c.name


def test_every_tool_has_a_real_title_and_four_hints():
    for t in tools().values():
        a = t["annotations"]
        assert a.get("title") and a["title"] == t["title"], t["name"]
        for key in ("readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint"):
            assert isinstance(a.get(key), bool), (t["name"], key)
        assert not (a["readOnlyHint"] and a["destructiveHint"]), t["name"]


def outside_run(name: str, params: dict) -> dict:
    server = mcp.Server(mcp.OUTSIDE, "test")
    return server.run_command(name, params, "cmd_" + name.replace(".", "_"))


def test_write_outside_granted_folders_is_refused(tmp_path):
    out = outside_run("model.save_as", {"path": str(tmp_path / "x.fblk")})
    assert out["isError"] is True
    assert out["structuredContent"].get("refused") is True
    assert not (tmp_path / "x.fblk").exists()


def test_open_outside_granted_folders_is_refused(tmp_path):
    target = tmp_path / "m.ldr"
    target.write_text("0 FILE m.ldr\n", encoding="utf-8")
    out = outside_run("model.open", {"path": str(target)})
    assert out["structuredContent"].get("refused") is True


def test_existing_file_is_never_overwritten():
    from app.automation import granted

    folder = granted.output_folder()
    existing = folder / "keep.png"
    existing.write_bytes(b"x")
    out = outside_run("picture.save", {"path": str(existing)})
    assert out["structuredContent"].get("refused") is True
    assert existing.read_bytes() == b"x"


def test_agent_output_folder_is_private():
    from app.automation import granted

    assert (granted.output_folder().stat().st_mode & 0o077) == 0


def test_unknown_argument_is_a_tool_error():
    server = mcp.Server(mcp.OUTSIDE, "test")
    out = server.call_tool({"name": "formblocks_status", "arguments": {"nope": 1}})
    assert out["isError"] is True


def test_log_hides_query_tokens(tmp_path):
    path = runtime.start_logging(tmp_path)
    try:
        logging.getLogger("uvicorn.error").info('%s - "WebSocket %s" [accepted]', "127.0.0.1:1", "/api/live?token=SECRETKEY123")
    finally:
        runtime.stop_logging()
    text = path.read_text(encoding="utf-8")
    assert "SECRETKEY123" not in text
    assert "token=[hidden]" in text


def _with_open_model(path):
    from app.doc.document import document

    doc = document()
    before = doc.file
    doc.file = str(path)
    return doc, before


def test_model_folder_is_granted_but_not_its_subfolders(tmp_path):
    from app.automation import granted

    (tmp_path / "sub").mkdir()
    doc, before = _with_open_model(tmp_path / "m.fblk")
    try:
        assert granted.refusal("model.save_as", {"path": str(tmp_path / "copy.fblk")}) is None
        assert granted.refusal("model.save_as", {"path": str(tmp_path / "sub" / "copy.fblk")})
    finally:
        doc.file = before


def test_home_is_never_granted_as_a_model_folder():
    from app.automation import granted

    doc, before = _with_open_model(Path.home() / "m.fblk")
    try:
        assert granted.refusal("picture.save", {"path": str(Path.home() / "new-picture.png")})
    finally:
        doc.file = before


def test_agent_opened_model_is_not_saved_over(tmp_path):
    from app.automation import granted

    path = tmp_path / "theirs.fblk"
    path.write_text("x", encoding="utf-8")
    granted.note("model.open", {"path": str(path)})
    doc, before = _with_open_model(path)
    try:
        assert granted.refusal("model.save", {})
        assert granted.refusal("model.save_as", {"path": str(path)})
    finally:
        doc.file = before


def test_step_pictures_never_overwrite():
    from app.automation import granted

    folder = granted.output_folder() / "steps"
    folder.mkdir(exist_ok=True)
    (folder / "step-01.png").write_bytes(b"x")
    assert granted.refusal("picture.steps", {"folder": str(folder)})


def test_obj_export_never_overwrites_its_materials():
    from app.automation import granted

    out = granted.output_folder()
    (out / "thing.mtl").write_text("x", encoding="utf-8")
    assert granted.refusal("model.export", {"path": str(out / "thing.obj")})


def test_formshot_send_asks_every_time():
    from app.automation import granted

    assert "formshot.send" in granted.ASK_EVERY_TIME


@pytest.mark.parametrize("value", ["", "   ", 7, None, ["/tmp/x"]])
def test_a_path_argument_that_is_present_must_be_a_full_path(value):
    from app.automation import granted

    assert granted.refusal("model.save_as", {"path": value})
    assert granted.refusal("picture.steps", {"folder": value})


def test_a_path_is_checked_exactly_as_given():
    from app.automation import granted

    out = granted.output_folder()
    assert granted.refusal("model.save_as", {"path": str(out / "plain.fblk")}) is None
    assert granted.refusal("model.save_as", {"path": " " + str(out / "padded.fblk")})
    assert granted.refusal("model.save_as", {"path": str(out / "padded.fblk") + " "})
    assert granted.refusal("model.save_as", {"path": str(out / "sub" / ".." / "up.fblk")})
    assert granted.refusal("picture.steps", {"folder": str(out) + "\n"})
