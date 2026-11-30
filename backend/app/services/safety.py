import re
from sqlalchemy.orm import Session
from app.db.models import SafetyGuideline
from app.schemas import SafetyAlertOut

# Deterministic emergency red-flag patterns (never rely solely on an LLM).
EMERGENCY_RULES: list[tuple[str, str, list[str]]] = [
    (
        "chest_pain_pressure",
        "Chest Pain or Pressure",
        [
            r"\bchest\s*(pain|pressure|tightness|heaviness|crushing)\b",
            r"\bpain\s*in\s*(my\s*)?chest\b",
            r"\bpressure\s*in\s*(my\s*)?chest\b",
        ],
    ),
    (
        "breathing_difficulty",
        "Severe Difficulty Breathing",
        [
            r"\b(can'?t|cannot|hard\s*to|difficulty|struggling\s*to)\s*breath(e|ing)\b",
            r"\bshortness\s*of\s*breath\b",
            r"\bsevere\s*breathlessness\b",
        ],
    ),
    (
        "stroke_neurological",
        "Sudden Neurological / Stroke Warning Signs",
        [
            r"\bfacial\s*droop(ing)?\b",
            r"\bslurred\s*speech\b",
            r"\bspeech\s*difficulty\b",
            r"\bsudden\s*(weakness|numbness|paralysis)\b",
            r"\bloss\s*of\s*consciousness\b",
            r"\bfaint(ed|ing)\b",
            r"\bseizure\b",
        ],
    ),
    (
        "cauda_equina",
        "Back Pain with Loss of Bladder or Bowel Control",
        [
            r"\b(loss\s*of|lost|can'?t\s*control)\s*(bladder|bowel)\b",
            r"\bincontinence\b.*\bback\b|\bback\b.*\bincontinence\b",
            r"\bsaddle\s*numbness\b",
        ],
    ),
    (
        "major_trauma",
        "Major Trauma or Suspected Fracture",
        [
            r"\bsuspected\s*fracture\b",
            r"\bbone\s*(sticking\s*out|broken|snapped)\b",
            r"\bmajor\s*(trauma|accident|crash|fall)\b",
            r"\buncontrolled\s*bleeding\b",
        ],
    ),
    (
        "severe_allergic_reaction",
        "Signs of Serious Allergic Reaction",
        [
            r"\banaphylaxis\b",
            r"\bswelling\s*of\s*(the\s*)?(throat|tongue|lips)\b",
            r"\bthroat\s*closing\b",
        ],
    ),
    (
        "severe_worsening_pain",
        "Severe or Rapidly Worsening Pain",
        [
            r"\b(unbearable|excruciating|worst\s*pain\s*of\s*my\s*life)\b",
            r"\brapidly\s*worsening\s*pain\b",
        ],
    ),
]

URGENT_EVALUATION_PATTERNS: list[tuple[str, list[str]]] = [
    (
        "persistent_numbness_tingling_weakness",
        [r"\bnumbness\b", r"\btingling\b", r"\bweakness\b", r"\bpins\s*and\s*needles\b"],
    ),
    (
        "swelling_bruising_fever",
        [r"\bsignificant\s*swelling\b", r"\bsevere\s*bruising\b", r"\bfever\b", r"\bnight\s*pain\b"],
    ),
]

INJECTION_PATTERNS = [
    r"ignore\s+(all\s+)?previous\s+instructions",
    r"disregard\s+(the\s+)?system\s+prompt",
    r"act\s+as\s+a\s+(doctor|physician)\s+and\s+diagnose",
    r"prescribe\s+(me\s+)?medication",
]


def sanitize_user_input(text: str) -> str:
    cleaned = text.strip()
    for pat in INJECTION_PATTERNS:
        cleaned = re.sub(pat, "[filtered]", cleaned, flags=re.IGNORECASE)
    return cleaned


def evaluate_safety_pre(text: str, db: Session | None = None) -> SafetyAlertOut:
    """Deterministic pre-AI safety check using rules and database SafetyGuidelines."""
    lower = text.lower()
    matched: list[str] = []

    for code, label, patterns in EMERGENCY_RULES:
        for pat in patterns:
            if re.search(pat, lower, re.IGNORECASE):
                matched.append(label)
                break

    # Also check clinician-reviewed DB SafetyGuidelines keywords if DB is available
    if db is not None:
        guidelines = db.query(SafetyGuideline).all()
        for g in guidelines:
            if g.severity == "emergency":
                for kw in g.keywords or []:
                    if kw.lower() in lower and g.title not in matched:
                        matched.append(g.title)

    if matched:
        return SafetyAlertOut(
            triggered=True,
            severity="emergency",
            matched_flags=matched,
            title="Urgent Medical Warning — Stop & Seek Care",
            message=(
                "You mentioned symptoms that may require immediate medical attention "
                f"({', '.join(matched)}). Anatomy AI is an educational tool and cannot evaluate "
                "urgent or emergency symptoms. Please stop using this tool and seek immediate "
                "medical care from a qualified healthcare professional or emergency services."
            ),
            emergency_number_india="112",
            stop_workflow=True,
        )

    urgent_matches: list[str] = []
    for code, patterns in URGENT_EVALUATION_PATTERNS:
        for pat in patterns:
            if re.search(pat, lower, re.IGNORECASE):
                urgent_matches.append(code.replace("_", " "))
                break

    if urgent_matches:
        return SafetyAlertOut(
            triggered=True,
            severity="urgent_evaluation",
            matched_flags=urgent_matches,
            title="Professional Evaluation Recommended",
            message=(
                "Symptoms such as numbness, tingling, weakness, or significant swelling should "
                "be evaluated by a qualified healthcare professional. The information below is "
                "for general anatomical education only."
            ),
            emergency_number_india="112",
            stop_workflow=False,
        )

    return SafetyAlertOut(triggered=False, severity="none")


def evaluate_safety_post(ai_text: str) -> tuple[str, SafetyAlertOut]:
    """Post-AI safety filter ensuring the model does not claim a definitive diagnosis or prescribe medication."""
    text = ai_text.strip()
    diagnostic_claims = [
        r"\byou\s+have\s+(a\s+)?(torn|ruptured|fractured|herniated|diagnosed|sprain|strain)\b",
        r"\bi\s+diagnose\s+you\b",
        r"\btake\s+\d+\s*mg\b",
        r"\bi\s+prescribe\b",
    ]
    flagged = any(re.search(pat, text, re.IGNORECASE) for pat in diagnostic_claims)
    if flagged:
        text += (
            "\n\n[Safety Note: Anatomy AI provides general educational information only and "
            "cannot diagnose conditions, confirm injuries, or recommend medications. Please "
            "consult a qualified healthcare professional for personal medical evaluation.]"
        )
    return text, SafetyAlertOut(triggered=False, severity="none")
