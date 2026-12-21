# AeroInspect AI

AI-Powered Drone Inspection and Infrastructure Intelligence Platform.

## Features

- Infrastructure inspection management
- Drone image upload and storage
- Automated crack, spalling and moisture detection
- Bounding box visualization and confidence scores
- Inspection analytics with Redis caching
- Automated PDF inspection reports
- Database-grounded local LLM assistant

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | Next.js, React, TypeScript, Tailwind CSS |
| Backend | FastAPI, Python |
| Database | PostgreSQL, SQLModel |
| Cache | Redis |
| Computer Vision | YOLO26n, PyTorch, Ultralytics |
| LLM Assistant | Ollama, Qwen 2.5 |
| Reporting | ReportLab |

## Model Performance

Independent test dataset: 1,105 images and 3,457 defect instances.

| Metric | Result |
|---|---|
| Precision | 80.33% |
| Recall | 70.32% |
| mAP50 | 75.07% |
| mAP50-95 | 45.75% |

### Class-wise Performance

| Defect | mAP50 |
|---|---|
| Crack | 70.7% |
| Spalling | 83.8% |
| Moisture | 70.7% |

## Model Specifications

- Architecture: YOLO26n
- Training epochs: 75
- Input resolution: 800 x 800
- Parameters: 2,390,221
- Fused layers: 121
- Model size: 5.5 MB
- Dataset: CUBIT-DET
- Training images: 3,980
- Validation images: 442
- Test images: 1,105
- Tesla T4 inference benchmark: 7.1 ms/image

GPU benchmark performance is not equivalent to local CPU performance.

## Architecture

Drone Images
    -> Next.js Frontend
    -> FastAPI Backend
    -> YOLO26n Inference
    -> PostgreSQL
    -> Analytics, PDF Reports and LLM Assistant

## Running Locally

Configure PostgreSQL and the backend dependencies.
Redis provides analytics caching. Ollama is required
for the local LLM assistant.

Place the trusted trained model at:

ai/artifacts/models/best.pt

Start the backend from the backend directory:

    python -m uvicorn app.main:app --reload --port 8000

Start the frontend from the frontend directory:

    npm install
    npm run dev

## Application URLs

- Frontend: http://localhost:3000
- API documentation: http://127.0.0.1:8000/docs
- Inspections: http://localhost:3000/inspections
- Analytics: http://localhost:3000/analytics
- Reports: http://localhost:3000/reports
- Assistant: http://localhost:3000/assistant

## Limitations

AI detections are preliminary findings, not certified
structural assessments. Important findings must be
reviewed by qualified inspectors.

