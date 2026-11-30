"""Health check router."""

from fastapi import APIRouter

router = APIRouter(tags=["Health"])


@router.get("/health")
def health_check():
    """Simple liveness probe for the backend and container health checks."""
    return {"status": "ok"}
