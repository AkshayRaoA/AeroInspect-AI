from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlmodel import SQLModel

from .database import engine
from . import models

from .routers.inspections import router as inspection_router
from .routers.images import router as images_router
from .routers.ai import router as ai_router
from .routers.analytics import router as analytics_router
from .routers.reports import router as reports_router
from .routers.assistant import router as assistant_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    SQLModel.metadata.create_all(engine)
    print("Database tables initialized successfully")
    yield


app = FastAPI(
    title="AeroInspect AI API",
    description="AI-Powered Drone Inspection & Intelligence Platform",
    version="0.2.0",
    lifespan=lifespan,
)


app.include_router(inspection_router)
app.include_router(images_router)
app.include_router(ai_router)
app.include_router(analytics_router)
app.include_router(reports_router)
app.include_router(assistant_router)


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:3001",
    ],
    allow_credentials=True,
    allow_methods=[
        "GET", "POST", "PUT", "PATCH", "DELETE"
    ],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {
        "message": "Welcome to AeroInspect AI",
        "version": "0.2.0",
    }


@app.get("/api/v1/health")
def health_check():
    return {
        "status": "healthy",
        "service": "AeroInspect AI Backend",
        "version": "0.2.0",
    }


@app.get("/api/v1/health/db")
def database_health():
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))

    return {
        "database": "connected",
        "status": "healthy",
    }
