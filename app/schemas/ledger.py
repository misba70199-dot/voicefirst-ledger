"""Ledger API schemas."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class LedgerEntry(BaseModel):
    """A single ledger entry with its running balance."""

    transaction_id: uuid.UUID
    transaction_type: Literal["credit", "payment"]
    amount: int
    description: str | None
    timestamp: datetime
    running_balance: int


class LedgerResponse(BaseModel):
    """Customer ledger response."""

    customer_id: uuid.UUID
    customer_name: str
    phone: str | None
    total_credit: int
    total_payments: int
    outstanding_balance: int
    entries: list[LedgerEntry]
