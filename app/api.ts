const API_BASE = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL || '/api';

export interface KnowledgeSourceDTO {
  id: number;
  name: string;
  short_name: string;
  url: string | null;
  license_name: string;
  license_url: string | null;
  commercial_use_allowed: boolean;
  attribution_text: string;
  version_or_date: string | null;
}

export interface MuscleDetailDTO {
  structure_id: string;
  muscle_name: string;
  common_names: string[] | null;
  anatomical_location: string | null;
  origin: string | null;
  insertion: string | null;
  primary_actions: string | null;
  secondary_actions: string | null;
  innervation: string | null;
  blood_supply: string | null;
  synergistic_muscles: string[] | null;
  antagonistic_muscles: string[] | null;
  related_structures: string[] | null;
  source_references: string[] | null;
}

export interface AnatomicalStructureDTO {
  id: string;
  name: string;
  concept_id: string;
  system_id: string;
  body_region: string;
  structure_type: string;
  mesh_id: string;
  parent_structure: string | null;
  related_structures: string[] | null;
  selection_available: boolean;
  model_sex: string;
  description: string | null;
  source_id: number | null;
  source: KnowledgeSourceDTO | null;
  muscle_detail: MuscleDetailDTO | null;
}

export interface SafetyAlertDTO {
  triggered: boolean;
  severity: 'emergency' | 'urgent_evaluation' | 'none';
  matched_flags: string[];
  title: string;
  message: string;
  emergency_number_india: string;
  stop_workflow: boolean;
}

export interface PainSessionDTO {
  id: string;
  consent_given: boolean;
  model_sex: string;
  discomfort_pattern: string | null;
  affected_side: string | null;
  location_uncertain: boolean;
  discomfort_notes: string | null;
  suspected_activity: string | null;
  selected_structure_ids: string[];
  created_at: string;
}

export interface ChatMessageDTO {
  id: string;
  role: 'user' | 'assistant' | 'system_safety';
  content: string;
  safety_alert?: SafetyAlertDTO | null;
  citations?: KnowledgeSourceDTO[];
  follow_up_suggestions?: string[];
  created_at: string;
}

export interface AIChatResponseDTO {
  conversation_id: string;
  session_id: string;
  message: ChatMessageDTO;
  safety_alert: SafetyAlertDTO;
  model_used: string;
}

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const err = (await res.json()) as { detail?: unknown };
      if (err?.detail) detail = typeof err.detail === 'string' ? err.detail : JSON.stringify(err.detail);
    } catch {
      // ignore parse error
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => apiFetch<{ status: string; database: string; ollama: string; model: string }>('/health'),
  listSources: () => apiFetch<KnowledgeSourceDTO[]>('/sources'),
  getStructure: (id: string) => apiFetch<AnatomicalStructureDTO>(`/anatomy/structures/${encodeURIComponent(id)}`),
  searchStructures: (q: string, system?: string, region?: string) => {
    const params = new URLSearchParams({ q });
    if (system) params.set('system', system);
    if (region) params.set('region', region);
    return apiFetch<AnatomicalStructureDTO[]>(`/anatomy/search?${params.toString()}`);
  },
  createPainSession: (payload: {
    consent_given: boolean;
    model_sex?: string;
    discomfort_pattern?: string;
    affected_side?: string;
    location_uncertain?: boolean;
    discomfort_notes?: string;
    suspected_activity?: string;
    selected_structure_ids?: string[];
  }) =>
    apiFetch<PainSessionDTO>('/pain/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSessionStructures: (sessionId: string, structureIds: string[]) =>
    apiFetch<PainSessionDTO>(`/pain/sessions/${encodeURIComponent(sessionId)}/structures`, {
      method: 'POST',
      body: JSON.stringify({ structure_ids: structureIds }),
    }),
  updateSessionActivity: (
    sessionId: string,
    payload: {
      suspected_activity?: string;
      discomfort_pattern?: string;
      affected_side?: string;
      location_uncertain?: boolean;
      discomfort_notes?: string;
    }
  ) =>
    apiFetch<PainSessionDTO>(`/pain/sessions/${encodeURIComponent(sessionId)}/activity`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deletePainSession: (sessionId: string) =>
    apiFetch<{ deleted: boolean; session_id: string }>(`/pain/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    }),
  sendChat: (payload: {
    session_id: string;
    conversation_id?: string | null;
    message: string;
    selected_structure_ids: string[];
    female_context_requested?: boolean;
  }) =>
    apiFetch<AIChatResponseDTO>('/ai/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  sendFollowUp: (payload: {
    session_id: string;
    conversation_id: string;
    message: string;
    selected_structure_ids: string[];
    female_context_requested?: boolean;
  }) =>
    apiFetch<AIChatResponseDTO>('/ai/follow-up', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
