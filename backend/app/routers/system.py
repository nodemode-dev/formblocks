import sys

from fastapi import APIRouter, HTTPException

from app.core import config, guard

router = APIRouter(tags=["system"])
CLAIMED = "The window key of this engine run was already given to a window. Use that window, or restart FormBlocks and open the address it prints."


@router.post("/window/key")
def window_key() -> dict:
    key = guard.page_token()
    if key is None:
        raise HTTPException(status_code=409, detail=CLAIMED)
    return {"key": key, "header": guard.HEADER}


@router.get("/health")
def health() -> dict:
    return {"ok": True, "app": config.APP_ID, "version": config.VERSION}


@router.get("/capabilities")
def capabilities() -> dict:
    return {
        "version": config.VERSION,
        "platform": sys.platform,
        "dataDir": str(config.data_dir()),
        "dataDirSource": config.data_dir_source(),
        "desktop": config.is_desktop(),
    }
