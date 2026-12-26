import * as Haptics from 'expo-haptics';
import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance, type ViewInstance } from 'react-native';
import type { BodyInput, BodyModel } from '@choudo/core/domain/body';
import { fitAllSizes, type Anchor, type GarmentFit, type GarmentOdds, type PreferenceSpec, type UnderLayer } from '@choudo/core/domain/fit';
import type { CatalogueScope, Garment, GarmentCategory } from '@choudo/core/domain/garments';
import { modelNeeds, type BodyRecord } from '@choudo/core/domain/sizes';
import { catalogueToggle, emptyCategoryText } from '@choudo/core/ui-logic/catalogueText';
import type { HeadKind } from '@choudo/core/ui-logic/components/Mannequin/heads';
import type { View as Side } from '@choudo/core/ui-logic/components/Mannequin/view';
import { fittingHeadline, isJustRight } from '@choudo/core/ui-logic/fitText';
import { makeId } from '@choudo/core/ui-logic/state/closet';
import { makeFitTest, predictionFor } from '@choudo/core/ui-logic/state/fitTests';
import { garmentOdds } from '@choudo/core/ui-logic/state/odds';
import { defaultSize, wearGarment } from '@choudo/core/ui-logic/state/outfit';
import { stampKey } from '@choudo/core/ui-logic/state/stampSeen';
import type { FitTestRecord, Outfit, UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { AskHeight } from '@/components/ask-height';
import { Button } from '@/components/button';
import { FitAnswer } from '@/components/fit-answer';
import { GarmentCarousel } from '@/components/garment-carousel';
import { KeypadHost } from '@/components/keypad';
import { Mannequin, type WornGarment } from '@/components/mannequin';
import { Segmented } from '@/components/segmented';
import { SizePicker } from '@/components/size-picker';
import { useStampDrop } from '@/components/stamp/use-stamp-drop';
import { ThemedText } from '@/components/themed-text';
import { Wordmark } from '@/components/wordmark';
import { usePrefetchOdds } from '@/hooks/use-prefetch-odds';
import { DEV_TOOLS } from '@/utils/dev-tools';
import { colors, fonts, radius, spacing } from '@/theme';

import { firstLook } from '@/utils/odds-log';

import { FitTestPanel } from '../fit-test';
import { Stage } from './stage';

export interface FittingRoomProps {
  /** Her height and weight as she gave them, which a fit test records; null when the weight was worked back. */
  body: BodyInput | null;
  /** What the garments are fitted to; null until there's a height, asked for where the figure would be. */
  model: BodyModel | null;
  record: BodyRecord;
  onRecordChange: (record: BodyRecord) => void;
  /** How the user likes tops to fit. */
  preference: PreferenceSpec;
  units: UnitSystem;
  onUnitsChange: (units: UnitSystem) => void;
  /** The outfit on the mannequin, resolved (resolveOutfit) once there's a model. */
  outfit: Outfit;
  onOutfitChange: (outfit: Outfit) => void;
  /** Show garments for the body type (plus unisex), or all of them; and what that shows. */
  catalogue: CatalogueScope;
  onCatalogueChange: (scope: CatalogueScope) => void;
  shown: readonly Garment[];
  /** Ids of garments read from pasted links: their cards say "From your link". */
  fromLink?: ReadonlySet<string>;
  /** Every garment the app may show (useGarments: no samples in a store build). */
  garments: readonly Garment[];
  head: HeadKind;
  onHeadChange: (head: HeadKind) => void;
  /** Back to the screen that opened the Fitting room (it's pushed over the tabs, not a tab). */
  onBack: () => void;
  onEditBody: () => void;
  /** Open Fit details for the garment shown, in its size. */
  onDetails: (garmentId: string, size: string) => void;
  onSaveOutfit: () => void;
  /** Development only: a way into the mannequin lab, at the bottom of the panel. */
  devTools?: React.ReactNode;
  /** False while another tab is on screen: the neighbours' odds wait (default true). */
  prefetch?: boolean;
  /** Test mode (development and fit-test builds only): its results and what to do with them. */
  testing?: {
    records: FitTestRecord[];
    /** The stored anchor, so a result says what the prediction was compared with. */
    anchor: Anchor | null;
    onAdd: (record: FitTestRecord) => void;
    onClear: () => void;
    onExport: () => void;
  };
}

/** A worn garment, fitted: what the drawing needs. */
interface Worn {
  garment: Garment;
  size: string;
  fits: GarmentFit[];
  fit: GarmentFit;
}

/** The slot whose tab is open: its odds too (face, stamp, answer, size dots). */
interface Slot extends Worn {
  odds: GarmentOdds;
  recommended: string | null;
}

const CAROUSEL_LABEL: Record<GarmentCategory, string> = { top: 'Tops', bottom: 'Bottoms', onepiece: 'Dresses', outer: 'Jackets' };

/** garmentOdds, timed the first time per garment (and what's under it) in development. */
function oddsFor(model: BodyModel, garment: Garment, preference: PreferenceSpec, under?: UnderLayer): GarmentOdds {
  const key = under ? `${garment.id} over ${under.garment.id} ${under.sizeLabel}` : garment.id;
  return firstLook(key, () => garmentOdds(model, garment, preference, under));
}

/** The haptic for a size or garment picked by tap or swipe (the phone's own settings decide if it plays). */
const tick = () => void Haptics.selectionAsync().catch(() => {});

/**
 * The Fitting room (the web FittingRoom): the way back and the units, with the room under them once
 * there's a body to fit clothes to.
 */
export function FittingRoom({ model, ...props }: FittingRoomProps) {
  const { record, onRecordChange, units, onUnitsChange, onBack, onEditBody } = props;
  const [asking, setAsking] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const room = useRef<ViewInstance>(null);

  return (
    <KeypadHost scroll={scroll}>
      <ScrollView
        ref={scroll}
        style={styles.screen}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets>
        <View style={styles.back}>
          {/* Spoken in full: the mannequin's Front / Back switch has a "Back" too. */}
          <Button
            variant="quiet"
            size="sm"
            title="Back"
            accessibilityLabel="Back from the Fitting room"
            onPress={onBack}
            testID="fitting-room-back"
          />
        </View>
        <View style={styles.bar}>
          <Wordmark />
          <Segmented
            label="Units"
            hideLabel
            value={units}
            options={[
              { value: 'metric', label: 'cm' },
              { value: 'imperial', label: 'in' },
            ]}
            onChange={onUnitsChange}
            style={styles.units}
          />
          <View style={styles.edit}>
            <Button variant="quiet" size="sm" title="Your size" onPress={onEditBody} />
          </View>
        </View>
        <AskHeight
          needs={modelNeeds(record)}
          record={record}
          units={units}
          onChange={onRecordChange}
          answer={room}
          onAsking={setAsking}
          style={styles.ask}
        />
        {model && (
          <View ref={room}>
            <Room model={model} asking={asking} {...props} />
          </View>
        )}
      </ScrollView>
    </KeypadHost>
  );
}

type RoomProps = Omit<FittingRoomProps, 'model' | 'onUnitsChange' | 'onBack' | 'onEditBody'> & {
  model: BodyModel;
  /** Her height is still being asked for above. */
  asking: boolean;
};

/** What's on the mannequin, its plain fit answer, sizes, and the browsing panel. The numbers live in the Fit details sheet. */
function Room({
  body,
  model,
  asking,
  record,
  onRecordChange,
  preference,
  units,
  outfit,
  onOutfitChange: setSaved,
  catalogue,
  onCatalogueChange,
  shown,
  fromLink,
  garments,
  head,
  onHeadChange,
  onDetails,
  onSaveOutfit,
  devTools,
  prefetch = true,
  testing,
}: RoomProps) {
  const { bodyType } = record;
  // Open on the dress when one is worn: the Top tab would have nothing on to show.
  const [browsing, setBrowsing] = useState<GarmentCategory>(() => (outfit.onepieceId ? 'onepiece' : 'top'));
  // Which side of the mannequin is shown; a drawing choice only, not stored.
  const [view, setView] = useState<Side>('front');
  // Only the garments the app may show: a hidden one (a sample in a store build) is never put on.
  const findGarment = (id: string) => garments.find((g) => g.id === id);

  const wornIn = (id: string | null, size: string | null, under?: UnderLayer): Worn | null => {
    const garment = id ? findGarment(id) : undefined;
    if (!garment || !size) return null;
    const fits = fitAllSizes(model, garment, under);
    return { garment, size, fits, fit: fits.find((f) => f.sizeLabel === size)! };
  };
  // A handful of sizes per garment: cheap enough every render.
  const top = wornIn(outfit.topId, outfit.topSize);
  const bottom = wornIn(outfit.bottomId, outfit.bottomSize);
  const onepiece = wornIn(outfit.onepieceId, outfit.onepieceSize);
  // A jacket is fitted over the top (or the dress) under it; its size cards elsewhere stay bare-body.
  const topGarment = (top ?? onepiece)?.garment;
  const topSize = (top ?? onepiece)?.size;
  const under = useMemo<UnderLayer | undefined>(
    () => (topGarment && topSize ? { garment: topGarment, sizeLabel: topSize } : undefined),
    [topGarment, topSize],
  );
  const outer = wornIn(outfit.outerId, outfit.outerSize, under);

  // The Dress tab shows when there's a dress on show or one is worn (none for a men's body on its own sizing).
  const hasDresses = onepiece !== null || shown.some((g) => g.category === 'onepiece');
  const tab: GarmentCategory = browsing === 'onepiece' && !hasDresses ? 'top' : browsing;
  // Odds (500 samples the first time) only for the open tab's garment: a jacket worn over a
  // top isn't re-sampled each time the top changes on the Top tab (cached when its tab opens).
  const shownSlot = { top, bottom, outer, onepiece }[tab];
  const activeOdds = shownSlot ? oddsFor(model, shownSlot.garment, preference, tab === 'outer' ? under : undefined) : null;
  const active: Slot | null = shownSlot && activeOdds ? { ...shownSlot, odds: activeOdds, recommended: activeOdds.recommended } : null;

  // The face follows the shown size's verdict tone; the ちょうど stamp shows when it is the
  // suggested size and the headline says it fits, and drops once per garment + size.
  const face = active ? fittingHeadline(active.odds, active.size, active.garment).tone : 'unknown';
  const stamp = active && isJustRight(active.odds, active.size, active.garment) ? stampKey(active.garment.id, active.size) : null;
  const dropping = useStampDrop(stamp);

  function chooseGarment(id: string) {
    const garment = findGarment(id);
    if (!garment) return;
    tick();
    // A jacket starts in the size suggested over the top it goes on; anything else in its
    // suggested size (timed here, where it's first worked out, not in the render after).
    const overTop = garment.category === 'outer' ? oddsFor(model, garment, preference, under).recommended : null;
    if (garment.category !== 'outer') oddsFor(model, garment, preference);
    setSaved(wearGarment(outfit, garment, overTop ?? defaultSize(model, garment, preference)));
  }

  function chooseSize(size: string) {
    tick();
    if (tab === 'top') setSaved({ ...outfit, topSize: size });
    else if (tab === 'bottom') setSaved({ ...outfit, bottomSize: size });
    else if (tab === 'onepiece') setSaved({ ...outfit, onepieceSize: size });
    else setSaved({ ...outfit, outerSize: size });
  }

  const takeOffJacket = () => setSaved({ ...outfit, outerId: null, outerSize: null });

  // The carousel: what's on show in this category, plus the worn garment if the filter hides it.
  const inCategory = shown.filter((g) => g.category === tab);
  // By id, never by object: two copies of one garment (say, a fetched one readied twice) are the same garment.
  const carousel = active && !inCategory.some((g) => g.id === active.garment.id) ? [active.garment, ...inCategory] : inCategory;
  const show = catalogueToggle(bodyType, catalogue);

  // The garments either side of the one on show (or the first, when none is worn), worked out
  // a tick at a time after this render, so swiping on to them is instant. A jacket's are worked
  // out over the top under it, as they'll be shown; a new tab drops the old tab's queue.
  const at = active ? carousel.findIndex((g) => g.id === active.garment.id) : -1;
  const neighbours = (at < 0 ? [carousel[0]] : [carousel[at - 1], carousel[at + 1]]).filter((g): g is Garment => g !== undefined);
  usePrefetchOdds(model, preference, neighbours, { active: prefetch, under: tab === 'outer' ? under : undefined });

  const worn = (s: Worn | null): WornGarment | undefined => (s ? { garment: s.garment, sizeLabel: s.size, fit: s.fit } : undefined);

  return (
    <>
      <View style={styles.garment}>
        <View style={styles.garmentName}>
          {active && (
            <>
              <Text style={styles.name} numberOfLines={1}>
                {active.garment.name}
              </Text>
              <Text style={styles.brand} numberOfLines={1}>
                {active.garment.brand}
              </Text>
            </>
          )}
        </View>
        <Segmented
          label="View"
          hideLabel
          value={view}
          options={[
            { value: 'front', label: 'Front' },
            { value: 'back', label: 'Back' },
          ]}
          onChange={setView}
          style={styles.view}
        />
      </View>

      {active && (
        <View style={styles.answer}>
          <FitAnswer garment={active.garment} size={active.size} odds={active.odds} />
        </View>
      )}

      <Stage
        head={head}
        onHeadChange={onHeadChange}
        stamp={stamp}
        dropping={dropping}
        onStampLanded={() => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})}
        onSave={onSaveOutfit}>
        <Mannequin
          body={model.measurements}
          top={worn(top)}
          bottom={worn(bottom)}
          onepiece={worn(onepiece)}
          outer={worn(outer)}
          frame="body"
          view={view}
          showHeightTape={false}
          head={head}
          face={face}
        />
      </Stage>

      {active && (
        <View style={styles.sizes}>
          <SizePicker
            key={active.garment.id}
            layout="row"
            fits={active.fits}
            selected={active.size}
            recommended={active.recommended}
            odds={active.odds}
            onSelect={chooseSize}
          />
          <View style={styles.details}>
            <Button variant="outline" title="See fit details" onPress={() => onDetails(active.garment.id, active.size)} />
          </View>
        </View>
      )}

      <View style={styles.panel}>
        <Segmented
          label="Browsing"
          hideLabel
          value={tab}
          options={[
            { value: 'top', label: 'Top' },
            { value: 'bottom', label: 'Bottom' },
            ...(hasDresses ? [{ value: 'onepiece' as const, label: 'Dress' }] : []),
            { value: 'outer', label: 'Jacket' },
          ]}
          onChange={setBrowsing}
        />

        {carousel.length > 0 ? (
          <GarmentCarousel
            key={`${tab}-${catalogue}`}
            label={CAROUSEL_LABEL[tab]}
            garments={carousel}
            selectedId={active?.garment.id ?? null}
            onSelect={chooseGarment}
            fromLink={fromLink}
            headerAction={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={show.accessibleName}
                onPress={() => onCatalogueChange(show.next)}
                hitSlop={{ top: 6, bottom: 6 }}
                style={({ pressed }) => [styles.show, pressed && styles.pressed]}>
                <Text style={styles.showText} numberOfLines={1}>
                  {show.label}
                </Text>
              </Pressable>
            }
          />
        ) : (
          <View style={styles.empty}>
            <ThemedText tone="muted">{emptyCategoryText(bodyType, tab)}</ThemedText>
            <Button variant="outline" size="sm" title="Show all" onPress={() => onCatalogueChange('all')} />
          </View>
        )}

        {tab === 'outer' && outer && <Button variant="outline" size="sm" title="Take off the jacket" onPress={takeOffJacket} />}

        {DEV_TOOLS && testing && !asking && (
          // A result keeps the tester's own height and weight, never a weight worked back.
          <AskHeight needs={body ? null : 'height-and-weight'} record={record} units={units} onChange={onRecordChange} />
        )}
        {DEV_TOOLS && testing && body && (
          <FitTestPanel
            key={active ? `${active.garment.id}-${active.size}` : 'none'}
            garment={active ? active.garment : null}
            size={active ? active.size : null}
            fit={active ? active.fit : null}
            records={testing.records}
            onClear={testing.onClear}
            onExport={testing.onExport}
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
                under: tab === 'outer' ? under : undefined,
              });
              testing.onAdd(makeFitTest(makeId(), new Date().toISOString(), active.garment.id, active.size, answers, prediction));
            }}
          />
        )}

        {devTools}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingBottom: 0 },
  back: { paddingHorizontal: spacing.xs },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 2, paddingHorizontal: spacing.md },
  units: { width: 96 },
  edit: { marginLeft: 'auto' },
  ask: { paddingTop: 14, paddingHorizontal: spacing.md, paddingBottom: 24 },
  // Garment name and brand on the left, Front/Back on the right.
  garment: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 10, paddingHorizontal: spacing.md },
  garmentName: { flex: 1, minWidth: 0 },
  name: { fontFamily: fonts.display, fontSize: 15, lineHeight: 20, color: colors.ink },
  brand: { fontFamily: fonts.text, fontSize: 14, lineHeight: 19, color: colors.muted },
  view: { width: 132 },
  answer: { paddingTop: 14, paddingHorizontal: spacing.md },
  sizes: { gap: 14, paddingTop: 8, paddingHorizontal: spacing.md },
  details: { alignItems: 'center' },
  panel: {
    gap: 20,
    marginTop: 24,
    paddingTop: 18,
    paddingHorizontal: spacing.md,
    paddingBottom: 32,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderTopWidth: 1.5,
    borderColor: colors.line,
  },
  // The compact Show chip in the carousel header: looks 32 tall, takes taps over 44.
  show: {
    minHeight: 32,
    minWidth: 44,
    maxWidth: 150,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  showText: { fontFamily: fonts.textBold, fontSize: 13, lineHeight: 17, color: colors.ink },
  pressed: { opacity: 0.7 },
  empty: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 16, rowGap: 8, paddingVertical: 16 },
});
