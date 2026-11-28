from fastapi import APIRouter, Body, HTTPException
from fastapi.concurrency import run_in_threadpool

from app.core import settings
from app.services import library_host

router = APIRouter(tags=["settings"])


def shown() -> dict:
    store = settings.store()
    return {"settings": store.get(), "defaults": settings.DEFAULTS, "notice": store.notice}


@router.get("")
def read() -> dict:
    return shown()


def change(body: dict) -> dict:
    checked = settings.clean(body)
    if "library_folder" in checked:
        library_host.use(checked.pop("library_folder"))
    values = settings.store().update(checked)
    library_host.apply_settings(values)
    return shown()


@router.put("/window-keys")
async def window_keys(body: dict = Body(...)) -> dict:
    try:
        return {"commands": await run_in_threadpool(settings.remember_first_keys, body.get("commands"))}
    except settings.SettingsError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@router.put("")
async def write(body: dict = Body(...)) -> dict:
    try:
        return await run_in_threadpool(change, body)
    except (settings.SettingsError, library_host.UseError) as exc:
        raise HTTPException(status_code=422, detail=str(exc))
