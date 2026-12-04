"""FastAPI MVC Application Entrypoint for TUNE_LOOP Studio."""

from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from app.config import STATIC_DIR, ensure_directories
from app.controllers import dashboard_router, media_router, render_router


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Ensure required directories exist when the application starts."""
    ensure_directories()
    yield


def create_app() -> FastAPI:
    """Construct and configure the FastAPI MVC application."""
    ensure_directories()
    application = FastAPI(
        title="TUNE_LOOP Studio",
        description="Giao diện web MVC (FastAPI + TailwindCSS) tạo Video Playlist Loop chuẩn YouTube.",
        version="1.0.0",
        lifespan=lifespan,
    )

    STATIC_DIR.mkdir(parents=True, exist_ok=True)
    application.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

    application.include_router(dashboard_router)
    application.include_router(media_router)
    application.include_router(render_router)

    return application


app = create_app()
