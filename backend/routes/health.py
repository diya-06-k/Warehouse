"""Health check and API version routes."""
from datetime import datetime, timezone
from fastapi import APIRouter
from backend.config import API_VERSION
from backend.schemas.health import ApiVersionResponse, HealthStatusResponse

router = APIRouter(tags=["Health & Status"])


@router.get(
    "/health",
    response_model=HealthStatusResponse,
    summary="Service Health Check",
    description="Returns JSON confirming the backend service is running and operational.",
)
async def get_health() -> HealthStatusResponse:
    """Return service health status."""
    return HealthStatusResponse(
        status="ok",
        service="warehouse-layout-backend",
        version=API_VERSION,
        timestamp=datetime.now(timezone.utc).isoformat(),
    )


@router.get(
    "/v1/",
    response_model=ApiVersionResponse,
    summary="API v1 Status",
    description="Returns current API v1 status, version, and interactive docs URL.",
)
async def get_v1_status() -> ApiVersionResponse:
    """Return API v1 version and documentation info."""
    return ApiVersionResponse(
        api="Warehouse Layout API v1",
        version=API_VERSION,
        status="active",
        docs_url="/docs",
    )
