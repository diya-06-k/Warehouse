"""Application configuration and constants."""
from typing import List

API_TITLE: str = "Warehouse Layout Designer API"
API_VERSION: str = "0.1.0"
API_DESCRIPTION: str = "Backend API foundation for Warehouse Layout Designer"

# Explicit CORS allowed origins for Vite development server
CORS_ALLOWED_ORIGINS: List[str] = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]
