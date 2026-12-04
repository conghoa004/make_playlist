"""Dashboard Controller: renders MVC HTML Views via Jinja2Templates."""

from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse
from fastapi.templating import Jinja2Templates

from app.config import (
    AUDIO_EXTS,
    IMAGE_DIR,
    IMAGE_EXTS,
    MUSIC_DIR,
    OUTPUT_DIR,
    VIDEO_DIR,
    VIDEO_EXTS,
    VIEWS_DIR,
)
from app.services.media_service import media_service
from app.services.render_service import render_service

router = APIRouter(tags=["Views"])
templates = Jinja2Templates(directory=str(VIEWS_DIR))


@router.get("/", response_class=HTMLResponse)
async def dashboard_page(request: Request) -> HTMLResponse:
    """Render the main Make Playlist dashboard view."""
    library = media_service.get_library_state()
    job = render_service.get_current_job()
    outputs = render_service.list_outputs()
    return templates.TemplateResponse(
        request=request,
        name="dashboard.html",
        context={
            "active_page": "dashboard",
            "page_title": "Studio Dashboard",
            "library": library,
            "job": job,
            "outputs_count": len(outputs),
            "music_dir": str(MUSIC_DIR),
            "video_dir": str(VIDEO_DIR),
            "image_dir": str(IMAGE_DIR),
            "output_dir": str(OUTPUT_DIR),
        },
    )


@router.get("/media", response_class=HTMLResponse)
async def media_page(request: Request) -> HTMLResponse:
    """Render the Media Library manager view (audio tracks & video loops)."""
    library = media_service.get_library_state()
    return templates.TemplateResponse(
        request=request,
        name="media.html",
        context={
            "active_page": "media",
            "page_title": "Thư viện Media",
            "library": library,
            "audio_exts": ", ".join(sorted(AUDIO_EXTS)),
            "video_exts": ", ".join(sorted(VIDEO_EXTS)),
            "image_exts": ", ".join(sorted(IMAGE_EXTS)),
            "music_dir": str(MUSIC_DIR),
            "video_dir": str(VIDEO_DIR),
            "image_dir": str(IMAGE_DIR),
        },
    )


@router.get("/outputs", response_class=HTMLResponse)
async def outputs_page(request: Request) -> HTMLResponse:
    """Render the Exports & YouTube Chapters output view."""
    library = media_service.get_library_state()
    job = render_service.get_current_job()
    outputs = render_service.list_outputs()
    return templates.TemplateResponse(
        request=request,
        name="outputs.html",
        context={
            "active_page": "outputs",
            "page_title": "Video & Chapters đã xuất",
            "library": library,
            "job": job,
            "outputs": outputs,
            "output_dir": str(OUTPUT_DIR),
        },
    )
