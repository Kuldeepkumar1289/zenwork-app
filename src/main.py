import os
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

import src.attendance.models
import src.calendar_events.models
import src.communications.models
import src.events.models
import src.queries.models
import src.tasks.models
import src.user.models

from src.admin.router import admin_router
from src.analytics.router import analytics_router
from src.attendance.router import attendance_router
from src.calendar_events.router import calendar_router
from src.communications.router import comm_router
from src.communications.voice_router import upload_router
from src.events.router import router as events_router
from src.queries.router import query_router
from src.tasks.router import task_router
from src.user.router import user_router
from src.utils.db import Base, engine
from src.worker.scheduler import start_scheduler, stop_scheduler

import src.zen_features.models
from src.zen_features.router import zen_router

# Ensure all database tables exist
Base.metadata.create_all(bind=engine)

from sqlalchemy import text

_task_schema_updates = [
    "ALTER TABLE tasks MODIFY COLUMN status VARCHAR(32) NOT NULL DEFAULT 'TODO'",
    "ALTER TABLE tasks ADD COLUMN completion_report TEXT NULL",
    "ALTER TABLE tasks ADD COLUMN review_notes TEXT NULL",
    "ALTER TABLE tasks ADD COLUMN reviewed_by_id INT NULL",
]
for stmt in _task_schema_updates:
    try:
        with engine.begin() as conn:
            conn.execute(text(stmt))
    except Exception:
        pass


@asynccontextmanager
async def lifespan(app: FastAPI):
    start_scheduler()
    yield
    stop_scheduler()


app = FastAPI(
    title="Zenwork Workspace",
    version="1.0.0",
    description="Unified Enterprise Task Delegation, Attendance, and Operations Platform",
    lifespan=lifespan
)

# Mount uploads directory for serving voice notes & task files
os.makedirs("uploads", exist_ok=True)
app.mount("/static/uploads", StaticFiles(directory="uploads"), name="static_uploads")
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

# Routers
app.include_router(task_router, prefix="/api/v1")
app.include_router(user_router, prefix="/api/v1")
app.include_router(query_router, prefix="/api/v1")
app.include_router(attendance_router, prefix="/api/v1")
app.include_router(comm_router, prefix="/api/v1")
app.include_router(calendar_router, prefix="/api/v1")
app.include_router(analytics_router, prefix="/api/v1")
app.include_router(upload_router, prefix="/api/v1")
app.include_router(admin_router, prefix="/api/v1")
app.include_router(events_router, prefix="/api/v1")
app.include_router(zen_router, prefix="/api/v1")

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://zenwork-frontend-1qja.onrender.com",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5500",
        "http://127.0.0.1:5500",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"detail": f"Server Error: {str(exc)}"},
        headers={
            "Access-Control-Allow-Credentials": "true",
        },
    )


@app.get("/")
def health_check():
    return {"message": "Zenwork Workspace API is running!"}

# __zenRedisCacheMiddleware
import importlib.util as _zen_ilu
import pathlib as _zen_pl
from starlette.requests import Request as _ZenCacheRequest
from starlette.responses import Response as _ZenCacheResponse

_zen_spec = _zen_ilu.spec_from_file_location("_zen_cache_mod", str(_zen_pl.Path(__file__).with_name("zen_cache.py")))
_zen_cache = _zen_ilu.module_from_spec(_zen_spec)
_zen_spec.loader.exec_module(_zen_cache)


ALLOWED_CORS_ORIGINS = {
    "https://zenwork-frontend-1qja.onrender.com",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5500",
    "http://127.0.0.1:5500",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
}

def _zen_safe_origin(request: _ZenCacheRequest) -> str | None:
    origin = (request.headers.get("origin") or "").strip()
    if origin in ALLOWED_CORS_ORIGINS:
        return origin
    return None


def _zen_cors_headers(request: _ZenCacheRequest, extra: dict = None) -> dict:
    origin = _zen_safe_origin(request)
    hdrs = {
        "Access-Control-Allow-Credentials": "true",
        "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "*",
        "Access-Control-Expose-Headers": "X-Cache",
        "Vary": "Origin",
    }
    if extra:
        hdrs.update(extra)
    return hdrs


@app.middleware("http")
async def zen_redis_cache_middleware(request: _ZenCacheRequest, call_next):
    path = request.url.path
    method = request.method.upper()

    if (
        method == "OPTIONS"
        or not path.startswith("/api/")
        or "/login" in path
        or "/register" in path
        or "/forgot-password" in path
        or "/health" in path
    ):
        return await call_next(request)

    if method in ("POST", "PUT", "PATCH", "DELETE"):
        response = await call_next(request)
        if response.status_code < 400:
            _zen_cache.bump_cache_version()
        return response

    if method != "GET":
        return await call_next(request)

    cache_key = _zen_cache.build_cache_key(
        request.headers.get("authorization", ""),
        path,
        request.url.query,
    )
    cached = _zen_cache.get_cached_response(cache_key)
    if cached is not None:
        payload, hit_source = cached
        return _ZenCacheResponse(
            content=payload["body"],
            status_code=payload["status_code"],
            media_type=payload["media_type"],
            headers=_zen_cors_headers(request, {"X-Cache": hit_source}),
        )

    response = await call_next(request)
    if response.status_code == 200 and "application/json" in (response.headers.get("content-type") or ""):
        chunks = [chunk async for chunk in response.body_iterator]
        raw_bytes = b"".join(chunks)
        body_text = raw_bytes.decode("utf-8", errors="replace")
        ttl = _zen_cache.ttl_for_path(path)
        _zen_cache.set_cached_response(cache_key, 200, body_text, response.media_type, ttl)
        new_headers = _zen_cors_headers(request, dict(response.headers))
        new_headers.pop("content-length", None)
        new_headers["X-Cache"] = "MISS"
        return _ZenCacheResponse(
            content=raw_bytes,
            status_code=200,
            media_type=response.media_type,
            headers=new_headers,
        )

    return response
