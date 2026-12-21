
# ============================================================
# AEROINSPECT AI - PDF REPORT API
# ============================================================

from typing import Annotated

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
)

from fastapi.responses import Response
from sqlmodel import Session

from ..database import get_session
from ..services.report_service import (
    generate_inspection_pdf,
)


# ============================================================
# ROUTER CONFIGURATION
# ============================================================

router = APIRouter(
    prefix="/api/v1/reports",
    tags=["Inspection Reports"],
)

SessionDep = Annotated[
    Session,
    Depends(get_session),
]


# ============================================================
# DOWNLOAD INSPECTION PDF
# ============================================================

@router.get(
    "/inspections/{inspection_id}.pdf",
    response_class=Response,
    responses={
        200: {
            "content": {
                "application/pdf": {},
            },
            "description": "Generated inspection PDF",
        },
        404: {
            "description": "Inspection not found",
        },
    },
)
def download_inspection_report(
    inspection_id: int,
    session: SessionDep,
    max_previews: int = Query(
        default=8,
        ge=1,
        le=12,
    ),
):

    if inspection_id < 1:

        raise HTTPException(
            status_code=400,
            detail="Invalid inspection ID",
        )

    try:

        pdf_bytes = generate_inspection_pdf(
            session=session,
            inspection_id=inspection_id,
            max_previews=max_previews,
        )

    except ValueError as error:

        raise HTTPException(
            status_code=404,
            detail=str(error),
        ) from error

    filename = (
        f"AeroInspect_Inspection_{inspection_id}.pdf"
    )

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": (
                f'attachment; filename="{filename}"'
            ),
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )
