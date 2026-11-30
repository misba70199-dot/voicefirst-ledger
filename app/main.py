"""FastAPI application entrypoint."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.database import create_db
from app.routers.customers import router as customers_router
from app.routers.dashboard import router as dashboard_router
from app.routers.health import router as health_router
from app.routers.ledger import router as ledger_router
from app.routers.sync import router as sync_router
from app.routers.transactions import router as transactions_router
from app.routers.voice import router as voice_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure database schema exists on startup
    create_db()
    yield
    # Dispose engine connections on shutdown
    from app.database import engine

    engine.dispose()


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(customers_router)
app.include_router(transactions_router)
app.include_router(ledger_router)
app.include_router(dashboard_router)
app.include_router(voice_router)
app.include_router(sync_router)
app.include_router(health_router)
