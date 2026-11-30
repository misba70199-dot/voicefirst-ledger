"""Offline sync API tests using an isolated in-memory SQLite database."""

from datetime import datetime, timezone
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import get_db
from app.main import app
from app.models.base import Base
from app.models.customer import Customer
from app.models.transaction import Transaction

engine = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


@pytest.fixture()
def db():
    Base.metadata.create_all(bind=engine)
    yield TestingSessionLocal()
    Base.metadata.drop_all(bind=engine)


@pytest.fixture()
def client(db):
    def override_get_db():
        db_session = TestingSessionLocal()
        try:
            yield db_session
        finally:
            db_session.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()


def create_customer(client: TestClient, name: str, phone: str | None = None) -> dict:
    payload: dict = {"name": name}
    if phone is not None:
        payload["phone"] = phone
    response = client.post("/customers", json=payload)
    assert response.status_code == 201
    return response.json()


def sync_items(client: TestClient, items: list[dict]) -> dict:
    response = client.post("/sync", json={"items": items})
    assert response.status_code == 200
    return response.json()


def make_sync_item(customer_id: str, transaction_type: str, amount, description: str | None = None, timestamp: str = "2026-01-15T10:30:00Z") -> dict:
    return {
        "client_transaction_id": str(uuid4()),
        "customer_id": customer_id,
        "transaction_type": transaction_type,
        "amount": amount,
        "description": description,
        "timestamp": timestamp,
    }


def test_sync_single_valid_credit_transaction(client: TestClient) -> None:
    customer = create_customer(client, "Sync Credit Customer")
    item = make_sync_item(customer["id"], "credit", 15000, "Stock")

    data = sync_items(client, [item])

    assert data["submitted"] == 1
    assert data["synced"] == 1
    assert data["already_synced"] == 0
    assert data["rejected"] == 0
    assert data["results"][0]["status"] == "synced"
    assert data["results"][0]["transaction_id"] is not None
    assert data["results"][0]["error"] is None
    assert client.get(f"/customers/{customer['id']}").json()["outstanding_balance"] == 15000


def test_sync_multiple_transactions_in_one_batch(client: TestClient) -> None:
    customer = create_customer(client, "Sync Batch Customer")
    data = sync_items(
        client,
        [
            make_sync_item(customer["id"], "credit", 100, "Credit"),
            make_sync_item(customer["id"], "payment", 40, "Payment"),
        ],
    )

    assert data["submitted"] == 2
    assert data["synced"] == 2
    assert data["already_synced"] == 0
    assert data["rejected"] == 0

    ledger = client.get(f"/customers/{customer['id']}/ledger").json()
    assert ledger["total_credit"] == 100
    assert ledger["total_payments"] == 40
    assert ledger["outstanding_balance"] == 60


def test_sync_payment_synchronization(client: TestClient) -> None:
    customer = create_customer(client, "Sync Payment Customer")
    sync_items(client, [make_sync_item(customer["id"], "credit", 10000, "Credit")])
    data = sync_items(client, [make_sync_item(customer["id"], "payment", 4000, "Payment")])

    assert data["synced"] == 1
    assert client.get(f"/customers/{customer['id']}").json()["outstanding_balance"] == 6000


def test_sync_integer_paise_handling(client: TestClient) -> None:
    customer = create_customer(client, "Sync Paise Customer")
    data = sync_items(client, [make_sync_item(customer["id"], "credit", 15000, "Stock")])
    assert data["synced"] == 1
    assert client.get(f"/customers/{customer['id']}").json()["outstanding_balance"] == 15000


def test_sync_original_timestamp_preserved(client: TestClient) -> None:
    customer = create_customer(client, "Sync Timestamp Customer")
    item = make_sync_item(customer["id"], "credit", 500, "Credit", timestamp="2026-01-15T10:30:00Z")
    data = sync_items(client, [item])
    assert data["synced"] == 1

    transaction = client.get("/transactions").json()["items"][0]
    parsed = datetime.fromisoformat(transaction["created_at"].replace("Z", "+00:00"))
    assert parsed.replace(tzinfo=timezone.utc) == datetime(2026, 1, 15, 10, 30, tzinfo=timezone.utc)


def test_sync_same_transaction_twice(client: TestClient) -> None:
    customer = create_customer(client, "Sync Idempotency Customer")
    item = make_sync_item(customer["id"], "credit", 15000, "Stock")

    first = client.post("/sync", json={"items": [item]})
    assert first.json()["synced"] == 1

    second = client.post("/sync", json={"items": [item]})
    assert second.json()["already_synced"] == 1
    assert second.json()["synced"] == 0

    assert client.get("/transactions").json()["total"] == 1
    assert client.get(f"/customers/{customer['id']}").json()["outstanding_balance"] == 15000


def test_sync_same_client_id_within_one_batch(client: TestClient) -> None:
    customer = create_customer(client, "Sync Same Batch Customer")
    item_one = make_sync_item(customer["id"], "credit", 100, "Credit One")
    item_two = make_sync_item(customer["id"], "credit", 200, "Credit Two")
    item_two["client_transaction_id"] = item_one["client_transaction_id"]

    data = sync_items(client, [item_one, item_two])

    assert data["submitted"] == 2
    assert data["synced"] == 1
    assert data["already_synced"] == 1
    assert data["rejected"] == 0
    assert client.get("/transactions").json()["total"] == 1


def test_sync_duplicate_does_not_change_customer_balance(client: TestClient) -> None:
    customer = create_customer(client, "Sync Duplicate Balance Customer")
    item = make_sync_item(customer["id"], "credit", 15000, "Stock")
    assert client.post("/sync", json={"items": [item]}).json()["synced"] == 1
    assert client.post("/sync", json={"items": [item]}).json()["already_synced"] == 1
    assert client.get(f"/customers/{customer['id']}").json()["outstanding_balance"] == 15000


def test_sync_duplicate_does_not_change_dashboard_totals(client: TestClient) -> None:
    customer = create_customer(client, "Sync Duplicate Dashboard Customer")
    item = make_sync_item(customer["id"], "credit", 15000, "Stock")
    client.post("/sync", json={"items": [item]})
    client.post("/sync", json={"items": [item]})
    summary = client.get("/dashboard/summary").json()
    assert summary["total_credit"] == 15000
    assert summary["total_outstanding_balance"] == 15000


def test_database_uniqueness_enforcement(db) -> None:
    customer = Customer(name="Sync Unique Customer")
    db.add(customer)
    db.commit()
    db.refresh(customer)
    db.add(Transaction(customer_id=customer.id, type="credit", amount=100, client_transaction_id=uuid4()))
    db.commit()
    first_client_id = db.scalars(select(Transaction)).first().client_transaction_id
    db.add(Transaction(customer_id=customer.id, type="credit", amount=200, client_transaction_id=first_client_id))
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()


def test_sync_invalid_transaction_uuid_rejected(client: TestClient) -> None:
    data = sync_items(
        client,
        [
            {
                "client_transaction_id": "not-a-valid-uuid",
                "customer_id": str(uuid4()),
                "transaction_type": "credit",
                "amount": 100,
                "timestamp": "2026-01-15T10:30:00Z",
            }
        ],
    )
    assert data["submitted"] == 1
    assert data["rejected"] == 1
    assert data["results"][0]["status"] == "rejected"
    assert data["results"][0]["transaction_id"] is None


def test_sync_invalid_customer_uuid_rejected(client: TestClient) -> None:
    data = sync_items(
        client,
        [
            {
                "client_transaction_id": str(uuid4()),
                "customer_id": "not-a-valid-uuid",
                "transaction_type": "credit",
                "amount": 100,
                "timestamp": "2026-01-15T10:30:00Z",
            }
        ],
    )
    assert data["submitted"] == 1
    assert data["rejected"] == 1
    assert data["results"][0]["status"] == "rejected"


def test_sync_nonexistent_customer_rejected(client: TestClient) -> None:
    data = sync_items(client, [make_sync_item(str(uuid4()), "credit", 100, "Credit")])
    assert data["submitted"] == 1
    assert data["rejected"] == 1
    assert "not found" in (data["results"][0]["error"] or "").lower()


def test_sync_invalid_transaction_type_rejected(client: TestClient) -> None:
    data = sync_items(client, [make_sync_item(create_customer(client, "Sync Type Customer")["id"], "refund", 100, "Credit")])
    assert data["submitted"] == 1
    assert data["rejected"] == 1


def test_sync_zero_amount_rejected(client: TestClient) -> None:
    data = sync_items(client, [make_sync_item(create_customer(client, "Sync Zero Customer")["id"], "credit", 0, "Credit")])
    assert data["submitted"] == 1
    assert data["rejected"] == 1


def test_sync_negative_amount_rejected(client: TestClient) -> None:
    data = sync_items(client, [make_sync_item(create_customer(client, "Sync Negative Customer")["id"], "credit", -10, "Credit")])
    assert data["submitted"] == 1
    assert data["rejected"] == 1


def test_sync_float_amount_rejected(client: TestClient) -> None:
    data = sync_items(client, [make_sync_item(create_customer(client, "Sync Float Customer")["id"], "credit", 10.5, "Credit")])
    assert data["submitted"] == 1
    assert data["rejected"] == 1


def test_sync_missing_timestamp_rejected(client: TestClient) -> None:
    item = make_sync_item(create_customer(client, "Sync Missing Ts Customer")["id"], "credit", 100, "Credit")
    del item["timestamp"]
    data = sync_items(client, [item])
    assert data["submitted"] == 1
    assert data["rejected"] == 1


def test_sync_invalid_timestamp_rejected(client: TestClient) -> None:
    data = sync_items(client, [make_sync_item(create_customer(client, "Sync Bad Ts Customer")["id"], "credit", 100, "Credit", timestamp="not-a-timestamp")])
    assert data["submitted"] == 1
    assert data["rejected"] == 1


def test_sync_oversized_batch_rejected(client: TestClient) -> None:
    items = [make_sync_item(str(uuid4()), "credit", 100) for _ in range(101)]
    response = client.post("/sync", json={"items": items})
    assert response.status_code == 422


def test_sync_empty_batch_rejected(client: TestClient) -> None:
    response = client.post("/sync", json={"items": []})
    assert response.status_code == 422


def test_sync_invalid_description_rejected(client: TestClient) -> None:
    customer = create_customer(client, "Sync Bad Desc Customer")
    item = make_sync_item(customer["id"], "credit", 100, "x" * 501)
    data = sync_items(client, [item])
    assert data["submitted"] == 1
    assert data["rejected"] == 1


def test_synced_transactions_appear_in_transaction_listing(client: TestClient) -> None:
    customer = create_customer(client, "Sync Listing Customer")
    sync_items(client, [make_sync_item(customer["id"], "credit", 15000, "Stock")])
    transactions = client.get("/transactions").json()
    assert transactions["total"] == 1
    assert transactions["items"][0]["amount"] == 15000


def test_synced_transactions_appear_in_customer_ledger(client: TestClient) -> None:
    customer = create_customer(client, "Sync Ledger Customer")
    sync_items(client, [make_sync_item(customer["id"], "credit", 8000, "Credit"), make_sync_item(customer["id"], "payment", 3000, "Payment")])
    ledger = client.get(f"/customers/{customer['id']}/ledger").json()
    assert ledger["total_credit"] == 8000
    assert ledger["outstanding_balance"] == 5000


def test_customer_balance_updates_with_synced_transaction(client: TestClient) -> None:
    customer = create_customer(client, "Sync Balance Customer")
    sync_items(client, [make_sync_item(customer["id"], "credit", 25000, "Credit")])
    assert client.get(f"/customers/{customer['id']}").json()["outstanding_balance"] == 25000


def test_dashboard_totals_update_with_synced_transaction(client: TestClient) -> None:
    customer = create_customer(client, "Sync Dashboard Customer")
    sync_items(client, [make_sync_item(customer["id"], "credit", 25000, "Credit")])
    summary = client.get("/dashboard/summary").json()
    assert summary["total_credit"] == 25000
    assert summary["total_outstanding_balance"] == 25000
    assert summary["customers_with_positive_balance"] == 1


def test_mixed_valid_and_invalid_batch(client: TestClient) -> None:
    customer = create_customer(client, "Sync Mixed Customer")
    valid_item = make_sync_item(customer["id"], "credit", 100, "Credit")
    invalid_item = {
        "client_transaction_id": str(uuid4()),
        "customer_id": str(uuid4()),
        "transaction_type": "credit",
        "amount": 100,
        "timestamp": "2026-01-15T10:30:00Z",
    }
    data = sync_items(client, [valid_item, invalid_item])

    assert data["submitted"] == 2
    assert data["synced"] == 1
    assert data["rejected"] == 1
    assert data["results"][0]["status"] == "synced"
    assert data["results"][1]["status"] == "rejected"
    assert client.get("/transactions").json()["total"] == 1
