"""Customer API tests using an isolated in-memory SQLite database."""

import uuid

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


def test_create_customer_success(client: TestClient) -> None:
    response = client.post("/customers", json={"name": "Rahul", "phone": "9876543210"})
    assert response.status_code == 201
    data = response.json()
    assert data["name"] == "Rahul"
    assert data["phone"] == "9876543210"
    assert data["id"]
    assert "created_at" in data
    assert "updated_at" in data


def test_create_customer_minimal_payload(client: TestClient) -> None:
    response = client.post("/customers", json={"name": "Only Name"})
    assert response.status_code == 201
    assert response.json()["phone"] is None


def test_create_customer_invalid_data_returns_422(client: TestClient) -> None:
    response = client.post("/customers", json={"name": "   "})
    assert response.status_code == 422


def test_get_customer_success(client: TestClient) -> None:
    created = create_customer(client, "Ramesh")
    response = client.get(f"/customers/{created['id']}")
    assert response.status_code == 200
    assert response.json()["name"] == "Ramesh"


def test_get_customer_not_found_returns_404(client: TestClient) -> None:
    response = client.get(f"/customers/{uuid.uuid4()}")
    assert response.status_code == 404
    assert "not found" in response.json()["detail"].lower()


def test_get_customer_invalid_uuid_returns_422(client: TestClient) -> None:
    response = client.get("/customers/not-a-valid-uuid")
    assert response.status_code == 422


def test_list_customers_returns_all(client: TestClient) -> None:
    for i in range(3):
        create_customer(client, f"Customer {i}")
    response = client.get("/customers")
    assert response.status_code == 200
    data = response.json()
    assert data["total"] == 3
    assert len(data["items"]) == 3


def test_search_customers_by_name(client: TestClient) -> None:
    create_customer(client, "Rahul Sharma")
    create_customer(client, "Ramesh Gupta")
    response = client.get("/customers", params={"search": "Rahul"})
    assert response.status_code == 200
    data = response.json()
    assert data["total"] == 1
    assert data["items"][0]["name"] == "Rahul Sharma"


def test_search_customers_by_phone(client: TestClient) -> None:
    create_customer(client, "Anil", phone="9990001111")
    create_customer(client, "Priya", phone="8880002222")
    response = client.get("/customers", params={"search": "9990001111"})
    assert response.status_code == 200
    data = response.json()
    assert data["total"] == 1
    assert data["items"][0]["name"] == "Anil"


def test_pagination_limit_and_offset(client: TestClient) -> None:
    for i in range(3):
        create_customer(client, f"Customer {i}")
    response = client.get("/customers", params={"limit": 2, "offset": 0})
    assert response.status_code == 200
    data = response.json()
    assert data["total"] == 3
    assert data["limit"] == 2
    assert data["offset"] == 0
    assert len(data["items"]) == 2

    response = client.get("/customers", params={"limit": 2, "offset": 2})
    assert response.status_code == 200
    data = response.json()
    assert len(data["items"]) == 1


def test_update_customer_success(client: TestClient) -> None:
    created = create_customer(client, "Old Name", phone="1112223333")
    response = client.put(f"/customers/{created['id']}", json={"name": "New Name"})
    assert response.status_code == 200
    data = response.json()
    assert data["name"] == "New Name"
    assert data["phone"] == "1112223333"


def test_update_customer_not_found_returns_404(client: TestClient) -> None:
    response = client.put(f"/customers/{uuid.uuid4()}", json={"name": "New Name"})
    assert response.status_code == 404
