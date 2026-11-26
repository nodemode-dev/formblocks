from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool

from app.library import FetchError
from app.services import library_host

router = APIRouter(tags=["library"])


@router.get("/status")
async def status(ask_server: bool = False) -> dict:
    try:
        return await run_in_threadpool(library_host.status, ask_server)
    except FetchError as exc:
        raise HTTPException(status_code=502, detail=f"The library's server did not answer: {exc}.")
