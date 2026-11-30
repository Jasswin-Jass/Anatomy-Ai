from datetime import datetime, timezone
import uuid
from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_uuid() -> str:
    return str(uuid.uuid4())


class AnatomicalSystem(Base):
    __tablename__ = "anatomical_systems"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    color: Mapped[str] = mapped_column(String(32), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)

    structures: Mapped[list["AnatomicalStructure"]] = relationship(back_populates="system")


class KnowledgeSource(Base):
    __tablename__ = "knowledge_sources"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(256), nullable=False)
    short_name: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    license_name: Mapped[str] = mapped_column(String(128), nullable=False)
    license_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    commercial_use_allowed: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    attribution_text: Mapped[str] = mapped_column(Text, nullable=False)
    version_or_date: Mapped[str | None] = mapped_column(String(128), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    structures: Mapped[list["AnatomicalStructure"]] = relationship(back_populates="source")


class AnatomicalStructure(Base):
    __tablename__ = "anatomical_structures"
    __table_args__ = (
        Index("ix_structures_name", "name"),
        Index("ix_structures_system_region", "system_id", "body_region"),
        Index("ix_structures_concept", "concept_id"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)  # Stable structure ID (e.g. FJ1252)
    name: Mapped[str] = mapped_column(String(256), nullable=False)
    concept_id: Mapped[str] = mapped_column(String(64), nullable=False)  # FMA ID e.g. FMA49051
    system_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("anatomical_systems.id"), nullable=False
    )
    body_region: Mapped[str] = mapped_column(String(64), nullable=False)
    structure_type: Mapped[str] = mapped_column(String(64), nullable=False)
    mesh_id: Mapped[str] = mapped_column(String(64), nullable=False)
    parent_structure: Mapped[str | None] = mapped_column(String(128), nullable=True)
    related_structures: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    selection_available: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    model_sex: Mapped[str] = mapped_column(String(16), default="male", nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("knowledge_sources.id"), nullable=True
    )

    system: Mapped["AnatomicalSystem"] = relationship(back_populates="structures")
    source: Mapped["KnowledgeSource | None"] = relationship(back_populates="structures")
    muscle_detail: Mapped["MuscleDetail | None"] = relationship(
        back_populates="structure", uselist=False
    )


class MuscleDetail(Base):
    __tablename__ = "muscle_details"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    structure_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("anatomical_structures.id"), unique=True, nullable=False
    )
    muscle_name: Mapped[str] = mapped_column(String(256), nullable=False, index=True)
    common_names: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    anatomical_location: Mapped[str | None] = mapped_column(Text, nullable=True)
    origin: Mapped[str | None] = mapped_column(Text, nullable=True)
    insertion: Mapped[str | None] = mapped_column(Text, nullable=True)
    primary_actions: Mapped[str | None] = mapped_column(Text, nullable=True)
    secondary_actions: Mapped[str | None] = mapped_column(Text, nullable=True)
    innervation: Mapped[str | None] = mapped_column(Text, nullable=True)
    blood_supply: Mapped[str | None] = mapped_column(Text, nullable=True)
    synergistic_muscles: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    antagonistic_muscles: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    related_structures: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    source_references: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)

    structure: Mapped["AnatomicalStructure"] = relationship(back_populates="muscle_detail")


class AnatomicalRelationship(Base):
    __tablename__ = "anatomical_relationships"
    __table_args__ = (Index("ix_rel_source_target", "source_structure_id", "target_structure_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    source_structure_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("anatomical_structures.id"), nullable=False
    )
    target_structure_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("anatomical_structures.id"), nullable=False
    )
    relationship_type: Mapped[str] = mapped_column(String(64), nullable=False)  # is_a, part_of, synergist, antagonist
    source_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("knowledge_sources.id"), nullable=True
    )


class Exercise(Base):
    __tablename__ = "exercises"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(128), nullable=False, unique=True)
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    biomechanical_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("knowledge_sources.id"), nullable=True
    )


class ExerciseMuscleRelationship(Base):
    __tablename__ = "exercise_muscle_relationships"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    exercise_id: Mapped[int] = mapped_column(Integer, ForeignKey("exercises.id"), nullable=False)
    structure_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("anatomical_structures.id"), nullable=False
    )
    involvement_role: Mapped[str] = mapped_column(String(64), nullable=False)  # primary, secondary, stabilizer


class SafetyGuideline(Base):
    __tablename__ = "safety_guidelines"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    severity: Mapped[str] = mapped_column(String(32), nullable=False)  # emergency | urgent_evaluation
    title: Mapped[str] = mapped_column(String(256), nullable=False)
    keywords: Mapped[list[str]] = mapped_column(JSON, nullable=False)
    guidance_text: Mapped[str] = mapped_column(Text, nullable=False)
    emergency_number_india: Mapped[str] = mapped_column(String(16), default="112", nullable=False)
    stop_workflow: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    source_reference: Mapped[str | None] = mapped_column(String(256), nullable=True)


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    username: Mapped[str | None] = mapped_column(String(128), unique=True, nullable=True)
    password_hash: Mapped[str | None] = mapped_column(String(256), nullable=True)
    is_anonymous: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class UserSession(Base):
    __tablename__ = "user_sessions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    user_id: Mapped[str | None] = mapped_column(String(64), ForeignKey("users.id"), nullable=True)
    consent_given: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    consent_timestamp: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    model_sex: Mapped[str] = mapped_column(String(16), default="male", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    pain_reports: Mapped[list["PainReport"]] = relationship(
        back_populates="session", cascade="all, delete-orphan"
    )
    conversations: Mapped[list["Conversation"]] = relationship(
        back_populates="session", cascade="all, delete-orphan"
    )


class PainReport(Base):
    __tablename__ = "pain_reports"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    session_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("user_sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    discomfort_pattern: Mapped[str | None] = mapped_column(String(32), nullable=True)  # localized | spread
    affected_side: Mapped[str | None] = mapped_column(String(32), nullable=True)  # left | right | bilateral | uncertain
    location_uncertain: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    discomfort_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    suspected_activity: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    session: Mapped["UserSession"] = relationship(back_populates="pain_reports")
    selected_structures: Mapped[list["SelectedStructure"]] = relationship(
        back_populates="pain_report", cascade="all, delete-orphan"
    )


class SelectedStructure(Base):
    __tablename__ = "selected_structures"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    pain_report_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("pain_reports.id", ondelete="CASCADE"), nullable=False, index=True
    )
    structure_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("anatomical_structures.id"), nullable=False
    )
    selected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    pain_report: Mapped["PainReport"] = relationship(back_populates="selected_structures")


class Conversation(Base):
    __tablename__ = "conversations"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    session_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("user_sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str | None] = mapped_column(String(256), nullable=True)
    safety_stopped: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    session: Mapped["UserSession"] = relationship(back_populates="conversations")
    messages: Mapped[list["Message"]] = relationship(
        back_populates="conversation",
        cascade="all, delete-orphan",
        order_by="Message.created_at",
    )


class Message(Base):
    __tablename__ = "messages"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=new_uuid)
    conversation_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False, index=True
    )
    role: Mapped[str] = mapped_column(String(32), nullable=False)  # user | assistant | system_safety
    content: Mapped[str] = mapped_column(Text, nullable=False)
    safety_triggered: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    citations_json: Mapped[list[dict] | None] = mapped_column(JSON, nullable=True)
    model_used: Mapped[str | None] = mapped_column(String(128), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    conversation: Mapped["Conversation"] = relationship(back_populates="messages")
