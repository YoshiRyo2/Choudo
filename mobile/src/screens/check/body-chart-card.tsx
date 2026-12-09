import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { BodyModel } from '@choudo/core/domain/body';
import { bodyChartName, BODY_CHARTS, earnsCommission, PIECE_KINDS, pieceKindOf, soldSizes, type BodyChartLink, type BrandProduct, type PieceKind } from '@choudo/core/domain/links';
import { brandAnswer, brandChartAnswer, brandTrust, COMMISSION_LINE, priceText } from '@choudo/core/ui-logic/brandText';
import { BODY_CHART_TEXT, bodyChartText, notKindText, PIECE_KIND_LABEL } from '@choudo/core/ui-logic/checkText';
import { needsBetterFit, photoCredit, shopSize, sizeTagNote } from '@choudo/core/ui-logic/itemText';
import { betterFits, catalogueMatch } from '@choudo/core/ui-logic/state/feed';

import { BrandPhoto } from '@/components/brand-photo';
import { Button } from '@/components/button';
import { HangTag } from '@/components/hang-tag';
import { ShopButton } from '@/components/shop-button';
import { BrandFit } from '@/screens/item/brand-fit';
import { colors, fonts, radius, spacing } from '@/theme';

import { BetterFits } from './better-fits';

export interface BodyChartCardProps {
  link: BodyChartLink;
  model: BodyModel;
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
 * catalogue has it. Then, when your measurements land in more than one size, pieces that fit in one.
 * Give it a `key` per link.
 */
export function BodyChartCard({ link, model, candidates, onOpenItem, onOpenProduct, onEditBody, testing }: BodyChartCardProps) {
  const chart = BODY_CHARTS[link.chart];
  const text = bodyChartText(chart);
  const match = catalogueMatch({ chartKey: link.chart, handle: link.handle }, candidates);
  const [kind, setKind] = useState<PieceKind | null>(() => match?.kind ?? pieceKindOf(link));
  const [picking, setPicking] = useState(kind === null);
  /** The size picked for this kind; your size until then. */
  const [picked, setPicked] = useState<string | null>(null);
  const { width } = useWindowDimensions();
  const photoWidth = Math.min(width - 2 * spacing.md, (PHOTO_MAX_HEIGHT * 4) / 5);

  // Without stock to go by, nothing is marked sold out.
  const sizes = [...soldSizes(chart, link.handle).sizes];
  const piece = kind && { ...(match ?? { chartKey: link.chart, handle: link.handle, sizes, sizesInStock: sizes }), kind };
  const answer = piece && brandAnswer(piece, model);
  const yours = piece && answer && piece.sizes.includes(answer.size) ? answer.size : null;
  const places = piece && brandChartAnswer(piece, model);
  // Too big for every size: the largest is the closest.
  const size = picked ?? yours ?? (places?.kind === 'too-big' ? places.largest : (match?.sizes ?? sizes)[0]!);
  const better = piece && places && needsBetterFit(places) ? betterFits(piece, candidates, model) : [];
  const basis = piece && brandTrust(piece, model).basis;
  const price = match && priceText(match.price);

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
        {kind && !picking && (
          <View style={styles.kindRow}>
            <Text style={styles.kind}>{PIECE_KIND_LABEL[kind]} ·</Text>
            <Pressable accessibilityRole="button" testID="change-kind" onPress={() => setPicking(true)} style={styles.kindLink}>
              <Text style={styles.link}>{notKindText(kind)}</Text>
            </Pressable>
          </View>
        )}
      </View>

      {picking && (
        <View style={styles.block}>
          <Text style={styles.kind}>{BODY_CHART_TEXT.askKind}</Text>
          <View style={styles.chips} accessibilityLabel={BODY_CHART_TEXT.askKind}>
            {PIECE_KINDS.map((k) => {
              const selected = k === kind;
              return (
                <Pressable
                  key={k}
                  accessibilityRole="button"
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
        <>
          <BrandFit
            product={piece}
            model={model}
            yours={yours}
            tagged={match !== null && yours !== null}
            size={size}
            onSelect={setPicked}
            showTape={testing}
            onEditBody={onEditBody}
          />
          {basis && <Text style={styles.basis}>{basis}</Text>}
        </>
      )}

      {match ? (
        <ShopButton product={match} size={yours === null ? undefined : shopSize(size, match.sizesInStock)} stretch />
      ) : (
        <Button title={text.openAt} onPress={() => onOpenProduct(link.url)} stretch />
      )}
      {match && earnsCommission(match) && <Text style={styles.basis}>{COMMISSION_LINE}</Text>}

      {kind && better.length > 0 && <BetterFits items={better} kind={kind} model={model} onOpenItem={onOpenItem} />}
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
  basis: { marginTop: -12, fontFamily: fonts.text, fontSize: 13, lineHeight: 19, color: colors.muted },
  pressed: { opacity: 0.7 },
});
