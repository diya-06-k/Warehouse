"""FastAPI application entry point for Warehouse Layout Designer."""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from backend.config import (
    API_DESCRIPTION,
    API_TITLE,
    API_VERSION,
    CORS_ALLOWED_ORIGINS,
)
from backend.routes.health import router as health_router

app = FastAPI(
    title=API_TITLE,
    version=API_VERSION,
    description=API_DESCRIPTION,
    docs_url="/docs",
    redoc_url="/redoc",
)

# Configure CORS with strict allowed origins for Vite development server
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

# Mount routes under /api
# Endpoints:
# - GET /api/health -> HealthStatusResponse
# - GET /api/v1/    -> ApiVersionResponse
app.include_router(health_router, prefix="/api")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("backend.main:app", host="127.0.0.1", port=8000, reload=True)
