from fastapi import APIRouter, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from app.routers.library import asked_by
from app.services import shadow_host

router = APIRouter(tags=["shadow"])
AGENT_REFUSAL = (
    "Only the person can agree to fetch the optional shadow library, on its card in the window or at the "
    "command line; an agent cannot give that consent."
)
NEEDS_CONSENT = "Fetching the shadow library needs the person's consent, naming the address and the licence its card shows."


class Consent(BaseModel):
    address: str = Field(max_length=500)
    licence: str = Field(max_length=200)


class FetchBody(BaseModel):
    consent: Consent | None = None


class UseBody(BaseModel):
    path: str | None = Field(default=None, max_length=4096)


@router.get("/status")
async def status() -> dict:
    return await run_in_threadpool(shadow_host.status)


@router.post("/fetch")
async def fetch(request: Request, body: FetchBody | None = None) -> dict:
    who = asked_by(request)
    if who == "agent":
        raise HTTPException(status_code=403, detail=AGENT_REFUSAL)
    if body is None or body.consent is None:
        raise HTTPException(status_code=428, detail=NEEDS_CONSENT)
    try:
        started = shadow_host.fetch(body.consent.address, body.consent.licence)
    except shadow_host.ConsentRequired as exc:
        raise HTTPException(status_code=428, detail=f"The consent does not match the shadow library card: {exc}.")
    except shadow_host.Busy as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    return {"started": True, "asked_by": who, "fetch": started}


@router.post("/cancel")
def cancel() -> dict:
    return shadow_host.cancel()


@router.post("/use")
async def use(request: Request, body: UseBody) -> dict:
    if asked_by(request) == "agent":
        raise HTTPException(status_code=403, detail="Only the person can choose to use the optional shadow library.")
    try:
        return await run_in_threadpool(shadow_host.use, body.path)
    except shadow_host.UseError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


ARCHIVE_MAX = 512 * 1024 * 1024


@router.post("/archive")
async def archive(request: Request) -> dict:
    if asked_by(request) == "agent":
        raise HTTPException(status_code=403, detail="Only the person can add the shadow library, from a zip they pick.")
    if int(request.headers.get("content-length") or 0) > ARCHIVE_MAX:
        raise HTTPException(status_code=413, detail="That zip is larger than 512 MB.")
    data = await request.body()
    try:
        return await run_in_threadpool(shadow_host.add_archive, data)
    except shadow_host.UseError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except shadow_host.Busy as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@router.post("/remove")
async def remove(request: Request) -> dict:
    if asked_by(request) == "agent":
        raise HTTPException(status_code=403, detail="Only the person can remove the shadow library.")
    try:
        return await run_in_threadpool(shadow_host.remove)
    except shadow_host.Busy as exc:
        raise HTTPException(status_code=409, detail=str(exc))
