from fastapi import APIRouter, Query, Response
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from app.cmd import runner
from app.doc import partslist
from app.doc.document import document
from app.services import model_info

router = APIRouter(tags=["doc"])


class StepBody(BaseModel):
    steps: int = Field(1, ge=1, le=200)


@router.get("/doc")
def read() -> dict:
    return document().snapshot()


def _tree() -> dict:
    doc = document()
    with doc.lock:
        return model_info.tree(doc)


@router.get("/doc/tree")
async def tree() -> dict:
    return await run_in_threadpool(_tree)


def _info(table: bool) -> dict:
    return runner.run("model.info", {"table": table})["result"]


@router.get("/doc/info")
async def info(table: bool = Query(True)) -> dict:
    return await run_in_threadpool(_info, table)


def _parts_csv(scope: str, group: str, separator: str) -> str:
    doc = document()
    with doc.lock:
        return partslist.table_text(model_info.parts_rows(doc, scope, group), separator)


@router.get("/doc/parts.csv")
async def parts_csv(
    scope: str = Query("model", pattern="^(model|submodel|step)$"),
    group: str = Query("part", pattern="^(part|colour)$"),
    separator: str = Query("comma", pattern="^(comma|tab)$"),
) -> Response:
    text = await run_in_threadpool(_parts_csv, scope, group, separator)
    kind = "text/tab-separated-values" if separator == "tab" else "text/csv"
    return Response(text.encode("utf-8"), media_type=kind + "; charset=utf-8")


@router.get("/doc/changes")
def changes(since: int = Query(..., ge=0), tab: str | None = Query(None, max_length=16)) -> dict:
    return document().changes(since, tab)


@router.get("/history")
def history() -> dict:
    return document().history_labels()


@router.post("/undo")
async def undo(body: StepBody | None = None) -> dict:
    return await run_in_threadpool(runner.undo, body.steps if body else 1)


@router.post("/redo")
async def redo(body: StepBody | None = None) -> dict:
    return await run_in_threadpool(runner.redo, body.steps if body else 1)
