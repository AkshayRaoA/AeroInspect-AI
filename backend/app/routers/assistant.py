
# ============================================================
# AEROINSPECT AI - LLM ASSISTANT API
# ============================================================

from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlmodel import Session

from ..database import get_session
from ..services.inspection_agent import (
    OLLAMA_MODEL,
    build_inspection_snapshot,
    generate_grounded_answer,
)


# ============================================================
# ROUTER
# ============================================================

router = APIRouter(
    prefix="/api/v1/assistant",
    tags=["LLM Inspection Assistant"],
)

SessionDep = Annotated[
    Session,
    Depends(get_session),
]


# ============================================================
# REQUEST SCHEMA
# ============================================================

class AssistantQuestion(BaseModel):
    question: str = Field(
        min_length=3,
        max_length=500,
    )


# ============================================================
# RESPONSE SCHEMA
# ============================================================

class AssistantResponse(BaseModel):
    question: str
    answer: str
    model: str
    total_inspections: int
    total_images: int
    analyzed_images: int
    total_predicted_defects: int
    disclaimer: str


# ============================================================
# ASK THE LLM
# ============================================================

@router.post(
    "/ask",
    response_model=AssistantResponse,
)
def ask_inspection_assistant(
    request: AssistantQuestion,
    session: SessionDep,
):
    question = request.question.strip()

    if len(question) < 3:
        from fastapi import HTTPException

        raise HTTPException(
            status_code=422,
            detail="Please enter a longer question.",
        )

    # Retrieve actual PostgreSQL inspection records.
    snapshot = build_inspection_snapshot(
        session=session,
    )

    overview = snapshot["overall"]

    # Avoid asking an LLM to invent inspection records
    # when the database contains none.
    if overview["total_inspections"] == 0:
        answer = (
            "There are no inspection records in the "
            "database yet. Create an inspection and "
            "upload images to get started."
        )
    else:
        answer = generate_grounded_answer(
            question=question,
            snapshot=snapshot,
        )

    return AssistantResponse(
        question=question,
        answer=answer,
        model=OLLAMA_MODEL,
        total_inspections=overview[
            "total_inspections"
        ],
        total_images=overview[
            "total_uploaded_images"
        ],
        analyzed_images=overview[
            "total_analyzed_images"
        ],
        total_predicted_defects=overview[
            "total_predicted_defects"
        ],
        disclaimer=(
            "AI predictions are not verified structural "
            "assessments. Confirm important results "
            "against inspection records."
        ),
    )
