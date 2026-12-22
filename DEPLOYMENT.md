# AeroInspect AI - Docker Deployment

## Prerequisites

- Docker Desktop with Docker Compose
- Git
- Trained YOLO26n model
- Sufficient RAM and storage for Docker and the local LLM

## Installation

Clone the repository:

    git clone https://github.com/AkshayRaoA/AeroInspect-AI.git
    cd AeroInspect-AI

Place the trusted model at:

    ai/artifacts/models/best.pt

Create a private .env.docker file containing:

    AEROINSPECT_DOCKER_DB_PASSWORD=YOUR_STRONG_RANDOM_PASSWORD

Never commit this file to Git.

## First Launch

    docker desktop start
    docker compose --env-file .env.docker up -d --build
    docker compose --env-file .env.docker exec ollama ollama pull qwen2.5:1.5b

## Application Access

- Dashboard: http://localhost:3000
- FastAPI documentation: http://localhost:8000/docs
- Database health: http://localhost:8000/api/v1/health/db

## Subsequent Launches

    docker compose --env-file .env.docker up -d --no-build

## Stop Application

    docker compose --env-file .env.docker stop

## Persistent Storage

Docker volumes preserve PostgreSQL records, inspection
images and Ollama model files.

Do not delete these volumes unless you intentionally
want to remove the associated application data.

## Deployment Cost

The application runs locally using CPU inference.
No paid cloud hosting or commercial AI API is required.

## Limitations

This is a local deployment, not a publicly hosted service.
AI detections require qualified human review.

