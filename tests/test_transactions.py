"""Transaction API tests using an isolated in-memory SQLite database."""

import uuid
from datetime import datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import get_db
from app.main import app
from app.models.base import Base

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


def create_transaction(
    client: TestClient,
    customer_id: str,
    transaction_type: str,
    amount: int,
    description: str | None = None,
) -> dict:
    payload: dict = {"customer_id": customer_id, "type": transaction_type, "amount": amount}
    if description is not None:
        payload["description"] = description
    response = client.post("/transactions", json=payload)
    assert response.status_code == 201
    return response.json()


def test_create_credit_transaction_success(client: TestClient) -> None:
    customer = create_customer(client, "Credit Customer")
    created = create_transaction(client, customer["id"], "credit", 15000, "Groceries")

    assert created["customer_id"] == customer["id"]
    assert created["type"] == "credit"
    assert created["amount"] == 15000
    assert isinstance(created["amount"], int)
    assert created["description"] == "Groceries"
    assert created["id"]


def test_create_payment_transaction_success(client: TestClient) -> None:
    customer = create_customer(client, "Payment Customer")
    created = create_transaction(client, customer["id"], "payment", 5000, "Cash received")

    assert created["customer_id"] == customer["id"]
    assert created["type"] == "payment"
    assert created["amount"] == 5000
    assert created["description"] == "Cash received"
    assert created["id"]


def test_create_transaction_without_description(client: TestClient) -> None:
    customer = create_customer(client, "No Description Customer")
    created = create_transaction(client, customer["id"], "credit", 1000)

    assert created["description"] is None
    assert created["amount"] == 1000


def test_create_transaction_rejects_zero_amount(client: TestClient) -> None:
    customer = create_customer(client, "Zero Amount Customer")
    response = client.post("/transactions", json={"customer_id": customer["id"], "type": "credit", "amount": 0})
    assert response.status_code == 422


def test_create_transaction_rejects_negative_amount(client: TestClient) -> None:
    customer = create_customer(client, "Negative Amount Customer")
    response = client.post("/transactions", json={"customer_id": customer["id"], "type": "credit", "amount": -500})
    assert response.status_code == 422


def test_create_transaction_rejects_invalid_type(client: TestClient) -> None:
    customer = create_customer(client, "Invalid Type Customer")
    response = client.post("/transactions", json={"customer_id": customer["id"], "type": "refund", "amount": 500})
    assert response.status_code == 422


def test_create_transaction_rejects_malformed_customer_uuid(client: TestClient) -> None:
    response = client.post("/transactions", json={"customer_id": "not-a-valid-uuid", "type": "credit", "amount": 500})
    assert response.status_code == 422


def test_create_transaction_rejects_decimal_amount(client: TestClient) -> None:
    customer = create_customer(client, "Decimal Amount Customer")
    response = client.post("/transactions", json={"customer_id": customer["id"], "type": "credit", "amount": 10.5})
    assert response.status_code == 422


def test_create_transaction_rejects_missing_required_fields(client: TestClient) -> None:
    response = client.post("/transactions", json={"customer_id": str(uuid.uuid4())})
    assert response.status_code == 422

    response = client.post("/transactions", json={"type": "credit", "amount": 500})
    assert response.status_code == 422

    response = client.post("/transactions", json={"customer_id": str(uuid.uuid4()), "amount": 500})
    assert response.status_code == 422


def test_create_transaction_returns_404_for_unknown_customer(client: TestClient) -> None:
    response = client.post(
        "/transactions",
        json={"customer_id": str(uuid.uuid4()), "type": "credit", "amount": 500},
    )
    assert response.status_code == 404
    assert "not found" in response.json()["detail"].lower()


def test_list_transactions_returns_all(client: TestClient) -> None:
    customer = create_customer(client, "List Customer")
    create_transaction(client, customer["id"], "credit", 100)
    create_transaction(client, customer["id"], "payment", 50)

    response = client.get("/transactions")
    assert response.status_code == 200
    data = response.json()
    assert data["total"] == 2
    assert len(data["items"]) == 2
    assert data["limit"] == 50
    assert data["offset"] == 0


def test_list_transactions_filter_by_customer(client: TestClient) -> None:
    customer_a = create_customer(client, "Filter A")
    customer_b = create_customer(client, "Filter B")
    create_transaction(client, customer_a["id"], "credit", 100)
    create_transaction(client, customer_a["id"], "payment", 50)
    create_transaction(client, customer_b["id"], "credit", 75)

    response = client.get("/transactions", params={"customer_id": customer_a["id"]})
    assert response.status_code == 200
    data = response.json()
    assert data["total"] == 2
    assert all(item["customer_id"] == customer_a["id"] for item in data["items"])


def test_list_transactions_pagination(client: TestClient) -> None:
    customer = create_customer(client, "Pagination Customer")
    for i in range(3):
        create_transaction(client, customer["id"], "credit", 100 + i)

    response = client.get("/transactions", params={"limit": 2, "offset": 0})
    assert response.status_code == 200
    data = response.json()
    assert data["total"] == 3
    assert data["limit"] == 2
    assert data["offset"] == 0
    assert len(data["items"]) == 2

    response = client.get("/transactions", params={"limit": 2, "offset": 2})
    assert response.status_code == 200
    data = response.json()
    assert len(data["items"]) == 1


def test_list_transactions_max_limit_enforced(client: TestClient) -> None:
    response = client.get("/transactions", params={"limit": 101})
    assert response.status_code == 422

    response = client.get("/transactions", params={"limit": 100})
    assert response.status_code == 200


def test_list_transactions_negative_offset_rejected(client: TestClient) -> None:
    response = client.get("/transactions", params={"offset": -1})
    assert response.status_code == 422


def test_list_transactions_invalid_customer_filter_rejected(client: TestClient) -> None:
    response = client.get("/transactions", params={"customer_id": "not-a-valid-uuid"})
    assert response.status_code == 422


def test_list_transactions_sorted_newest_first(client: TestClient) -> None:
    customer = create_customer(client, "Sorting Customer")
    first = create_transaction(client, customer["id"], "credit", 100)
    second = create_transaction(client, customer["id"], "payment", 40)

    response = client.get("/transactions")
    assert response.status_code == 200
    data = response.json()
    assert data["items"][0]["id"] == second["id"]
    assert data["items"][1]["id"] == first["id"]


def test_list_transactions_stable_ordering_when_timestamps_match(client, db) -> None:
    from app.models.transaction import Transaction

    customer = create_customer(client, "Stable Sort Customer")
    first = create_transaction(client, customer["id"], "credit", 100)
    second = create_transaction(client, customer["id"], "payment", 40)

    same_timestamp = datetime(2026, 1, 1, 12, 0, 0)
    tx_first = db.get(Transaction, uuid.UUID(first["id"]))
    tx_second = db.get(Transaction, uuid.UUID(second["id"]))
    tx_first.created_at = same_timestamp
    tx_second.created_at = same_timestamp
    db.commit()

    response = client.get("/transactions")
    assert response.status_code == 200
    data = response.json()
    items = data["items"]
    assert len(items) == 2
    assert items[0]["created_at"] == items[1]["created_at"]
    # Stable secondary ordering: newest first, transaction id as deterministic tiebreaker
    assert uuid.UUID(items[0]["id"]) == max(uuid.UUID(first["id"]), uuid.UUID(second["id"]))
    assert uuid.UUID(items[1]["id"]) == min(uuid.UUID(first["id"]), uuid.UUID(second["id"]))


def test_list_transactions_total_count_before_pagination(client: TestClient) -> None:
    customer = create_customer(client, "Total Count Customer")
    for i in range(3):
        create_transaction(client, customer["id"], "credit", 100 + i)

    response = client.get("/transactions", params={"limit": 2})
    assert response.status_code == 200
    data = response.json()
    assert data["total"] == 3
    assert len(data["items"]) == 2
