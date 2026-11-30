"""Voice API schemas."""

from typing import Literal

from pydantic import BaseModel, Field


class TranscriptionResponse(BaseModel):
    """Response returned by the voice transcription endpoint."""

    transcription: str = Field(min_length=1)
    model: str


class VoiceTransactionExtractRequest(BaseModel):
    """Request containing transcribed text for transaction extraction."""

    text: str = Field(min_length=1)


class VoiceTransactionExtractResponse(BaseModel):
    """Structured transaction details extracted from transcribed text."""

    customer_name: str = Field(min_length=1, max_length=120)
    amount: int = Field(gt=0, description="Amount in paise")
    transaction_type: Literal["credit", "payment"]
    description: str | None = Field(default=None, max_length=500)
