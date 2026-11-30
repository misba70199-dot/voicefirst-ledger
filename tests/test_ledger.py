"""Customer ledger API tests using an isolated in-memory SQLite database."""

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


def test_valid_customer_ledger(client: TestClient) -> None:
    customer = create_customer(client, "Ledger Customer")
    create_transaction(client, customer["id"], "credit", 10000, "Credit 1")
    create_transaction(client, customer["id"], "payment", 3000, "Payment 1")
    create_transaction(client, customer["id"], "credit", 5000, "Credit 2")

    response = client.get(f"/customers/{customer['id']}/ledger")
    assert response.status_code == 200
    data = response.json()
    assert data["customer_id"] == customer["id"]
    assert data["customer_name"] == "Ledger Customer"
    assert data["phone"] is None
    assert data["total_credit"] == 15000
    assert data["total_payments"] == 3000
    assert data["outstanding_balance"] == 12000
    assert len(data["entries"]) == 3

    # Entries are chronological (oldest first) with running balances.
    assert data["entries"][0]["transaction_type"] == "credit"
    assert data["entries"][0]["amount"] == 10000
    assert data["entries"][0]["running_balance"] == 10000
    assert data["entries"][1]["transaction_type"] == "payment"
    assert data["entries"][1]["running_balance"] == 7000
    assert data["entries"][2]["transaction_type"] == "credit"
    assert data["entries"][2]["running_balance"] == 12000


def test_empty_ledger(client: TestClient) -> None:
    customer = create_customer(client, "Empty Ledger Customer")
    response = client.get(f"/customers/{customer['id']}/ledger")
    assert response.status_code == 200
    data = response.json()
    assert data["entries"] == []
    assert data["total_credit"] == 0
    assert data["total_payments"] == 0
    assert data["outstanding_balance"] == 0


def test_ledger_invalid_uuid_returns_422(client: TestClient) -> None:
    response = client.get("/customers/not-a-valid-uuid/ledger")
    assert response.status_code == 422


def test_ledger_customer_not_found_returns_404(client: TestClient) -> None:
    response = client.get(f"/customers/{uuid.uuid4()}/ledger")
    assert response.status_code == 404
    assert "not found" in response.json()["detail"].lower()


def test_ledger_equal_timestamp_stable_ordering(client, db) -> None:
    from app.models.transaction import Transaction

    customer = create_customer(client, "Stable Ledger Customer")
    first = create_transaction(client, customer["id"], "credit", 100)
    second = create_transaction(client, customer["id"], "payment", 40)

    same_timestamp = datetime(2026, 1, 1, 12, 0, 0)
    tx_first = db.get(Transaction, uuid.UUID(first["id"]))
    tx_second = db.get(Transaction, uuid.UUID(second["id"]))
    tx_first.created_at = same_timestamp
    tx_second.created_at = same_timestamp
    db.commit()

    response = client.get(f"/customers/{customer['id']}/ledger")
    assert response.status_code == 200
    data = response.json()
    entries = data["entries"]
    assert len(entries) == 2
    # Oldest first; transaction id acts as a stable tiebreaker.
    assert uuid.UUID(entries[0]["transaction_id"]) == min(uuid.UUID(first["id"]), uuid.UUID(second["id"]))
    assert uuid.UUID(entries[1]["transaction_id"]) == max(uuid.UUID(first["id"]), uuid.UUID(second["id"]))


def test_new_customer_balance_is_zero(client: TestClient) -> None:
    response = client.post("/customers", json={"name": "Fresh Balance Customer"})
    assert response.status_code == 201
    assert response.json()["outstanding_balance"] == 0


def test_balance_after_credit(client: TestClient) -> None:
    customer = create_customer(client, "Balance Credit Customer")
    create_transaction(client, customer["id"], "credit", 1000, "Credit")
    response = client.get(f"/customers/{customer['id']}")
    assert response.status_code == 200
    assert response.json()["outstanding_balance"] == 1000


def test_balance_decreases_after_payment(client: TestClient) -> None:
    customer = create_customer(client, "Balance Payment Customer")
    create_transaction(client, customer["id"], "credit", 1000, "Credit")
    create_transaction(client, customer["id"], "payment", 400, "Payment")
    response = client.get(f"/customers/{customer['id']}")
    assert response.status_code == 200
    assert response.json()["outstanding_balance"] == 600


def test_balance_with_multiple_transactions(client: TestClient) -> None:
    customer = create_customer(client, "Balance Multiple Customer")
    create_transaction(client, customer["id"], "credit", 500, "Credit 1")
    create_transaction(client, customer["id"], "credit", 300, "Credit 2")
    create_transaction(client, customer["id"], "payment", 200, "Payment 1")
    response = client.get(f"/customers/{customer['id']}")
    assert response.status_code == 200
    assert response.json()["outstanding_balance"] == 600


def test_customer_list_returns_correct_balances(client: TestClient) -> None:
    customer_a = create_customer(client, "Balance Customer A")
    customer_b = create_customer(client, "Balance Customer B")
    create_transaction(client, customer_a["id"], "credit", 1000, "Credit A")
    create_transaction(client, customer_b["id"], "credit", 500, "Credit B")
    create_transaction(client, customer_b["id"], "payment", 200, "Payment B")

    response = client.get("/customers")
    assert response.status_code == 200
    data = response.json()
    balances = {item["id"]: item["outstanding_balance"] for item in data["items"]}
    assert len(balances) == 2
    assert balances[customer_a["id"]] == 1000
    assert balances[customer_b["id"]] == 300


def test_customer_search_and_pagination_remain_correct(client: TestClient) -> None:
    alpha = create_customer(client, "Alpha Search Customer")
    beta = create_customer(client, "Beta Search Customer")
    create_transaction(client, alpha["id"], "credit", 111, "Credit")
    create_transaction(client, beta["id"], "credit", 222, "Credit")

    response = client.get("/customers", params={"search": "Alpha"})
    assert response.status_code == 200
    data = response.json()
    assert data["total"] == 1
    assert len(data["items"]) == 1
    assert data["items"][0]["outstanding_balance"] == 111

    response = client.get("/customers", params={"limit": 1, "offset": 0})
    assert response.status_code == 200
    data = response.json()
    assert data["limit"] == 1
    assert len(data["items"]) == 1
    assert all("outstanding_balance" in item for item in data["items"])
