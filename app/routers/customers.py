"""Customer management API routes."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.customer import Customer
from app.models.transaction import Transaction
from app.schemas.customer import CustomerCreate, CustomerListResponse, CustomerResponse, CustomerUpdate
from app.services.ledger import compute_outstanding_balance, get_customer_transactions

router = APIRouter(prefix="/customers", tags=["Customers"])


def _to_response(customer: Customer, outstanding_balance: int = 0) -> CustomerResponse:
    return CustomerResponse(
        id=customer.id,
        name=customer.name,
        phone=customer.phone,
        created_at=customer.created_at,
        updated_at=customer.updated_at,
        outstanding_balance=outstanding_balance,
    )


@router.post("", response_model=CustomerResponse, status_code=201)
def create_customer(customer: CustomerCreate, db: Session = Depends(get_db)) -> CustomerResponse:
    """Create a new customer."""
    db_customer = Customer(name=customer.name, phone=customer.phone)
    db.add(db_customer)
    db.commit()
    db.refresh(db_customer)
    return _to_response(db_customer)


@router.get("", response_model=CustomerListResponse)
def list_customers(
    search: str | None = Query(default=None, max_length=120, description="Search by customer name or phone"),
    limit: int = Query(default=20, ge=1, le=100, description="Maximum number of customers to return"),
    offset: int = Query(default=0, ge=0, description="Number of customers to skip (pagination)"),
    db: Session = Depends(get_db),
) -> CustomerListResponse:
    """List customers with optional search and pagination."""
    conditions = []
    if search:
        like_pattern = f"%{search.strip()}%"
        conditions.append(or_(Customer.name.ilike(like_pattern), Customer.phone.ilike(like_pattern)))

    query = select(Customer)
    if conditions:
        query = query.where(*conditions)

    total = db.scalar(select(func.count()).select_from(Customer).where(*conditions)) if conditions else db.scalar(select(func.count()).select_from(Customer))

    customers = db.scalars(
        query.order_by(Customer.created_at.desc()).offset(offset).limit(limit),
    ).all()

    balance_by_customer: dict[uuid.UUID, int] = {}
    if customers:
        customer_ids = [customer.id for customer in customers]
        transactions = db.scalars(
            select(Transaction).where(Transaction.customer_id.in_(customer_ids)),
        ).all()
        transactions_by_customer: dict[uuid.UUID, list] = {}
        for transaction in transactions:
            transactions_by_customer.setdefault(transaction.customer_id, []).append(transaction)
        for customer in customers:
            balance_by_customer[customer.id] = compute_outstanding_balance(transactions_by_customer.get(customer.id, []))

    return CustomerListResponse(
        items=[
            _to_response(
                customer,
                outstanding_balance=balance_by_customer.get(customer.id, 0),
            )
            for customer in customers
        ],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{customer_id}", response_model=CustomerResponse)
def get_customer(customer_id: uuid.UUID, db: Session = Depends(get_db)) -> CustomerResponse:
    """Retrieve a single customer by UUID."""
    customer = db.get(Customer, customer_id)
    if customer is None:
        raise HTTPException(status_code=404, detail=f"Customer with id {customer_id} not found")
    outstanding_balance = compute_outstanding_balance(get_customer_transactions(db, customer_id))
    return _to_response(customer, outstanding_balance)


@router.put("/{customer_id}", response_model=CustomerResponse)
def update_customer(customer_id: uuid.UUID, customer_update: CustomerUpdate, db: Session = Depends(get_db)) -> CustomerResponse:
    """Update an existing customer (name and/or phone)."""
    customer = db.get(Customer, customer_id)
    if customer is None:
        raise HTTPException(status_code=404, detail=f"Customer with id {customer_id} not found")

    if customer_update.name is not None:
        customer.name = customer_update.name
    if customer_update.phone is not None:
        customer.phone = customer_update.phone

    db.commit()
    db.refresh(customer)
    outstanding_balance = compute_outstanding_balance(get_customer_transactions(db, customer_id))
    return _to_response(customer, outstanding_balance)
