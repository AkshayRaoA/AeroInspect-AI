
from typing import Annotated

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    Response,
)
from sqlmodel import Session, select

from ..database import get_session
from ..models import Inspection, Defect, InspectionImage
from ..schemas import (
    InspectionCreate,
    InspectionUpdate,
    InspectionRead,
    DefectCreate,
    DefectUpdate,
    DefectRead,
)


# ============================================================
# ROUTER CONFIGURATION
# ============================================================

router = APIRouter(
    prefix="/api/v1",
)

SessionDep = Annotated[Session, Depends(get_session)]


# ============================================================
# HELPER FUNCTIONS
# ============================================================

def find_inspection(
    inspection_id: int,
    session: Session,
) -> Inspection:

    inspection = session.get(Inspection, inspection_id)

    if inspection is None:
        raise HTTPException(
            status_code=404,
            detail="Inspection not found",
        )

    return inspection


def find_defect(
    defect_id: int,
    session: Session,
) -> Defect:

    defect = session.get(Defect, defect_id)

    if defect is None:
        raise HTTPException(
            status_code=404,
            detail="Defect not found",
        )

    return defect


# ============================================================
# INSPECTION APIs
# ============================================================


# ------------------------------------------------------------
# 1. CREATE INSPECTION
# POST /api/v1/inspections
# ------------------------------------------------------------

@router.post(
    "/inspections",
    response_model=InspectionRead,
    status_code=201,
    tags=["Inspections"],
)
def create_inspection(
    payload: InspectionCreate,
    session: SessionDep,
):

    inspection = Inspection.model_validate(payload)

    session.add(inspection)
    session.commit()
    session.refresh(inspection)

    return inspection


# ------------------------------------------------------------
# 2. GET ALL INSPECTIONS
# GET /api/v1/inspections
# ------------------------------------------------------------

@router.get(
    "/inspections",
    response_model=list[InspectionRead],
    tags=["Inspections"],
)
def list_inspections(
    session: SessionDep,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
):

    statement = (
        select(Inspection)
        .order_by(Inspection.id.desc())
        .offset(offset)
        .limit(limit)
    )

    inspections = session.exec(statement).all()

    return inspections


# ------------------------------------------------------------
# 3. GET INSPECTION BY ID
# GET /api/v1/inspections/{inspection_id}
# ------------------------------------------------------------

@router.get(
    "/inspections/{inspection_id}",
    response_model=InspectionRead,
    tags=["Inspections"],
)
def get_inspection(
    inspection_id: int,
    session: SessionDep,
):

    return find_inspection(inspection_id, session)


# ------------------------------------------------------------
# 4. UPDATE INSPECTION
# PATCH /api/v1/inspections/{inspection_id}
# ------------------------------------------------------------

@router.patch(
    "/inspections/{inspection_id}",
    response_model=InspectionRead,
    tags=["Inspections"],
)
def update_inspection(
    inspection_id: int,
    payload: InspectionUpdate,
    session: SessionDep,
):

    inspection = find_inspection(
        inspection_id,
        session,
    )

    update_data = payload.model_dump(
        exclude_unset=True,
        exclude_none=True,
    )

    inspection.sqlmodel_update(update_data)

    session.add(inspection)
    session.commit()
    session.refresh(inspection)

    return inspection


# ------------------------------------------------------------
# 5. DELETE INSPECTION
# DELETE /api/v1/inspections/{inspection_id}
# ------------------------------------------------------------

@router.delete(
    "/inspections/{inspection_id}",
    status_code=204,
    tags=["Inspections"],
)
def delete_inspection(
    inspection_id: int,
    session: SessionDep,
):

    # Verify that the inspection exists
    inspection = find_inspection(
        inspection_id,
        session,
    )

    # Check for linked drone images
    image_id = session.exec(
        select(InspectionImage.id).where(
            InspectionImage.inspection_id == inspection_id
        )
    ).first()

    # Prevent deletion when images are attached
    if image_id is not None:
        raise HTTPException(
            status_code=409,
            detail=(
                "Cannot delete inspection because "
                "drone images are attached. "
                "Remove the images first."
            ),
        )

    # Retrieve all defects linked to the inspection
    defects = session.exec(
        select(Defect).where(
            Defect.inspection_id == inspection_id
        )
    ).all()

    # Delete associated defects
    for defect in defects:
        session.delete(defect)

    # Delete the inspection
    session.delete(inspection)

    session.commit()

    return Response(status_code=204)


# ============================================================
# DEFECT APIs
# ============================================================


# ------------------------------------------------------------
# 6. CREATE DEFECT
# POST /api/v1/inspections/{inspection_id}/defects
# ------------------------------------------------------------

@router.post(
    "/inspections/{inspection_id}/defects",
    response_model=DefectRead,
    status_code=201,
    tags=["Defects"],
)
def create_defect(
    inspection_id: int,
    payload: DefectCreate,
    session: SessionDep,
):

    # Verify that the inspection exists
    find_inspection(inspection_id, session)

    # Create the defect record
    defect = Defect(
        inspection_id=inspection_id,
        **payload.model_dump(),
    )

    session.add(defect)
    session.commit()
    session.refresh(defect)

    return defect


# ------------------------------------------------------------
# 7. GET ALL DEFECTS FOR AN INSPECTION
# GET /api/v1/inspections/{inspection_id}/defects
# ------------------------------------------------------------

@router.get(
    "/inspections/{inspection_id}/defects",
    response_model=list[DefectRead],
    tags=["Defects"],
)
def list_defects(
    inspection_id: int,
    session: SessionDep,
):

    # Verify that the inspection exists
    find_inspection(inspection_id, session)

    statement = (
        select(Defect)
        .where(
            Defect.inspection_id == inspection_id
        )
        .order_by(Defect.id.desc())
    )

    defects = session.exec(statement).all()

    return defects


# ------------------------------------------------------------
# 8. GET DEFECT BY ID
# GET /api/v1/defects/{defect_id}
# ------------------------------------------------------------

@router.get(
    "/defects/{defect_id}",
    response_model=DefectRead,
    tags=["Defects"],
)
def get_defect(
    defect_id: int,
    session: SessionDep,
):

    return find_defect(defect_id, session)


# ------------------------------------------------------------
# 9. UPDATE DEFECT
# PATCH /api/v1/defects/{defect_id}
# ------------------------------------------------------------

@router.patch(
    "/defects/{defect_id}",
    response_model=DefectRead,
    tags=["Defects"],
)
def update_defect(
    defect_id: int,
    payload: DefectUpdate,
    session: SessionDep,
):

    defect = find_defect(defect_id, session)

    update_data = payload.model_dump(
        exclude_unset=True,
        exclude_none=True,
    )

    defect.sqlmodel_update(update_data)

    session.add(defect)
    session.commit()
    session.refresh(defect)

    return defect


# ------------------------------------------------------------
# 10. DELETE DEFECT
# DELETE /api/v1/defects/{defect_id}
# ------------------------------------------------------------

@router.delete(
    "/defects/{defect_id}",
    status_code=204,
    tags=["Defects"],
)
def delete_defect(
    defect_id: int,
    session: SessionDep,
):

    defect = find_defect(defect_id, session)

    session.delete(defect)
    session.commit()

    return Response(status_code=204)

