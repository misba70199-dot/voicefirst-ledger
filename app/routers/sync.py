"""Offline synchronization API routes."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.sync import SyncBatchRequest, SyncResponse
from app.services.sync import SYNC_BATCH_MAX_SIZE, sync_batch

router = APIRouter(prefix="/sync", tags=["Sync"])


@router.post("", response_model=SyncResponse)
def sync_transactions(batch: SyncBatchRequest, db: Session = Depends(get_db)) -> SyncResponse:
    """Synchronize a batch of pending transactions from the offline client."""
    if not batch.items:
        raise HTTPException(status_code=422, detail="Sync batch must contain at least one transaction")
    if len(batch.items) > SYNC_BATCH_MAX_SIZE:
        raise HTTPException(status_code=422, detail=f"Sync batch exceeds the maximum of {SYNC_BATCH_MAX_SIZE} transactions")
    return sync_batch(db, batch)
