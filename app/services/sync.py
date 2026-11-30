"""Offline synchronization service."""

from datetime import timezone
from typing import Any
from uuid import UUID

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.customer import Customer
from app.models.transaction import Transaction
from app.schemas.sync import SyncBatchRequest, SyncResponse, SyncTransactionItem, SyncTransactionResult
from app.services.ledger import compute_outstanding_balance, get_customer_transactions

SYNC_BATCH_MAX_SIZE = 100


def _rejected(client_transaction_id: UUID | None, error: str) -> SyncTransactionResult:
    return SyncTransactionResult(
        client_transaction_id=client_transaction_id,
        status="rejected",
        error=error,
    )


def _process_sync_item(db: Session, raw_item: dict[str, Any]) -> SyncTransactionResult:
    """Validate and process a single sync item, returning an individual result."""
    raw_client_id = raw_item.get("client_transaction_id") if isinstance(raw_item, dict) else None
    client_uuid: UUID | None = None
    if raw_client_id is not None:
        try:
            client_uuid = UUID(str(raw_client_id))
        except (ValueError, TypeError, AttributeError):
            client_uuid = None

    try:
        item = SyncTransactionItem.model_validate(raw_item)
    except ValidationError as exc:
        error_message = exc.errors()[0].get("msg", "Invalid transaction payload") if exc.errors() else "Invalid transaction payload"
        return _rejected(client_uuid, f"Invalid transaction payload: {error_message}")

    customer = db.get(Customer, item.customer_id)
    if customer is None:
        return _rejected(item.client_transaction_id, f"Customer {item.customer_id} not found")

    if item.transaction_type not in ("credit", "payment"):
        return _rejected(item.client_transaction_id, f"Invalid transaction type: {item.transaction_type}")

    try:
        transaction = Transaction(
            customer_id=item.customer_id,
            type=item.transaction_type,
            amount=item.amount,
            description=item.description,
            created_at=item.timestamp if item.timestamp.tzinfo else item.timestamp.replace(tzinfo=timezone.utc),
            client_transaction_id=item.client_transaction_id,
        )
        db.add(transaction)
        db.commit()
        db.refresh(transaction)
        return SyncTransactionResult(
            client_transaction_id=item.client_transaction_id,
            status="synced",
            transaction_id=transaction.id,
        )
    except IntegrityError:
        db.rollback()
        existing = db.scalars(
            select(Transaction).where(Transaction.client_transaction_id == item.client_transaction_id),
        ).first()
        if existing is not None:
            return SyncTransactionResult(
                client_transaction_id=item.client_transaction_id,
                status="already_synced",
                transaction_id=existing.id,
            )
        return _rejected(item.client_transaction_id, "Duplicate transaction could not be processed")


def sync_batch(db: Session, batch: SyncBatchRequest) -> SyncResponse:
    """Process a batch of pending transactions and return per-item results."""
    results: list[SyncTransactionResult] = []
    synced_count = 0
    already_synced_count = 0
    rejected_count = 0

    for raw_item in batch.items:
        result = _process_sync_item(db, raw_item)
        results.append(result)
        if result.status == "synced":
            synced_count += 1
        elif result.status == "already_synced":
            already_synced_count += 1
        elif result.status == "rejected":
            rejected_count += 1

    return SyncResponse(
        submitted=len(batch.items),
        synced=synced_count,
        already_synced=already_synced_count,
        rejected=rejected_count,
        results=results,
    )
