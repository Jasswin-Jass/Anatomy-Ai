from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload
from app.db.models import AnatomicalStructure
from app.db.session import get_db
from app.schemas import AnatomicalStructureOut

router = APIRouter(prefix="/api/anatomy", tags=["anatomy"])


@router.get("/structures", response_model=list[AnatomicalStructureOut])
def list_structures(
    system: str | None = Query(default=None, max_length=64),
    region: str | None = Query(default=None, max_length=64),
    model_sex: str = Query(default="male", pattern="^(male|female)$"),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    query = (
        db.query(AnatomicalStructure)
        .options(joinedload(AnatomicalStructure.source), joinedload(AnatomicalStructure.muscle_detail))
        .filter(AnatomicalStructure.model_sex == model_sex)
    )
    if system:
        query = query.filter(AnatomicalStructure.system_id == system)
    if region and region != "all":
        query = query.filter(AnatomicalStructure.body_region == region)
    return query.order_by(AnatomicalStructure.name).offset(offset).limit(limit).all()


@router.get("/structures/{structure_id}", response_model=AnatomicalStructureOut)
def get_structure(structure_id: str, db: Session = Depends(get_db)):
    structure = (
        db.query(AnatomicalStructure)
        .options(joinedload(AnatomicalStructure.source), joinedload(AnatomicalStructure.muscle_detail))
        .filter(AnatomicalStructure.id == structure_id)
        .first()
    )
    if not structure:
        raise HTTPException(status_code=404, detail="Anatomical structure not found.")
    return structure


@router.get("/search", response_model=list[AnatomicalStructureOut])
def search_structures(
    q: str = Query(..., min_length=1, max_length=128),
    system: str | None = Query(default=None, max_length=64),
    region: str | None = Query(default=None, max_length=64),
    limit: int = Query(default=40, ge=1, le=100),
    db: Session = Depends(get_db),
):
    pattern = f"%{q.strip()}%"
    query = (
        db.query(AnatomicalStructure)
        .options(joinedload(AnatomicalStructure.source), joinedload(AnatomicalStructure.muscle_detail))
        .filter(
            AnatomicalStructure.model_sex == "male",
            or_(
                AnatomicalStructure.name.ilike(pattern),
                AnatomicalStructure.id.ilike(pattern),
                AnatomicalStructure.concept_id.ilike(pattern),
            ),
        )
    )
    if system:
        query = query.filter(AnatomicalStructure.system_id == system)
    if region and region != "all":
        query = query.filter(AnatomicalStructure.body_region == region)
    return query.order_by(AnatomicalStructure.name).limit(limit).all()
