import { useEffect, useMemo, useRef, useState } from 'react';
import type { BodyInput, BodyModel } from '@choudo/core/domain/body';
import {
  fitAllSizes,
  type Anchor,
  type GarmentFit,
  type GarmentOdds,
  type PreferenceSpec,
  type UnderLayer,
} from '@choudo/core/domain/fit';
import { catalogueFor, categoriesIn, normalizeGarment, type CatalogueScope, type Garment, type GarmentCategory } from '@choudo/core/domain/garments';
import { modelNeeds, type BodyRecord } from '@choudo/core/domain/sizes';
import { catalogueToggle, emptyCategoryText } from '@choudo/core/ui-logic/catalogueText';
import { AskHeight } from '../components/AskHeight';
import { FitAnswer } from '../components/FitAnswer';
import { FitSheet } from '../components/FitSheet';
import { GarmentCarousel } from '../components/GarmentCarousel';
import { HEAD_KINDS, HEAD_NAME, type HeadKind } from '@choudo/core/ui-logic/components/Mannequin/heads';
import { MascotHeadIcon } from '../components/Mannequin/MascotHead';
import { Mannequin, type WornGarment } from '../components/Mannequin/Mannequin';
import type { View } from '@choudo/core/ui-logic/components/Mannequin/view';
import { NameForm } from '../components/NameForm';
import { SegmentedControl } from '../components/SegmentedControl';
import { Sheet } from '../components/Sheet';
import { SizePicker } from '../components/SizePicker';
import { Stamp } from '../components/Stamp/Stamp';
import { useStampDrop } from '../components/Stamp/useStampDrop';
import { fittingHeadline, isJustRight } from '@choudo/core/ui-logic/fitText';
import { clickedByPointer, refocus } from '../focus';
import { hop } from '../motion';
import { makeId } from '@choudo/core/ui-logic/state/closet';
import { makeFitTest, predictionFor } from '@choudo/core/ui-logic/state/fitTests';
import { garmentOdds } from '@choudo/core/ui-logic/state/odds';
import { stampKey } from '@choudo/core/ui-logic/state/stampSeen';
import { defaultSize, resolveOutfit, wearGarment } from '@choudo/core/ui-logic/state/outfit';
import { measuredFileName, measuredJson, type ReadyMeasured } from '@choudo/core/ui-logic/state/measured';
import type { FitTestRecord, Outfit, StoredMeasured, UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { FitTestPanel, downloadFile } from './FitTestPanel';
import { MeasuredPanel } from './measured/MeasuredPanel';
import './FittingRoom.css';

interface FittingRoomProps {
  /** What the garments are fitted to; null until there's a height, which is asked for where the figure would be. */
  model: BodyModel | null;
  record: BodyRecord;
  onRecordChange: (record: BodyRecord) => void;
  /** Her height and weight as she gave them, which a fit test records; null when the weight was worked back. */
  body: BodyInput | null;
  /** How the user likes tops to fit. */
  preference: PreferenceSpec;
  units: UnitSystem;
  /** Every garment the app may show (`publicGarments`: no samples on the public site). */
  garments: readonly Garment[];
  /** Ids of the garments read from pasted links (Check tab), tagged "From your link". */
  fromLink?: ReadonlySet<string>;
  /** The outfit on the mannequin, as stored (may be stale; it's resolved here). */
  outfit: Outfit;
  onOutfitChange: (outfit: Outfit) => void;
  /** Show garments for the user's body type (plus unisex), or all of them. */
  catalogue: CatalogueScope;
  onCatalogueChange: (scope: CatalogueScope) => void;
  /** Save what's on the mannequin to the Closet under a name. */
  onSaveOutfit: (outfit: Outfit, name: string) => void;
  /** Default name for the next saved outfit, e.g. "Outfit 3". */
  nextOutfitName: string;
  onUnitsChange: (units: UnitSystem) => void;
  /** Back to the tab it was opened from. */
  onBack: () => void;
  onEditBody: () => void;
  /** The mascot head (a drawing choice, stored by App) and the picker's change. */
  head: HeadKind;
  onHeadChange: (head: HeadKind) => void;
  /** Present when Test mode is on. */
  testing?: {
    records: FitTestRecord[];
    /** The stored anchor, so a result says what the prediction was compared with. */
    anchor: Anchor | null;
    onAdd: (record: FitTestRecord) => void;
    onClear: () => void;
    /** Garments measured by hand in fit-test sessions (shown first, tagged "Measured"). */
    measured?: {
      list: readonly StoredMeasured[];
      ready: readonly ReadyMeasured[];
      onSave: (entry: StoredMeasured) => void;
      onDelete: (garmentId: string) => void;
      /** Clear the body, fit style and fit reference; keep measured garments and results. */
      onNextTester: () => void;
    };
  };
}

interface Slot {
  garment: Garment;
  size: string;
  fits: GarmentFit[];
  fit: GarmentFit;
  odds: GarmentOdds;
  recommended: string | null;
}

const CAROUSEL_LABEL: Record<GarmentCategory, string> = { top: 'Tops', bottom: 'Bottoms', onepiece: 'Dresses', outer: 'Jackets' };
const TAB_ORDER: readonly GarmentCategory[] = ['top', 'bottom', 'onepiece', 'outer'];
const TAB_LABEL: Record<GarmentCategory, string> = { top: 'Top', bottom: 'Bottom', onepiece: 'Dress', outer: 'Jacket' };

/** The way back and the units, with the room under them once there's a body to fit clothes to. */
export function FittingRoom({ model, ...props }: FittingRoomProps) {
  const { record, onRecordChange, units, onUnitsChange, onBack, onEditBody } = props;
  const [asking, setAsking] = useState(false);
  return (
    <main className={model ? 'fitting' : 'fitting is-asking'}>
      <h1 className="visually-hidden">Fitting room</h1>
      <header className="fitting__bar">
        <button type="button" className="fitting__back" onClick={onBack}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
          Back
        </button>
        <SegmentedControl
          label="Units"
          hideLabel
          value={units}
          options={[
            { value: 'metric', label: 'cm' },
            { value: 'imperial', label: 'in' },
          ]}
          onChange={onUnitsChange}
        />
        <button type="button" className="button button--quiet fitting__edit" onClick={onEditBody}>
          Your size
        </button>
      </header>
      <div className="fitting__ask">
        <AskHeight needs={modelNeeds(record)} record={record} units={units} onChange={onRecordChange} onAsking={setAsking} />
      </div>
      {model && <Room model={model} asking={asking} {...props} />}
    </main>
  );
}

function Room({
  model,
  asking,
  record,
  onRecordChange,
  body,
  preference,
  units,
  garments,
  fromLink,
  outfit: saved,
  onOutfitChange: setSaved,
  catalogue,
  onCatalogueChange,
  onSaveOutfit,
  nextOutfitName,
  onEditBody,
  head,
  onHeadChange,
  testing,
}: FittingRoomProps & { model: BodyModel; /** Her height is still being asked for above. */ asking: boolean }) {
  const { bodyType } = model.measurements;
  // Test mode's measured garments, by id: always on show, whatever the body type and scope.
  const measuredReady = testing?.measured?.ready;
  const measuredIds = useMemo(() => new Set((measuredReady ?? []).map((m) => m.garment.id)), [measuredReady]);
  const shown = useMemo(() => {
    const matching = new Set(catalogueFor(garments, bodyType, catalogue));
    return garments.filter((g) => matching.has(g) || measuredIds.has(g.id));
  }, [garments, bodyType, catalogue, measuredIds]);
  // A stored garment the catalogue hides (a sample on the public site) is swapped, not shown; storage is left alone.
  const outfit = useMemo(() => resolveOutfit(saved, model, preference, shown, garments), [saved, model, preference, shown, garments]);
  const findGarment = (id: string) => garments.find((g) => g.id === id);
  // Open on the dress when one is worn: the Top tab would have nothing on to show.
  const [browsing, setBrowsing] = useState<GarmentCategory>(() => (outfit.onepieceId ? 'onepiece' : 'top'));
  const [saving, setSaving] = useState<'naming' | 'saved' | null>(null);
  // Which side of the mannequin is shown; a drawing choice only, not stored.
  const [view, setView] = useState<View>('front');

  const slot = (id: string | null, size: string | null, under?: UnderLayer): Slot | null => {
    const garment = id ? findGarment(id) : undefined;
    if (!garment || !size) return null;
    const fits = fitAllSizes(model, garment, under);
    const odds = garmentOdds(model, garment, preference, under);
    return {
      garment,
      size,
      fits,
      fit: fits.find((f) => f.sizeLabel === size)!,
      odds,
      recommended: odds.recommended,
    };
  };
  // A handful of sizes per garment — cheap enough to recompute every render.
  const top = slot(outfit.topId, outfit.topSize);
  const bottom = slot(outfit.bottomId, outfit.bottomSize);
  const onepiece = slot(outfit.onepieceId, outfit.onepieceSize);
  // A jacket is fitted over the top (or the dress) under it (domain/fit/layers.ts); its size cards elsewhere stay bare-body.
  // Memoized on that garment and its size, so screens that memo on it (the fit sheet's hint) don't re-sample every render.
  const topGarment = (top ?? onepiece)?.garment;
  const topSize = (top ?? onepiece)?.size;
  const under = useMemo<UnderLayer | undefined>(
    () => (topGarment && topSize ? { garment: topGarment, sizeLabel: topSize } : undefined),
    [topGarment, topSize],
  );
  const outer = slot(outfit.outerId, outfit.outerSize, under);

  // A category's tab shows when it has a garment on show or one is worn: none for dresses on a men's body
  // on its own sizing, none for a category with no real garments yet. An empty list is never shown.
  const onShow = categoriesIn(shown);
  const worn = { top, bottom, outer, onepiece };
  const tabs = TAB_ORDER.filter((c) => onShow.has(c) || worn[c] !== null);
  const tab: GarmentCategory = tabs.includes(browsing) ? browsing : (tabs[0] ?? 'top');
  const active = worn[tab];
  const activeUnder = tab === 'outer' ? under : undefined;
  // The zones, tape scales, cm and odds live in this sheet: the screen itself shows no numbers.
  const [showDetails, setShowDetails] = useState(false);

  // The face follows the shown size's verdict tone; the ちょうど stamp shows when it is
  // the suggested size and the headline says it fits, and drops once per garment + size.
  const face = active ? fittingHeadline(active.odds, active.size, active.garment).tone : 'unknown';
  const stamp = active && isJustRight(active.odds, active.size, active.garment) ? stampKey(active.garment.id, active.size) : null;
  const dropping = useStampDrop(stamp);
  const figure = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (dropping) hop(figure.current);
  }, [dropping, stamp]);

  function chooseGarment(id: string) {
    const garment = findGarment(id);
    if (!garment) return;
    // A jacket starts in the size suggested over the top it goes on.
    const overTop = garment.category === 'outer' ? garmentOdds(model, garment, preference, under).recommended : null;
    setSaved(wearGarment(outfit, garment, overTop ?? defaultSize(model, garment, preference)));
  }

  function chooseSize(size: string) {
    if (tab === 'top') setSaved({ ...outfit, topSize: size });
    else if (tab === 'bottom') setSaved({ ...outfit, bottomSize: size });
    else if (tab === 'onepiece') setSaved({ ...outfit, onepieceSize: size });
    else setSaved({ ...outfit, outerSize: size });
  }

  const takeOffJacket = () => setSaved({ ...outfit, outerId: null, outerSize: null });

  // The carousel: what's on show in this category, plus the worn garment if the filter hides it.
  const inCategory = shown.filter((g) => g.category === tab);
  // By id, never by object: a garment from a link is rebuilt when its colour changes.
  const carousel = active && !inCategory.some((g) => g.id === active.garment.id) ? [active.garment, ...inCategory] : inCategory;

  // The Show chip lives in the carousel, which remounts when the scope changes;
  // put focus back on the new chip so a keyboard user isn't dropped.
  const show = catalogueToggle(bodyType, catalogue);
  // null: leave focus alone; otherwise how the chip was activated.
  const refocusShow = useRef<null | 'pointer' | 'keyboard'>(null);

  const wornOn = (s: Slot | null): WornGarment | undefined =>
    s ? { garment: s.garment, sizeLabel: s.size, fit: s.fit } : undefined;

  return (
    <>
      <div className="fitting__garment">
        {active ? (
          <div className="fitting__garment-name">
            <p className="fitting__name">{active.garment.name}</p>
            <p className="fitting__brand">{active.garment.brand}</p>
          </div>
        ) : (
          <span />
        )}
        <SegmentedControl
          label="View"
          hideLabel
          value={view}
          options={[
            { value: 'front', label: 'Front' },
            { value: 'back', label: 'Back' },
          ]}
          onChange={setView}
        />
      </div>

      {active && (
        <section className="fitting__answer" aria-label="Fit">
          <FitAnswer
            garment={active.garment}
            size={active.size}
            odds={active.odds}
            fits={active.fits}
            units={units}
            hasFitReference={preference.source === 'anchor'}
            bustFromBra={model.bra?.setsBust === true}
            onEditBody={onEditBody}
          />
        </section>
      )}

      <section className="fitting__stage" aria-label="Mannequin">
        <div className="fitting__circle" aria-hidden="true" />
        {/* The hop moves this wrapper (translate only), so the SVG and its photos aren't redrawn. */}
        <div className="fitting__figure" ref={figure}>
          <Mannequin
            body={model.measurements}
            top={wornOn(top)}
            bottom={wornOn(bottom)}
            onepiece={wornOn(onepiece)}
            outer={wornOn(outer)}
            frame="body"
            view={view}
            showHeightTape={false}
            head={head}
            face={face}
          />
        </div>
        <div className="fitting__heads" role="group" aria-label="Head">
          {HEAD_KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              className="fitting__head"
              aria-label={`${HEAD_NAME[kind]} head`}
              aria-pressed={head === kind}
              onClick={() => onHeadChange(kind)}
            >
              <MascotHeadIcon kind={kind} />
            </button>
          ))}
        </div>
        {stamp && <Stamp key={stamp} dropping={dropping} className="fitting__stamp" />}
        <button type="button" className="fitting__save" aria-label="Save outfit" title="Save outfit" onClick={() => setSaving('naming')}>
          {/* A bookmark with a plus: keep this outfit. */}
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M6.5 3.5h11a1 1 0 0 1 1 1v16l-6.5-4.2-6.5 4.2v-16a1 1 0 0 1 1-1ZM12 7.5v6M9 10.5h6" />
          </svg>
        </button>
      </section>

      {active && (
        <section className="fitting__sizes" aria-label="Size">
          <SizePicker
            key={active.garment.id}
            layout="row"
            fits={active.fits}
            selected={active.size}
            recommended={active.recommended}
            odds={active.odds}
            onSelect={chooseSize}
          />
          <button type="button" className="button button--ink-outline fitting__details" onClick={() => setShowDetails(true)}>
            See fit details
          </button>
        </section>
      )}

      {saving && (
        <Sheet title={saving === 'saved' ? 'Outfit saved' : 'Save this outfit'} onClose={() => setSaving(null)}>
          {saving === 'naming' ? (
            <NameForm
              label="Name"
              submitLabel="Save"
              placeholder={nextOutfitName}
              allowBlank
              autoFocus
              onSubmit={(name) => {
                onSaveOutfit(outfit, name);
                setSaving('saved');
              }}
            />
          ) : (
            <p className="fitting__saved">Find it in Saved, under Outfits.</p>
          )}
        </Sheet>
      )}

      <section className="fitting__panel" aria-label="Choose clothes">
        <SegmentedControl
          label="Browsing"
          hideLabel
          value={tab}
          options={tabs.map((c) => ({ value: c, label: TAB_LABEL[c] }))}
          onChange={setBrowsing}
        />

        {carousel.length > 0 ? (
          <GarmentCarousel
            key={`${tab}-${catalogue}`}
            label={CAROUSEL_LABEL[tab]}
            garments={carousel}
            fromLink={fromLink}
            measured={measuredIds}
            selectedId={active?.garment.id ?? null}
            onSelect={chooseGarment}
            headerAction={
              <button
                type="button"
                className="fitting__show"
                aria-label={show.accessibleName}
                ref={(el) => {
                  if (el && refocusShow.current) {
                    refocus(el, refocusShow.current === 'pointer');
                    refocusShow.current = null;
                  }
                }}
                onClick={(e) => {
                  refocusShow.current = clickedByPointer(e) ? 'pointer' : 'keyboard';
                  onCatalogueChange(show.next);
                }}
              >
                {show.label}
              </button>
            }
          />
        ) : (
          <div className="fitting__empty">
            <p>{emptyCategoryText(bodyType, tab)}</p>
            <button type="button" className="button button--outline button--small" onClick={() => onCatalogueChange('all')}>
              Show all
            </button>
          </div>
        )}

        {tab === 'outer' && outer && (
          <button type="button" className="button button--outline button--small fitting__take-off" onClick={takeOffJacket}>
            Take off the jacket
          </button>
        )}

        {/* import.meta.env.DEV here, not only in App, so the build drops the panel's code. */}
        {import.meta.env.DEV && testing && !asking && (
          // A result keeps the tester's own height and weight, never a weight worked back.
          <AskHeight needs={body ? null : 'height-and-weight'} record={record} units={units} onChange={onRecordChange} />
        )}
        {import.meta.env.DEV && testing && body && (
          <FitTestPanel
            key={active ? `${active.garment.id}-${active.size}` : 'none'}
            garment={active ? active.garment : null}
            size={active ? active.size : null}
            fit={active ? active.fit : null}
            records={testing.records}
            onClear={testing.onClear}
            defaultTester={active ? measuredReady?.find((m) => m.garment.id === active.garment.id)?.tester : undefined}
            footerExtra={
              testing.measured && testing.measured.ready.length > 0 && (
                <button
                  type="button"
                  className="button button--outline button--small"
                  onClick={() => downloadFile(measuredJson(testing.measured!.ready), 'application/json', measuredFileName(new Date()))}
                >
                  Download measured garments
                </button>
              )
            }
            bodyType={bodyType}
            onSave={(answers) => {
              if (!active) return;
              const prediction = predictionFor({
                body,
                model,
                garment: active.garment,
                size: active.size,
                preference,
                anchor: testing.anchor,
                odds: active.odds,
                under: activeUnder,
                garmentSource: measuredIds.has(active.garment.id) ? 'measured' : fromLink?.has(active.garment.id) ? 'link' : 'catalogue',
              });
              testing.onAdd(makeFitTest(makeId(), new Date().toISOString(), active.garment.id, active.size, answers, prediction));
            }}
          />
        )}

        {import.meta.env.DEV && testing?.measured && (
          <MeasuredPanel
            list={testing.measured.list}
            ready={testing.measured.ready}
            defaultTester={testing.records[testing.records.length - 1]?.tester ?? ''}
            defaultUnit={units === 'imperial' ? 'in' : 'cm'}
            onDelete={testing.measured.onDelete}
            onNextTester={testing.measured.onNextTester}
            onSave={(entry) => {
              testing.measured!.onSave(entry);
              // On the mannequin in its one size, on its own tab, ready for the Fit test panel.
              const garment = normalizeGarment(entry.garment);
              setSaved(wearGarment(outfit, garment, garment.sizes[0]!.label));
              setBrowsing(garment.category);
            }}
          />
        )}

        {showDetails && active && (
          <FitSheet
            key={`${active.garment.id}-${active.size}`}
            garment={active.garment}
            model={model}
            preference={preference}
            size={active.size}
            units={units}
            onClose={() => setShowDetails(false)}
            onTryOn={(size) => {
              chooseSize(size);
              setShowDetails(false);
            }}
            actionLabel={(size) => (size === active.size ? 'Done' : `Wear ${size}`)}
            onEditBody={onEditBody}
            showOdds={testing !== undefined}
            under={activeUnder}
          />
        )}
      </section>
    </>
  );
}
