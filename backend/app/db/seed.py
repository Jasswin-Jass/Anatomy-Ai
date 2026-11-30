import json
import re
from pathlib import Path
from sqlalchemy.orm import Session
from app.db.models import (
    AnatomicalStructure,
    AnatomicalSystem,
    Exercise,
    ExerciseMuscleRelationship,
    KnowledgeSource,
    MuscleDetail,
    SafetyGuideline,
)
from app.db.session import Base, SessionLocal, engine

SYSTEMS_DATA = [
    ("skeletal", "Skeleton", "#e2d9ba", "Bones form the supporting framework of the body, protect organs, and provide attachment points for muscles."),
    ("muscular", "Muscles", "#a85b50", "Skeletal muscles generate movement by pulling on their attachments, stabilizing posture, and producing heat."),
    ("cardiac", "Heart", "#b96760", "The heart is a muscular pump with four chambers directing blood through pulmonary and systemic circuits."),
    ("sensory", "Sensory organs", "#b0c8ce", "Structures contributing to special senses including sight, hearing, and balance."),
    ("arterial", "Arteries", "#c05245", "Arteries carry blood away from the heart to supply tissues or to the lungs."),
    ("venous", "Veins", "#527c9f", "Veins return blood toward the heart from superficial and deep tissue networks."),
    ("nervous", "Nervous system", "#d8b565", "The brain, spinal cord, and peripheral nerves carry and process signals."),
    ("brain", "Brain regions", "#b3a8c6", "Individually selectable regions of the brain."),
    ("respiratory", "Respiratory", "#b98991", "Airways and lungs conducting air and exchanging oxygen and carbon dioxide."),
    ("digestive", "Digestive", "#b8916b", "Digestive tract and accessory organs breaking down food and absorbing nutrients."),
    ("urinary", "Urinary", "#b47961", "Kidneys, ureters, bladder, and urethra regulating fluid and electrolyte balance."),
    ("lymphatic", "Lymphatic", "#879f7c", "Lymphatic vessels and lymphoid organs supporting fluid return and immune surveillance."),
    ("endocrine", "Endocrine", "#c5a09a", "Endocrine organs releasing hormones into the bloodstream."),
    ("reproductive", "Reproductive", "#bda098", "Reproductive structures represented in the reference model."),
    ("pregnancy", "Pregnancy reference", "#c8a6ae", "Placeholder system for future pregnancy reference."),
    ("integumentary", "Body surface", "#ba9b7d", "Outer body surface providing anatomical reference."),
    ("borrowed", "Male-derived bones", "#9aa7b1", "Placeholder system for cross-reference compatibility."),
    ("donor-muscle", "Leg muscles (donor)", "#a8776e", "Placeholder system for cross-reference compatibility."),
    ("connective", "Connective tissue", "#aec3bb", "Cartilage, ligaments, and connective tissues stabilizing joints."),
]

SOURCES_DATA = [
    {
        "short_name": "BodyParts3D",
        "name": "BodyParts3D 4.0",
        "url": "https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html",
        "license_name": "CC BY 4.0",
        "license_url": "https://creativecommons.org/licenses/by/4.0/",
        "commercial_use_allowed": True,
        "attribution_text": "BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International.",
        "version_or_date": "4.0",
    },
    {
        "short_name": "FMA",
        "name": "Foundational Model of Anatomy (FMA)",
        "url": "http://si.washington.edu/projects/fma",
        "license_name": "CC BY 4.0",
        "license_url": "https://creativecommons.org/licenses/by/4.0/",
        "commercial_use_allowed": True,
        "attribution_text": "Foundational Model of Anatomy Ontology, Structural Informatics Group, University of Washington (CC BY 4.0).",
        "version_or_date": "v4.x (via BodyParts3D mapping)",
    },
    {
        "short_name": "OpenStax_AP2e",
        "name": "OpenStax Anatomy and Physiology 2e",
        "url": "https://openstax.org/details/books/anatomy-and-physiology-2e",
        "license_name": "CC BY 4.0",
        "license_url": "https://creativecommons.org/licenses/by/4.0/",
        "commercial_use_allowed": True,
        "attribution_text": "OpenStax, Anatomy and Physiology 2e. Rice University. Licensed under CC BY 4.0.",
        "version_or_date": "2e (2022)",
    },
    {
        "short_name": "PubMed_NCBI",
        "name": "NCBI PubMed E-utilities",
        "url": "https://pubmed.ncbi.nlm.nih.gov/",
        "license_name": "Public Domain / NLM API Terms",
        "license_url": "https://www.nlm.nih.gov/databases/download/terms_and_conditions.html",
        "commercial_use_allowed": True,
        "attribution_text": "National Library of Medicine (NLM), PubMed metadata and abstracts.",
        "version_or_date": "E-utilities API",
    },
]

# Verified OpenStax Anatomy & Physiology 2e muscle reference facts (nullable fields kept None if omitted)
MUSCLE_REFERENCE: dict[str, dict] = {
    "biceps brachii": {
        "common_names": ["Biceps"],
        "anatomical_location": "Anterior compartment of the upper arm.",
        "origin": "Coracoid process (short head); supraglenoid tubercle of scapula (long head).",
        "insertion": "Radial tuberosity and bicipital aponeurosis.",
        "primary_actions": "Flexes the forearm at the elbow and supinates the forearm.",
        "secondary_actions": "Assists in flexing the arm at the shoulder.",
        "innervation": "Musculocutaneous nerve (C5-C6).",
        "blood_supply": "Brachial artery.",
        "synergistic_muscles": ["Brachialis", "Brachioradialis"],
        "antagonistic_muscles": ["Triceps brachii"],
    },
    "triceps brachii": {
        "common_names": ["Triceps"],
        "anatomical_location": "Posterior compartment of the upper arm.",
        "origin": "Infraglenoid tubercle of scapula (long head); posterior humerus (lateral and medial heads).",
        "insertion": "Olecranon process of the ulna.",
        "primary_actions": "Extends the forearm at the elbow.",
        "secondary_actions": "Long head assists in extending and adducting the arm at the shoulder.",
        "innervation": "Radial nerve (C6-C8).",
        "blood_supply": "Deep brachial artery.",
        "synergistic_muscles": ["Anconeus"],
        "antagonistic_muscles": ["Biceps brachii", "Brachialis"],
    },
    "deltoid": {
        "common_names": ["Shoulder cap muscle"],
        "anatomical_location": "Superficial lateral aspect of the shoulder.",
        "origin": "Lateral third of clavicle, acromion, and spine of scapula.",
        "insertion": "Deltoid tuberosity of the humerus.",
        "primary_actions": "Abducts the arm at the shoulder (lateral fibers).",
        "secondary_actions": "Anterior fibers flex and medially rotate; posterior fibers extend and laterally rotate.",
        "innervation": "Axillary nerve (C5-C6).",
        "blood_supply": "Posterior circumflex humeral artery.",
        "synergistic_muscles": ["Supraspinatus"],
        "antagonistic_muscles": ["Latissimus dorsi", "Pectoralis major"],
    },
    "pectoralis major": {
        "common_names": ["Pecs", "Chest muscle"],
        "anatomical_location": "Anterior chest wall.",
        "origin": "Medial half of clavicle, sternum, and costal cartilages of ribs 1-6.",
        "insertion": "Lateral lip of intertubercular sulcus (bicipital groove) of humerus.",
        "primary_actions": "Adducts and medially rotates the arm at the shoulder.",
        "secondary_actions": "Clavicular head flexes the arm; sternocostal head extends flexed arm.",
        "innervation": "Medial and lateral pectoral nerves.",
        "blood_supply": "Thoracoacromial artery.",
        "synergistic_muscles": ["Anterior deltoid", "Coracobrachialis"],
        "antagonistic_muscles": ["Posterior deltoid", "Latissimus dorsi"],
    },
    "latissimus dorsi": {
        "common_names": ["Lats"],
        "anatomical_location": "Broad superficial muscle of the lower and mid-back.",
        "origin": "Spinous processes of T7-L5, thoracolumbar fascia, iliac crest, inferior ribs.",
        "insertion": "Floor of intertubercular sulcus of humerus.",
        "primary_actions": "Extends, adducts, and medially rotates the arm at the shoulder.",
        "secondary_actions": None,
        "innervation": "Thoracodorsal nerve (C6-C8).",
        "blood_supply": "Thoracodorsal artery.",
        "synergistic_muscles": ["Teres major"],
        "antagonistic_muscles": ["Deltoid", "Pectoralis major"],
    },
    "trapezius": {
        "common_names": ["Traps"],
        "anatomical_location": "Superficial upper back and posterior neck.",
        "origin": "External occipital protuberance, nuchal ligament, spinous processes of C7-T12.",
        "insertion": "Lateral clavicle, acromion, and spine of scapula.",
        "primary_actions": "Elevates, retracts, depresses, and rotates the scapula.",
        "secondary_actions": "Extends and laterally flexes the neck when scapula is fixed.",
        "innervation": "Accessory nerve (CN XI).",
        "blood_supply": "Transverse cervical artery.",
        "synergistic_muscles": ["Rhomboid major", "Levator scapulae"],
        "antagonistic_muscles": ["Serratus anterior", "Pectoralis minor"],
    },
    "rectus femoris": {
        "common_names": ["Quads (central head)"],
        "anatomical_location": "Anterior compartment of the thigh.",
        "origin": "Anterior inferior iliac spine and superior margin of acetabulum.",
        "insertion": "Patella and tibial tuberosity via patellar ligament.",
        "primary_actions": "Extends the leg at the knee and flexes the thigh at the hip.",
        "secondary_actions": None,
        "innervation": "Femoral nerve (L2-L4).",
        "blood_supply": "Lateral femoral circumflex artery.",
        "synergistic_muscles": ["Vastus lateralis", "Vastus medialis", "Vastus intermedius"],
        "antagonistic_muscles": ["Biceps femoris", "Semitendinosus", "Semimembranosus"],
    },
    "gastrocnemius": {
        "common_names": ["Calf muscle"],
        "anatomical_location": "Superficial posterior compartment of the lower leg.",
        "origin": "Medial and lateral condyles of the femur.",
        "insertion": "Posterior calcaneus via the calcaneal (Achilles) tendon.",
        "primary_actions": "Plantarflexes the foot at the ankle and assists in flexing the knee.",
        "secondary_actions": None,
        "innervation": "Tibial nerve (S1-S2).",
        "blood_supply": "Sural arteries.",
        "synergistic_muscles": ["Soleus"],
        "antagonistic_muscles": ["Tibialis anterior"],
    },
    "soleus": {
        "common_names": ["Deep calf muscle"],
        "anatomical_location": "Posterior compartment of the lower leg, deep to gastrocnemius.",
        "origin": "Posterior head and shaft of fibula and soleal line of tibia.",
        "insertion": "Posterior calcaneus via the calcaneal (Achilles) tendon.",
        "primary_actions": "Plantarflexes the foot at the ankle; important for standing posture.",
        "secondary_actions": None,
        "innervation": "Tibial nerve (S1-S2).",
        "blood_supply": "Posterior tibial and fibular arteries.",
        "synergistic_muscles": ["Gastrocnemius"],
        "antagonistic_muscles": ["Tibialis anterior"],
    },
    "tibialis anterior": {
        "common_names": ["Shin muscle"],
        "anatomical_location": "Anterior compartment of the lower leg.",
        "origin": "Lateral condyle and upper lateral surface of tibia.",
        "insertion": "Medial cuneiform and base of first metatarsal.",
        "primary_actions": "Dorsiflexes and inverts the foot.",
        "secondary_actions": None,
        "innervation": "Deep fibular (peroneal) nerve (L4-L5).",
        "blood_supply": "Anterior tibial artery.",
        "synergistic_muscles": ["Extensor hallucis longus", "Extensor digitorum longus"],
        "antagonistic_muscles": ["Gastrocnemius", "Soleus"],
    },
    "gluteus maximus": {
        "common_names": ["Glutes"],
        "anatomical_location": "Superficial gluteal region.",
        "origin": "Posterior ilium, sacrum, coccyx, and sacrotuberous ligament.",
        "insertion": "Iliotibial tract and gluteal tuberosity of femur.",
        "primary_actions": "Extends and laterally rotates the thigh at the hip.",
        "secondary_actions": None,
        "innervation": "Inferior gluteal nerve (L5-S2).",
        "blood_supply": "Inferior and superior gluteal arteries.",
        "synergistic_muscles": ["Biceps femoris", "Semitendinosus"],
        "antagonistic_muscles": ["Iliopsoas", "Rectus femoris"],
    },
}

SAFETY_GUIDELINES_DATA = [
    {
        "code": "chest_pain",
        "severity": "emergency",
        "title": "Chest Pain or Pressure",
        "keywords": ["chest pain", "chest pressure", "crushing chest", "chest tightness"],
        "guidance_text": "Chest pain or pressure requires urgent medical evaluation. Call 112 (India) or local emergency services.",
        "emergency_number_india": "112",
        "stop_workflow": True,
        "source_reference": "Standard Emergency Triage Red-Flag Guidance",
    },
    {
        "code": "breathing",
        "severity": "emergency",
        "title": "Severe Difficulty Breathing",
        "keywords": ["difficulty breathing", "shortness of breath", "cannot breathe", "can't breathe"],
        "guidance_text": "Severe difficulty breathing is a medical emergency. Call 112 (India) or local emergency services.",
        "emergency_number_india": "112",
        "stop_workflow": True,
        "source_reference": "Standard Emergency Triage Red-Flag Guidance",
    },
    {
        "code": "cauda_equina",
        "severity": "emergency",
        "title": "Loss of Bladder or Bowel Control with Back Pain",
        "keywords": ["loss of bladder", "loss of bowel", "saddle numbness", "bowel incontinence", "bladder incontinence"],
        "guidance_text": "Back pain accompanied by new bladder or bowel control loss requires immediate emergency evaluation.",
        "emergency_number_india": "112",
        "stop_workflow": True,
        "source_reference": "Standard Spine Red-Flag Guidance",
    },
]

EXERCISES_DATA = [
    ("Bench press", "Resistance Training", "Horizontal pressing movement involving shoulder horizontal adduction and elbow extension."),
    ("Shoulder press", "Resistance Training", "Overhead pressing movement involving shoulder abduction/flexion and elbow extension."),
    ("Bicep curls", "Resistance Training", "Elbow flexion movement targeting anterior upper arm flexors."),
    ("Deadlifts", "Resistance Training", "Hip-hinge lifting movement engaging posterior chain, gluteals, hamstrings, and spinal stabilizers."),
    ("Running", "Cardiovascular / Locomotion", "Cyclical gait activity involving repetitive hip, knee, and ankle loading."),
]


def _infer_region(name: str, bounds: list[list[float]]) -> str:
    n = name.lower()
    cy = (bounds[0][1] + bounds[1][1]) / 2
    cx = abs((bounds[0][0] + bounds[1][0]) / 2)
    if re.search(r"skull|crani|frontal|parietal|temporal|occipital|mandible|maxilla|eye|ear|neck|cervical|brain", n):
        return "head_neck"
    if re.search(r"clavicle|scapula|humerus|radius|ulna|deltoid|biceps brachii|triceps brachii|brachialis|hand|wrist|forearm|shoulder|arm|elbow", n):
        return "upper_limb"
    if re.search(r"femur|patella|tibia|fibula|quadriceps|rectus femoris|vastus|hamstring|biceps femoris|gluteus|gastrocnemius|soleus|tibialis|thigh|knee|calf|ankle|foot|leg", n):
        return "lower_limb"
    if re.search(r"rib|sternum|thorac|pectoral|latissimus|trapezius|diaphragm|heart|lung|trachea|chest|back", n):
        return "thorax_back"
    if re.search(r"pelvis|ilium|ischium|pubis|sacrum|psoas|iliacus|liver|stomach|spleen|pancreas|kidney|bladder|abdom", n):
        return "abdomen_pelvis"
    if cy > 1.45:
        return "head_neck"
    if cy < 0.82:
        return "lower_limb"
    if cx > 0.19 and cy > 0.85:
        return "upper_limb"
    if cy > 1.1:
        return "thorax_back"
    return "abdomen_pelvis"


def seed_database(atlas_path: Path | None = None) -> dict[str, int]:
    Base.metadata.create_all(bind=engine)
    db: Session = SessionLocal()
    try:
        # 1. Systems
        for sys_id, name, color, desc in SYSTEMS_DATA:
            if not db.get(AnatomicalSystem, sys_id):
                db.add(AnatomicalSystem(id=sys_id, name=name, color=color, description=desc))
        db.flush()

        # 2. Sources
        source_map: dict[str, KnowledgeSource] = {}
        for src in SOURCES_DATA:
            existing = db.query(KnowledgeSource).filter_by(short_name=src["short_name"]).first()
            if not existing:
                existing = KnowledgeSource(**src)
                db.add(existing)
                db.flush()
            source_map[src["short_name"]] = existing

        # 3. Male Atlas Structures
        path = atlas_path or Path("public/models/atlas.json")
        atlas = json.loads(path.read_text(encoding="utf-8"))
        bp3d_id = source_map["BodyParts3D"].id

        existing_ids = {r[0] for r in db.query(AnatomicalStructure.id).all()}
        added_structures = 0
        all_parts = atlas.get("parts", [])
        for part in all_parts:
            pid = part["id"]
            if pid in existing_ids:
                continue
            region = _infer_region(part["name"], part["bounds"])
            stype = "muscle" if part["system"] == "muscular" else part["system"]
            db.add(
                AnatomicalStructure(
                    id=pid,
                    name=part["name"],
                    concept_id=part["conceptId"],
                    system_id=part["system"],
                    body_region=region,
                    structure_type=stype,
                    mesh_id=pid,
                    selection_available=True,
                    model_sex="male",
                    source_id=bp3d_id,
                )
            )
            added_structures += 1
        db.flush()

        # 4. MuscleDetails from OpenStax A&P 2e
        added_muscles = 0
        muscular_parts = db.query(AnatomicalStructure).filter_by(system_id="muscular").all()
        existing_md = {r[0] for r in db.query(MuscleDetail.structure_id).all()}
        for mp in muscular_parts:
            if mp.id in existing_md:
                continue
            lower_name = mp.name.lower()
            for key, info in MUSCLE_REFERENCE.items():
                if key in lower_name:
                    db.add(
                        MuscleDetail(
                            structure_id=mp.id,
                            muscle_name=mp.name,
                            common_names=info["common_names"],
                            anatomical_location=info["anatomical_location"],
                            origin=info["origin"],
                            insertion=info["insertion"],
                            primary_actions=info["primary_actions"],
                            secondary_actions=info["secondary_actions"],
                            innervation=info["innervation"],
                            blood_supply=info["blood_supply"],
                            synergistic_muscles=info["synergistic_muscles"],
                            antagonistic_muscles=info["antagonistic_muscles"],
                            source_references=["OpenStax Anatomy and Physiology 2e (CC BY 4.0)"],
                        )
                    )
                    added_muscles += 1
                    break

        # 5. Exercises & Relationships
        openstax_id = source_map["OpenStax_AP2e"].id
        for ex_name, cat, notes in EXERCISES_DATA:
            ex = db.query(Exercise).filter_by(name=ex_name).first()
            if not ex:
                ex = Exercise(name=ex_name, category=cat, biomechanical_notes=notes, source_id=openstax_id)
                db.add(ex)
                db.flush()

        # Link exercises to matching muscles if not yet linked
        if db.query(ExerciseMuscleRelationship).count() == 0:
            ex_map = {e.name: e.id for e in db.query(Exercise).all()}
            links = [
                ("Bench press", "pectoralis major", "primary"),
                ("Bench press", "triceps brachii", "secondary"),
                ("Bench press", "deltoid", "secondary"),
                ("Shoulder press", "deltoid", "primary"),
                ("Shoulder press", "triceps brachii", "secondary"),
                ("Bicep curls", "biceps brachii", "primary"),
                ("Deadlifts", "gluteus maximus", "primary"),
                ("Deadlifts", "latissimus dorsi", "stabilizer"),
                ("Running", "rectus femoris", "primary"),
                ("Running", "gastrocnemius", "primary"),
                ("Running", "soleus", "primary"),
                ("Running", "tibialis anterior", "secondary"),
            ]
            for ex_name, muscle_kw, role in links:
                ex_id = ex_map.get(ex_name)
                if not ex_id:
                    continue
                matches = [m for m in muscular_parts if muscle_kw in m.name.lower()]
                for m in matches[:4]:
                    db.add(ExerciseMuscleRelationship(exercise_id=ex_id, structure_id=m.id, involvement_role=role))

        # 6. Safety Guidelines
        for sg in SAFETY_GUIDELINES_DATA:
            if not db.query(SafetyGuideline).filter_by(code=sg["code"]).first():
                db.add(SafetyGuideline(**sg))

        db.commit()
        return {
            "added_structures": added_structures,
            "total_structures": db.query(AnatomicalStructure).count(),
            "added_muscle_details": added_muscles,
        }
    finally:
        db.close()


if __name__ == "__main__":
    result = seed_database()
    print("Seed complete:", result)
