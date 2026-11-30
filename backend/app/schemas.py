from datetime import datetime
from pydantic import BaseModel, Field


class KnowledgeSourceOut(BaseModel):
    id: int
    name: str
    short_name: str
    url: str | None = None
    license_name: str
    license_url: str | None = None
    commercial_use_allowed: bool
    attribution_text: str
    version_or_date: str | None = None

    model_config = {"from_attributes": True}


class MuscleDetailOut(BaseModel):
    structure_id: str
    muscle_name: str
    common_names: list[str] | None = None
    anatomical_location: str | None = None
    origin: str | None = None
    insertion: str | None = None
    primary_actions: str | None = None
    secondary_actions: str | None = None
    innervation: str | None = None
    blood_supply: str | None = None
    synergistic_muscles: list[str] | None = None
    antagonistic_muscles: list[str] | None = None
    related_structures: list[str] | None = None
    source_references: list[str] | None = None

    model_config = {"from_attributes": True}


class AnatomicalStructureOut(BaseModel):
    id: str
    name: str
    concept_id: str
    system_id: str
    body_region: str
    structure_type: str
    mesh_id: str
    parent_structure: str | None = None
    related_structures: list[str] | None = None
    selection_available: bool
    model_sex: str
    description: str | None = None
    source_id: int | None = None
    source: KnowledgeSourceOut | None = None
    muscle_detail: MuscleDetailOut | None = None

    model_config = {"from_attributes": True}


class SafetyAlertOut(BaseModel):
    triggered: bool = False
    severity: str = "none"  # emergency | urgent_evaluation | none
    matched_flags: list[str] = Field(default_factory=list)
    title: str = ""
    message: str = ""
    emergency_number_india: str = "112"
    stop_workflow: bool = False


class PainSessionCreate(BaseModel):
    consent_given: bool
    model_sex: str = Field(default="male", pattern="^(male|female)$")
    discomfort_pattern: str | None = Field(default=None, max_length=32)
    affected_side: str | None = Field(default=None, max_length=32)
    location_uncertain: bool = False
    discomfort_notes: str | None = Field(default=None, max_length=2000)
    suspected_activity: str | None = Field(default=None, max_length=1000)
    selected_structure_ids: list[str] = Field(default_factory=list, max_length=50)


class PainSessionStructuresUpdate(BaseModel):
    structure_ids: list[str] = Field(default_factory=list, max_length=50)


class PainSessionActivityUpdate(BaseModel):
    suspected_activity: str | None = Field(default=None, max_length=1000)
    discomfort_pattern: str | None = Field(default=None, max_length=32)
    affected_side: str | None = Field(default=None, max_length=32)
    location_uncertain: bool | None = None
    discomfort_notes: str | None = Field(default=None, max_length=2000)


class PainSessionOut(BaseModel):
    id: str
    consent_given: bool
    model_sex: str
    discomfort_pattern: str | None = None
    affected_side: str | None = None
    location_uncertain: bool = False
    discomfort_notes: str | None = None
    suspected_activity: str | None = None
    selected_structure_ids: list[str] = Field(default_factory=list)
    created_at: datetime


class ChatMessageOut(BaseModel):
    id: str
    role: str
    content: str
    safety_alert: SafetyAlertOut | None = None
    citations: list[KnowledgeSourceOut] = Field(default_factory=list)
    follow_up_suggestions: list[str] = Field(default_factory=list)
    created_at: datetime


class AIChatRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=64)
    conversation_id: str | None = Field(default=None, max_length=64)
    message: str = Field(..., min_length=1, max_length=4000)
    selected_structure_ids: list[str] = Field(default_factory=list, max_length=50)
    female_context_requested: bool = False


class AIFollowUpRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=64)
    conversation_id: str = Field(..., min_length=1, max_length=64)
    message: str = Field(..., min_length=1, max_length=4000)
    selected_structure_ids: list[str] = Field(default_factory=list, max_length=50)
    female_context_requested: bool = False


class AIChatResponse(BaseModel):
    conversation_id: str
    session_id: str
    message: ChatMessageOut
    safety_alert: SafetyAlertOut
    model_used: str
