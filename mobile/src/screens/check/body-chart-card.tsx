import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { BodyModel, BodyType } from '@choudo/core/domain/body';
import {
  bodyChartAnswer,
  bodyChartName,
  BODY_CHARTS,
  PIECE_KINDS,
  pieceKindOf,
  soldSizes,
  type BodyChart,
  type BodyChartAnswer,
  type BodyChartLink,
  type BodyMeasure,
  type ChartPlace,
  type PieceKind,
} from '@choudo/core/domain/links';
import {
  BODY_CHART_TEXT,
  bodyChartBody,
  bodyChartHeadline,
  bodyChartLoose,
  bodyChartOtherRange,
  bodyChartText,
  bodyChartTrust,
  bodyChartWhy,
  measureName,
  notKindText,
  PIECE_KIND_LABEL,
} from '@choudo/core/ui-logic/checkText';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { colors, fonts, radius } from '@/theme';

export interface BodyChartCardProps {
  link: BodyChartLink;
  model: BodyModel;
  onOpenProduct: (url: string) => void;
  /** "Add your measurement" opens Edit body. */
  onEditBody: () => void;
}

/** The size a measurement's place counts toward on the row (none above the chart). */
const countsToward = (place: ChartPlace): string | null =>
  place.at === 'in' ? place.size : place.at === 'between' ? place.upper : place.at === 'below' ? place.smallest : null;

/**
 * A body-chart brand's product (Princess Polly, Edikted), the web BodyChartCard: the size by the
 * brand's body chart, why in the chart's own terms, how far to trust it (fair at most), and the
 * piece's sizes with yours marked. Nothing is fetched, so no photo, no drawing and no "Try it on".
 * Give it a `key` per link.
 */
export function BodyChartCard({ link, model, onOpenProduct, onEditBody }: BodyChartCardProps) {
  const chart = BODY_CHARTS[link.chart];
  const text = bodyChartText(chart);
  const guessed = useMemo(() => pieceKindOf(link), [link]);
  const [kind, setKind] = useState<PieceKind | null>(guessed);
  const [picking, setPicking] = useState(guessed === null);
  const body = useMemo(() => bodyChartBody(model), [model]);
  const bodyType = model.measurements.bodyType;
  const answer = useMemo(() => (kind ? bodyChartAnswer(chart, link.handle, kind, body.cm) : null), [chart, link, kind, body]);
  const sizes = soldSizes(chart, link.handle).sizes;

  return (
    <View style={styles.card} testID="body-chart-result">
      <View style={styles.productText}>
        <ThemedText variant="small" tone="muted">
          {chart.name}
        </ThemedText>
        <Text style={styles.name} accessibilityRole="header">
          {bodyChartName(link.handle) ?? text.unnamed}
        </Text>
        {kind && !picking && (
          <View style={styles.meta}>
            <ThemedText variant="small">{PIECE_KIND_LABEL[kind]} ·</ThemedText>
            <Pressable accessibilityRole="button" testID="change-kind" hitSlop={10} onPress={() => setPicking(true)}>
              <ThemedText variant="small" style={styles.link}>
                {notKindText(kind)}
              </ThemedText>
            </Pressable>
          </View>
        )}
      </View>

      {picking && (
        <View style={styles.block}>
          <ThemedText variant="small" tone="muted">
            {BODY_CHART_TEXT.askKind}
          </ThemedText>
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

      {answer && <ChartAnswer chart={chart} answer={answer} estimated={body.estimated} bodyType={bodyType} onEditBody={onEditBody} />}

      {answer && (
        <View style={styles.block}>
          <ThemedText variant="small" tone="muted">
            {BODY_CHART_TEXT.sizes}
          </ThemedText>
          <View style={styles.chips} testID="body-chart-sizes">
            {sizes.map((size) => {
              const marks = answer.places.filter((p) => countsToward(p.place) === size).map((p) => measureName(p.measure, bodyType));
              const suggested = answer.kind === 'size' && answer.size === size;
              return (
                <View
                  key={size}
                  testID={`body-chart-size-${size}`}
                  accessible
                  accessibilityLabel={[size, ...marks].join(', ')}
                  accessibilityState={{ selected: suggested }}
                  style={styles.size}>
                  <View style={[styles.chip, styles.sizeChip, suggested && styles.chipSelected]}>
                    <Text style={[styles.chipLabel, styles.sizeLabel, suggested && styles.chipLabelSelected]}>{size}</Text>
                  </View>
                  {marks.length > 0 && <Text style={styles.marks}>{marks.join(', ')}</Text>}
                </View>
              );
            })}
          </View>
        </View>
      )}

      <ThemedText variant="small" tone="muted">
        {text.noTryOn}
      </ThemedText>

      <Button variant="outline" title={text.openAt} onPress={() => onOpenProduct(link.url)} />
    </View>
  );
}

/** The answer, the why-line, a loose / other-range line, and how far to trust it. */
function ChartAnswer({
  chart,
  answer,
  estimated,
  bodyType,
  onEditBody,
}: {
  chart: BodyChart;
  answer: BodyChartAnswer;
  estimated: readonly BodyMeasure[];
  bodyType: BodyType;
  onEditBody: () => void;
}) {
  const trust = bodyChartTrust(chart, answer, estimated, bodyType);
  const extra = bodyChartLoose(chart, answer) ?? bodyChartOtherRange(answer);
  const sized = answer.kind === 'size';
  return (
    <View style={styles.answer} accessibilityLiveRegion="polite" testID="body-chart-answer">
      {/* The too-big line is a sentence, not a size: title size so it doesn't shout. */}
      <ThemedText variant={sized ? 'headline' : 'title'} style={sized ? styles.headline : styles.fallback}>
        {bodyChartHeadline(chart, answer)}
      </ThemedText>
      <ThemedText>{bodyChartWhy(answer, bodyType)}</ThemedText>
      {extra && <ThemedText>{extra}</ThemedText>}
      <ThemedText variant="small" tone="muted" testID="body-chart-trust">
        {trust.line}
        {trust.action && (
          <>
            {' '}
            <ThemedText variant="small" accessibilityRole="link" onPress={onEditBody} style={styles.link}>
              {trust.action}
            </ThemedText>
          </>
        )}
      </ThemedText>
      {trust.basis && (
        <ThemedText variant="small" tone="muted">
          {trust.basis}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 16,
    padding: 16,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  productText: { gap: 2 },
  name: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, color: colors.ink },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  link: { fontFamily: fonts.bold, color: colors.ink, textDecorationLine: 'underline' },
  block: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 10 },
  // The size picker's chip, without its dot.
  chip: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 64,
    minHeight: 48,
    paddingHorizontal: 16,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.line,
    borderRadius: radius.pill,
  },
  chipSelected: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipLabel: { fontFamily: fonts.extraBold, fontSize: 18, lineHeight: 22, color: colors.ink, fontVariant: ['tabular-nums'] },
  chipLabelSelected: { color: colors.surface },
  // Not tappable: smaller than the picker's chips.
  size: { alignItems: 'center', gap: 4 },
  sizeChip: { minWidth: 56, minHeight: 40, paddingHorizontal: 12 },
  sizeLabel: { fontSize: 16, lineHeight: 20 },
  // Wraps under its chip rather than widening the row.
  marks: { maxWidth: 72, textAlign: 'center', fontFamily: fonts.bold, fontSize: 12, lineHeight: 15, color: colors.ink },
  answer: { gap: 6, minWidth: 0 },
  headline: { fontSize: 30, lineHeight: 36, letterSpacing: -0.3 },
  fallback: { lineHeight: 26 },
  pressed: { opacity: 0.7 },
});
