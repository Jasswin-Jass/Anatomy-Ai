from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.db.models import AnatomicalStructure, PainReport, SelectedStructure, UserSession
from app.db.session import get_db
from app.schemas import (
    PainSessionActivityUpdate,
    PainSessionCreate,
    PainSessionOut,
    PainSessionStructuresUpdate,
)

router = APIRouter(prefix="/api/pain", tags=["pain"])


def _to_session_out(session: UserSession, report: PainReport | None) -> PainSessionOut:
    return PainSessionOut(
        id=session.id,
        consent_given=session.consent_given,
        model_sex=session.model_sex,
        discomfort_pattern=report.discomfort_pattern if report else None,
        affected_side=report.affected_side if report else None,
        location_uncertain=report.location_uncertain if report else False,
        discomfort_notes=report.discomfort_notes if report else None,
        suspected_activity=report.suspected_activity if report else None,
        selected_structure_ids=[s.structure_id for s in report.selected_structures] if report else [],
        created_at=session.created_at,
    )


@router.post("/sessions", response_model=PainSessionOut)
def create_pain_session(payload: PainSessionCreate, db: Session = Depends(get_db)):
    if not payload.consent_given:
        raise HTTPException(
            status_code=400,
            detail="Explicit user consent is required before creating a pain-education session.",
        )

    session = UserSession(
        consent_given=True,
        consent_timestamp=datetime.now(timezone.utc),
        model_sex="male",  # Male reference model is primary in this phase
    )
    db.add(session)
    db.flush()

    report = PainReport(
        session_id=session.id,
        discomfort_pattern=payload.discomfort_pattern,
        affected_side=payload.affected_side,
        location_uncertain=payload.location_uncertain,
        discomfort_notes=payload.discomfort_notes,
        suspected_activity=payload.suspected_activity,
    )
    db.add(report)
    db.flush()

    if payload.selected_structure_ids:
        valid_ids = {
            r[0]
            for r in db.query(AnatomicalStructure.id)
            .filter(AnatomicalStructure.id.in_(payload.selected_structure_ids))
            .all()
        }
        for sid in payload.selected_structure_ids:
            if sid in valid_ids:
                db.add(SelectedStructure(pain_report_id=report.id, structure_id=sid))

    db.commit()
    db.refresh(session)
    db.refresh(report)
    return _to_session_out(session, report)


@router.post("/sessions/{session_id}/structures", response_model=PainSessionOut)
def update_session_structures(
    session_id: str, payload: PainSessionStructuresUpdate, db: Session = Depends(get_db)
):
    session = db.query(UserSession).filter(UserSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found.")

    report = db.query(PainReport).filter(PainReport.session_id == session_id).first()
    if not report:
        report = PainReport(session_id=session_id)
        db.add(report)
        db.flush()

    db.query(SelectedStructure).filter(SelectedStructure.pain_report_id == report.id).delete()
    if payload.structure_ids:
        valid_ids = {
            r[0]
            for r in db.query(AnatomicalStructure.id)
            .filter(AnatomicalStructure.id.in_(payload.structure_ids))
            .all()
        }
        for sid in payload.structure_ids:
            if sid in valid_ids:
                db.add(SelectedStructure(pain_report_id=report.id, structure_id=sid))

    db.commit()
    db.refresh(session)
    db.refresh(report)
    return _to_session_out(session, report)


@router.post("/sessions/{session_id}/activity", response_model=PainSessionOut)
def update_session_activity(
    session_id: str, payload: PainSessionActivityUpdate, db: Session = Depends(get_db)
):
    session = db.query(UserSession).filter(UserSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found.")

    report = db.query(PainReport).filter(PainReport.session_id == session_id).first()
    if not report:
        report = PainReport(session_id=session_id)
        db.add(report)
        db.flush()

    if payload.suspected_activity is not None:
        report.suspected_activity = payload.suspected_activity
    if payload.discomfort_pattern is not None:
        report.discomfort_pattern = payload.discomfort_pattern
    if payload.affected_side is not None:
        report.affected_side = payload.affected_side
    if payload.location_uncertain is not None:
        report.location_uncertain = payload.location_uncertain
    if payload.discomfort_notes is not None:
        report.discomfort_notes = payload.discomfort_notes

    db.commit()
    db.refresh(session)
    db.refresh(report)
    return _to_session_out(session, report)


@router.delete("/sessions/{session_id}")
def delete_pain_session(session_id: str, db: Session = Depends(get_db)):
    session = db.query(UserSession).filter(UserSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found.")
    db.delete(session)
    db.commit()
    return {"deleted": True, "session_id": session_id}
