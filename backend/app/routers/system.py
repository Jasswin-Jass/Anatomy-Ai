from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.config import get_settings
from app.db.models import KnowledgeSource
from app.db.session import get_db
from app.schemas import KnowledgeSourceOut
from app.services.ollama_client import OllamaAIService

router = APIRouter(prefix="/api", tags=["system"])


@router.get("/sources", response_model=list[KnowledgeSourceOut])
def list_sources(db: Session = Depends(get_db)):
    return db.query(KnowledgeSource).order_by(KnowledgeSource.id).all()


@router.get("/health")
async def health_check(db: Session = Depends(get_db)):
    settings = get_settings()
    db_status = "ok"
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_status = "unavailable"

    ollama_ok, ollama_detail = await OllamaAIService().check_health()
    return {
        "status": "ok" if db_status == "ok" and ollama_ok else "degraded",
        "database": db_status,
        "ollama": ollama_detail,
        "model": settings.ollama_model,
    }
