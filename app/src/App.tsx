import { useEffect, useMemo, useState } from 'react';
import { estimateBody, type BodyInput } from '@choudo/core/domain/body';
import { preferenceSpec, type Anchor, type FitStyle } from '@choudo/core/domain/fit';
import { findGarment, GARMENTS, publicGarments, type CatalogueScope, type Garment } from '@choudo/core/domain/garments';
import type { BrandProduct } from '@choudo/core/domain/links';
import type { HeadKind } from '@choudo/core/ui-logic/components/Mannequin/heads';
import { MascotHeadContext } from './ui/components/Mannequin/MascotHead';
import { BRAND_PRODUCTS } from './links/brandFeed';
import { BRAND_FEED_ON_WEB } from './links/service';
import { useLinkCheck } from './links/useLinkCheck';
import { track, unsupportedEvent, type TrackEvent } from './ui/analytics';
import { openingTab, TabBar, type Tab } from './ui/components/TabBar';
import { DEV_TOOLS, devToolsOn } from './ui/devTools';
import { fitReferenceLine } from '@choudo/core/ui-logic/fitText';
import { AnchorScreen } from './ui/screens/AnchorScreen';
import { BodyScreen } from './ui/screens/BodyScreen';
import { Check } from './ui/screens/Check';
import { Closet, type ClosetTab } from './ui/screens/Closet';
import { FittingRoom } from './ui/screens/FittingRoom';
import { ForYou } from './ui/screens/ForYou';
import { ItemPage } from './ui/screens/ItemPage';
import { nextOutfitName } from '@choudo/core/ui-logic/state/closet';
import { brandProductsFor } from '@choudo/core/ui-logic/state/feed';
import { findFetched, RECENT_CHECKS, readyFetched, replaceFetched, withColor } from '@choudo/core/ui-logic/state/fetched';
import { addMeasured, readyMeasured, removeMeasured } from '@choudo/core/ui-logic/state/measured';
import { useMeasuredList } from './ui/state/useMeasuredList';
import { wearGarment } from '@choudo/core/ui-logic/state/outfit';
import { useCloset } from './ui/state/useCloset';
import { usePersistentState } from './ui/state/usePersistentState';
import {
  DEFAULT_UNITS,
  EMPTY_OUTFIT,
  isAnchor,
  isBoolean,
  isCatalogueScope,
  isFetchedList,
  isFitStyle,
  isFitTestList,
  isHeadKind,
  isOutfit,
  isStoredBody,
  isStringList,
  isUnitSystem,
  STORAGE_KEYS,
  type FitTestRecord,
  type StoredFetched,
  type Outfit,
  type UnitSystem,
} from '@choudo/core/ui-logic/state/stored';

/**
 * Enter your body once, then check a product link's size, or move between the fitting
 * room, the For you feed and your Closet. Everything the user enters is kept in this
 * browser's localStorage and never leaves the device: a pasted link's product code goes to
 * the fetch service (links/fetchUniqlo.ts; links/fetchZara.ts only with ZARA_ON_WEB) and on to the brand, nothing else. The production
 * build only counts anonymous visits and the fixed steps in ui/analytics.ts.
 */
export function App() {
  // The mascot head is a drawing choice: every Mannequin reads it from the context.
  const [head, setHead] = usePersistentState<HeadKind>(STORAGE_KEYS.head, 'cloud', isHeadKind);
  return (
    <MascotHeadContext.Provider value={head}>
      <Screens head={head} onHeadChange={setHead} />
    </MascotHeadContext.Provider>
  );
}

const NO_BRAND_PRODUCTS: typeof BRAND_PRODUCTS = [];

/** The step counted when each section is shown. */
const TAB_EVENTS: Record<Tab, TrackEvent> = {
  check: 'check-opened',
  fitting: 'fitting-room-opened',
  discover: 'discover-opened',
  closet: 'closet-opened',
};

function Screens({ head, onHeadChange }: { head: HeadKind; onHeadChange: (head: HeadKind) => void }) {
  const [body, setBody] = usePersistentState<BodyInput | null>(STORAGE_KEYS.body, null, isStoredBody);
  const [units, setUnits] = usePersistentState<UnitSystem>(STORAGE_KEYS.units, DEFAULT_UNITS, isUnitSystem);
  const [outfit, setOutfit] = usePersistentState<Outfit>(STORAGE_KEYS.outfit, EMPTY_OUTFIT, isOutfit);
  const [anchor, setAnchor] = usePersistentState<Anchor | null>(STORAGE_KEYS.anchor, null, isAnchor);
  const [fitStyle, setFitStyle] = usePersistentState<FitStyle | null>(STORAGE_KEYS.fitStyle, null, isFitStyle);
  const preference = useMemo(() => preferenceSpec(anchor, fitStyle), [anchor, fitStyle]);
  const [catalogue, setCatalogue] = usePersistentState<CatalogueScope>(STORAGE_KEYS.catalogue, 'matching', isCatalogueScope);
  const [testMode, setTestMode] = usePersistentState<boolean>(STORAGE_KEYS.testMode, false, isBoolean);
  const [fitTests, setFitTests] = usePersistentState<FitTestRecord[]>(STORAGE_KEYS.fitTests, [], isFitTestList);
  const testing = devToolsOn(testMode, DEV_TOOLS);
  // The garments the app may show: sample rows only in development or Test mode, never on the public site.
  const includeSamples = DEV_TOOLS || testing;
  const garments = useMemo(() => publicGarments(GARMENTS, { includeSamples }), [includeSamples]);
  // Brands' own products, in For you and the Closet only: on the public site only with the flag.
  const brandProducts = includeSamples || BRAND_FEED_ON_WEB ? BRAND_PRODUCTS : NO_BRAND_PRODUCTS;
  const hasBrandFeed = brandProducts.length > 0;
  // Garments read from pasted links (the Check tab), newest first: also its 7-day cache.
  const [fetchedList, setFetchedList] = usePersistentState<StoredFetched[]>(STORAGE_KEYS.fetched, [], isFetchedList);
  const [unsupportedHosts, setUnsupportedHosts] = usePersistentState<string[]>(STORAGE_KEYS.unsupportedHosts, [], isStringList);
  // The one ready list (checked and normalised like seed rows; any that fail are dropped), built
  // here only, so every screen gets the same Garment objects. Still, compare garments by id.
  const fetched = useMemo(() => readyFetched(fetchedList), [fetchedList]);
  const fromLink = useMemo(() => new Set(fetched.map((f) => f.garment.id)), [fetched]);
  // The Fitting room and the Closet: garments from links first, then the catalogue.
  // The For you feed stays the catalogue's (as on the phone).
  const withLinks = useMemo(
    () => [...fetched.map((f) => f.garment), ...garments.filter((g) => !fromLink.has(g.id))],
    [fetched, garments, fromLink],
  );
  // Test mode's hand-measured garments: read only in development, shown only in Test mode, in the Fitting room only.
  const [measuredList, setMeasuredList] = useMeasuredList(import.meta.env.DEV);
  const measured = useMemo(() => (import.meta.env.DEV && testing ? readyMeasured(measuredList) : []), [measuredList, testing]);
  const fittingGarments = useMemo(() => {
    if (measured.length === 0) return withLinks;
    const ids = new Set(measured.map((m) => m.garment.id));
    return [...measured.map((m) => m.garment), ...withLinks.filter((g) => !ids.has(g.id))];
  }, [measured, withLinks]);
  const link = useLinkCheck(
    { list: fetchedList, setList: setFetchedList, hosts: unsupportedHosts, setHosts: setUnsupportedHosts },
    {
      onChecked: () => track('link-checked'),
      onUnsupported: (shop) => {
        track('link-unsupported');
        track(unsupportedEvent(shop));
      },
      onBodyChart: () => track('body-chart-checked'),
    },
  );
  const model = useMemo(() => (body ? estimateBody(body) : null), [body]);
  const closet = useCloset();
  /** The main tabs, Your size, or the fit-reference step (opened from Your size). */
  const [screen, setScreen] = useState<'tabs' | 'body' | 'fit'>('tabs');
  const [tab, setTab] = useState<Tab>(openingTab(hasBrandFeed));
  /** Where Back goes from the Fitting room: the tab it was opened from. */
  const [fittingReturn, setFittingReturn] = useState<Tab>(tab);
  /** The Saved section on show, kept so Back from an outfit returns to it. */
  const [savedSection, setSavedSection] = useState<ClosetTab>('liked');
  /** The item page on show, over the tab it was opened from. */
  const [item, setItem] = useState<Garment | BrandProduct | null>(null);
  const onTabs = body !== null && screen === 'tabs';
  useEffect(() => {
    if (onTabs) track(TAB_EVENTS[tab]);
  }, [onTabs, tab]);
  // Every screen starts at its top (Try it on from far down the Check tab lands on the figure).
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [onTabs, screen, tab, item]);

  if (body && screen === 'fit') {
    return (
      <AnchorScreen
        units={units}
        anchor={anchor}
        style={fitStyle}
        onDone={(a, s) => {
          setAnchor(a);
          setFitStyle(s);
          setScreen('body');
        }}
        onSkip={() => setScreen('body')}
      />
    );
  }

  if (!body || !model || screen === 'body') {
    return (
      <BodyScreen
        initial={body}
        hasBrandFeed={hasBrandFeed}
        units={units}
        onDone={(input, u) => {
          setBody(input);
          setUnits(u);
          setScreen('tabs');
        }}
        onCancel={body ? () => setScreen('tabs') : undefined}
        testMode={body && DEV_TOOLS ? { on: testMode, onChange: setTestMode } : undefined}
        fitReference={
          body
            ? {
                line: fitReferenceLine(anchor, fitStyle, units, findGarment),
                isSet: anchor !== null || fitStyle !== null,
                onChange: (input, u) => {
                  // Keep what was typed on the body form before leaving it.
                  if (input) {
                    setBody(input);
                    setUnits(u);
                  }
                  setScreen('fit');
                },
                onRemove: () => {
                  setAnchor(null);
                  setFitStyle(null);
                },
              }
            : undefined
        }
      />
    );
  }

  const editBody = () => setScreen('body');
  /** Put an outfit on the mannequin and go and look at it. */
  const wear = (next: Outfit) => {
    setOutfit(next);
    setFittingReturn(tab);
    setItem(null);
    setTab('fitting');
  };
  const tryOn = (garment: Garment, size: string) => wear(wearGarment(outfit, garment, size));
  // The result as the rest of the app has it (the one ready list), once it's stored; the check's own copy until then.
  const checkedId = link.state.kind === 'result' ? link.state.fetched.garment.id : null;
  const checked = checkedId ? fetched.find((f) => f.garment.id === checkedId) : undefined;

  return (
    <>
      {item && (
        <ItemPage
          key={item.id}
          item={item}
          model={model}
          preference={preference}
          units={units}
          candidates={brandProductsFor(brandProducts, body.bodyType, catalogue)}
          saved={closet.liked.includes(item.id)}
          onToggleSave={(size) => closet.toggle(item.id, size)}
          onBack={() => setItem(null)}
          onOpen={setItem}
          onTryOn={tryOn}
          onEditBody={editBody}
          showOdds={testing}
          showTape={DEV_TOOLS || testing}
        />
      )}
      {/* Kept while an item is open, so Back finds it as it was. */}
      <div className="app-shell" hidden={item !== null}>
        {tab === 'check' && (
          <Check
            model={model}
            preference={preference}
            units={units}
            hasFitReference={preference.source === 'anchor'}
            state={checked ? { kind: 'result', fetched: checked } : link.state}
            recent={fetched.slice(0, RECENT_CHECKS)}
            onCheck={link.check}
            onRetry={link.retry}
            onOpenRecent={link.showStored}
            onTryOn={tryOn}
            onEditBody={editBody}
            onColor={(garmentId, code) => {
              // Stored with the entry: the preview, the Fitting room and "Try it on" all draw it in this colour.
              const entry = findFetched(fetchedList, garmentId);
              if (entry) setFetchedList(replaceFetched(fetchedList, withColor(entry, code)));
            }}
            unsupportedHosts={testing ? unsupportedHosts : undefined}
          />
        )}
        {tab === 'fitting' && (
          <FittingRoom
            body={body}
            preference={preference}
            units={units}
            garments={fittingGarments}
            fromLink={fromLink}
            outfit={outfit}
            catalogue={catalogue}
            onCatalogueChange={setCatalogue}
            onOutfitChange={setOutfit}
            onSaveOutfit={closet.saveOutfit}
            nextOutfitName={nextOutfitName(closet.outfits)}
            onUnitsChange={setUnits}
            onBack={() => setTab(fittingReturn)}
            onEditBody={editBody}
            head={head}
            onHeadChange={onHeadChange}
            testing={
              testing
                ? {
                    records: fitTests,
                    anchor,
                    onAdd: (record) => setFitTests([...fitTests, record]),
                    onClear: () => setFitTests([]),
                    measured: import.meta.env.DEV
                      ? {
                          list: measuredList,
                          ready: measured,
                          onSave: (entry) => setMeasuredList(addMeasured(measuredList, entry)),
                          onDelete: (id) => setMeasuredList(removeMeasured(measuredList, id)),
                          // Each tester enters their own body; measured garments and results stay.
                          onNextTester: () => {
                            setAnchor(null);
                            setFitStyle(null);
                            setBody(null);
                          },
                        }
                      : undefined,
                  }
                : undefined
            }
          />
        )}
        {tab === 'discover' && (
          <ForYou
            // A new scope starts a new feed (the feed is fixed while the screen is open).
            key={catalogue}
            catalogue={catalogue}
            onCatalogueChange={setCatalogue}
            body={body}
            preference={preference}
            units={units}
            garments={garments}
            brandProducts={brandProducts}
            closet={closet}
            onOpenItem={setItem}
            onEditBody={editBody}
            onOpenCheck={() => setTab('check')}
            onOpenCloset={() => setTab('closet')}
          />
        )}
        {tab === 'closet' && (
          <Closet
            section={savedSection}
            onSectionChange={setSavedSection}
            body={body}
            preference={preference}
            garments={withLinks}
            brandProducts={brandProducts}
            closet={closet}
            outfit={outfit}
            onOpenItem={setItem}
            onWear={wear}
            onOpenDiscover={() => setTab('discover')}
          />
        )}
        <TabBar current={tab} onChange={setTab} onYourSize={editBody} />
      </div>
    </>
  );
}
