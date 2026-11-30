import type { Part } from './anatomy';

export type BodyRegionId =
  | 'all'
  | 'head_neck'
  | 'thorax_back'
  | 'upper_limb'
  | 'abdomen_pelvis'
  | 'lower_limb';

export const BODY_REGIONS: { id: BodyRegionId; label: string }[] = [
  { id: 'all', label: 'All Regions' },
  { id: 'head_neck', label: 'Head & Neck' },
  { id: 'thorax_back', label: 'Thorax & Back' },
  { id: 'upper_limb', label: 'Upper Limb' },
  { id: 'abdomen_pelvis', label: 'Abdomen & Pelvis' },
  { id: 'lower_limb', label: 'Lower Limb' },
];

export function inferBodyRegion(part: Pick<Part, 'name' | 'bounds'>): Exclude<BodyRegionId, 'all'> {
  const n = part.name.toLowerCase();
  const centerY = (part.bounds[0][1] + part.bounds[1][1]) / 2;
  const centerX = Math.abs((part.bounds[0][0] + part.bounds[1][0]) / 2);

  if (
    /skull|crani|frontal|parietal|temporal|occipital|sphenoid|ethmoid|mandible|maxilla|zygomatic|nasal|orbit|eye|ear|tongue|larynx|pharynx|hyoid|neck|cervical|sternocleidomastoid|trapezius|masseter|temporalis|facial|brain|cerebr|cerebell/.test(
      n
    )
  ) {
    return 'head_neck';
  }
  if (
    /clavicle|scapula|humerus|radius|ulna|carpal|metacarpal|phalan.*hand|scaphoid|lunate|triquetral|pisiform|trapezium|trapezoid|capitate|hamate|deltoid|biceps brachii|triceps brachii|brachialis|brachioradialis|pronator|supinator|flexor carpi|extensor carpi|rotator cuff|supraspinatus|infraspinatus|teres|subscapularis|coracobrachialis|hand|wrist|forearm|shoulder|arm|elbow|axill/.test(
      n
    )
  ) {
    return 'upper_limb';
  }
  if (
    /femur|patella|tibia|fibula|tarsal|metatarsal|calcaneus|talus|quadriceps|rectus femoris|vastus|hamstring|biceps femoris|semitendinosus|semimembranosus|sartorius|gracilis|adductor|gluteus|piriformis|gastrocnemius|soleus|tibialis|peroneus|fibularis|popliteus|plantaris|achilles|thigh|knee|calf|ankle|foot|toe|leg/.test(
      n
    )
  ) {
    return 'lower_limb';
  }
  if (
    /rib|sternum|thorac|pectoral|intercostal|serratus|latissimus|rhomboid|erector spinae|multifidus|diaphragm|heart|lung|trachea|bronch|esophag|breast|chest|back/.test(
      n
    )
  ) {
    return 'thorax_back';
  }
  if (
    /pelvis|pelvic|ilium|ischium|pubis|sacrum|coccyx|hip|psoas|iliacus|rectus abdominis|oblique|transversus abdominis|liver|stomach|spleen|pancreas|kidney|ureter|bladder|intestin|colon|uterus|ovary|prostate|testis|abdom/.test(
      n
    )
  ) {
    return 'abdomen_pelvis';
  }

  // Geometric fallback using Y-up meter coordinates of BodyParts3D
  if (centerY > 1.45) return 'head_neck';
  if (centerY < 0.82) return 'lower_limb';
  if (centerX > 0.19 && centerY > 0.85) return 'upper_limb';
  if (centerY > 1.1) return 'thorax_back';
  return 'abdomen_pelvis';
}
