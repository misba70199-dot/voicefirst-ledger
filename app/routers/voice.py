"""Voice API routes."""

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from app.core.config import settings
from app.schemas.voice import TranscriptionResponse, VoiceTransactionExtractRequest, VoiceTransactionExtractResponse
from app.services.voice_extraction import VoiceExtractionError, VoiceExtractionService
from app.services.voice_transcription import VoiceTranscriptionError, VoiceTranscriptionService

router = APIRouter(prefix="/voice", tags=["Voice"])


def get_transcription_service():
    return VoiceTranscriptionService(api_key=settings.groq_api_key, model=settings.whisper_model)


def get_extraction_service():
    return VoiceExtractionService(api_key=settings.groq_api_key, model=settings.extraction_model)


@router.post("/transcribe", response_model=TranscriptionResponse)
def transcribe_audio(
    file: UploadFile = File(...),
    service: VoiceTranscriptionService = Depends(get_transcription_service),
) -> TranscriptionResponse:
    """Transcribe an uploaded audio recording into text."""
    try:
        return service.transcribe(file)
    except VoiceTranscriptionError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.post("/extract", response_model=VoiceTransactionExtractResponse)
def extract_transaction(
    payload: VoiceTransactionExtractRequest,
    service: VoiceExtractionService = Depends(get_extraction_service),
) -> VoiceTransactionExtractResponse:
    """Extract structured transaction details from transcribed text.

    This endpoint never creates financial transactions; the frontend must
    confirm the extracted details before they are submitted to POST /transactions.
    """
    try:
        return service.extract(payload.text)
    except VoiceExtractionError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
