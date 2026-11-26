from fastapi import APIRouter, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from app.core import guard
from app.library import ConsentRequired, FetchConsent, FetchError
from app.services import library_host

router = APIRouter(tags=["library"])
AGENT_HEADER = "x-formblocks-agent"
CLIENT_HEADER = "x-formblocks-client"
AGENT_REFUSAL = (
    "Only the person can agree to fetch the parts library, on the library card in the window "
    "or at the command line; an agent cannot give that consent."
)
CLI_NEEDS_FLAG = (
    "Fetching the parts library needs your consent: run it again with "
    '--i-consent "<address> <licence>", naming the address and the licence the library card shows.'
)
WINDOW_NEEDS_CONSENT = "Fetching the parts library needs the person's consent, given with the Fetch button on the library card."


class Consent(BaseModel):
    address: str = Field(max_length=500)
    licence: str = Field(max_length=200)


class FetchBody(BaseModel):
    consent: Consent | None = None


def asked_by(request: Request) -> str:
    if guard.CALLER.get() or request.headers.get(AGENT_HEADER):
        return "agent"
    if request.headers.get(CLIENT_HEADER, "").strip().lower() == "cli":
        return "cli"
    return "window"


@router.post("/fetch")
async def fetch(request: Request, body: FetchBody | None = None) -> dict:
    who = asked_by(request)
    if who == "agent":
        raise HTTPException(status_code=403, detail=AGENT_REFUSAL)
    if body is None or body.consent is None:
        raise HTTPException(status_code=428, detail=CLI_NEEDS_FLAG if who == "cli" else WINDOW_NEEDS_CONSENT)
    consent = FetchConsent(address=body.consent.address, licence=body.consent.licence)
    try:
        started = library_host.fetch(consent)
    except ConsentRequired as exc:
        raise HTTPException(status_code=428, detail=f"The consent does not match the library card: {exc}.")
    except library_host.Busy as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    return {"started": True, "asked_by": who, "fetch": started}


@router.post("/cancel")
def cancel() -> dict:
    return library_host.cancel()


class UseBody(BaseModel):
    path: str | None = Field(default=None, max_length=4096)


@router.post("/check_update")
async def check_update() -> dict:
    try:
        return await run_in_threadpool(library_host.check_update)
    except FetchError as exc:
        raise HTTPException(status_code=502, detail=f"The library's server did not answer: {exc}.")


@router.post("/use")
async def use(body: UseBody) -> dict:
    try:
        return await run_in_threadpool(library_host.use, body.path)
    except library_host.UseError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@router.get("/status")
async def status(ask_server: bool = False) -> dict:
    try:
        return await run_in_threadpool(library_host.status, ask_server)
    except FetchError as exc:
        raise HTTPException(status_code=502, detail=f"The library's server did not answer: {exc}.")
