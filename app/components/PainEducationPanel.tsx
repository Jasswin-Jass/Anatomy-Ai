import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  CheckCircle2,
  Focus,
  HelpCircle,
  Info,
  Loader2,
  MessageSquarePlus,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import {
  api,
  type AnatomicalStructureDTO,
  type ChatMessageDTO,
  type PainSessionDTO,
  type SafetyAlertDTO,
} from '../api';
import { SYSTEMS, described, explanation, type Part, type Sex } from '../anatomy';
import { inferBodyRegion } from '../regions';

const EXAMPLE_ACTIVITIES = [
  'Bench press',
  'Shoulder press',
  'Bicep curls',
  'Deadlifts',
  'Running',
  'Playing sports',
  'Long periods of sitting',
  'Manual work',
];

const QUICK_FOLLOW_UPS = [
  'Why is this muscle involved in this movement?',
  'What is the function of this muscle?',
  'Which other muscles work with it?',
  'What is the difference between muscle soreness and an injury?',
  'What should I discuss with a physiotherapist?',
  'Can you explain the anatomy in simpler terms?',
];

interface PainEducationPanelProps {
  selectedParts: Part[];
  isolate: boolean;
  sex: Sex;
  activeTab: 'details' | 'pain';
  onTabChange: (tab: 'details' | 'pain') => void;
  onDeselectPart: (id: string) => void;
  onClearSelection: () => void;
  onToggleIsolate: () => void;
  consentGiven: boolean;
  onRequestConsent: () => void;
  onFocusPart: (id: string) => void;
}

export function PainEducationPanel({
  selectedParts,
  isolate,
  sex,
  activeTab,
  onTabChange,
  onDeselectPart,
  onClearSelection,
  onToggleIsolate,
  consentGiven,
  onRequestConsent,
  onFocusPart,
}: PainEducationPanelProps) {
  const primaryPart = selectedParts[0] ?? null;
  const primarySystem = SYSTEMS.find((s) => s.id === primaryPart?.system);

  // Backend structure metadata
  const [structureData, setStructureData] = useState<AnatomicalStructureDTO | null>(null);
  const [loadingStructure, setLoadingStructure] = useState(false);

  // Pain education session & workflow state
  const [session, setSession] = useState<PainSessionDTO | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [discomfortPattern, setDiscomfortPattern] = useState<'localized' | 'spread'>('localized');
  const [affectedSide, setAffectedSide] = useState<'left' | 'right' | 'bilateral' | 'uncertain'>('uncertain');
  const [locationUncertain, setLocationUncertain] = useState(false);
  const [discomfortNotes, setDiscomfortNotes] = useState('');
  const [suspectedActivity, setSuspectedActivity] = useState('');
  const [femaleContext, setFemaleContext] = useState(false);

  // Chat state
  const [messages, setMessages] = useState<ChatMessageDTO[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [emergencyLock, setEmergencyLock] = useState<SafetyAlertDTO | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!primaryPart) {
      setStructureData(null);
      return;
    }
    let cancelled = false;
    setLoadingStructure(true);
    api
      .getStructure(primaryPart.id)
      .then((data) => {
        if (!cancelled) setStructureData(data);
      })
      .catch(() => {
        if (!cancelled) setStructureData(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingStructure(false);
      });
    return () => {
      cancelled = true;
    };
  }, [primaryPart?.id]);

  // Sync selected structures to active backend session
  useEffect(() => {
    if (!session) return;
    api
      .updateSessionStructures(
        session.id,
        selectedParts.map((p) => p.id)
      )
      .catch(() => {
        // non-blocking sync
      });
  }, [session?.id, selectedParts]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const ensureSession = async (): Promise<PainSessionDTO | null> => {
    if (!consentGiven) {
      onRequestConsent();
      return null;
    }
    if (session) return session;
    const created = await api.createPainSession({
      consent_given: true,
      model_sex: sex,
      discomfort_pattern: discomfortPattern,
      affected_side: affectedSide,
      location_uncertain: locationUncertain,
      discomfort_notes: discomfortNotes.trim() || undefined,
      suspected_activity: suspectedActivity.trim() || undefined,
      selected_structure_ids: selectedParts.map((p) => p.id),
    });
    setSession(created);
    return created;
  };

  const handleStartConsultation = async () => {
    setChatError(null);
    if (!consentGiven) {
      onRequestConsent();
      return;
    }
    setSending(true);
    try {
      const activeSession = await ensureSession();
      if (!activeSession) {
        setSending(false);
        return;
      }
      await api.updateSessionActivity(activeSession.id, {
        suspected_activity: suspectedActivity.trim() || undefined,
        discomfort_pattern: discomfortPattern,
        affected_side: affectedSide,
        location_uncertain: locationUncertain,
        discomfort_notes: discomfortNotes.trim() || undefined,
      });

      const selectedNames = selectedParts.map((p) => p.name).join(', ') || 'None selected yet';
      const initialPrompt = [
        `Selected anatomical structures: ${selectedNames}.`,
        `Discomfort pattern: ${discomfortPattern}. Affected side: ${affectedSide}.`,
        locationUncertain ? 'User is uncertain about the exact location.' : '',
        suspectedActivity.trim() ? `Suspected activity: ${suspectedActivity.trim()}.` : '',
        discomfortNotes.trim() ? `Additional notes: ${discomfortNotes.trim()}.` : '',
      ]
        .filter(Boolean)
        .join(' ');

      const userMsg: ChatMessageDTO = {
        id: `local-${Date.now()}`,
        role: 'user',
        content: initialPrompt,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);

      const res = await api.sendChat({
        session_id: activeSession.id,
        conversation_id: conversationId,
        message: initialPrompt,
        selected_structure_ids: selectedParts.map((p) => p.id),
        female_context_requested: femaleContext,
      });

      setConversationId(res.conversation_id);
      if (res.safety_alert?.triggered && res.safety_alert.stop_workflow) {
        setEmergencyLock(res.safety_alert);
      }
      setMessages((prev) => [...prev, res.message]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not reach the AI educational service.');
    } finally {
      setSending(false);
    }
  };

  const handleSendFollowUp = async (textOverride?: string) => {
    const text = (textOverride ?? chatInput).trim();
    if (!text || sending || emergencyLock) return;
    setChatError(null);
    if (!consentGiven) {
      onRequestConsent();
      return;
    }

    setSending(true);
    if (!textOverride) setChatInput('');

    const userMsg: ChatMessageDTO = {
      id: `local-${Date.now()}`,
      role: 'user',
      content: text,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);

    try {
      const activeSession = await ensureSession();
      if (!activeSession) {
        setSending(false);
        return;
      }

      const payload = {
        session_id: activeSession.id,
        conversation_id: conversationId,
        message: text,
        selected_structure_ids: selectedParts.map((p) => p.id),
        female_context_requested: femaleContext,
      };

      const res = conversationId
        ? await api.sendFollowUp({ ...payload, conversation_id: conversationId })
        : await api.sendChat(payload);

      setConversationId(res.conversation_id);
      if (res.safety_alert?.triggered && res.safety_alert.stop_workflow) {
        setEmergencyLock(res.safety_alert);
      }
      setMessages((prev) => [...prev, res.message]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to send message to AI service.');
    } finally {
      setSending(false);
    }
  };

  const handleNewSession = () => {
    setSession(null);
    setConversationId(null);
    setMessages([]);
    setEmergencyLock(null);
    setChatError(null);
  };

  const handleDeleteData = async () => {
    if (session) {
      try {
        await api.deletePainSession(session.id);
      } catch {
        // ignore if already deleted
      }
    }
    handleNewSession();
    setDiscomfortNotes('');
    setSuspectedActivity('');
  };

  const isInteracting = selectedParts.length > 0 || messages.length > 0;

  return (
    <aside
      className={`right-studio-panel glass flex flex-col overflow-hidden ${isInteracting ? 'is-expanded' : ''}`}
      aria-label="Anatomy details and AI pain education"
    >
      {/* Top Tabs */}
      <div className="flex items-center border-b border-white/10 px-3 pt-2.5">
        <button
          type="button"
          onClick={() => onTabChange('details')}
          className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 pb-2.5 text-xs font-medium transition ${
            activeTab === 'details'
              ? 'border-teal-400 text-white'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <BookOpen size={14} />
          <span>Structure Details</span>
        </button>
        <button
          type="button"
          onClick={() => onTabChange('pain')}
          className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 pb-2.5 text-xs font-medium transition ${
            activeTab === 'pain'
              ? 'border-teal-400 text-white'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Sparkles size={14} />
          <span>Pain &amp; AI Guide</span>
          {messages.length > 0 && (
            <Badge variant="secondary" className="ml-1 h-4 px-1.5 text-[10px]">
              {messages.length}
            </Badge>
          )}
        </button>
      </div>

      {/* Selected Structures Strip */}
      <div className="border-b border-white/10 bg-white/[0.02] px-4 py-2.5">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
            Selected Structures ({selectedParts.length})
          </span>
          {selectedParts.length > 0 && (
            <button
              type="button"
              onClick={onClearSelection}
              className="text-[11px] text-zinc-400 hover:text-white"
            >
              Clear all
            </button>
          )}
        </div>

        {selectedParts.length === 0 ? (
          <p className="text-xs text-zinc-500">
            Click or tap any muscle or structure on the 3D male model, or use Search.
          </p>
        ) : (
          <div className="flex max-h-20 flex-wrap gap-1.5 overflow-y-auto">
            {selectedParts.map((part) => (
              <span
                key={part.id}
                className="inline-flex items-center gap-1 rounded-full border border-teal-500/30 bg-teal-500/10 px-2.5 py-0.5 text-[11px] text-teal-200"
              >
                <button
                  type="button"
                  onClick={() => onFocusPart(part.id)}
                  className="capitalize hover:underline"
                  title="Inspect structure"
                >
                  {part.name}
                </button>
                <button
                  type="button"
                  onClick={() => onDeselectPart(part.id)}
                  aria-label={`Deselect ${part.name}`}
                  className="rounded-full p-0.5 text-teal-300/80 hover:bg-teal-500/20 hover:text-white"
                >
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>
        )}

        <p className="mt-2 flex items-start gap-1.5 text-[10px] leading-snug text-zinc-400">
          <Info size={12} className="mt-0.5 shrink-0 text-teal-400" />
          <span>
            Selecting an anatomical structure indicates the area you want to explore. It does not
            establish the cause of your pain.
          </span>
        </p>
      </div>

      {/* TAB 1: STRUCTURE DETAILS */}
      {activeTab === 'details' && (
        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
          {!primaryPart ? (
            <div className="flex h-full flex-col items-center justify-center py-10 text-center text-zinc-400">
              <Focus size={28} className="mb-3 text-zinc-600" />
              <p className="text-sm font-medium text-zinc-300">No Structure Selected</p>
              <p className="mt-1 max-w-[240px] text-xs text-zinc-500">
                Tap any individual muscle, bone, or organ on the 3D male model to inspect its
                anatomy, or switch to Multi-Select to choose multiple muscles.
              </p>
            </div>
          ) : (
            <>
              <div>
                <div className="mb-1 flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ background: primarySystem?.color || '#5eead4' }}
                  />
                  <span className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                    {primarySystem?.name || primaryPart.system} ·{' '}
                    {inferBodyRegion(primaryPart).replace('_', ' ')}
                  </span>
                </div>
                <h2 className="text-xl font-semibold text-white capitalize">{primaryPart.name}</h2>
                <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-zinc-400">
                  <span>Mesh ID: {primaryPart.id}</span>
                  <span>·</span>
                  <span>Concept: {primaryPart.conceptId}</span>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 leading-relaxed text-zinc-300">
                {structureData?.description ||
                  explanation(primaryPart.name, primaryPart.system, sex, 'en')}
                {!structureData?.description && !described(primaryPart.name) && (
                  <p className="mt-2 text-[11px] text-zinc-500">
                    System overview · structure identified from BodyParts3D source anatomy.
                  </p>
                )}
              </div>

              {loadingStructure && (
                <div className="flex items-center gap-2 text-zinc-400">
                  <Loader2 size={14} className="animate-spin" />
                  <span>Loading anatomical knowledge base...</span>
                </div>
              )}

              {structureData?.muscle_detail && (
                <div className="space-y-2.5 rounded-xl border border-white/10 bg-white/[0.02] p-3">
                  <h3 className="text-[11px] font-semibold tracking-wider text-teal-400 uppercase">
                    Muscle Reference Data
                  </h3>
                  {structureData.muscle_detail.anatomical_location && (
                    <div>
                      <span className="text-zinc-400">Location: </span>
                      <span className="text-zinc-200">
                        {structureData.muscle_detail.anatomical_location}
                      </span>
                    </div>
                  )}
                  {structureData.muscle_detail.origin && (
                    <div>
                      <span className="text-zinc-400">Origin: </span>
                      <span className="text-zinc-200">{structureData.muscle_detail.origin}</span>
                    </div>
                  )}
                  {structureData.muscle_detail.insertion && (
                    <div>
                      <span className="text-zinc-400">Insertion: </span>
                      <span className="text-zinc-200">{structureData.muscle_detail.insertion}</span>
                    </div>
                  )}
                  {structureData.muscle_detail.primary_actions && (
                    <div>
                      <span className="text-zinc-400">Primary actions: </span>
                      <span className="text-zinc-200">
                        {structureData.muscle_detail.primary_actions}
                      </span>
                    </div>
                  )}
                  {structureData.muscle_detail.innervation && (
                    <div>
                      <span className="text-zinc-400">Innervation: </span>
                      <span className="text-zinc-200">
                        {structureData.muscle_detail.innervation}
                      </span>
                    </div>
                  )}
                  {structureData.muscle_detail.blood_supply && (
                    <div>
                      <span className="text-zinc-400">Blood supply: </span>
                      <span className="text-zinc-200">
                        {structureData.muscle_detail.blood_supply}
                      </span>
                    </div>
                  )}
                  {structureData.muscle_detail.synergistic_muscles &&
                    structureData.muscle_detail.synergistic_muscles.length > 0 && (
                      <div>
                        <span className="text-zinc-400">Synergists: </span>
                        <span className="text-zinc-200">
                          {structureData.muscle_detail.synergistic_muscles.join(', ')}
                        </span>
                      </div>
                    )}
                </div>
              )}

              {structureData?.source && (
                <div className="rounded-lg border border-white/5 bg-white/[0.02] p-2.5 text-[11px] text-zinc-400">
                  <strong className="text-zinc-300">Source:</strong> {structureData.source.name} (
                  {structureData.source.license_name})
                </div>
              )}

              <div className="flex flex-col gap-2 pt-2">
                <Button
                  onClick={onToggleIsolate}
                  className="w-full justify-between bg-zinc-100 text-zinc-900 hover:bg-white"
                >
                  <span className="flex items-center gap-2">
                    <Focus size={15} />
                    {isolate ? 'Show surrounding anatomy' : 'Isolate selected structure'}
                  </span>
                </Button>
                <Button
                  variant="outline"
                  onClick={() => onTabChange('pain')}
                  className="w-full border-teal-500/30 bg-teal-500/10 text-teal-200 hover:bg-teal-500/20"
                >
                  <Sparkles size={15} className="mr-2" />
                  Explore Discomfort in Pain &amp; AI Guide
                </Button>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: PAIN & AI GUIDE */}
      {activeTab === 'pain' && (
        <div className="flex flex-1 flex-col overflow-hidden">
          {!consentGiven ? (
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
              <ShieldAlert size={32} className="mb-3 text-teal-400" />
              <h3 className="text-base font-semibold text-white">Educational Consent Required</h3>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                Before entering discomfort or activity details, please review how Anatomy AI
                processes your session locally and its educational limitations.
              </p>
              <Button
                onClick={onRequestConsent}
                className="mt-4 bg-teal-600 text-white hover:bg-teal-500"
              >
                Review Notice &amp; Consent
              </Button>
            </div>
          ) : (
            <>
              <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
                {/* Emergency Red-Flag Lock Banner */}
                {emergencyLock && (
                  <div
                    role="alert"
                    className="rounded-xl border-2 border-rose-500 bg-rose-950/80 p-4 text-rose-100 shadow-lg"
                  >
                    <div className="mb-1.5 flex items-center gap-2 text-sm font-bold text-rose-300">
                      <AlertTriangle size={18} />
                      <span>{emergencyLock.title}</span>
                    </div>
                    <p className="leading-relaxed text-rose-100">{emergencyLock.message}</p>
                    <div className="mt-3 rounded-lg bg-rose-900/70 px-3 py-2 text-xs font-semibold text-white">
                      Emergency (India): Call {emergencyLock.emergency_number_india} or go to the
                      nearest emergency department immediately.
                    </div>
                  </div>
                )}

                {/* Step 2 & 3 Setup Form (shown before first message, or collapsible) */}
                {messages.length === 0 && !emergencyLock && (
                  <div className="space-y-3.5">
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                      <h3 className="mb-2 text-[11px] font-semibold tracking-wider text-teal-400 uppercase">
                        Step 2: Identify the Discomfort
                      </h3>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setDiscomfortPattern('localized')}
                          className={`rounded-lg border px-2.5 py-2 text-left text-xs ${
                            discomfortPattern === 'localized'
                              ? 'border-teal-400 bg-teal-500/15 text-white'
                              : 'border-white/10 text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          Localized spot
                        </button>
                        <button
                          type="button"
                          onClick={() => setDiscomfortPattern('spread')}
                          className={`rounded-lg border px-2.5 py-2 text-left text-xs ${
                            discomfortPattern === 'spread'
                              ? 'border-teal-400 bg-teal-500/15 text-white'
                              : 'border-white/10 text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          Spread across area
                        </button>
                      </div>

                      <div className="mt-2.5">
                        <span className="mb-1.5 block text-[11px] text-zinc-400">
                          Affected side:
                        </span>
                        <div className="grid grid-cols-4 gap-1.5">
                          {(['left', 'right', 'bilateral', 'uncertain'] as const).map((side) => (
                            <button
                              key={side}
                              type="button"
                              onClick={() => setAffectedSide(side)}
                              className={`rounded-md border py-1.5 text-[11px] capitalize ${
                                affectedSide === side
                                  ? 'border-teal-400 bg-teal-500/15 text-white'
                                  : 'border-white/10 text-zinc-400'
                              }`}
                            >
                              {side}
                            </button>
                          ))}
                        </div>
                      </div>

                      <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-[11px] text-zinc-300">
                        <Checkbox
                          checked={locationUncertain}
                          onCheckedChange={(v) => setLocationUncertain(Boolean(v))}
                        />
                        <span>I am uncertain about the exact anatomical location</span>
                      </label>

                      <label className="mt-2 flex cursor-pointer items-center gap-2 text-[11px] text-zinc-300">
                        <Checkbox
                          checked={femaleContext}
                          onCheckedChange={(v) => setFemaleContext(Boolean(v))}
                        />
                        <span>Include female-anatomy limitation context in explanation</span>
                      </label>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                      <h3 className="mb-1.5 text-[11px] font-semibold tracking-wider text-teal-400 uppercase">
                        Step 3: Describe the Activity
                      </h3>
                      <p className="mb-2 text-[11px] text-zinc-400">
                        What activity do you think may have caused this discomfort?
                      </p>
                      <div className="mb-2 flex flex-wrap gap-1.5">
                        {EXAMPLE_ACTIVITIES.map((act) => (
                          <button
                            key={act}
                            type="button"
                            onClick={() => setSuspectedActivity(act)}
                            className={`rounded-full border px-2.5 py-1 text-[11px] ${
                              suspectedActivity === act
                                ? 'border-teal-400 bg-teal-500/20 text-teal-200'
                                : 'border-white/10 bg-white/5 text-zinc-300 hover:border-white/25'
                            }`}
                          >
                            {act}
                          </button>
                        ))}
                      </div>
                      <Textarea
                        value={suspectedActivity}
                        onChange={(e) => setSuspectedActivity(e.target.value)}
                        placeholder="Describe the activity (e.g., bench press, running, long periods of sitting)..."
                        className="min-h-[60px] border-white/10 bg-black/30 text-xs text-white placeholder:text-zinc-500"
                      />
                      <Textarea
                        value={discomfortNotes}
                        onChange={(e) => setDiscomfortNotes(e.target.value)}
                        placeholder="Optional: describe what it feels like or when it started..."
                        className="mt-2 min-h-[54px] border-white/10 bg-black/30 text-xs text-white placeholder:text-zinc-500"
                      />
                    </div>

                    <Button
                      onClick={handleStartConsultation}
                      disabled={sending}
                      className="w-full bg-teal-600 text-white hover:bg-teal-500"
                    >
                      {sending ? (
                        <>
                          <Loader2 size={15} className="mr-2 animate-spin" />
                          Connecting to MedGemma...
                        </>
                      ) : (
                        <>
                          <Sparkles size={15} className="mr-2" />
                          Start Educational AI Exploration
                        </>
                      )}
                    </Button>
                  </div>
                )}

                {/* Conversation Thread */}
                {messages.length > 0 && (
                  <div className="space-y-3">
                    {messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`rounded-xl border p-3 ${
                          msg.role === 'user'
                            ? 'ml-4 border-white/10 bg-white/[0.06] text-zinc-100'
                            : msg.role === 'system_safety' || msg.safety_alert?.triggered
                            ? 'border-rose-500/50 bg-rose-950/60 text-rose-100'
                            : 'mr-2 border-teal-500/20 bg-[#14171c] text-zinc-200'
                        }`}
                      >
                        <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold tracking-wider uppercase">
                          <span className="flex items-center gap-1.5">
                            {msg.role === 'user' ? (
                              <>
                                <User size={12} className="text-zinc-400" />
                                <span className="text-zinc-400">You</span>
                              </>
                            ) : msg.safety_alert?.triggered ? (
                              <>
                                <AlertTriangle size={12} className="text-rose-400" />
                                <span className="text-rose-300">Safety Guidance</span>
                              </>
                            ) : (
                              <>
                                <Bot size={12} className="text-teal-400" />
                                <span className="text-teal-400">Anatomy AI (Educational)</span>
                              </>
                            )}
                          </span>
                        </div>

                        <div className="whitespace-pre-wrap leading-relaxed">{msg.content}</div>

                        {msg.citations && msg.citations.length > 0 && (
                          <div className="mt-2.5 border-t border-white/10 pt-2 text-[10px] text-zinc-400">
                            <span className="font-semibold text-zinc-300">Sources: </span>
                            {msg.citations.map((c, idx) => (
                              <span key={c.id}>
                                {idx > 0 && ' · '}
                                {c.short_name} ({c.license_name})
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}

                    {sending && (
                      <div className="flex items-center gap-2 rounded-xl border border-teal-500/20 bg-[#14171c] p-3 text-zinc-300">
                        <Loader2 size={14} className="animate-spin text-teal-400" />
                        <span>MedGemma is reviewing anatomical context...</span>
                      </div>
                    )}

                    {/* Follow-up suggestions */}
                    {!sending && !emergencyLock && (
                      <div className="pt-1">
                        <span className="mb-1.5 flex items-center gap-1 text-[10px] font-medium text-zinc-400">
                          <HelpCircle size={11} /> Suggested follow-up questions:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {QUICK_FOLLOW_UPS.slice(0, 4).map((q) => (
                            <button
                              key={q}
                              type="button"
                              onClick={() => handleSendFollowUp(q)}
                              className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-left text-[11px] text-zinc-300 hover:border-teal-400/50 hover:text-white"
                            >
                              {q}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>
                )}

                {chatError && (
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-200">
                    {chatError}
                  </div>
                )}
              </div>

              {/* Chat Footer & Disclaimers */}
              <div className="border-t border-white/10 bg-black/20 p-3">
                {messages.length > 0 && !emergencyLock && (
                  <div className="mb-2 flex gap-2">
                    <Textarea
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSendFollowUp();
                        }
                      }}
                      placeholder="Answer follow-up questions or ask about the anatomy..."
                      className="min-h-[42px] flex-1 resize-none border-white/10 bg-black/40 text-xs text-white placeholder:text-zinc-500"
                    />
                    <Button
                      size="icon"
                      disabled={sending || !chatInput.trim()}
                      onClick={() => handleSendFollowUp()}
                      aria-label="Send message"
                      className="h-[42px] w-[42px] shrink-0 bg-teal-600 text-white hover:bg-teal-500"
                    >
                      <Send size={15} />
                    </Button>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-500">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleNewSession}
                      className="inline-flex items-center gap-1 text-zinc-400 hover:text-white"
                    >
                      <MessageSquarePlus size={12} /> New session
                    </button>
                    <span>·</span>
                    <button
                      type="button"
                      onClick={handleDeleteData}
                      className="inline-flex items-center gap-1 text-rose-400/80 hover:text-rose-300"
                    >
                      <Trash2 size={12} /> Delete my data
                    </button>
                  </div>
                  <span className="inline-flex items-center gap-1 text-teal-400/80">
                    <CheckCircle2 size={11} /> Local MedGemma
                  </span>
                </div>

                <p className="mt-2 text-[10px] leading-snug text-zinc-500">
                  AI-generated information is for educational purposes only. It is not a diagnosis,
                  treatment recommendation, or substitute for professional medical evaluation. Do
                  not rely on this application for emergency medical decisions.
                </p>
              </div>
            </>
          )}
        </div>
      )}
    </aside>
  );
}
