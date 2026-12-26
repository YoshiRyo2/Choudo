import { useEffect, useMemo, useState } from 'react';
import { preferenceSpec, type Anchor, type FitStyle } from '@choudo/core/domain/fit';
import { findGarment, GARMENTS, publicGarments, type CatalogueScope, type Garment } from '@choudo/core/domain/garments';
import type { BrandProduct } from '@choudo/core/domain/links';
import { bodyModel, fullBody, shopBody, type BodyRecord } from '@choudo/core/domain/sizes';
import type { HeadKind } from '@choudo/core/ui-logic/components/Mannequin/heads';
import { MascotHeadContext } from './ui/components/Mannequin/MascotHead';
import { BRAND_PRODUCTS } from './links/brandFeed';
import { BRAND_FEED_ON_WEB } from './links/service';
import { useLinkCheck } from './links/useLinkCheck';
import { track, unsupportedEvent, type TrackEvent } from './ui/analytics';
import { AboutSheet } from './ui/components/AboutSheet';
import { openingTab, TabBar, type Tab } from './ui/components/TabBar';
import { DEV_TOOLS, devToolsOn } from './ui/devTools';
import { fitReferenceLine } from '@choudo/core/ui-logic/fitText';
import { AnchorScreen } from './ui/screens/AnchorScreen';
import { Check } from './ui/screens/Check';
import { Closet, type ClosetTab } from './ui/screens/Closet';
import { FittingRoom } from './ui/screens/FittingRoom';
import { ForYou } from './ui/screens/ForYou';
import { HeightPage } from './ui/screens/HeightPage';
import { ItemPage } from './ui/screens/ItemPage';
import { MensForm } from './ui/screens/MensForm';
import { YourSize } from './ui/screens/YourSize';
import type { BodyExtrasProps } from './ui/screens/yourSize/BodyExtras';
import { FIRST_VIEW, hasSizes } from '@choudo/core/ui-logic/screens/yourSize';
import { nextOutfitName } from '@choudo/core/ui-logic/state/closet';
import { brandProductsFor } from '@choudo/core/ui-logic/state/feed';
import { findFetched, RECENT_CHECKS, readyFetched, replaceFetched, withColor } from '@choudo/core/ui-logic/state/fetched';
import { addMeasured, readyMeasured, removeMeasured } from '@choudo/core/ui-logic/state/measured';
import { useMeasuredList } from './ui/state/useMeasuredList';
import { wearGarment } from '@choudo/core/ui-logic/state/outfit';
import { useBackStack } from './ui/state/useBackStack';
import { useCloset } from './ui/state/useCloset';
import { FitFeedbackProvider } from './ui/state/fitFeedback';
import { usePersistentState } from './ui/state/usePersistentState';
import { useSavedProducts } from './ui/state/useSavedProducts';
import { useScreenScroll } from './ui/state/useScreenScroll';
import {
  DEFAULT_UNITS,
  EMPTY_OUTFIT,
  isAnchor,
  isBodyRecord,
  isBoolean,
  isCatalogueScope,
  isFetchedList,
  isFitStyle,
  isFitTestList,
  isHeadKind,
  isOutfit,
  isStringList,
  isUnitSystem,
  STORAGE_KEYS,
  type FitTestRecord,
  type StoredFetched,
  type Outfit,
  type UnitSystem,
} from '@choudo/core/ui-logic/state/stored';

/**
 * Say what you know of your body once on Your size, then check a product link's size, or move
 * between the fitting room, the For you feed and your Closet. Everything the user enters is kept in this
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

/** What's on show. Each screen opened over a main tab is one step of the browser's Back. */
interface Place {
  tab: Tab;
  /** The item page on show, over the tab it was opened from. */
  item: Garment | BrandProduct | null;
  /** The main tabs, or what Your size opens: height and weight, the men's form until it's saved, the fit reference. */
  screen: 'tabs' | 'height' | 'mens' | 'fit';
  /** A tab opened over another: the Fitting room, or Your size from an "Add your measurement" link. */
  over?: true;
  /** The height page was opened from a page with sizes, to add to them. */
  adding?: boolean;
}

/** A visitor who hasn't told us anything. */
const NEW_RECORD: BodyRecord = { bodyType: 'womens' };

const NO_BRAND_PRODUCTS: typeof BRAND_PRODUCTS = [];

/** The step counted when each section is shown. Your size has none: it counts what's done there. */
const TAB_EVENTS: Partial<Record<Tab, TrackEvent>> = {
  check: 'check-opened',
  fitting: 'fitting-room-opened',
  discover: 'discover-opened',
  closet: 'closet-opened',
};

function Screens({ head, onHeadChange }: { head: HeadKind; onHeadChange: (head: HeadKind) => void }) {
  const [stored, setRecord] = usePersistentState<BodyRecord | null>(STORAGE_KEYS.body, null, isBodyRecord);
  const record = stored ?? NEW_RECORD;
  const { bodyType } = record;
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
  // Brands' own products, in For you, Check and the Closet: on the public site only with the flag.
  const showsBrands = includeSamples || BRAND_FEED_ON_WEB;
  const brandProducts = showsBrands ? BRAND_PRODUCTS : NO_BRAND_PRODUCTS;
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
  // Two bodies: what the shops' charts go by, any part of which may be missing, and what the fit engine needs, or null.
  const shop = useMemo(() => shopBody(record), [record]);
  const model = useMemo(() => bodyModel(record), [record]);
  const sized = hasSizes(record);
  // The tab bar comes with the first sizes, and stays if they're taken back.
  const [started, setStarted] = useState(sized);
  if (sized && !started) setStarted(true);
  const [firstVisit] = useState(!sized);
  const [about, setAbout] = useState(false);
  const closet = useCloset();
  const { here, open, replace, close, closeSaved, closeAll, startOver } = useBackStack<Place>({
    tab: openingTab({ hasSizes: sized, hasBrandFeed }),
    item: null,
    screen: 'tabs',
  });
  const { tab, screen } = here;
  const { item } = here;
  // Saved brand products the weekly update dropped: in Saved only, never in the feed or as a suggestion.
  const openProduct = item && 'chartKey' in item ? item : null;
  const unlisted = useSavedProducts({ liked: closet.liked, listed: brandProducts, open: openProduct, on: showsBrands });
  const savedProducts = useMemo(() => [...brandProducts, ...unlisted], [brandProducts, unlisted]);
  /** The Saved section on show, kept so Back from an outfit returns to it. */
  const [savedSection, setSavedSection] = useState<ClosetTab>('liked');
  /** The kind of clothes on Your size, kept for when she comes back to it. */
  const [sizeKind, setSizeKind] = useState(FIRST_VIEW.kind);
  const onTabs = screen === 'tabs';
  useEffect(() => {
    if (onTabs && TAB_EVENTS[tab]) track(TAB_EVENTS[tab]);
  }, [onTabs, tab]);
  // Men's clothes have their own form in place of Your size. Saving it only changes how it's open, so it stays as it is.
  const mens = screen === 'mens' || (onTabs && tab === 'size' && bodyType === 'mens');
  const page = mens ? 'mens' : onTabs ? tab : screen;
  const onTabsClick = useScreenScroll([page, item], item !== null);

  if (screen === 'fit') {
    return (
      <AnchorScreen
        units={units}
        anchor={anchor}
        style={fitStyle}
        onDone={(a, s) => {
          setAnchor(a);
          setFitStyle(s);
          close();
        }}
        onSkip={() => close()}
      />
    );
  }

  const extras: BodyExtrasProps = {
    reference: {
      line: fitReferenceLine(anchor, fitStyle, units, findGarment),
      isSet: anchor !== null || fitStyle !== null,
      onChange: () => open({ ...here, screen: 'fit' }),
      onRemove: () => {
        setAnchor(null);
        setFitStyle(null);
      },
    },
    onAbout: () => setAbout(true),
    testMode: DEV_TOOLS ? { on: testMode, onChange: setTestMode } : undefined,
  };
  const aboutSheet = about && <AboutSheet onClose={() => setAbout(false)} />;

  if (screen === 'height') {
    return (
      <>
        <HeightPage
          record={record}
          units={units}
          adding={here.adding === true}
          onChange={setRecord}
          onUnitsChange={setUnits}
          onDone={() => close()}
          // In its place, so Back from the men's form goes to Your size.
          onMens={() => replace({ ...here, screen: 'mens' })}
          extras={extras}
        />
        {aboutSheet}
      </>
    );
  }

  const candidates = brandProductsFor(brandProducts, bodyType, catalogue);
  const editBody = () => open({ tab: 'size', item: null, screen: 'tabs', over: true });
  /** Picking a tab closes whatever this one was opened over. */
  const goToTab = (next: Tab) => {
    if (next !== tab) (here.over ? closeAll : replace)({ tab: next, item: null, screen: 'tabs' });
  };
  /** A piece an item page suggests takes its place: Back goes to the tab. */
  const openItem = (next: Garment | BrandProduct) => (item ? replace : open)({ ...here, item: next });
  /** Put an outfit on the mannequin and go and look at it. */
  const wear = (next: Outfit) => {
    setOutfit(next);
    (item ? replace : open)({ tab: 'fitting', item: null, screen: 'tabs', over: true });
  };
  const tryOn = (garment: Garment, size: string) => wear(wearGarment(outfit, garment, size));
  // The result as the rest of the app has it (the one ready list), once it's stored; the check's own copy until then.
  const checkedId = link.state.kind === 'result' ? link.state.fetched.garment.id : null;
  const checked = checkedId ? fetched.find((f) => f.garment.id === checkedId) : undefined;

  const hasTabBar = started && onTabs;

  return (
    <FitFeedbackProvider>
      {item && (
        <ItemPage
          key={item.id}
          item={item}
          model={model}
          record={record}
          onRecordChange={setRecord}
          shop={shop}
          preference={preference}
          units={units}
          candidates={candidates}
          saved={closet.liked.includes(item.id)}
          onToggleSave={(size) => closet.toggle(item.id, size)}
          onBack={() => close()}
          onOpen={openItem}
          onTryOn={tryOn}
          onEditBody={editBody}
          showOdds={testing}
          showTape={testing}
        />
      )}
      {/* Kept while an item is open, so Back finds it as it was. */}
      <div className={hasTabBar ? 'app-shell' : undefined} hidden={item !== null} onClickCapture={onTabsClick}>
        {page === 'mens' && (
          <MensForm
            record={record}
            units={units}
            onSave={(next) => {
              setRecord(next);
              if (screen === 'mens') closeSaved();
            }}
            onUnitsChange={setUnits}
            onWomens={(next) => {
              setRecord(next);
              if (screen === 'mens') closeSaved();
            }}
            extras={extras}
          />
        )}
        {/* It reads the record when it's created. Whatever replaces the record does so while this isn't on show. */}
        {page === 'size' && (
          <YourSize
            record={record}
            units={units}
            onChange={setRecord}
            onUnitsChange={setUnits}
            lastKind={sizeKind}
            onKind={setSizeKind}
            onHeight={() => open({ ...here, screen: 'height', adding: sized })}
            onAbout={firstVisit ? undefined : () => setAbout(true)}
          />
        )}
        {tab === 'check' && (
          <Check
            record={record}
            onRecordChange={setRecord}
            model={model}
            shop={shop}
            preference={preference}
            units={units}
            hasFitReference={preference.source === 'anchor'}
            state={checked ? { kind: 'result', fetched: checked } : link.state}
            recent={fetched.slice(0, RECENT_CHECKS)}
            onCheck={link.check}
            onRetry={link.retry}
            onOpenRecent={link.showStored}
            onTell={link.tell}
            onTryOn={tryOn}
            onEditBody={editBody}
            onColor={(garmentId, code) => {
              // Stored with the entry: the preview, the Fitting room and "Try it on" all draw it in this colour.
              const entry = findFetched(fetchedList, garmentId);
              if (entry) setFetchedList(replaceFetched(fetchedList, withColor(entry, code)));
            }}
            candidates={candidates}
            onOpenItem={openItem}
            showTape={testing}
            unsupportedHosts={testing ? unsupportedHosts : undefined}
          />
        )}
        {tab === 'fitting' && (
          <FittingRoom
            model={model}
            record={record}
            onRecordChange={setRecord}
            body={fullBody(record)}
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
            onBack={() => close()}
            onEditBody={editBody}
            head={head}
            onHeadChange={onHeadChange}
            testing={
              testing
                ? {
                    records: fitTests,
                    anchor,
                    onAdd: (result) => setFitTests([...fitTests, result]),
                    onClear: () => setFitTests([]),
                    measured: import.meta.env.DEV
                      ? {
                          list: measuredList,
                          ready: measured,
                          onSave: (entry) => setMeasuredList(addMeasured(measuredList, entry)),
                          onDelete: (id) => setMeasuredList(removeMeasured(measuredList, id)),
                          // Each tester starts from the first look; measured garments and results stay.
                          onNextTester: () => {
                            // First, as it saves what the last one was still typing.
                            startOver({ tab: 'size', item: null, screen: 'tabs' });
                            setAnchor(null);
                            setFitStyle(null);
                            setRecord(null);
                            setStarted(false);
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
            model={model}
            record={record}
            onRecordChange={setRecord}
            shop={shop}
            preference={preference}
            units={units}
            garments={garments}
            brandProducts={brandProducts}
            savedProducts={savedProducts}
            closet={closet}
            onOpenItem={openItem}
            onEditBody={editBody}
            onOpenCheck={() => goToTab('check')}
            onOpenCloset={() => goToTab('closet')}
          />
        )}
        {tab === 'closet' && (
          <Closet
            section={savedSection}
            onSectionChange={setSavedSection}
            model={model}
            record={record}
            onRecordChange={setRecord}
            units={units}
            shop={shop}
            preference={preference}
            garments={withLinks}
            brandProducts={savedProducts}
            closet={closet}
            outfit={outfit}
            onOpenItem={openItem}
            onWear={wear}
            onOpenDiscover={() => goToTab('discover')}
          />
        )}
        {hasTabBar && <TabBar current={tab} onChange={goToTab} />}
      </div>
      {aboutSheet}
    </FitFeedbackProvider>
  );
}
