
# ============================================================
# AEROINSPECT AI - EXTENDED FASTAPI APPLICATION
# ============================================================

from importlib.util import find_spec

# Load the existing FastAPI application.
# Retains existing database initialization, CORS,
# inspections, images, YOLO inference and analytics.

from app.main import app

# ============================================================
# REPORT GENERATION ROUTER
# ============================================================

from app.routers.reports import (
    router as reports_router,
)

app.include_router(reports_router)


# ============================================================
# LLM ASSISTANT ROUTER
# ============================================================

# Register the assistant if Step 12 files exist.
# Do not suppress errors if the assistant file exists
# but its imports or code are incorrect.

if find_spec("app.routers.assistant") is not None:

    from app.routers.assistant import (
        router as assistant_router,
    )

    app.include_router(assistant_router)
