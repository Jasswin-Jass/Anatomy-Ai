import { flushSync } from 'react-dom';
import { registerAtlasTools } from './agent-tools';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Info,
  Layers3,
  ListChecks,
  Pause,
  RotateCcw,
  RotateCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Sheet, SheetContent, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import {
  Combobox,
  ComboboxInput,
  ComboboxContent,
  ComboboxList,
  ComboboxItem,
  ComboboxEmpty,
} from '@/components/ui/combobox';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import AnatomyScene from './scene';
import {
  SYSTEMS,
  defaultVisible,
  edition,
  edition_,
  systemName,
  term,
  type Atlas,
  type Concept,
  type SceneState,
  type Sex,
  type SystemId,
  type View,
} from './anatomy';
import { direction, fold, say, type Language } from './i18n';
import { BODY_REGIONS, inferBodyRegion, type BodyRegionId } from './regions';
import { PainEducationPanel } from './components/PainEducationPanel';
import { ConsentModal } from './components/ConsentModal';

const initial = (sex: Sex): SceneState => ({
  explode: 0,
  visible: defaultVisible(sex),
  selected: [],
  isolate: false,
  view: 'three-quarter',
  rotate: false,
  reset: 0,
});

export default function Home() {
  // Male reference anatomy is the primary model for this phase.
  const sex: Sex = 'male';
  const language: Language = 'en';
  const t = (phrase: Parameters<typeof say>[1]) => say(language, phrase);
  const name = (text: string) => term(text, language);
  const rtl = false;

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = direction(language);
  }, [language]);

  const [atlas, setAtlas] = useState<Atlas | null>(null);
  const [state, setState] = useState(() => initial('male'));
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [panel, setPanel] = useState<'layers' | 'search' | 'pain' | null>(null);
  const [rightTab, setRightTab] = useState<'details' | 'pain'>('details');
  const [about, setAbout] = useState(false);
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<Concept | null>(null);
  const [multiSelect, setMultiSelect] = useState(true);
  const [regionFilter, setRegionFilter] = useState<BodyRegionId>('all');
  const [consentGiven, setConsentGiven] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);

  const source = edition_(sex, language);
  const shiftHeld = useRef(false);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Shift' || e.key === 'Control') shiftHeld.current = true;
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'Shift' || e.key === 'Control') shiftHeld.current = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  useEffect(() => {
    const abort = new AbortController();
    setProgress(0);
    setError('');
    setAtlas(null);
    setChosen(null);
    setPanel(null);
    setQuery('');
    setState(initial('male'));
    fetch(edition('male').manifest, { signal: abort.signal })
      .then((r) => {
        if (!r.ok) throw new Error(say(language, 'catalogueError'));
        return r.json();
      })
      .then((data) => setAtlas(data as Atlas))
      .catch((e) => {
        if (e.name !== 'AbortError') setError(e.message);
      });
    return () => abort.abort();
  }, [language]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        setPanel('search');
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  const parts = useMemo(() => new Map(atlas?.parts.map((p) => [p.id, p])), [atlas]);

  const partRegions = useMemo(() => {
    const map = new Map<string, Exclude<BodyRegionId, 'all'>>();
    atlas?.parts.forEach((p) => map.set(p.id, inferBodyRegion(p)));
    return map;
  }, [atlas]);

  const counts = useMemo(
    () =>
      Object.fromEntries(
        SYSTEMS.map((s) => [
          s.id,
          atlas?.parts.filter(
            (p) =>
              p.system === s.id &&
              (regionFilter === 'all' || partRegions.get(p.id) === regionFilter)
          ).length ?? 0,
        ])
      ),
    [atlas, regionFilter, partRegions]
  );

  const activeSystems = SYSTEMS.filter((s) => counts[s.id] > 0);
  const selectedParts = state.selected
    .map((id) => parts.get(id))
    .filter((p): p is NonNullable<typeof p> => !!p);

  const visibleCount =
    atlas?.parts.filter((p) =>
      state.isolate
        ? state.selected.includes(p.id)
        : state.visible.includes(p.system) || state.selected.includes(p.id)
    ).length ?? 0;

  const results = useMemo(() => {
    if (!atlas) return [];
    const termStr = query.toLowerCase().trim();
    if (!termStr) {
      return ['biceps brachii', 'deltoid', 'pectoralis major', 'rectus femoris', 'gastrocnemius', 'trapezius', 'heart', 'liver']
        .map((n) => atlas.concepts.find((c) => c.name.toLowerCase().includes(n)))
        .filter((x): x is Concept => !!x);
    }
    const folded = fold(termStr);
    return atlas.concepts
      .filter((c) => {
        const matchesText =
          c.name.toLowerCase().includes(termStr) ||
          c.id.toLowerCase().includes(termStr) ||
          fold(name(c.name)).includes(folded);
        if (!matchesText) return false;
        if (regionFilter === 'all') return true;
        return c.elements.some((elId) => partRegions.get(elId) === regionFilter);
      })
      .sort((a, b) => a.name.length - b.name.length)
      .slice(0, 80);
  }, [atlas, query, language, regionFilter, partRegions]);

  const choose = (c: Concept) => {
    setChosen(c);
    setState((s) => {
      const useMulti = multiSelect || shiftHeld.current;
      const nextSelected = useMulti
        ? Array.from(new Set([...s.selected, ...c.elements]))
        : c.elements;
      return { ...s, selected: nextSelected, isolate: false, rotate: false };
    });
    setPanel(null);
  };

  useEffect(() => {
    if (!atlas) return;
    return registerAtlasTools(atlas, (c) => flushSync(() => choose(c)));
  }, [atlas, multiSelect]);

  const choosePart = (id: string) => {
    const p = parts.get(id);
    if (!p) return;
    setChosen({ id: p.conceptId, name: p.name, elements: [id] });
    setState((s) => {
      const useMulti = multiSelect || shiftHeld.current;
      let nextSelected: string[];
      if (useMulti) {
        nextSelected = s.selected.includes(id)
          ? s.selected.filter((x) => x !== id)
          : [...s.selected, id];
      } else {
        nextSelected = s.selected.length === 1 && s.selected[0] === id ? [] : [id];
      }
      return { ...s, selected: nextSelected, isolate: false, rotate: false };
    });
    setPanel(null);
  };

  const deselectPart = (id: string) => {
    setState((s) => ({
      ...s,
      selected: s.selected.filter((x) => x !== id),
      isolate: s.selected.length <= 1 ? false : s.isolate,
    }));
  };

  const clearSelection = () => {
    setState((s) => ({ ...s, selected: [], isolate: false }));
    setChosen(null);
  };

  const toggle = (id: SystemId) => {
    setState((s) => ({
      ...s,
      selected: [],
      isolate: false,
      visible: s.visible.includes(id) ? s.visible.filter((x) => x !== id) : [...s.visible, id],
    }));
  };

  const reset = () => {
    setState((s) => ({ ...initial('male'), reset: s.reset + 1 }));
    setChosen(null);
    setPanel(null);
    setRegionFilter('all');
  };

  const openPanel = (next: 'layers' | 'search' | 'pain') => {
    setPanel((p) => (p === next ? null : next));
  };

  return (
    <main className="studio">
      {atlas && (
        <AnatomyScene
          atlas={atlas}
          state={{ ...state, inspectorOpen: true }}
          onSelect={choosePart}
          onProgress={(n) => {
            setProgress(n);
            if (n === 100) setError('');
          }}
          onError={setError}
        />
      )}
      <div className="vignette" />

      {/* Header / Identity */}
      <header className="identity">
        <div className="eyebrow">
          <span className="status-dot" /> ANATOMY AI · EDUCATIONAL 3D PLATFORM
        </div>
        <h1>
          Anatomy Ai
          <Badge variant="outline" className="edition">
            3D + AI
          </Badge>
        </h1>
        <div className="identity-meta">
          {atlas ? atlas.parts.length.toLocaleString('en') : '—'} {t('pieces')} <span>·</span>{' '}
          {source.dataset}
        </div>
        <div className="anatomy-choice">
          <Select
            value="male"
            onValueChange={(val) => {
              if (val === 'female') setAbout(true);
            }}
          >
            <SelectTrigger aria-label={t('referenceBodyLabel')}>
              <span>Male Reference Anatomy (Primary)</span>
            </SelectTrigger>
            <SelectContent className="anatomy-choice-menu">
              <SelectItem value="male">Male Reference Anatomy (Active)</SelectItem>
              <SelectItem value="female" disabled>
                Female Anatomy Model — Coming in a Future Update
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </header>

      {/* Top Navigation & Actions */}
      <nav className="top-actions" aria-label={t('explorerPanels')}>
        <Button
          variant="ghost"
          className={multiSelect ? 'active border-teal-400/50 text-teal-300' : ''}
          onClick={() => setMultiSelect((m) => !m)}
          title="Toggle multi-muscle selection"
        >
          <ListChecks size={16} />
          <span>{multiSelect ? 'Multi-Select: ON' : 'Single Select'}</span>
        </Button>

        <Button
          variant="ghost"
          onClick={() => {
            setRightTab('pain');
            setPanel('pain');
          }}
          className={rightTab === 'pain' ? 'active' : ''}
        >
          <Sparkles size={16} />
          <span>Pain Education</span>
        </Button>

        <Button
          variant="ghost"
          className={panel === 'search' ? 'active' : ''}
          onClick={() => openPanel('search')}
          aria-label={t('searchAnatomy')}
        >
          <Search size={16} />
          <span>{t('findStructure')}</span>
          <kbd>/</kbd>
        </Button>

        <Button
          variant="ghost"
          className="icon-button"
          aria-label={t('aboutThisAtlas')}
          onClick={() => {
            setPanel(null);
            setAbout(true);
          }}
        >
          <Info size={18} />
        </Button>
      </nav>

      {/* Left Panel: Systems & Regions */}
      <section
        className={`layers-panel glass ${panel === 'layers' ? 'mobile-open' : ''}`}
        aria-label={t('anatomicalLayers')}
      >
        <div className="panel-heading">
          <span>{t('systems')}</span>
          <Button
            variant="ghost"
            className="mobile-only icon-button"
            onClick={() => setPanel(null)}
            aria-label={t('closeSystems')}
          >
            <X size={18} />
          </Button>
          <Badge variant="secondary" className="desktop-only small-number">
            {activeSystems.length}
          </Badge>
        </div>

        {/* Body Region Navigation */}
        <div className="region-pills" aria-label="Anatomical region navigation">
          {BODY_REGIONS.map((reg) => (
            <button
              key={reg.id}
              type="button"
              onClick={() => setRegionFilter(reg.id)}
              className={`region-pill ${regionFilter === reg.id ? 'active' : ''}`}
            >
              {reg.label}
            </button>
          ))}
        </div>

        <div className="layer-presets">
          <Button
            variant="ghost"
            aria-pressed={activeSystems.every((x) => state.visible.includes(x.id))}
            onClick={() =>
              setState((s) => ({
                ...s,
                selected: [],
                isolate: false,
                visible: activeSystems.map((x) => x.id),
              }))
            }
          >
            {t('presetAll')}
          </Button>
          <Button
            variant="ghost"
            aria-pressed={state.visible.length === 1 && state.visible[0] === 'muscular'}
            onClick={() =>
              setState((s) => ({ ...s, selected: [], isolate: false, visible: ['muscular'] }))
            }
          >
            Muscles
          </Button>
          <Button
            variant="ghost"
            aria-pressed={state.visible.length === 1 && state.visible[0] === 'skeletal'}
            onClick={() =>
              setState((s) => ({ ...s, selected: [], isolate: false, visible: ['skeletal'] }))
            }
          >
            {t('presetSkeleton')}
          </Button>
        </div>

        <div className="system-list">
          {activeSystems.map((s) => (
            <div
              className={`system-row ${state.visible.includes(s.id) ? 'enabled' : ''}`}
              key={s.id}
            >
              <Button
                variant="ghost"
                className="system-name"
                title={`${t('showOnly')} ${systemName(s.id, language)}`}
                onClick={() =>
                  setState((v) => ({ ...v, visible: [s.id], isolate: false, selected: [] }))
                }
              >
                <span className="system-dot" style={{ background: s.color }} />
                {systemName(s.id, language)}
                <span className="system-count">{counts[s.id]}</span>
              </Button>
              <Switch
                checked={state.visible.includes(s.id)}
                onCheckedChange={() => toggle(s.id)}
                aria-label={`${t('show')} ${systemName(s.id, language)}`}
              />
            </div>
          ))}
        </div>

        <div className="panel-foot">
          <span>
            {visibleCount.toLocaleString('en')} {t('piecesVisible')}
          </span>
          <Button
            variant="ghost"
            onClick={() => setState((s) => ({ ...s, visible: [], selected: [], isolate: false }))}
          >
            {t('hideAll')}
          </Button>
        </div>
      </section>

      {/* Search Panel */}
      {panel === 'search' && (
        <section className="search-panel glass" aria-label={t('findAnatomy')}>
          <div className="panel-heading">
            <span>{t('findStructure')}</span>
            <Button
              variant="ghost"
              className="icon-button"
              onClick={() => setPanel(null)}
              aria-label={t('closeSearch')}
            >
              <X size={18} />
            </Button>
          </div>
          <Combobox<Concept>
            items={results}
            value={null}
            onValueChange={(value) => {
              if (value) choose(value);
            }}
            inputValue={query}
            onInputValueChange={setQuery}
            itemToStringLabel={(c) => name(c.name)}
            filter={null}
            open
            onOpenChange={(open) => {
              if (!open) setPanel(null);
            }}
          >
            <ComboboxInput
              autoFocus
              placeholder="Biceps brachii, deltoid, femur..."
              aria-label={t('searchNamed')}
              showTrigger={false}
            />
            <ComboboxContent className="anatomy-search-results">
              <ComboboxEmpty>{t('noMatches')}</ComboboxEmpty>
              <ComboboxList>
                {(c: Concept) => (
                  <ComboboxItem key={c.id} value={c}>
                    <span className="search-result-name">{name(c.name)}</span>
                    <span className="small-number">
                      {c.elements.length} {c.elements.length === 1 ? t('piece') : t('pieces_plural')}
                    </span>
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
          <p className="search-note">
            {multiSelect
              ? 'Multi-select is ON: selecting a result adds it to your selection.'
              : query
              ? t('searchHintTyping')
              : t('searchHintEmpty')}
          </p>
        </section>
      )}

      {/* Right Panel: Structure Details + Pain Education & AI Assistant */}
      <div className={panel === 'pain' ? 'contents [&>.right-studio-panel]:mobile-open' : 'contents'}>
        <PainEducationPanel
          selectedParts={selectedParts}
          isolate={state.isolate}
          sex={sex}
          activeTab={rightTab}
          onTabChange={setRightTab}
          onDeselectPart={deselectPart}
          onClearSelection={clearSelection}
          onToggleIsolate={() => setState((s) => ({ ...s, isolate: !s.isolate, explode: 0 }))}
          consentGiven={consentGiven}
          onRequestConsent={() => setConsentOpen(true)}
          onFocusPart={(id) => {
            const p = parts.get(id);
            if (p) {
              setChosen({ id: p.conceptId, name: p.name, elements: [id] });
              setRightTab('details');
            }
          }}
        />
      </div>

      {/* Camera Controls */}
      <nav className="view-controls glass" aria-label={t('cameraControls')}>
        {(['three-quarter', 'front', 'side', 'back'] as View[]).map((v, i) => (
          <Button
            variant="ghost"
            key={v}
            className={state.view === v ? 'active' : ''}
            aria-pressed={state.view === v}
            disabled={state.explode > 0.8 && v !== 'front'}
            onClick={() =>
              setState((s) => ({ ...s, view: v, reset: s.reset + 1, rotate: false }))
            }
            title={t(
              (['viewThreeQuarter', 'viewFront', 'viewSide', 'viewBack'] as const)[i]
            )}
          >
            <span>{['¾', 'F', 'S', 'B'][i]}</span>
          </Button>
        ))}
        <i />
        <Button
          variant="ghost"
          disabled={state.explode >= 0.4}
          aria-label={state.rotate ? t('pauseRotation') : t('rotateBody')}
          title={t('autoRotate')}
          className={state.rotate ? 'active' : ''}
          onClick={() => setState((s) => ({ ...s, rotate: !s.rotate }))}
        >
          {state.rotate ? <Pause size={17} /> : <RotateCw size={18} />}
        </Button>
        <Button variant="ghost" aria-label={t('resetView')} title={t('reset')} onClick={reset}>
          <RotateCcw size={17} />
        </Button>
      </nav>

      <div className="scene-caption">
        <span className="caption-line" />
        <span>
          {state.isolate
            ? chosen
              ? name(chosen.name)
              : t('selectedStructure')
            : state.explode > 0.95
            ? t('inventory')
            : state.explode > 0.05
            ? t('separated')
            : source.caption}
        </span>
        <span className="caption-line" />
      </div>

      {/* Bottom Dock */}
      <div className="bottom-dock glass">
        <Button
          variant="ghost"
          className="mobile-only dock-layers"
          onClick={() => openPanel('layers')}
          aria-label="Open system layers"
        >
          <Layers3 size={18} />
          <span>{t('systems')}</span>
        </Button>
        <div className="explode-control">
          <div className="explode-label">
            <label id="explode-label">{t('explode')}</label>
            <output>
              {Math.round(state.explode * 100)}
              <span>%</span>
            </output>
          </div>
          <Slider
            aria-labelledby="explode-label"
            min={0}
            max={100}
            step={1}
            value={[state.explode * 100]}
            onValueChange={(v) =>
              setState((s) => ({
                ...s,
                explode: (Array.isArray(v) ? v[0] : v) / 100,
                view: (Array.isArray(v) ? v[0] : v) > 80 ? 'front' : s.view,
                rotate: false,
              }))
            }
          />
          <div className="slider-endpoints">
            <span>{t('assembled')}</span>
            <span>{t('everyPiece')}</span>
          </div>
        </div>
        <Button
          variant="ghost"
          className="mobile-only dock-layers"
          onClick={() => {
            setRightTab('pain');
            openPanel('pain');
          }}
          aria-label="Open AI Pain Guide"
        >
          <Sparkles size={18} />
          <span>AI Guide</span>
        </Button>
        <Button
          variant="ghost"
          className="dock-reset"
          onClick={reset}
          aria-label={t('assembleReset')}
        >
          <RotateCcw size={18} />
          <span>{t('reset')}</span>
        </Button>
      </div>

      {/* Footer with 3D Model Disclaimer */}
      <footer className="studio-footer">
        <span>
          The displayed anatomy is a reference model. Individual human anatomy varies. Selecting a
          muscle or body structure does not identify the source of pain.
        </span>
        <Button
          variant="ghost"
          onClick={() => {
            setPanel(null);
            setAbout(true);
          }}
        >
          {t('sourceCredits')} <ArrowUpRight size={12} />
        </Button>
      </footer>

      {progress < 100 && !error && (
        <div className="loading glass" role="status">
          <Activity size={18} />
          <div>
            <strong>{t('preparing')}</strong>
            <span>
              {progress}% · {t('loadingBody')} {source.label.toLowerCase()} {t('reference')}
            </span>
            <div className="loading-track">
              <i style={{ width: `${progress}%` }} />
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="loading glass error" role="alert">
          <p>{error}</p>
          <Button variant="ghost" onClick={() => location.reload()}>
            {t('reloadViewer')}
          </Button>
        </div>
      )}

      {/* Consent Modal */}
      <ConsentModal
        open={consentOpen}
        onAccept={() => {
          setConsentGiven(true);
          setConsentOpen(false);
        }}
        onCancel={() => setConsentOpen(false)}
      />

      {/* About & Disclaimers Sheet */}
      <Sheet open={about} onOpenChange={setAbout}>
        <SheetContent className="about-sheet glass">
          <div className="eyebrow">{t('sourceScope')}</div>
          <SheetTitle className="structure-title">About Anatomy AI</SheetTitle>
          <SheetDescription>
            Educational 3D anatomy and pain-education platform powered by BodyParts3D and local
            MedGemma AI.
          </SheetDescription>
          <div className="about-copy">
            <p>
              <strong>Educational &amp; Medical Disclaimer:</strong> Anatomy AI is an educational
              and informational platform. It is not a medical diagnostic tool and does not provide
              professional medical advice. Information generated by AI may be incomplete or
              inaccurate. Always consult a qualified healthcare professional for medical concerns.
            </p>
            <p>
              <strong>Male Reference Model &amp; Female Model Roadmap:</strong> The currently
              available 3D model represents male reference anatomy ({source.dataset}). General
              anatomical information may be relevant to female users, but sex-specific anatomy is
              not fully represented.{' '}
              <span className="text-teal-300">
                Female Anatomy Model — Coming in a Future Update.
              </span>
            </p>
            <p>{source.summary}</p>
            <h3>{t('sourceHeading')}</h3>
            <p>{source.credit}</p>
            <a href={source.licence} target="_blank" rel="noreferrer">
              {t('datasetLicense')} <ArrowUpRight size={14} />
            </a>
            <a href={source.download} target="_blank" rel="noreferrer">
              {t('originalGeometry')} <ArrowUpRight size={14} />
            </a>
            {source.publication && (
              <a href={source.publication} target="_blank" rel="noreferrer">
                {t('readPublication')} <ArrowUpRight size={14} />
              </a>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </main>
  );
}
