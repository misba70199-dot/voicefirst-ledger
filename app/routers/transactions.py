"""Transaction management API routes."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.customer import Customer
from app.models.transaction import Transaction
from app.schemas.transaction import TransactionCreate, TransactionListResponse, TransactionResponse

router = APIRouter(prefix="/transactions", tags=["Transactions"])


def _to_response(transaction: Transaction) -> TransactionResponse:
    return TransactionResponse(
        id=transaction.id,
        customer_id=transaction.customer_id,
        type=transaction.type,
        amount=transaction.amount,
        description=transaction.description,
        created_at=transaction.created_at,
    )


@router.post("", response_model=TransactionResponse, status_code=201)
def create_transaction(transaction: TransactionCreate, db: Session = Depends(get_db)) -> TransactionResponse:
    """Create a credit or payment transaction for a customer."""
    customer = db.get(Customer, transaction.customer_id)
    if customer is None:
        raise HTTPException(status_code=404, detail=f"Customer with id {transaction.customer_id} not found")

    db_transaction = Transaction(
        customer_id=transaction.customer_id,
        type=transaction.type,
        amount=transaction.amount,
        description=transaction.description,
    )
    db.add(db_transaction)
    db.commit()
    db.refresh(db_transaction)
    return _to_response(db_transaction)


@router.get("", response_model=TransactionListResponse)
def list_transactions(
    customer_id: uuid.UUID | None = Query(default=None, description="Optional customer UUID filter"),
    limit: int = Query(default=50, ge=1, le=100, description="Maximum number of transactions to return"),
    offset: int = Query(default=0, ge=0, description="Number of transactions to skip (pagination)"),
    db: Session = Depends(get_db),
) -> TransactionListResponse:
    """List transactions, optionally filtered by customer, newest first."""
    conditions = []
    if customer_id is not None:
        conditions.append(Transaction.customer_id == customer_id)

    query = select(Transaction)
    if conditions:
        query = query.where(*conditions)

    total = db.scalar(select(func.count()).select_from(Transaction).where(*conditions)) if conditions else db.scalar(select(func.count()).select_from(Transaction))

    transactions = db.scalars(
        query.order_by(Transaction.created_at.desc(), Transaction.id.desc()).offset(offset).limit(limit),
    ).all()

    return TransactionListResponse(
        items=[_to_response(transaction) for transaction in transactions],
        total=total,
        limit=limit,
        offset=offset,
    )
