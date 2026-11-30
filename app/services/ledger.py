"""Ledger and balance calculation services."""

import uuid
from collections.abc import Iterable

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.transaction import Transaction


def compute_outstanding_balance(transactions: Iterable[Transaction]) -> int:
    """Compute outstanding balance (total credits - total payments) in integer paise."""
    total_credit = 0
    total_payments = 0
    for transaction in transactions:
        if transaction.type == "credit":
            total_credit += transaction.amount
        elif transaction.type == "payment":
            total_payments += transaction.amount
    return total_credit - total_payments


def get_customer_transactions(db: Session, customer_id: uuid.UUID) -> list[Transaction]:
    """Return all transactions for a customer, oldest first (chronological order)."""
    return db.scalars(
        select(Transaction)
        .where(Transaction.customer_id == customer_id)
        .order_by(Transaction.created_at.asc(), Transaction.id.asc()),
    ).all()
