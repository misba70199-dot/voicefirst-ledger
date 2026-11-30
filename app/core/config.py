"""Application configuration.

All settings are loaded from environment variables (or a .env file), following
the standard FastAPI/Spring-style pattern so the same code can be used across
environments without code changes.
"""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "VoiceFirst Ledger"
    app_version: str = "0.1.0"

    # SQLite database URL, e.g. sqlite:///./voice_ledger.db
    database_url: str = "sqlite:///./voice_ledger.db"

    # Comma-separated list of allowed CORS origins, e.g.
    # http://localhost:5173,http://localhost:3000
    cors_origins: str = "http://localhost:5173"

    # Whisper speech-to-text model used by Groq (currently supported: whisper-large-v3, whisper-large-v3-turbo)
    whisper_model: str = "whisper-large-v3"

    # Groq chat model used for transaction detail extraction
    extraction_model: str = "llama-3.3-70b-versatile"

    # Maximum accepted audio upload size in MB
    max_upload_size_mb: int = 15

    # Groq API key used for transaction detail extraction and speech transcription
    groq_api_key: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
