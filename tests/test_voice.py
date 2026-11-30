"""Voice API tests using mocked Groq provider clients."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from types import SimpleNamespace

from app.database import get_db
from app.main import app
from app.routers.voice import get_extraction_service, get_transcription_service
from app.services.voice_extraction import VoiceExtractionService
from app.services.voice_transcription import VoiceTranscriptionService

engine = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

DEFAULT_EXTRACTION_CONTENT = '{"customer_name": "Ravi", "amount": 500, "transaction_type": "credit", "description": "groceries"}'


@pytest.fixture()
def db():
    from app.models.base import Base

    Base.metadata.create_all(bind=engine)
    yield TestingSessionLocal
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
    app.dependency_overrides[get_transcription_service] = lambda: VoiceTranscriptionService(
        api_key="test-key",
        client=FakeGroqClient(),
        model="whisper-large-v3",
    )
    app.dependency_overrides[get_extraction_service] = lambda: VoiceExtractionService(
        api_key="test-key",
        client=FakeGroqClient(completion_content=DEFAULT_EXTRACTION_CONTENT),
        model="llama-3.3-70b-versatile",
    )

    with TestClient(app) as client:
        yield client

    app.dependency_overrides.clear()


class FakeGroqTranscriptions:
    def __init__(self, text: str = "Ravi owes me 500 rupees for groceries", fail: bool = False) -> None:
        self.text = text
        self.fail = fail

    def create(self, **kwargs):
        if self.fail:
            raise RuntimeError("Groq provider unavailable")
        return SimpleNamespace(text=self.text)


class FakeGroqCompletions:
    def __init__(self, content: str = "{}", fail: bool = False) -> None:
        self.content = content
        self.fail = fail

    def create(self, **kwargs):
        if self.fail:
            raise RuntimeError("Groq provider unavailable")
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=self.content))])


class FakeGroqChat:
    def __init__(self, content: str = "{}", fail: bool = False) -> None:
        self.completions = FakeGroqCompletions(content=content, fail=fail)


class FakeGroqClient:
    def __init__(
        self,
        transcription_text: str = "Ravi owes me 500 rupees for groceries",
        completion_content: str = DEFAULT_EXTRACTION_CONTENT,
        transcribe_fail: bool = False,
        extract_fail: bool = False,
    ) -> None:
        self.audio = SimpleNamespace(transcriptions=FakeGroqTranscriptions(transcription_text, fail=transcribe_fail))
        self.chat = FakeGroqChat(completion_content, fail=extract_fail)


def test_transcribe_success(client: TestClient) -> None:
    response = client.post("/voice/transcribe", files={"file": ("recording.webm", b"fake-audio-bytes", "audio/webm")})
    assert response.status_code == 200
    data = response.json()
    assert data["transcription"] == "Ravi owes me 500 rupees for groceries"
    assert data["model"] == "whisper-large-v3"


def test_transcribe_empty_audio_rejected(client: TestClient) -> None:
    response = client.post("/voice/transcribe", files={"file": ("recording.webm", b"", "audio/webm")})
    assert response.status_code == 400


def test_transcribe_unsupported_format_rejected(client: TestClient) -> None:
    response = client.post("/voice/transcribe", files={"file": ("recording.exe", b"MZfake", "application/octet-stream")})
    assert response.status_code == 400


def test_transcribe_oversized_audio_rejected(client: TestClient) -> None:
    response = client.post("/voice/transcribe", files={"file": ("recording.webm", b"a" * (16 * 1024 * 1024), "audio/webm")})
    assert response.status_code == 413


def test_transcribe_missing_api_key(client: TestClient) -> None:
    app.dependency_overrides[get_transcription_service] = lambda: VoiceTranscriptionService(api_key="", model="whisper-large-v3")
    response = client.post("/voice/transcribe", files={"file": ("recording.webm", b"fake-audio", "audio/webm")})
    assert response.status_code == 503
    app.dependency_overrides[get_transcription_service] = lambda: VoiceTranscriptionService(
        api_key="test-key",
        client=FakeGroqClient(),
        model="whisper-large-v3",
    )


def test_transcribe_provider_failure(client: TestClient) -> None:
    app.dependency_overrides[get_transcription_service] = lambda: VoiceTranscriptionService(
        api_key="test-key",
        client=FakeGroqClient(transcribe_fail=True),
        model="whisper-large-v3",
    )
    response = client.post("/voice/transcribe", files={"file": ("recording.webm", b"fake-audio", "audio/webm")})
    assert response.status_code == 502
    app.dependency_overrides[get_transcription_service] = lambda: VoiceTranscriptionService(
        api_key="test-key",
        client=FakeGroqClient(),
        model="whisper-large-v3",
    )


def test_extract_valid_credit(client: TestClient) -> None:
    response = client.post("/voice/extract", json={"text": "Ravi owes me 500 rupees for groceries"})
    assert response.status_code == 200
    data = response.json()
    assert data["customer_name"] == "Ravi"
    assert data["amount"] == 50000
    assert data["transaction_type"] == "credit"
    assert data["description"] == "groceries"

    # Extraction must never create financial transactions.
    transactions_response = client.get("/transactions")
    assert transactions_response.status_code == 200
    assert transactions_response.json()["total"] == 0


def test_extract_valid_payment(client: TestClient) -> None:
    app.dependency_overrides[get_extraction_service] = lambda: VoiceExtractionService(
        api_key="test-key",
        client=FakeGroqClient(completion_content='{"customer_name": "Ravi", "amount": 500, "transaction_type": "payment"}'),
        model="llama-3.3-70b-versatile",
    )
    response = client.post("/voice/extract", json={"text": "Ravi paid me 500 rupees"})
    assert response.status_code == 200
    data = response.json()
    assert data["customer_name"] == "Ravi"
    assert data["amount"] == 50000
    assert data["transaction_type"] == "payment"
    assert data["description"] is None


def test_extract_amount_conversion_to_paise(client: TestClient) -> None:
    app.dependency_overrides[get_extraction_service] = lambda: VoiceExtractionService(
        api_key="test-key",
        client=FakeGroqClient(completion_content='{"customer_name": "Ravi", "amount": 250, "transaction_type": "credit"}'),
        model="llama-3.3-70b-versatile",
    )
    response = client.post("/voice/extract", json={"text": "Ravi bought rice for 250 rupees"})
    assert response.status_code == 200
    assert response.json()["amount"] == 25000
    app.dependency_overrides[get_extraction_service] = lambda: VoiceExtractionService(
        api_key="test-key",
        client=FakeGroqClient(completion_content=DEFAULT_EXTRACTION_CONTENT),
        model="llama-3.3-70b-versatile",
    )


def test_extract_missing_customer_name(client: TestClient) -> None:
    app.dependency_overrides[get_extraction_service] = lambda: VoiceExtractionService(
        api_key="test-key",
        client=FakeGroqClient(completion_content='{"amount": 500, "transaction_type": "credit"}'),
        model="llama-3.3-70b-versatile",
    )
    response = client.post("/voice/extract", json={"text": "Ravi owes me 500 rupees"})
    assert response.status_code == 422
    app.dependency_overrides[get_extraction_service] = lambda: VoiceExtractionService(
        api_key="test-key",
        client=FakeGroqClient(completion_content=DEFAULT_EXTRACTION_CONTENT),
        model="llama-3.3-70b-versatile",
    )


def test_extract_missing_amount(client: TestClient) -> None:
    app.dependency_overrides[get_extraction_service] = lambda: VoiceExtractionService(
        api_key="test-key",
        client=FakeGroqClient(completion_content='{"customer_name": "Ravi", "transaction_type": "credit"}'),
        model="llama-3.3-70b-versatile",
    )
    response = client.post("/voice/extract", json={"text": "Ravi owes me some money"})
    assert response.status_code == 422
    app.dependency_overrides[get_extraction_service] = lambda: VoiceExtractionService(
        api_key="test-key",
        client=FakeGroqClient(completion_content=DEFAULT_EXTRACTION_CONTENT),
        model="llama-3.3-70b-versatile",
    )


def test_extract_invalid_transaction_type(client: TestClient) -> None:
    app.dependency_overrides[get_extraction_service] = lambda: VoiceExtractionService(
        api_key="test-key",
        client=FakeGroqClient(completion_content='{"customer_name": "Ravi", "amount": 500, "transaction_type": "refund"}'),
        model="llama-3.3-70b-versatile",
    )
    response = client.post("/voice/extract", json={"text": "Ravi refunded 500 rupees"})
    assert response.status_code == 422
    app.dependency_overrides[get_extraction_service] = lambda: VoiceExtractionService(
        api_key="test-key",
        client=FakeGroqClient(completion_content=DEFAULT_EXTRACTION_CONTENT),
        model="llama-3.3-70b-versatile",
    )


def test_extract_empty_input(client: TestClient) -> None:
    response = client.post("/voice/extract", json={"text": ""})
    assert response.status_code == 422


def test_extract_malformed_provider_response(client: TestClient) -> None:
    app.dependency_overrides[get_extraction_service] = lambda: VoiceExtractionService(
        api_key="test-key",
        client=FakeGroqClient(completion_content="not-json"),
        model="llama-3.3-70b-versatile",
    )
    response = client.post("/voice/extract", json={"text": "Ravi owes me 500 rupees"})
    assert response.status_code == 502


def test_extract_provider_failure(client: TestClient) -> None:
    app.dependency_overrides[get_extraction_service] = lambda: VoiceExtractionService(
        api_key="test-key",
        client=FakeGroqClient(extract_fail=True),
        model="llama-3.3-70b-versatile",
    )
    response = client.post("/voice/extract", json={"text": "Ravi owes me 500 rupees"})
    assert response.status_code == 502


def test_extract_ambiguous_transaction(client: TestClient) -> None:
    app.dependency_overrides[get_extraction_service] = lambda: VoiceExtractionService(
        api_key="test-key",
        client=FakeGroqClient(completion_content='{"customer_name": "Ravi", "amount": 100}'),
        model="llama-3.3-70b-versatile",
    )
    response = client.post("/voice/extract", json={"text": "Ravi owes me something unclear"})
    assert response.status_code == 422
