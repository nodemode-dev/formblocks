from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from app.manual import drawing

router = APIRouter(tags=["manual"])


@router.get("/picture/{pid}")
def picture(pid: str) -> FileResponse:
    path = drawing.file_of(pid)
    if path is None or not path.is_file():
        raise HTTPException(status_code=404, detail="That manual picture is not drawn yet.")
    return FileResponse(path, media_type="image/png", headers={"Cache-Control": "private, max-age=31536000, immutable"})
