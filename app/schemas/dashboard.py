"""Dashboard API schemas."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class LatestTransaction(BaseModel):
    """Latest transaction for the dashboard."""

    transaction_id: uuid.UUID
    customer_id: uuid.UUID
    customer_name: str
    transaction_type: Literal["credit", "payment"]
    amount: int
    description: str | None
    timestamp: datetime


class DashboardSummary(BaseModel):
    """Dashboard summary response."""

    total_customers: int
    total_credit: int
    total_payments: int
    total_outstanding_balance: int
    customers_with_positive_balance: int
    customers_with_zero_balance: int
    customers_with_negative_balance: int
    latest_transactions: list[LatestTransaction]
