import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ScrollViewInstance, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import type { BodyModel } from '@choudo/core/domain/body';
import { fitAllSizes, measurementHint, type PreferenceSpec } from '@choudo/core/domain/fit';
import type { Garment } from '@choudo/core/domain/garments';
import { BODY_CHARTS, earnsCommission, type BrandProduct } from '@choudo/core/domain/links';
import { modelNeeds, type BodyRecord, type ShopBody } from '@choudo/core/domain/sizes';
import { brandAnswer, brandChartAnswer, COMMISSION_LINE, priceText } from '@choudo/core/ui-logic/brandText';
import { yourSize } from '@choudo/core/ui-logic/fitText';
import { ALSO_FITS_YOU, forYouLine, MEASUREMENTS_STAY, photoCredit, shopButtonSize, sizeTagNote, tryInFittingRoom } from '@choudo/core/ui-logic/itemText';
import { alsoFits } from '@choudo/core/ui-logic/state/feed';
import { garmentOdds } from '@choudo/core/ui-logic/state/odds';
import { defaultSize } from '@choudo/core/ui-logic/state/outfit';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { AskHeight } from '@/components/ask-height';
import { AskMissing } from '@/components/ask-missing';
import { BrandPhoto } from '@/components/brand-photo';
import { Button } from '@/components/button';
import { FitFeedback } from '@/components/fit-feedback';
import { FitReadout } from '@/components/fit-readout';
import { GarmentIcon } from '@/components/garment-icon';
import { HangTag } from '@/components/hang-tag';
import { HeartIcon } from '@/components/heart-icon';
import { KeypadHost } from '@/components/keypad';
import { ShopButton } from '@/components/shop-button';
import { SizeTabs } from '@/components/size-tabs';
import { ThemedText } from '@/components/themed-text';
import { colors, fonts, light, radius, spacing } from '@/theme';

import { BrandFit } from './brand-fit';

export interface ItemPageProps {
  item: Garment | BrandProduct;
  /** What a garment is fitted to; null until there's a height, which its page asks for. */
  model: BodyModel | null;
  record: BodyRecord;
  /** She answered what the piece needs. */
  onRecordChange: (record: BodyRecord) => void;
  /** What a brand's chart goes by. */
  shop: ShopBody;
  preference: PreferenceSpec;
  units: UnitSystem;
  /** The brand products "Also fits you" picks from. */
  candidates: readonly BrandProduct[];
  saved: boolean;
  onToggleSave: (size: string) => void;
  onBack: () => void;
  onOpen: (item: BrandProduct) => void;
  onTryOn: (garment: Garment, size: string) => void;
  onEditBody: () => void;
  /** Test mode: each zone's chances. */
  showOdds: boolean;
  /** Test mode: the measuring tape, until users have tried it. */
  showTape: boolean;
}

/** The brand's photo's height (the website's 470 px). */
const PHOTO_HEIGHT = 470;

/** One piece (the website's ItemPage): its photo, its sizes, and how the picked one fits you. Give it a `key` per item. */
export function ItemPage({ item, ...props }: ItemPageProps) {
  return 'chartKey' in item ? <BrandItem product={item} {...props} /> : <GarmentItem garment={item} {...props} />;
}

type ItemProps = Omit<ItemPageProps, 'item'>;

/** A brand's own product, sized by the brand's body chart. */
function BrandItem({ product, record, onRecordChange, units, shop, candidates, saved, onToggleSave, onBack, onOpen, onEditBody, showTape }: ItemProps & { product: BrandProduct }) {
  const { size: suggested, need } = brandAnswer(product, shop);
  // Your size, when it's one the piece is made in.
  const yours = product.sizes.includes(suggested) ? suggested : null;
  const places = brandChartAnswer(product, shop);
  const [picked, setPicked] = useState<string | null>(null);
  // Too big for every size: the largest is the closest.
  const size = picked ?? yours ?? (places.kind === 'too-big' ? places.largest : (product.sizesInStock[0] ?? product.sizes[0]!));
  const { name: brand, brand: from } = BODY_CHARTS[product.chartKey];
  const others = alsoFits(product, candidates, shop);

  return (
    <ItemFrame
      brand={brand}
      name={product.title}
      price={priceText(product.price)}
      photo={
        <>
          <BrandPhoto product={product} style={StyleSheet.absoluteFill} width={1200} />
          <Text style={styles.credit}>{photoCredit(brand)}</Text>
        </>
      }
      tag={yours !== null ? <HangTag size={size} note={sizeTagNote(size, yours)} scale="item" style={styles.tag} /> : null}
      saved={saved}
      onToggleSave={() => onToggleSave(need ? '' : size)}
      onBack={onBack}>
      <AskMissing kind={product.kind} need={need} from={from} record={record} units={units} onChange={onRecordChange}>
        <BrandFit product={product} shop={shop} yours={yours} size={size} onSelect={setPicked} showTape={showTape} onEditBody={onEditBody} where="item" />
      </AskMissing>
      <View style={styles.shop}>
        <ShopButton product={product} size={yours === null ? undefined : shopButtonSize(size, product.sizesInStock)} stretch />
        <ThemedText variant="small" tone="muted">
          {MEASUREMENTS_STAY}
        </ThemedText>
        {earnsCommission(product) && (
          <ThemedText variant="small" tone="muted">
            {COMMISSION_LINE}
          </ThemedText>
        )}
        <FitFeedback productId={product.id} />
      </View>
      {others.length > 0 && <AlsoFits others={others} shop={shop} onOpen={onOpen} />}
    </ItemFrame>
  );
}

/** Up to three other pieces of the same kind you can buy in your size. */
function AlsoFits({ others, shop, onOpen }: { others: readonly BrandProduct[]; shop: ShopBody; onOpen: (item: BrandProduct) => void }) {
  const { width } = useWindowDimensions();
  const cell = (width - 2 * 20 - 2 * 12) / 3;
  return (
    <View style={styles.also}>
      <Text style={styles.alsoTitle} accessibilityRole="header">
        {ALSO_FITS_YOU}
      </Text>
      <View style={styles.alsoRow}>
        {others.map((other) => {
          const brand = BODY_CHARTS[other.chartKey].name;
          const line = forYouLine(brandAnswer(other, shop).size);
          return (
            <Pressable
              key={other.id}
              accessibilityRole="button"
              accessibilityLabel={`${brand} ${other.title}, ${line}`}
              onPress={() => onOpen(other)}
              style={({ pressed }) => [{ width: cell }, pressed && styles.pressed]}>
              <BrandPhoto product={other} style={[styles.alsoPhoto, { height: cell * 1.5 }]} width={400} />
              <Text style={styles.alsoBrand}>{brand}</Text>
              <Text style={styles.alsoLine}>{line}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** A catalogue garment, sized by the fit engine once there's a height. */
function GarmentItem({ garment, model, record, onRecordChange, preference, units, saved, onToggleSave, onBack, onTryOn, onEditBody, showOdds }: ItemProps & { garment: Garment }) {
  const insets = useSafeAreaInsets();
  const [picked, setPicked] = useState<string | null>(null);
  const size = model && (picked ?? defaultSize(model, garment, preference));
  const yours = model && yourSize(garmentOdds(model, garment, preference));
  const answer = useRef<ViewInstance>(null);

  return (
    <ItemFrame
      brand={garment.brand}
      name={garment.name}
      price={null}
      photo={
        <View style={styles.icon}>
          <GarmentIcon garment={garment} />
        </View>
      }
      tag={size && yours ? <HangTag size={size} note={sizeTagNote(size, yours)} scale="item" style={styles.tag} /> : null}
      saved={saved}
      onToggleSave={() => onToggleSave(size ?? '')}
      onBack={onBack}
      garmentPanel
      footer={
        // A garment's fit is long: the main action stays in reach while it scrolls.
        size && (
          <View style={[styles.footer, { paddingBottom: 14 + insets.bottom }]}>
            <Button title={tryInFittingRoom(size)} onPress={() => onTryOn(garment, size)} stretch />
          </View>
        )
      }>
      <AskHeight needs={modelNeeds(record)} record={record} units={units} onChange={onRecordChange} answer={answer} />
      {model && size && (
        <View ref={answer} style={styles.sizes}>
          <GarmentSizes garment={garment} model={model} preference={preference} units={units} size={size} onSelect={setPicked} onEditBody={onEditBody} showOdds={showOdds} />
        </View>
      )}
    </ItemFrame>
  );
}

type GarmentSizesProps = Pick<ItemProps, 'preference' | 'units' | 'onEditBody' | 'showOdds'> & {
  garment: Garment;
  model: BodyModel;
  size: string;
  onSelect: (size: string) => void;
};

/** A garment's sizes, and the whole fit of the picked one. */
function GarmentSizes({ garment, model, preference, units, size, onSelect, onEditBody, showOdds }: GarmentSizesProps) {
  const fits = useMemo(() => fitAllSizes(model, garment), [model, garment]);
  const odds = useMemo(() => garmentOdds(model, garment, preference), [model, garment, preference]);
  const hint = useMemo(() => measurementHint(model, garment, preference, { current: odds.recommended }), [model, garment, preference, odds]);

  return (
    <>
      <SizeTabs sizes={fits.map((f) => f.sizeLabel)} selected={size} soldOut={[]} onSelect={onSelect} />
      <FitReadout
        garment={garment}
        fit={fits.find((f) => f.sizeLabel === size)!}
        units={units}
        odds={odds}
        preference={preference}
        hint={hint}
        showOdds={showOdds}
        onEditBody={onEditBody}
      />
      {showOdds && (
        <ThemedText variant="small" tone="muted">
          {`Chances come from ${odds.samples} tries with your measurements, the garment’s and your taste each nudged within how sure we are of them.`}
        </ThemedText>
      )}
    </>
  );
}

interface ItemFrameProps {
  brand: string;
  name: string;
  price: string | null;
  photo: ReactNode;
  /** The hang tag, hanging off the photo's bottom edge. */
  tag: ReactNode;
  saved: boolean;
  onToggleSave: () => void;
  onBack: () => void;
  /** A garment's drawing sits on a tint panel, not full height. */
  garmentPanel?: boolean;
  /** Kept under the scrolling details (a garment's Try it on). */
  footer?: ReactNode;
  children: ReactNode;
}

/** What every item page shares: the photo with Back and Save on it, then the piece's name over its sizes. */
function ItemFrame({ brand, name, price, photo, tag, saved, onToggleSave, onBack, garmentPanel = false, footer, children }: ItemFrameProps) {
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);
  return (
    <KeypadHost scroll={scroll}>
      <ScrollView
        ref={scroll}
        style={styles.screen}
        contentContainerStyle={{ paddingBottom: footer ? spacing.lg : spacing.xl + insets.bottom }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets>
        <View style={[styles.photo, garmentPanel && styles.panel, { height: PHOTO_HEIGHT + insets.top }]}>
          {photo}
          <RoundIcon label="Back" onPress={onBack} style={[styles.back, { top: insets.top + 8 }]}>
            <Svg viewBox="0 0 24 24" width={22} height={22} fill="none" stroke={colors.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" accessible={false}>
              <Path d="M15 5l-7 7 7 7" />
            </Svg>
          </RoundIcon>
          <RoundIcon label={`Save ${brand} ${name}`} selected={saved} onPress={onToggleSave} style={[styles.save, { top: insets.top + 8 }]}>
            <HeartIcon filled={saved} />
          </RoundIcon>
          {tag}
        </View>
        <View style={styles.details}>
          <View>
            <View style={styles.brandRow}>
              <Text style={styles.brand}>{brand}</Text>
              {price && <Text style={[styles.brand, styles.num]}>{price}</Text>}
            </View>
            <Text style={styles.name} accessibilityRole="header">
              {name}
            </Text>
          </View>
          {children}
        </View>
      </ScrollView>
      {footer}
    </KeypadHost>
  );
}

function RoundIcon({ label, selected, onPress, style, children }: { label: string; selected?: boolean; onPress: () => void; style: object; children: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.round, style, pressed && styles.pressed]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  photo: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.tintStrong },
  panel: { backgroundColor: light.tint },
  icon: { width: 200, alignItems: 'center' },
  credit: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderTopRightRadius: radius.card,
    backgroundColor: colors.bg,
    fontFamily: fonts.text,
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
  },
  // Hangs off the photo's bottom edge.
  tag: { position: 'absolute', bottom: -14, right: 20 },
  round: { position: 'absolute', width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  back: { left: 12 },
  save: { right: 12 },
  details: { gap: 20, paddingTop: 24, paddingHorizontal: 20 },
  brandRow: { flexDirection: 'row', gap: 12 },
  brand: { fontFamily: fonts.text, fontSize: 14, lineHeight: 20, color: colors.muted },
  num: { fontVariant: ['tabular-nums'] },
  name: { marginTop: 4, fontFamily: fonts.display, fontSize: 30, lineHeight: 34, color: colors.ink },
  sizes: { gap: 20 },
  shop: { gap: 10 },
  also: { gap: 12, paddingTop: 20, borderTopWidth: 1, borderTopColor: colors.line },
  alsoTitle: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26, color: colors.ink },
  alsoRow: { flexDirection: 'row', gap: 12 },
  alsoPhoto: { marginBottom: 6, borderRadius: radius.card },
  alsoBrand: { fontFamily: fonts.text, fontSize: 12, lineHeight: 16, color: colors.muted },
  alsoLine: { fontFamily: fonts.text, fontSize: 12, lineHeight: 16, color: colors.ink },
  footer: { paddingTop: 10, paddingHorizontal: 20, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.line },
  pressed: { opacity: 0.7 },
});
