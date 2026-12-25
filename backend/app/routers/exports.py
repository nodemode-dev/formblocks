import os

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.services import export_place

router = APIRouter(tags=["exports"])


class Wanted(BaseModel):
    name: str = Field(min_length=1, max_length=400)
    folder: bool = False


class Asked(BaseModel):
    path: str = Field(min_length=1, max_length=4096)


@router.post("/exists")
def exists(asked: Asked) -> dict:
    return {"exists": os.path.exists(asked.path)}


@router.post("/place")
def place(wanted: Wanted) -> dict:
    try:
        return export_place.fresh(wanted.name, wanted.folder)
    except export_place.ExportPlaceError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
