from datetime import datetime, timezone
from sqlalchemy import DateTime
from sqlmodel import SQLModel, Field
from datetime import datetime, timezone

from sqlalchemy import DateTime
from sqlmodel import SQLModel, Field


# Inspection Table
class Inspection(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)

    asset_name: str = Field(index=True, max_length=150)

    location: str | None = Field(default=None)

    status: str = Field(default="pending")

    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_type=DateTime(timezone=True),
    )


# Defect Table
class Defect(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)

    inspection_id: int = Field(
        foreign_key="inspection.id",
        index=True,
    )

    defect_type: str

    confidence: float | None = Field(
        default=None,
        ge=0,
        le=1,
    )

    priority: str = Field(default="needs_review")

    description: str | None = Field(default=None)



class InspectionImage(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)

    inspection_id: int = Field(
        foreign_key="inspection.id",
        index=True,
    )

    original_filename: str = Field(max_length=255)
    storage_path: str = Field(max_length=500)
    content_type: str = Field(max_length=30)

    size_bytes: int
    width: int
    height: int

    uploaded_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_type=DateTime(timezone=True),
    )


# ============================================================
# AI ANALYSIS HISTORY
# ============================================================

class ImageAnalysis(SQLModel, table=True):
    id: int | None = Field(
        default=None,
        primary_key=True,
    )

    image_id: int = Field(
        foreign_key="inspectionimage.id",
        index=True,
    )

    model_name: str = Field(max_length=100)
    confidence_threshold: float
    processing_ms: float

    annotated_path: str = Field(max_length=500)

    analyzed_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_type=DateTime(timezone=True),
    )


# ============================================================
# INDIVIDUAL AI DETECTIONS
# ============================================================

class ImageDetection(SQLModel, table=True):
    id: int | None = Field(
        default=None,
        primary_key=True,
    )

    analysis_id: int = Field(
        foreign_key="imageanalysis.id",
        index=True,
    )

    class_id: int
    defect_type: str = Field(max_length=80)
    confidence: float

    # Pixel coordinates in the original image
    x1: float
    y1: float
    x2: float
    y2: float
