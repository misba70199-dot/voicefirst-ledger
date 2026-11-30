"""Database engine, session management and base metadata setup."""

from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.models.base import Base


engine = create_engine(
    settings.database_url,
    connect_args={"check_same_thread": False},  # SQLite requires this for FastAPI/threads
    echo=False,
)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency that yields a database session per request."""
    db: Session = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def create_db() -> None:
    """Create all tables defined on the SQLAlchemy Base metadata."""
    Base.metadata.create_all(bind=engine)
