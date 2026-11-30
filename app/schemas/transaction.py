"""Transaction API schemas."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, StrictInt


class TransactionCreate(BaseModel):
    """Schema used for transaction creation."""

    customer_id: uuid.UUID
    type: Literal["credit", "payment"]
    amount: StrictInt = Field(gt=0, description="Amount in paise")
    description: str | None = Field(default=None, max_length=500)


class TransactionResponse(BaseModel):
    """Transaction API response schema."""

    id: uuid.UUID
    customer_id: uuid.UUID
    type: Literal["credit", "payment"]
    amount: int
    description: str | None
    created_at: datetime


class TransactionListResponse(BaseModel):
    """Paginated transaction list response."""

    items: list[TransactionResponse]
    total: int
    limit: int
    offset: int
