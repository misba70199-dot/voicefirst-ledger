"""Dashboard summary API tests using an isolated in-memory SQLite database."""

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


def test_empty_dashboard_summary(client: TestClient) -> None:
    response = client.get("/dashboard/summary")
    assert response.status_code == 200
    data = response.json()
    assert data["total_customers"] == 0
    assert data["total_credit"] == 0
    assert data["total_payments"] == 0
    assert data["total_outstanding_balance"] == 0
    assert data["customers_with_positive_balance"] == 0
    assert data["customers_with_zero_balance"] == 0
    assert data["customers_with_negative_balance"] == 0
    assert data["latest_transactions"] == []


def test_dashboard_summary_correct_totals(client: TestClient) -> None:
    customer_a = create_customer(client, "Dashboard Customer A")
    customer_b = create_customer(client, "Dashboard Customer B")
    create_transaction(client, customer_a["id"], "credit", 10000, "Credit A")
    create_transaction(client, customer_a["id"], "payment", 4000, "Payment A")
    create_transaction(client, customer_b["id"], "credit", 7000, "Credit B")

    response = client.get("/dashboard/summary")
    assert response.status_code == 200
    data = response.json()
    assert data["total_customers"] == 2
    assert data["total_credit"] == 17000
    assert data["total_payments"] == 4000
    assert data["total_outstanding_balance"] == 13000
    assert data["customers_with_positive_balance"] == 2
    assert data["customers_with_zero_balance"] == 0
    assert data["customers_with_negative_balance"] == 0


def test_dashboard_latest_five_transactions(client: TestClient) -> None:
    customer = create_customer(client, "Latest Dashboard Customer")
    transaction_ids = []
    for i in range(6):
        transaction_ids.append(create_transaction(client, customer["id"], "credit", 100, f"Transaction {i}")["id"])

    response = client.get("/dashboard/summary")
    assert response.status_code == 200
    data = response.json()
    latest = data["latest_transactions"]
    assert len(latest) == 5
    # Latest five are returned, most recent first.
    assert latest[0]["transaction_id"] == transaction_ids[-1]


def test_dashboard_latest_transactions_include_customer_name(client: TestClient) -> None:
    customer = create_customer(client, "Named Dashboard Customer")
    created = create_transaction(client, customer["id"], "credit", 250, "Named Credit")

    response = client.get("/dashboard/summary")
    assert response.status_code == 200
    data = response.json()
    latest = data["latest_transactions"]
    assert len(latest) >= 1
    assert latest[0]["transaction_id"] == created["id"]
    assert latest[0]["customer_id"] == customer["id"]
    assert latest[0]["customer_name"] == "Named Dashboard Customer"
    assert latest[0]["transaction_type"] == "credit"
    assert latest[0]["amount"] == 250
    assert latest[0]["description"] == "Named Credit"
