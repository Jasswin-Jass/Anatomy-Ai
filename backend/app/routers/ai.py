from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.db.models import Conversation, Message, PainReport, UserSession
from app.db.session import get_db
from app.schemas import (
    AIChatRequest,
    AIChatResponse,
    AIFollowUpRequest,
    ChatMessageOut,
    KnowledgeSourceOut,
)
from app.services.ollama_client import AIServiceError, OllamaAIService
from app.services.rag import build_system_prompt, retrieve_anatomical_context
from app.services.safety import (
    evaluate_safety_post,
    evaluate_safety_pre,
    sanitize_user_input,
)

router = APIRouter(prefix="/api/ai", tags=["ai"])


async def _handle_turn(
    session_id: str,
    conversation_id: str | None,
    raw_message: str,
    selected_structure_ids: list[str],
    female_context_requested: bool,
    db: Session,
) -> AIChatResponse:
    session = db.query(UserSession).filter(UserSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found.")
    if not session.consent_given:
        raise HTTPException(status_code=403, detail="User consent is required.")

    clean_message = sanitize_user_input(raw_message)

    if conversation_id:
        conversation = (
            db.query(Conversation)
            .filter(Conversation.id == conversation_id, Conversation.session_id == session_id)
            .first()
        )
        if not conversation:
            raise HTTPException(status_code=404, detail="Conversation not found.")
    else:
        conversation = Conversation(session_id=session_id, title="Anatomy AI Session")
        db.add(conversation)
        db.flush()

    if conversation.safety_stopped:
        raise HTTPException(
            status_code=409,
            detail="This conversation was stopped due to urgent symptom warning signs. Please seek medical care or start a new session.",
        )

    user_msg = Message(
        conversation_id=conversation.id,
        role="user",
        content=clean_message,
    )
    db.add(user_msg)
    db.flush()

    # 1. Deterministic pre-AI safety check
    safety_pre = evaluate_safety_pre(clean_message, db=db)
    if safety_pre.triggered and safety_pre.stop_workflow:
        conversation.safety_stopped = True
        safety_msg = Message(
            conversation_id=conversation.id,
            role="system_safety",
            content=safety_pre.message,
            safety_triggered=True,
            model_used="deterministic-safety-layer",
        )
        db.add(safety_msg)
        db.commit()
        db.refresh(safety_msg)
        return AIChatResponse(
            conversation_id=conversation.id,
            session_id=session_id,
            message=ChatMessageOut(
                id=safety_msg.id,
                role=safety_msg.role,
                content=safety_msg.content,
                safety_alert=safety_pre,
                citations=[],
                created_at=safety_msg.created_at,
            ),
            safety_alert=safety_pre,
            model_used="deterministic-safety-layer",
        )

    # 2. Retrieve RAG context from PostgreSQL anatomical knowledge base
    report = db.query(PainReport).filter(PainReport.session_id == session_id).first()
    rag_text, sources = retrieve_anatomical_context(
        db=db,
        structure_ids=selected_structure_ids,
        activity_text=report.suspected_activity if report else None,
    )

    history = (
        db.query(Message)
        .filter(Message.conversation_id == conversation.id)
        .order_by(Message.created_at.asc())
        .all()
    )
    turn_count = sum(1 for m in history if m.role == "user")

    system_prompt = build_system_prompt(
        rag_context=rag_text,
        pain_report=report,
        female_context_requested=female_context_requested,
        turn_count=turn_count,
    )

    ollama_messages = [{"role": "system", "content": system_prompt}]
    for m in history[-10:]:
        role = "user" if m.role == "user" else "assistant"
        ollama_messages.append({"role": role, "content": m.content})

    # 3. Call local MedGemma via Ollama
    ai_service = OllamaAIService()
    try:
        reply = await ai_service.chat(ollama_messages)
    except AIServiceError as exc:
        db.rollback()
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    # 4. Post-AI safety filter
    filtered_text, _ = evaluate_safety_post(reply.content)
    if safety_pre.triggered and safety_pre.severity == "urgent_evaluation":
        filtered_text = f"[{safety_pre.title}]\n{safety_pre.message}\n\n{filtered_text}"

    citations_out = [KnowledgeSourceOut.model_validate(s) for s in sources]
    assistant_msg = Message(
        conversation_id=conversation.id,
        role="assistant",
        content=filtered_text,
        safety_triggered=safety_pre.triggered,
        citations_json=[c.model_dump() for c in citations_out],
        model_used=reply.model,
    )
    db.add(assistant_msg)
    db.commit()
    db.refresh(assistant_msg)

    return AIChatResponse(
        conversation_id=conversation.id,
        session_id=session_id,
        message=ChatMessageOut(
            id=assistant_msg.id,
            role=assistant_msg.role,
            content=assistant_msg.content,
            safety_alert=safety_pre if safety_pre.triggered else None,
            citations=citations_out,
            created_at=assistant_msg.created_at,
        ),
        safety_alert=safety_pre,
        model_used=reply.model,
    )


@router.post("/chat", response_model=AIChatResponse)
async def ai_chat(payload: AIChatRequest, db: Session = Depends(get_db)):
    return await _handle_turn(
        session_id=payload.session_id,
        conversation_id=payload.conversation_id,
        raw_message=payload.message,
        selected_structure_ids=payload.selected_structure_ids,
        female_context_requested=payload.female_context_requested,
        db=db,
    )


@router.post("/follow-up", response_model=AIChatResponse)
async def ai_follow_up(payload: AIFollowUpRequest, db: Session = Depends(get_db)):
    return await _handle_turn(
        session_id=payload.session_id,
        conversation_id=payload.conversation_id,
        raw_message=payload.message,
        selected_structure_ids=payload.selected_structure_ids,
        female_context_requested=payload.female_context_requested,
        db=db,
    )
