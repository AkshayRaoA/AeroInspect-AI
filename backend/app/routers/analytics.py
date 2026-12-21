
# ============================================================
# AEROINSPECT AI - ANALYTICS API WITH REDIS CACHING
# ============================================================

from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from sqlmodel import Session, select, col

from ..database import get_session

from ..models import (
    Inspection,
    InspectionImage,
    ImageAnalysis,
    ImageDetection,
)

from ..services.analytics_cache import (
    get_cached_analytics,
    save_cached_analytics,
)


# ============================================================
# ROUTER CONFIGURATION
# ============================================================

router = APIRouter(
    prefix="/api/v1/analytics",
    tags=["Analytics"],
)

SessionDep = Annotated[Session, Depends(get_session)]


# ============================================================
# ANALYTICS OVERVIEW ENDPOINT
# ============================================================

@router.get("/overview")
def get_analytics_overview(
    response: Response,
    session: SessionDep,
    days: int = Query(default=30, ge=7, le=90),
):

    # ========================================================
    # STEP 1 - CHECK REDIS CACHE
    # ========================================================

    cached_data = get_cached_analytics(days)

    if cached_data is not None:

        # Cache HIT: use results stored in Redis
        response.headers["X-Analytics-Cache"] = "HIT"

        return cached_data

    # Cache MISS: calculate using PostgreSQL
    response.headers["X-Analytics-Cache"] = "MISS"

    # ========================================================
    # STEP 2 - FETCH DATABASE RECORDS
    # ========================================================

    inspections = session.exec(
        select(Inspection)
    ).all()

    images = session.exec(
        select(InspectionImage)
    ).all()

    all_analyses = session.exec(
        select(ImageAnalysis).order_by(
            ImageAnalysis.id.desc()
        )
    ).all()

    # Map each uploaded image by ID
    image_by_id = {
        image.id: image
        for image in images
        if image.id is not None
    }

    # ========================================================
    # STEP 3 - GET LATEST ANALYSIS FOR EACH IMAGE
    # ========================================================

    latest_by_image = {}

    for analysis in all_analyses:

        if analysis.image_id not in image_by_id:
            continue

        if analysis.image_id not in latest_by_image:

            latest_by_image[analysis.image_id] = analysis

    latest_analyses = list(
        latest_by_image.values()
    )

    latest_ids = [
        analysis.id
        for analysis in latest_analyses
        if analysis.id is not None
    ]

    # ========================================================
    # STEP 4 - FETCH DETECTIONS
    # ========================================================

    if latest_ids:

        detections = session.exec(
            select(ImageDetection).where(
                col(ImageDetection.analysis_id).in_(
                    latest_ids
                )
            )
        ).all()

    else:
        detections = []

    # ========================================================
    # STEP 5 - CALCULATE OVERALL METRICS
    # ========================================================

    total_inspections = len(inspections)

    total_images = len(images)

    analyzed_images = len(latest_analyses)

    total_detections = len(detections)

    total_analysis_runs = len(all_analyses)

    unanalyzed_images = max(
        0,
        total_images - analyzed_images,
    )

    # Analysis coverage
    coverage = (
        (analyzed_images / total_images) * 100
        if total_images > 0
        else 0
    )

    # Average AI confidence
    avg_confidence = (
        sum(
            detection.confidence
            for detection in detections
        ) / total_detections
        if total_detections > 0
        else None
    )

    # Average inference processing time
    avg_processing_ms = (
        sum(
            analysis.processing_ms
            for analysis in latest_analyses
        ) / analyzed_images
        if analyzed_images > 0
        else None
    )

    # Most recent analysis timestamp
    latest_timestamp = (
        max(
            analysis.analyzed_at
            for analysis in all_analyses
        ).isoformat()
        if all_analyses
        else None
    )

    # ========================================================
    # STEP 6 - DEFECT DISTRIBUTION
    # ========================================================

    class_counts = Counter(
        detection.defect_type
        for detection in detections
    )

    known_classes = [
        "crack",
        "spalling",
        "moisture",
    ]

    # Include unexpected class names, if any
    class_names = known_classes + sorted(
        name
        for name in class_counts
        if name not in known_classes
    )

    defect_distribution = []

    for name in class_names:

        count = class_counts[name]

        percentage = (
            (count / total_detections) * 100
            if total_detections > 0
            else 0
        )

        defect_distribution.append({
            "defect_type": name,
            "count": count,
            "percentage": round(percentage, 1),
        })

    # ========================================================
    # STEP 7 - INSPECTION COMPARISON
    # ========================================================

    image_counts = Counter(
        image.inspection_id
        for image in images
    )

    analyzed_counts = Counter()

    detection_counts = Counter()

    # Count analyzed images per inspection
    for analysis in latest_analyses:

        image = image_by_id.get(
            analysis.image_id
        )

        if image is not None:

            analyzed_counts[
                image.inspection_id
            ] += 1

    # Map each latest analysis by its ID
    analysis_by_id = {
        analysis.id: analysis
        for analysis in latest_analyses
        if analysis.id is not None
    }

    # Count predicted defects per inspection
    for detection in detections:

        analysis = analysis_by_id.get(
            detection.analysis_id
        )

        if analysis is None:
            continue

        image = image_by_id.get(
            analysis.image_id
        )

        if image is not None:

            detection_counts[
                image.inspection_id
            ] += 1

    inspection_comparison = []

    for inspection in inspections:

        image_count = image_counts[
            inspection.id
        ]

        analyzed_count = analyzed_counts[
            inspection.id
        ]

        defect_count = detection_counts[
            inspection.id
        ]

        defects_per_image = (
            defect_count / analyzed_count
            if analyzed_count > 0
            else 0
        )

        inspection_comparison.append({
            "inspection_id": inspection.id,
            "asset_name": inspection.asset_name,
            "uploaded_images": image_count,
            "analyzed_images": analyzed_count,
            "predicted_defects": defect_count,
            "defects_per_analyzed_image": round(
                defects_per_image,
                2,
            ),
        })

    # Sort inspections by predicted defects
    inspection_comparison.sort(
        key=lambda item: item[
            "predicted_defects"
        ],
        reverse=True,
    )

    # ========================================================
    # STEP 8 - DAILY AI ANALYSIS ACTIVITY
    # ========================================================

    today = datetime.now(
        timezone.utc
    ).date()

    run_counts = Counter(
        analysis.analyzed_at.date().isoformat()
        for analysis in all_analyses
    )

    activity = []

    for offset in range(days - 1, -1, -1):

        day = today - timedelta(
            days=offset
        )

        key = day.isoformat()

        activity.append({
            "date": key,
            "runs": run_counts[key],
        })

    # ========================================================
    # STEP 9 - BUILD ANALYTICS RESPONSE
    # ========================================================

    result = {

        "summary": {

            "total_inspections":
                total_inspections,

            "total_uploaded_images":
                total_images,

            "analyzed_images":
                analyzed_images,

            "unanalyzed_images":
                unanalyzed_images,

            "analysis_coverage_percent":
                round(coverage, 1),

            "total_predicted_defects":
                total_detections,

            "total_analysis_runs":
                total_analysis_runs,

            "average_confidence": (
                round(avg_confidence, 4)
                if avg_confidence is not None
                else None
            ),

            "average_processing_ms": (
                round(avg_processing_ms, 2)
                if avg_processing_ms is not None
                else None
            ),

            "last_analysis_at":
                latest_timestamp,
        },

        "defect_distribution":
            defect_distribution,

        "inspection_comparison":
            inspection_comparison,

        "analysis_activity":
            activity,
    }

    # ========================================================
    # STEP 10 - STORE CALCULATED RESULT IN REDIS
    # ========================================================

    # Saves for 60 seconds as configured in analytics_cache.py
    # Returns False without breaking the API if Redis is down.

    save_cached_analytics(
        days,
        result,
    )

    # ========================================================
    # STEP 11 - RETURN RESPONSE
    # ========================================================

    return result
