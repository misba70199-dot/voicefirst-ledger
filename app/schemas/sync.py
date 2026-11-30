"""Schemas for offline synchronization."""

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field, StrictInt


class SyncTransactionItem(BaseModel):
    """A pending transaction item awaiting synchronization."""

    client_transaction_id: UUID
    customer_id: UUID
    transaction_type: str
    amount: StrictInt = Field(gt=0)
    description: str | None = Field(default=None, max_length=500)
    timestamp: datetime


class SyncBatchRequest(BaseModel):
    """Request containing a batch of pending transactions to synchronize.

    Items are kept as raw dictionaries so that each transaction can be
    validated and reported individually instead of rejecting the whole batch.
    """

    items: list[dict[str, Any]] = Field(default_factory=list)


class SyncTransactionResult(BaseModel):
    """Individual result for a synchronized transaction."""

    client_transaction_id: UUID | None = None
    status: str
    transaction_id: UUID | None = None
    error: str | None = None


class SyncResponse(BaseModel):
    """Response returned after processing a sync batch."""

    submitted: int
    synced: int
    already_synced: int
    rejected: int
    results: list[SyncTransactionResult]
