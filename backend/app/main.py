import logging
import time
from collections import defaultdict
from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.config import get_settings
from app.routers import ai, anatomy, pain, system

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)

settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    description=(
        "Anatomy AI Educational Backend API — PostgreSQL anatomical knowledge base, "
        "deterministic medical safety layer, and local Ollama MedGemma integration."
    ),
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

# Simple in-memory per-IP rate limiter for API protection
_rate_buckets: dict[str, list[float]] = defaultdict(list)


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next) -> Response:
    client_ip = request.client.host if request.client else "unknown"
    now = time.time()
    window_start = now - 60.0
    bucket = [ts for ts in _rate_buckets[client_ip] if ts > window_start]
    if len(bucket) >= settings.rate_limit_per_minute:
        return JSONResponse(
            status_code=429,
            content={"detail": "Rate limit exceeded. Please wait a moment and try again."},
        )
    bucket.append(now)
    _rate_buckets[client_ip] = bucket
    return await call_next(request)


app.include_router(anatomy.router)
app.include_router(pain.router)
app.include_router(ai.router)
app.include_router(system.router)
