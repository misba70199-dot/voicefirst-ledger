"""Dashboard summary API routes."""

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.customer import Customer
from app.models.transaction import Transaction
from app.schemas.dashboard import DashboardSummary, LatestTransaction
from app.services.ledger import compute_outstanding_balance

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/summary", response_model=DashboardSummary)
def get_dashboard_summary(db: Session = Depends(get_db)) -> DashboardSummary:
    """Return dashboard-wide financial summary and latest transactions."""
    customers = db.scalars(select(Customer)).all()
    transactions = db.scalars(select(Transaction)).all()

    balance_by_customer: dict[uuid.UUID, int] = {}
    customer_name_by_id = {customer.id: customer.name for customer in customers}
    for customer in customers:
        customer_transactions = [t for t in transactions if t.customer_id == customer.id]
        balance_by_customer[customer.id] = compute_outstanding_balance(customer_transactions)

    total_credit = sum(t.amount for t in transactions if t.type == "credit")
    total_payments = sum(t.amount for t in transactions if t.type == "payment")
    total_outstanding_balance = sum(balance_by_customer.values())

    customers_with_positive_balance = sum(1 for balance in balance_by_customer.values() if balance > 0)
    customers_with_zero_balance = sum(1 for balance in balance_by_customer.values() if balance == 0)
    customers_with_negative_balance = sum(1 for balance in balance_by_customer.values() if balance < 0)

    latest_transactions = sorted(transactions, key=lambda t: (t.created_at, t.id), reverse=True)[:5]
    latest_items = [
        LatestTransaction(
            transaction_id=t.id,
            customer_id=t.customer_id,
            customer_name=customer_name_by_id.get(t.customer_id, ""),
            transaction_type=t.type,
            amount=t.amount,
            description=t.description,
            timestamp=t.created_at,
        )
        for t in latest_transactions
    ]

    return DashboardSummary(
        total_customers=len(customers),
        total_credit=total_credit,
        total_payments=total_payments,
        total_outstanding_balance=total_outstanding_balance,
        customers_with_positive_balance=customers_with_positive_balance,
        customers_with_zero_balance=customers_with_zero_balance,
        customers_with_negative_balance=customers_with_negative_balance,
        latest_transactions=latest_items,
    )
