from fastapi import APIRouter, Query
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from app.cmd import runner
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


@router.get("/doc/changes")
def changes(since: int = Query(..., ge=0)) -> dict:
    return document().changes(since)


@router.get("/history")
def history() -> dict:
    return document().history_labels()


@router.post("/undo")
async def undo(body: StepBody | None = None) -> dict:
    return await run_in_threadpool(runner.undo, body.steps if body else 1)


@router.post("/redo")
async def redo(body: StepBody | None = None) -> dict:
    return await run_in_threadpool(runner.redo, body.steps if body else 1)
