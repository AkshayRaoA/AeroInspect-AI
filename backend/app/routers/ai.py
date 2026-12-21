import logging

from pathlib import Path
from time import perf_counter
from typing import Annotated
from uuid import uuid4

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
)

from fastapi.responses import FileResponse
from sqlmodel import Session, select

from ..database import get_session

from ..models import (
    InspectionImage,
    ImageAnalysis,
    ImageDetection,
)

from ..schemas import (
    ImageAnalysisRead,
    ImageDetectionRead,
)

from ..services.defect_detector import (
    MODEL_PATH,
    detect_defects,
)

from .images import UPLOAD_ROOT


logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/v1",
    tags=["AI Detection"],
)

SessionDep = Annotated[Session, Depends(get_session)]

MODEL_NAME = "YOLO26n_75ep_best.pt"


# ==================================================
# DATABASE RESPONSE
# ==================================================

def build_response(
    analysis: ImageAnalysis,
    session: Session,
) -> ImageAnalysisRead:

    detections = session.exec(
        select(ImageDetection)
        .where(
            ImageDetection.analysis_id == analysis.id
        )
        .order_by(ImageDetection.id)
    ).all()

    return ImageAnalysisRead(
        id=analysis.id,
        image_id=analysis.image_id,
        model_name=analysis.model_name,
        confidence_threshold=analysis.confidence_threshold,
        processing_ms=analysis.processing_ms,
        analyzed_at=analysis.analyzed_at,
        annotated_url=(
            f"/api/v1/analyses/{analysis.id}/annotated"
        ),
        detections=[
            ImageDetectionRead.model_validate(item)
            for item in detections
        ],
    )


# ==================================================
# ANALYZE UPLOADED IMAGE
# ==================================================

@router.post(
    "/images/{image_id}/analyze",
    response_model=ImageAnalysisRead,
    status_code=201,
)
def analyze_image(
    image_id: int,
    session: SessionDep,
    conf: float = Query(
        default=0.25,
        ge=0.01,
        le=1.0,
    ),
):

    image_record = session.get(
        InspectionImage,
        image_id,
    )

    if image_record is None:
        raise HTTPException(
            status_code=404,
            detail="Uploaded image not found",
        )

    image_path = (
        UPLOAD_ROOT / image_record.storage_path
    ).resolve()

    if not image_path.is_relative_to(UPLOAD_ROOT):
        raise HTTPException(
            status_code=400,
            detail="Invalid image storage path",
        )

    if not image_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Original image file is missing",
        )

    if not MODEL_PATH.is_file():
        raise HTTPException(
            status_code=503,
            detail="Final trained model not available",
        )

    relative_path = (
        Path("predictions") / f"{uuid4().hex}.jpg"
    )

    output_path = (
        UPLOAD_ROOT / relative_path
    ).resolve()

    if not output_path.is_relative_to(UPLOAD_ROOT):
        raise HTTPException(
            status_code=500,
            detail="Invalid prediction storage path",
        )

    output_path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    started = perf_counter()

    # Run final YOLO26n model
    try:
        prediction = detect_defects(
            image_path=image_path,
            annotated_path=output_path,
            confidence=conf,
        )

    except Exception:
        output_path.unlink(missing_ok=True)

        logger.exception(
            "AI inference failed for image %s",
            image_id,
        )

        raise HTTPException(
            status_code=500,
            detail="AI inference failed",
        )

    processing_ms = (
        perf_counter() - started
    ) * 1000

    if not output_path.is_file():
        raise HTTPException(
            status_code=500,
            detail="Annotated image was not generated",
        )

    # Store analysis and individual detections
    try:
        analysis = ImageAnalysis(
            image_id=image_id,
            model_name=MODEL_NAME,
            confidence_threshold=conf,
            processing_ms=round(processing_ms, 2),
            annotated_path=relative_path.as_posix(),
        )

        session.add(analysis)
        session.flush()

        for item in prediction["detections"]:

            bbox = item["bbox"]

            detection = ImageDetection(
                analysis_id=analysis.id,
                class_id=item["class_id"],
                defect_type=item["label"],
                confidence=item["confidence"],
                x1=bbox["x1"],
                y1=bbox["y1"],
                x2=bbox["x2"],
                y2=bbox["y2"],
            )

            session.add(detection)

        session.commit()

    except Exception:
        session.rollback()

        output_path.unlink(missing_ok=True)

        logger.exception(
            "Failed to store AI analysis for image %s",
            image_id,
        )

        raise HTTPException(
            status_code=500,
            detail="Failed to store analysis results",
        )

    session.refresh(analysis)

    return build_response(
        analysis,
        session,
    )


# ==================================================
# GET LATEST ANALYSIS
# ==================================================

@router.get(
    "/images/{image_id}/analysis/latest",
    response_model=ImageAnalysisRead,
)
def get_latest_analysis(
    image_id: int,
    session: SessionDep,
):

    if session.get(InspectionImage, image_id) is None:
        raise HTTPException(
            status_code=404,
            detail="Image not found",
        )

    analysis = session.exec(
        select(ImageAnalysis)
        .where(ImageAnalysis.image_id == image_id)
        .order_by(ImageAnalysis.id.desc())
        .limit(1)
    ).first()

    if analysis is None:
        raise HTTPException(
            status_code=404,
            detail="Image has not been analyzed",
        )

    return build_response(
        analysis,
        session,
    )


# ==================================================
# GET ANNOTATED IMAGE
# ==================================================

@router.get(
    "/analyses/{analysis_id}/annotated"
)
def get_annotated_image(
    analysis_id: int,
    session: SessionDep,
):

    analysis = session.get(
        ImageAnalysis,
        analysis_id,
    )

    if analysis is None:
        raise HTTPException(
            status_code=404,
            detail="Analysis not found",
        )

    annotated_path = (
        UPLOAD_ROOT / analysis.annotated_path
    ).resolve()

    if not annotated_path.is_relative_to(
        UPLOAD_ROOT
    ):
        raise HTTPException(
            status_code=400,
            detail="Invalid annotated image path",
        )

    if not annotated_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Annotated image file is missing",
        )

    return FileResponse(
        path=annotated_path,
        media_type="image/jpeg",
        content_disposition_type="inline",
    )
