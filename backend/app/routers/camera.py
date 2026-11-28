from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from app.doc import camera
from app.doc.document import document

router = APIRouter(tags=["camera"])


class Report(BaseModel):
    position: list[float] = Field(min_length=3, max_length=3)
    target: list[float] = Field(min_length=3, max_length=3)
    up: list[float] = Field(min_length=3, max_length=3)
    fov: float
    projection: str = Field(max_length=12)
    aspect: float
    client: str = Field(default="", max_length=40)


def _keep(body: Report) -> dict:
    doc = document()
    with doc.lock:
        try:
            cam = camera.from_scene_pose(body.position, body.target, body.up, body.fov, body.projection, body.aspect)
        except camera.CameraProblem as err:
            raise HTTPException(status_code=422, detail=str(err))
        if camera.held(doc.model) == cam:
            return camera.answer(cam, True)
        camera.store(doc.model, cam)
        doc.save()
    camera.announce(cam, body.client or None, slide=False)
    return camera.answer(cam, True)


@router.post("/report")
async def report(body: Report) -> dict:
    return await run_in_threadpool(_keep, body)
