"""Automated tests for FastAPI health and API status endpoints."""
from datetime import datetime
from fastapi.testclient import TestClient
from backend.main import app

client = TestClient(app)


def test_get_health():
    """Verify GET /api/health returns 200 and expected payload."""
    response = client.get("/api/health")
    assert response.status_code == 200

    data = response.json()
    assert data["status"] == "ok"
    assert data["service"] == "warehouse-layout-backend"
    assert data["version"] == "0.1.0"
    assert "timestamp" in data

    # Verify timestamp parses as valid ISO datetime
    parsed_dt = datetime.fromisoformat(data["timestamp"])
    assert parsed_dt is not None


def test_get_v1_status():
    """Verify GET /api/v1/ returns 200 and version information."""
    response = client.get("/api/v1/")
    assert response.status_code == 200

    data = response.json()
    assert data["api"] == "Warehouse Layout API v1"
    assert data["version"] == "0.1.0"
    assert data["status"] == "active"
    assert data["docs_url"] == "/docs"


def test_openapi_and_docs_available():
    """Verify OpenAPI schema and interactive Swagger docs are accessible."""
    openapi_res = client.get("/openapi.json")
    assert openapi_res.status_code == 200
    assert "paths" in openapi_res.json()
    assert "/api/health" in openapi_res.json()["paths"]
    assert "/api/v1/" in openapi_res.json()["paths"]

    docs_res = client.get("/docs")
    assert docs_res.status_code == 200


def test_cors_allowed_origin():
    """Verify CORS headers respond correctly to allowed Vite dev origins."""
    headers = {"Origin": "http://localhost:3000"}
    response = client.get("/api/health", headers=headers)
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:3000"

    headers_5173 = {"Origin": "http://localhost:5173"}
    response_5173 = client.get("/api/health", headers=headers_5173)
    assert response_5173.status_code == 200
    assert response_5173.headers.get("access-control-allow-origin") == "http://localhost:5173"
