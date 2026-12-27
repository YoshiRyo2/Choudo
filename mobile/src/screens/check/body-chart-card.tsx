import { useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { BodyType } from '@choudo/core/domain/body';
import { bodyChartName, BODY_CHARTS, earnsCommission, PIECE_KINDS, pieceKindOf, pieceSizingOf, soldSizes, type BodyChartLink, type BrandProduct, type PieceKind } from '@choudo/core/domain/links';
import { pageChart, type BodyRecord, type ShopBody } from '@choudo/core/domain/sizes';
import { bothSystems, brandAnswer, brandChartAnswer, COMMISSION_LINE, priceText } from '@choudo/core/ui-logic/brandText';
import { BODY_WORD } from '@choudo/core/ui-logic/catalogueText';
import { BODY_CHART_TEXT, bodyChartRefusal, bodyChartText, notKindText, PIECE_KIND_LABEL } from '@choudo/core/ui-logic/checkText';
import { needsBetterFit, photoCredit, shopButtonSize, sizeTagNote } from '@choudo/core/ui-logic/itemText';
import { betterFits, catalogueMatch } from '@choudo/core/ui-logic/state/feed';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { AskMissing } from '@/components/ask-missing';
import { BrandPhoto } from '@/components/brand-photo';
import { Button } from '@/components/button';
import { HangTag } from '@/components/hang-tag';
import { ShopButton } from '@/components/shop-button';
import { BrandFit } from '@/screens/item/brand-fit';
import { colors, fonts, radius, spacing } from '@/theme';

import { BetterFits } from './better-fits';

export interface BodyChartCardProps {
  link: BodyChartLink;
  record: BodyRecord;
  shop: ShopBody;
  units: UnitSystem;
  /** She answered what was missing. */
  onRecordChange: (record: BodyRecord) => void;
  /** The brand products the link may be one of, and "These fit you better" picks from. */
  candidates: readonly BrandProduct[];
  onOpenItem: (item: BrandProduct) => void;
  /** "Open at <brand>": the pasted link, when Choudo's catalogue doesn't have the piece. */
  onOpenProduct: (url: string) => void;
  /** "Add your measurement" opens Your size. */
  onEditBody: () => void;
  /** Test mode: the measuring tape. */
  testing: boolean;
}

/** The photo's largest size: 4:5, at most 360 pt tall (the website's 288 × 360 on a phone). */
const PHOTO_MAX_HEIGHT = 360;

/**
 * A body-chart brand's product (Princess Polly, Edikted), size by size by the brand's body chart (the
 * website's BodyChartCard). Nothing is fetched: its photo, price and stock show only when Choudo's
 * catalogue has it. Every chart is a women's one, so a men's piece gets no size, and a link that doesn't
 * say asks first. Then, when your measurements land in more than one size, pieces that fit in one.
 * Give it a `key` per link.
 */
export function BodyChartCard({ link, record, shop, units, onRecordChange, candidates, onOpenItem, onOpenProduct, onEditBody, testing }: BodyChartCardProps) {
  // Oh Polly's letters: they're what the page asks for, so her own size there counts.
  const chart = pageChart(BODY_CHARTS[link.chart].brand);
  const text = bodyChartText(chart);
  const match = catalogueMatch({ chartKey: link.chart, handle: link.handle }, candidates);
  // The link first: Alo lists some men's pieces for women too. The catalogue keeps only women's (readBrandProduct).
  const said = pieceSizingOf(link) ?? (match ? chart.sizing : null);
  const [told, setTold] = useState<BodyType | null>(null);
  const sizing = said ?? told;
  const chartApplies = sizing === chart.sizing;
  const refusal = bodyChartRefusal(chart, sizing, link.handle);
  const [kind, setKind] = useState<PieceKind | null>(() => match?.kind ?? pieceKindOf(link));
  const [picking, setPicking] = useState(kind === null);
  /** The size picked for this kind; your size until then. */
  const [picked, setPicked] = useState<string | null>(null);
  const { width } = useWindowDimensions();
  const photoWidth = Math.min(width - 2 * spacing.md, (PHOTO_MAX_HEIGHT * 4) / 5);

  // Without stock to go by, nothing is marked sold out.
  const sizes = [...soldSizes(chart, link.handle).sizes];
  const piece = chartApplies && kind ? { ...(match ?? { chartKey: chart.key, handle: link.handle, sizes, sizesInStock: sizes }), kind } : null;
  const answer = piece && brandAnswer(piece, shop);
  const yours = piece && answer && piece.sizes.includes(answer.size) ? answer.size : null;
  const places = piece && brandChartAnswer(piece, shop);
  // Too big for every size: the largest is the closest.
  const size = picked ?? yours ?? (places?.kind === 'too-big' ? places.largest : (match?.sizes ?? sizes)[0]!);
  const better = piece && places && needsBetterFit(places) ? betterFits(piece, candidates, shop) : [];
  const price = match && priceText(match.price);
  // Under the Women's / Men's question when it's asked: above it, an answer would push the chips down.
  const kindLine = chartApplies && kind && !picking && (
    <View style={styles.kindRow}>
      <Text style={styles.kind}>{PIECE_KIND_LABEL[kind]} ·</Text>
      <Pressable accessibilityRole="button" testID="change-kind" onPress={() => setPicking(true)} style={styles.kindLink}>
        <Text style={styles.link}>{notKindText(kind)}</Text>
      </Pressable>
    </View>
  );

  function tell(next: BodyType) {
    setTold(next);
    const refused = bodyChartRefusal(chart, next, link.handle);
    // Queued, so VoiceOver says it after reading the chip it just pressed, not instead of it.
    if (refused) AccessibilityInfo.announceForAccessibilityWithOptions(`${refused.title} ${refused.why}`, { queue: true });
  }

  return (
    <View style={styles.card} testID="body-chart-result">
      {match && (
        <View style={[styles.hero, { width: photoWidth, height: (photoWidth * 5) / 4 }]}>
          <BrandPhoto key={match.id} product={match} style={styles.photo} width={1000} />
          <Text style={styles.credit}>{photoCredit(chart.name)}</Text>
          {yours !== null && <HangTag size={size} note={sizeTagNote(size, yours)} scale="item" style={styles.tag} />}
        </View>
      )}

      <View>
        <View style={styles.brandRow}>
          <Text style={styles.brand}>{chart.name}</Text>
          {price && <Text style={[styles.brand, styles.num]}>{price}</Text>}
        </View>
        <Text style={styles.name} accessibilityRole="header">
          {match?.title ?? bodyChartName(link.handle) ?? text.unnamed}
        </Text>
        {said !== null && kindLine}
      </View>

      {said === null && (
        <View style={styles.block}>
          <Text style={styles.text}>{BODY_CHART_TEXT.askSizing}</Text>
          <Text style={styles.kind}>{BODY_CHART_TEXT.askSizingHelp}</Text>
          <View style={styles.chips} accessibilityLabel={BODY_CHART_TEXT.askSizing}>
            {(['womens', 'mens'] as const).map((s) => (
              <Pressable
                key={s}
                accessibilityRole="button"
                accessibilityLabel={`${BODY_WORD[s]} piece`}
                accessibilityState={{ selected: s === told }}
                onPress={() => tell(s)}
                style={({ pressed }) => [styles.chip, s === told && styles.chipSelected, pressed && styles.pressed]}>
                <Text style={[styles.chipLabel, s === told && styles.chipLabelSelected]}>{BODY_WORD[s]}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {refusal && (
        <View style={styles.block}>
          <Text style={[styles.text, styles.bold]}>{refusal.title}</Text>
          <Text style={styles.text}>{refusal.why}</Text>
        </View>
      )}

      {said === null && kindLine}

      {chartApplies && picking && (
        <View style={styles.block}>
          <Text style={styles.text}>{BODY_CHART_TEXT.askKind}</Text>
          <View style={styles.chips} accessibilityLabel={BODY_CHART_TEXT.askKind}>
            {PIECE_KINDS.map((k) => {
              const selected = k === kind;
              return (
                <Pressable
                  key={k}
                  accessibilityRole="button"
                  accessibilityLabel={`Kind: ${PIECE_KIND_LABEL[k]}`}
                  accessibilityState={{ selected }}
                  testID={`kind-${k}`}
                  onPress={() => {
                    setKind(k);
                    setPicked(null);
                    setPicking(false);
                  }}
                  style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && styles.pressed]}>
                  <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>{PIECE_KIND_LABEL[k]}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {piece && answer && (
        <AskMissing kind={piece.kind} need={answer.need} from={chart.brand} record={record} units={units} onChange={onRecordChange}>
          <BrandFit
            product={piece}
            shop={shop}
            yours={yours}
            tagged={match !== null && yours !== null}
            headline={match ? null : bothSystems(chart.brand, link.handle, piece.kind, shop)}
            size={size}
            onSelect={setPicked}
            showTape={testing}
            onEditBody={onEditBody}
            where="check"
          />
        </AskMissing>
      )}

      {match ? (
        <ShopButton product={match} size={yours === null ? undefined : shopButtonSize(size, match.sizesInStock)} stretch />
      ) : (
        <Button title={text.openAt} onPress={() => onOpenProduct(link.url)} stretch />
      )}
      {match && earnsCommission(match) && <Text style={styles.commission}>{COMMISSION_LINE}</Text>}

      {kind && better.length > 0 && <BetterFits items={better} kind={kind} shop={shop} onOpenItem={onOpenItem} />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 20 },
  // Room under it for the tag hanging off its bottom edge.
  hero: { alignSelf: 'center', marginBottom: 8 },
  photo: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.s },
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
  tag: { position: 'absolute', bottom: -14, right: 16 },
  brandRow: { flexDirection: 'row', gap: 12 },
  brand: { fontFamily: fonts.text, fontSize: 14, lineHeight: 20, color: colors.muted },
  num: { fontVariant: ['tabular-nums'] },
  name: { marginTop: 4, fontFamily: fonts.display, fontSize: 26, lineHeight: 31, color: colors.ink },
  kindRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  kind: { fontFamily: fonts.text, fontSize: 13, lineHeight: 19, color: colors.muted },
  kindLink: { minHeight: 44, justifyContent: 'center' },
  link: { fontFamily: fonts.textSemiBold, fontSize: 13, lineHeight: 19, color: colors.ink, textDecorationLine: 'underline' },
  block: { gap: 8 },
  text: { fontFamily: fonts.text, fontSize: 16, lineHeight: 23, color: colors.ink },
  bold: { fontFamily: fonts.textBold },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 64,
    minHeight: 44,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: radius.pill,
  },
  chipSelected: { backgroundColor: colors.ink },
  chipLabel: { fontFamily: fonts.textSemiBold, fontSize: 15, lineHeight: 20, color: colors.ink },
  chipLabelSelected: { color: colors.surface },
  commission: { marginTop: -12, fontFamily: fonts.text, fontSize: 13, lineHeight: 19, color: colors.muted },
  pressed: { opacity: 0.7 },
});
