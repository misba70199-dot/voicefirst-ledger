"""Customer ledger API routes."""

import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.customer import Customer
from app.schemas.ledger import LedgerEntry, LedgerResponse
from app.services.ledger import compute_outstanding_balance, get_customer_transactions

router = APIRouter(prefix="/customers", tags=["Ledger"])


@router.get("/{customer_id}/ledger", response_model=LedgerResponse)
def get_customer_ledger(customer_id: uuid.UUID, db: Session = Depends(get_db)) -> LedgerResponse:
    """Return the full ledger for a customer, oldest entry first, with running balances."""
    customer = db.get(Customer, customer_id)
    if customer is None:
        raise HTTPException(status_code=404, detail=f"Customer with id {customer_id} not found")

    transactions = get_customer_transactions(db, customer_id)

    entries = []
    running_balance = 0
    total_credit = 0
    total_payments = 0
    for transaction in transactions:
        if transaction.type == "credit":
            running_balance += transaction.amount
            total_credit += transaction.amount
        elif transaction.type == "payment":
            running_balance -= transaction.amount
            total_payments += transaction.amount
        entries.append(
            LedgerEntry(
                transaction_id=transaction.id,
                transaction_type=transaction.type,
                amount=transaction.amount,
                description=transaction.description,
                timestamp=transaction.created_at,
                running_balance=running_balance,
            ),
        )

    return LedgerResponse(
        customer_id=customer.id,
        customer_name=customer.name,
        phone=customer.phone,
        total_credit=total_credit,
        total_payments=total_payments,
        outstanding_balance=total_credit - total_payments,
        entries=entries,
    )
