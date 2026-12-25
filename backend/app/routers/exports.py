import os

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.services import export_place

router = APIRouter(tags=["exports"])


class Wanted(BaseModel):
    name: str = Field(min_length=1, max_length=400)
    folder: bool = False


class Asked(BaseModel):
    paths: list[str] = Field(min_length=1, max_length=20000)


def _is_there(path: str) -> bool:
    full = os.path.expanduser(path.strip())
    return os.path.isabs(full) and os.path.exists(full)


@router.post("/there")
def there(asked: Asked) -> dict:
    return {"there": [path for path in asked.paths if _is_there(path)]}


@router.post("/place")
def place(wanted: Wanted) -> dict:
    try:
        return export_place.fresh(wanted.name, wanted.folder)
    except export_place.ExportPlaceError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
