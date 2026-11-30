"""Groq-powered speech-to-text service."""

import os
import tempfile
from pathlib import Path

from fastapi import UploadFile
from groq import Groq

from app.core.config import settings
from app.schemas.voice import TranscriptionResponse

SUPPORTED_EXTENSIONS = {".webm", ".wav", ".mp3", ".m4a", ".mp4"}


class VoiceTranscriptionError(Exception):
    """Base error for voice transcription failures."""

    status_code: int = 502


class TranscriptionNotConfiguredError(VoiceTranscriptionError):
    """Raised when no Groq API key is configured."""

    status_code = 503


class InvalidAudioFileError(VoiceTranscriptionError):
    """Raised when the uploaded audio file is empty or has an unsupported format."""

    status_code = 400


class AudioFileTooLargeError(InvalidAudioFileError):
    """Raised when the uploaded audio file exceeds the allowed size."""

    status_code = 413


class TranscriptionProviderError(VoiceTranscriptionError):
    """Raised when the speech-to-text provider fails."""

    status_code = 502


class VoiceTranscriptionService:
    """Service that converts an uploaded audio file into transcription text."""

    def __init__(
        self,
        api_key: str = "",
        model: str = "whisper-large-v3",
        client: Groq | None = None,
    ) -> None:
        self.api_key = api_key
        self.model = model
        self.client = client if client is not None else Groq(api_key=api_key) if api_key else None

    def transcribe(self, file: UploadFile) -> TranscriptionResponse:
        """Transcribe an uploaded audio file to text."""
        if self.client is None:
            raise TranscriptionNotConfiguredError("Speech transcription is not configured")

        if file is None or not file.filename:
            raise InvalidAudioFileError("Audio file is required")

        extension = os.path.splitext(file.filename)[1].lower()
        if extension not in SUPPORTED_EXTENSIONS:
            raise InvalidAudioFileError(f"Unsupported audio format: {extension or 'unknown'}")

        max_upload_size_bytes = settings.max_upload_size_mb * 1024 * 1024
        if file.size is None or file.size > max_upload_size_bytes:
            raise AudioFileTooLargeError("Audio file exceeds the maximum allowed size")

        audio_bytes = file.file.read()
        if not audio_bytes:
            raise InvalidAudioFileError("Audio file is empty")

        temp_path: str | None = None
        try:
            with tempfile.NamedTemporaryFile(suffix=extension, delete=False) as temp_file:
                temp_file.write(audio_bytes)
                temp_path = temp_file.name
            result = self.client.audio.transcriptions.create(
                model=self.model,
                file=Path(temp_path),
                response_format="text",
            )
            transcription = result.text if hasattr(result, "text") else str(result)
        except Exception as exc:
            raise TranscriptionProviderError("Speech transcription provider request failed") from exc
        finally:
            if temp_path is not None and Path(temp_path).exists():
                os.unlink(temp_path)

        return TranscriptionResponse(transcription=transcription, model=self.model)
