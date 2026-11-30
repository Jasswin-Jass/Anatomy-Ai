export type Language = 'en';
export const LANGUAGES: { id: Language; label: string; direction: 'ltr' }[] = [
  { id: 'en', label: 'English', direction: 'ltr' },
];
export const direction = (_language: Language = 'en') => 'ltr' as const;

const TEXT = {
  title: { en: 'Anatomy Ai' },
  eyebrow: { en: 'INTERACTIVE ANATOMY' },
  pieces: { en: 'modeled pieces' },
  referenceBody: { en: 'reference body' },
  referenceBodyLabel: { en: 'Reference body' },
  language: { en: 'Language' },

  findStructure: { en: 'Find a structure' },
  searchAnatomy: { en: 'Search anatomy' },
  findAnatomy: { en: 'Find anatomy' },
  searchNamed: { en: 'Search named anatomical structures' },
  searchPlaceholder: { en: 'Heart, femur, cranial nerve…' },
  closeSearch: { en: 'Close search' },
  noMatches: { en: 'No structures match your search.' },
  searchHintEmpty: { en: 'Start with a major organ, or search every named structure.' },
  searchHintTyping: { en: 'Showing up to 80 matches. Refine your search to find smaller structures.' },
  piece: { en: 'piece' },
  pieces_plural: { en: 'pieces' },

  systems: { en: 'Systems' },
  anatomicalLayers: { en: 'Anatomical layers' },
  openLayers: { en: 'Open system layers' },
  closeSystems: { en: 'Close systems' },
  presetAll: { en: 'All' },
  presetSkeleton: { en: 'Skeleton' },
  presetOrgans: { en: 'Organs' },
  showOnly: { en: 'Show only' },
  show: { en: 'Show' },
  piecesVisible: { en: 'pieces visible' },
  hideAll: { en: 'Hide all' },

  cameraControls: { en: 'Camera controls' },
  explorerPanels: { en: 'Explorer panels' },
  viewThreeQuarter: { en: 'three-quarter view' },
  viewFront: { en: 'front view' },
  viewSide: { en: 'side view' },
  viewBack: { en: 'back view' },
  autoRotate: { en: 'Auto rotate' },
  rotateBody: { en: 'Rotate body' },
  pauseRotation: { en: 'Pause rotation' },
  reset: { en: 'Reset' },
  resetView: { en: 'Reset view and layers' },
  assembleReset: { en: 'Assemble and reset' },

  explode: { en: 'Explode anatomy' },
  assembled: { en: 'Assembled' },
  everyPiece: { en: 'Every piece' },
  inventory: { en: 'ANATOMICAL INVENTORY' },
  separated: { en: 'SEPARATED STRUCTURES' },
  selectedStructure: { en: 'SELECTED STRUCTURE' },

  dragToOrbit: { en: 'Drag to orbit' },
  dragToPan: { en: 'Drag to pan' },
  pinchToZoom: { en: 'Pinch to zoom' },
  tapToInspect: { en: 'Tap to inspect' },

  anatomy: { en: 'ANATOMY' },
  atlasReference: { en: 'Atlas reference' },
  selectedPieces: { en: 'Selected pieces' },
  includedStructures: { en: 'Included structures' },
  andMore: { en: 'more modeled pieces.' },
  and: { en: 'And' },
  systemOverview: { en: 'System overview · structure identified from source anatomy' },
  isolate: { en: 'Isolate structure' },
  showSurrounding: { en: 'Show surrounding anatomy' },
  clearSelection: { en: 'Clear selection' },
  viewSource: { en: 'View anatomical source' },

  aboutThisAtlas: { en: 'About this atlas' },
  sourceScope: { en: 'SOURCE & SCOPE' },
  aboutTitle: { en: 'A body, revealed.' },
  aboutIntro: { en: 'Explore the adult' },
  aboutIntroFrom: { en: 'reference anatomy from' },
  shared: {
    en: 'Named concepts can contain multiple pieces; each source mesh is rendered once.',
  },
  caveat: {
    en: 'Colors and system groupings are designed for exploration. The geometry is simplified for the web, and short explanations provide general educational context. This is an anatomical reference, not a diagnostic or surgical tool.',
  },
  sourceHeading: { en: 'Source' },
  datasetLicense: { en: 'Dataset license' },
  originalGeometry: { en: 'Original geometry & metadata' },
  readPublication: { en: 'Read the source publication' },
  sourceCredits: { en: 'Source & credits' },

  preparing: { en: 'Preparing the anatomy' },
  loadingBody: { en: 'Loading' },
  reference: { en: 'reference anatomy' },
  reloadViewer: { en: 'Reload viewer' },
  catalogueError: { en: 'The anatomy catalogue could not be loaded.' },
} as const;

export type Phrase = keyof typeof TEXT;
export const say = (_language: Language, phrase: Phrase) => TEXT[phrase].en;

export const fold = (text: string) => text.toLowerCase().trim();
