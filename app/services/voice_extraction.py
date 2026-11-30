"""Groq-powered transaction extraction service."""

import json

from groq import Groq

from app.core.config import settings
from app.schemas.voice import VoiceTransactionExtractResponse

EXTRACTION_SYSTEM_PROMPT = """You are a financial assistant for an offline-first voice ledger.
Extract transaction details from the shopkeeper's spoken text.

Respond only with JSON in this exact shape:
{
  "customer_name": "string - the name of the customer (required, never invent one)",
  "amount": number - the transaction amount in rupees (required, never invent one, must be positive),
  "transaction_type": "credit" | "payment" (required, credit means the customer owes money, payment means money received),
  "description": "string - optional short note about the transaction"
}

Rules:
- Convert the spoken amount to a positive number of rupees; the backend converts rupees to paise.
- If the transaction type cannot be determined confidently, return null for transaction_type and set an error field instead of guessing.
"""


class VoiceExtractionError(Exception):
    """Base error for voice extraction failures."""

    status_code: int = 502


class ExtractionNotConfiguredError(VoiceExtractionError):
    """Raised when no Groq API key is configured."""

    status_code = 503


class EmptyTextError(VoiceExtractionError):
    """Raised when the transcription text is empty."""

    status_code = 422


class MissingCustomerNameError(VoiceExtractionError):
    """Raised when no customer name could be extracted."""

    status_code = 422


class MissingAmountError(VoiceExtractionError):
    """Raised when no transaction amount could be extracted."""

    status_code = 422


class InvalidAmountError(VoiceExtractionError):
    """Raised when the extracted amount is not a positive number."""

    status_code = 422


class InvalidTransactionTypeError(VoiceExtractionError):
    """Raised when the extracted transaction type is not credit or payment."""

    status_code = 422


class AmbiguousExtractionError(VoiceExtractionError):
    """Raised when the extracted transaction details are ambiguous."""

    status_code = 422


class ExtractionProviderError(VoiceExtractionError):
    """Raised when the extraction provider fails or returns unusable output."""

    status_code = 502


class VoiceExtractionService:
    """Service that extracts structured transaction details from text."""

    def __init__(
        self,
        api_key: str = "",
        model: str = "llama-3.3-70b-versatile",
        client: Groq | None = None,
    ) -> None:
        self.api_key = api_key
        self.model = model
        self.client = client if client is not None else Groq(api_key=api_key) if api_key else None

    def extract(self, text: str) -> VoiceTransactionExtractResponse:
        """Extract structured transaction details from the given text."""
        if not text or not text.strip():
            raise EmptyTextError("Transcription text is empty")

        if self.client is None:
            raise ExtractionNotConfiguredError("Transaction extraction is not configured")

        try:
            completion = self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": EXTRACTION_SYSTEM_PROMPT},
                    {"role": "user", "content": text},
                ],
                response_format={"type": "json_object"},
            )
            content = completion.choices[0].message.content
            data = json.loads(content) if content else {}
        except Exception as exc:
            raise ExtractionProviderError("Transaction extraction provider request failed") from exc

        if not isinstance(data, dict):
            raise AmbiguousExtractionError("Transaction extraction returned an unexpected structure")

        customer_name = str(data.get("customer_name") or "").strip()
        if not customer_name:
            raise MissingCustomerNameError("Transaction extraction did not include a customer name")

        raw_amount = data.get("amount")
        if raw_amount is None:
            raise MissingAmountError("Transaction extraction did not include an amount")
        if isinstance(raw_amount, bool) or not isinstance(raw_amount, (int, float)):
            raise InvalidAmountError("Transaction extraction amount must be a positive number")
        amount_rupees = float(raw_amount)
        if amount_rupees <= 0:
            raise InvalidAmountError("Transaction extraction amount must be positive")
        amount_paise = int(round(amount_rupees * 100))
        if amount_paise <= 0:
            raise InvalidAmountError("Transaction extraction amount must be positive")

        transaction_type = str(data.get("transaction_type") or "").strip().lower()
        if not transaction_type:
            raise AmbiguousExtractionError("Transaction type could not be determined confidently")
        if transaction_type not in ("credit", "payment"):
            raise InvalidTransactionTypeError(f"Invalid transaction type: {transaction_type}")

        description = data.get("description")
        description_value = str(description).strip() if description else None
        if description_value == "":
            description_value = None

        return VoiceTransactionExtractResponse(
            customer_name=customer_name,
            amount=amount_paise,
            transaction_type=transaction_type,  # type: ignore[arg-type]
            description=description_value,
        )
