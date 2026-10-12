"""Pydantic schemas for health and version endpoints."""
from pydantic import BaseModel, Field


class HealthStatusResponse(BaseModel):
    """Schema for GET /api/health endpoint response."""

    status: str = Field(..., description="Service health status, e.g. 'ok'")
    service: str = Field(..., description="Service identifier name")
    version: str = Field(..., description="Service semantic version")
    timestamp: str = Field(..., description="ISO 8601 UTC timestamp")


class ApiVersionResponse(BaseModel):
    """Schema for GET /api/v1/ endpoint response."""

    api: str = Field(..., description="API identifier")
    version: str = Field(..., description="API semantic version")
    status: str = Field(..., description="Operational status, e.g. 'active'")
    docs_url: str = Field(..., description="Interactive documentation endpoint")
