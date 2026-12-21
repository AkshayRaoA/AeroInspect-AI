
from datetime import datetime
from typing import Literal

from sqlmodel import SQLModel, Field


InspectionStatus = Literal[
    "pending",
    "processing",
    "completed",
    "failed",
    "archived",
]

DefectPriority = Literal[
    "needs_review",
    "low",
    "medium",
    "high",
]


class InspectionCreate(SQLModel):
    asset_name: str = Field(min_length=2, max_length=150)
    location: str | None = None


class InspectionUpdate(SQLModel):
    asset_name: str | None = Field(
        default=None,
        min_length=2,
        max_length=150,
    )
    location: str | None = None
    status: InspectionStatus | None = None


class InspectionRead(SQLModel):
    id: int
    asset_name: str
    location: str | None
    status: str
    created_at: datetime


class DefectCreate(SQLModel):
    defect_type: str = Field(min_length=1, max_length=100)
    confidence: float | None = Field(
        default=None, ge=0, le=1
    )
    priority: DefectPriority = "needs_review"
    description: str | None = None


class DefectUpdate(SQLModel):
    defect_type: str | None = Field(
        default=None, min_length=1, max_length=100
    )
    confidence: float | None = Field(
        default=None, ge=0, le=1
    )
    priority: DefectPriority | None = None
    description: str | None = None


class DefectRead(SQLModel):
    id: int
    inspection_id: int
    defect_type: str
    confidence: float | None
    priority: str
    description: str | None


class InspectionImageRead(SQLModel):
    id: int
    inspection_id: int
    original_filename: str
    content_type: str
    size_bytes: int
    width: int
    height: int
    uploaded_at: datetime



# ============================================================
# AI DETECTION RESPONSE
# ============================================================

class ImageDetectionRead(SQLModel):
    id: int
    class_id: int
    defect_type: str
    confidence: float

    x1: float
    y1: float
    x2: float
    y2: float


class ImageAnalysisRead(SQLModel):
    id: int
    image_id: int
    model_name: str
    confidence_threshold: float
    processing_ms: float
    analyzed_at: datetime
    annotated_url: str

    detections: list[ImageDetectionRead]
