
from datetime import datetime
from io import BytesIO
from pathlib import Path
from typing import Annotated
from uuid import uuid4
import warnings

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    UploadFile,
)
from fastapi.responses import FileResponse
from PIL import Image, UnidentifiedImageError
from sqlmodel import Session, select

from ..database import get_session
from ..models import Inspection, InspectionImage
from ..schemas import InspectionImageRead


router = APIRouter(
    prefix="/api/v1",
    tags=["Drone Images"],
)

SessionDep = Annotated[Session, Depends(get_session)]

# Backend storage directory
UPLOAD_ROOT = (
    Path(__file__).resolve().parents[2] / "uploads"
).resolve()

# Upload validation limits
MAX_UPLOAD_BYTES = 15 * 1024 * 1024
MAX_IMAGE_PIXELS = 50_000_000

SUPPORTED_FORMATS = {
    "JPEG": ("jpg", "image/jpeg"),
    "PNG": ("png", "image/png"),
    "WEBP": ("webp", "image/webp"),
}


def validate_image(data: bytes):
    try:
        with warnings.catch_warnings():
            warnings.simplefilter(
                "error",
                Image.DecompressionBombWarning,
            )

            with Image.open(BytesIO(data)) as img:
                image_format = img.format
                width, height = img.size

                if image_format not in SUPPORTED_FORMATS:
                    raise HTTPException(
                        status_code=415,
                        detail="Unsupported image format",
                    )

                if width * height > MAX_IMAGE_PIXELS:
                    raise HTTPException(
                        status_code=413,
                        detail="Image resolution exceeds limit",
                    )

                img.verify()

            # Decode again to check the pixel data
            with Image.open(BytesIO(data)) as img:
                img.load()

        return image_format, width, height

    except (
        UnidentifiedImageError,
        OSError,
        ValueError,
        Image.DecompressionBombWarning,
        Image.DecompressionBombError,
    ):
        raise HTTPException(
            status_code=400,
            detail="Invalid or corrupted image file",
        )


# ------------------------------------
# UPLOAD IMAGE
# ------------------------------------

@router.post(
    "/inspections/{inspection_id}/images",
    response_model=InspectionImageRead,
    status_code=201,
)
def upload_inspection_image(
    inspection_id: int,
    session: SessionDep,
    file: Annotated[UploadFile, File()],
):
    inspection = session.get(Inspection, inspection_id)

    if inspection is None:
        raise HTTPException(
            status_code=404,
            detail="Inspection not found",
        )

    original_name = (
        (file.filename or "image")
        .replace("\\", "/")
        .split("/")[-1]
    )

    if len(original_name) > 255:
        raise HTTPException(
            status_code=400,
            detail="Filename is too long",
        )

    # Read at most 15 MB + 1 byte
    content = file.file.read(MAX_UPLOAD_BYTES + 1)

    if not content:
        raise HTTPException(
            status_code=400,
            detail="Uploaded image is empty",
        )

    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Maximum upload size is 15 MB",
        )

    image_format, width, height = validate_image(content)

    extension, mime_type = SUPPORTED_FORMATS[image_format]

    # Do not trust the client's file extension
    unique_filename = f"{uuid4().hex}.{extension}"

    relative_path = (
        Path("inspections")
        / str(inspection_id)
        / unique_filename
    )

    absolute_path = UPLOAD_ROOT / relative_path
    absolute_path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    absolute_path.write_bytes(content)

    image_record = InspectionImage(
        inspection_id=inspection_id,
        original_filename=original_name,
        storage_path=relative_path.as_posix(),
        content_type=mime_type,
        size_bytes=len(content),
        width=width,
        height=height,
    )

    try:
        session.add(image_record)
        session.commit()
        session.refresh(image_record)

    except Exception:
        session.rollback()
        absolute_path.unlink(missing_ok=True)
        raise

    return image_record


# ------------------------------------
# LIST INSPECTION IMAGES
# ------------------------------------

@router.get(
    "/inspections/{inspection_id}/images",
    response_model=list[InspectionImageRead],
)
def list_inspection_images(
    inspection_id: int,
    session: SessionDep,
):
    inspection = session.get(Inspection, inspection_id)

    if inspection is None:
        raise HTTPException(
            status_code=404,
            detail="Inspection not found",
        )

    statement = (
        select(InspectionImage)
        .where(InspectionImage.inspection_id == inspection_id)
        .order_by(InspectionImage.id.desc())
    )

    return session.exec(statement).all()


# ------------------------------------
# RETRIEVE IMAGE FILE
# ------------------------------------

@router.get("/images/{image_id}/file")
def get_inspection_image(
    image_id: int,
    session: SessionDep,
):
    image_record = session.get(InspectionImage, image_id)

    if image_record is None:
        raise HTTPException(
            status_code=404,
            detail="Image not found",
        )

    image_path = (
        UPLOAD_ROOT / image_record.storage_path
    ).resolve()

    # Prevent paths outside our storage directory
    if not image_path.is_relative_to(UPLOAD_ROOT):
        raise HTTPException(
            status_code=400,
            detail="Invalid storage path",
        )

    if not image_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Stored image file is missing",
        )

    return FileResponse(
        path=image_path,
        media_type=image_record.content_type,
        filename=image_record.original_filename,
        content_disposition_type="inline",
    )
