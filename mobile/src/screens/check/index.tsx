import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import type { BodyModel } from '@choudo/core/domain/body';
import type { PreferenceSpec } from '@choudo/core/domain/fit';
import type { Garment } from '@choudo/core/domain/garments';
import { BODY_CHARTS, type BrandProduct } from '@choudo/core/domain/links';
import type { BodyRecord, ShopBody } from '@choudo/core/domain/sizes';
import { bodyChartText, brandText, canRetry, CHECK_TEXT, checkErrorText, checkFieldText, type CheckReads } from '@choudo/core/ui-logic/checkText';
import type { ReadyFetched } from '@choudo/core/ui-logic/state/fetched';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { Button } from '@/components/button';
import { GarmentIcon } from '@/components/garment-icon';
import { KeypadHost } from '@/components/keypad';
import { ThemedText } from '@/components/themed-text';
import { Wordmark } from '@/components/wordmark';
import type { CheckState } from '@/links/use-link-check';
import { colors, fonts, light, radius, spacing } from '@/theme';

import { BodyChartCard } from './body-chart-card';
import { ResultCard } from './result-card';

export interface CheckScreenProps {
  /** What the fit engine goes by, or null without a height: a Uniqlo or Zara result asks for it. */
  model: BodyModel | null;
  /** What she told us, and saving an answer given here. */
  record: BodyRecord;
  onRecordChange: (record: BodyRecord) => void;
  /** What a brand's chart goes by. */
  shop: ShopBody;
  preference: PreferenceSpec;
  units: UnitSystem;
  hasFitReference: boolean;
  state: CheckState;
  /** The latest fetched products, newest first (at most RECENT_CHECKS). */
  recent: readonly ReadyFetched[];
  onCheck: (text: string) => void;
  onRetry: () => void;
  onOpenRecent: (garmentId: string) => void;
  /** Wear it in the Fitting room in this size, then go there. */
  onTryOn: (garment: Garment, size: string) => void;
  onOpenProduct: (url: string) => void;
  onEditBody: () => void;
  /** A colour chip: store the checked product in that colour. */
  onColor: (garmentId: string, colorCode: string) => void;
  /** The brand products a pasted link may be one of, and "These fit you better" picks from. */
  candidates: readonly BrandProduct[];
  /** A brand product's item page. */
  onOpenItem: (product: BrandProduct) => void;
  /** Test mode: the measuring tape, as on the item page. */
  testing: boolean;
  /** Test mode only: hosts of pasted links Choudo couldn't read. */
  unsupportedHosts?: readonly string[];
}

/** The phone reads Uniqlo and Zara, and the body-chart brands. */
const READS: CheckReads = { zara: true, bodyCharts: true };

/**
 * Check a link (the website's Check): paste a Uniqlo US or Zara US product link, or a Princess Polly
 * US or Edikted one (answered from the brand's body chart), see the size to buy, why, and how far to trust it. A form over a detail result: the
 * labelled, underlined field with Check size at its end (or the keyboard's Go key); loading and errors
 * show inline under it, errors announced to VoiceOver.
 */
export function CheckScreen({
  model,
  record,
  onRecordChange,
  shop,
  preference,
  units,
  hasFitReference,
  state,
  recent,
  onCheck,
  onRetry,
  onOpenRecent,
  onTryOn,
  onOpenProduct,
  onEditBody,
  onColor,
  candidates,
  onOpenItem,
  testing,
  unsupportedHosts,
}: CheckScreenProps) {
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const loading = state.kind === 'loading';
  const submit = () => {
    Keyboard.dismiss();
    if (!loading) onCheck(text);
  };
  const shownId = state.kind === 'result' ? state.fetched.garment.id : null;
  const others = recent.filter((r) => r.garment.id !== shownId);
  const fieldText = checkFieldText(READS);
  const errorMessage =
    state.kind === 'error' ? (state.chart ? bodyChartText(BODY_CHARTS[state.chart]).noLink : checkErrorText(state.error, state.brand, READS)) : null;
  // The live region covers Android; iOS needs the announcement.
  useEffect(() => {
    if (errorMessage) AccessibilityInfo.announceForAccessibility(errorMessage);
  }, [state, errorMessage]);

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
        {/* The page's name for VoiceOver; the wordmark is what shows. */}
        <View accessible accessibilityRole="header" accessibilityLabel={CHECK_TEXT.title}>
          <Wordmark />
        </View>

        <View style={styles.form}>
          <Text style={styles.label} nativeID="check-link-label">
            {CHECK_TEXT.fieldLabel}
          </Text>
          <View style={[styles.field, focused && styles.fieldFocused]}>
            <TextInput
              accessibilityLabel={CHECK_TEXT.fieldLabel}
              accessibilityLabelledBy="check-link-label"
              accessibilityHint={fieldText.scope}
              placeholder={fieldText.field}
              placeholderTextColor={colors.placeholder}
              value={text}
              onChangeText={setText}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="off"
              keyboardType="url"
              textContentType="URL"
              returnKeyType="go"
              submitBehavior="blurAndSubmit"
              onSubmitEditing={submit}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              style={styles.input}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: loading }}
              onPress={submit}
              style={({ pressed }) => [styles.submit, pressed && styles.pressed]}>
              <Text style={[styles.submitText, loading && styles.submitBusy]}>{CHECK_TEXT.submit}</Text>
            </Pressable>
          </View>
          <Text style={styles.scope}>{fieldText.scope}</Text>
        </View>

        {state.kind === 'loading' && (
          <ThemedText accessibilityLiveRegion="polite" testID="check-loading">
            {brandText(state.brand).loading}
          </ThemedText>
        )}

        {errorMessage !== null && (
          <View style={styles.error} accessibilityLiveRegion="polite" testID="check-error">
            <ThemedText accessibilityRole="alert">{errorMessage}</ThemedText>
            {state.kind === 'error' && canRetry(state.error) && <Button size="sm" variant="outline" title={CHECK_TEXT.retry} onPress={onRetry} />}
          </View>
        )}

        {state.kind === 'result' && (
          <ResultCard
            key={state.fetched.garment.id}
            fetched={state.fetched}
            model={model}
            record={record}
            onRecordChange={onRecordChange}
            preference={preference}
            units={units}
            hasFitReference={hasFitReference}
            onTryOn={onTryOn}
            onOpenProduct={onOpenProduct}
            onEditBody={onEditBody}
            onColor={(code) => onColor(state.fetched.garment.id, code)}
          />
        )}

        {state.kind === 'body-chart' && (
          <BodyChartCard
            key={state.link.url}
            link={state.link}
            record={record}
            shop={shop}
            units={units}
            onRecordChange={onRecordChange}
            candidates={candidates}
            onOpenItem={onOpenItem}
            onOpenProduct={onOpenProduct}
            onEditBody={onEditBody}
            testing={testing}
          />
        )}

        {others.length > 0 && (
          <View testID="check-recent">
            <Text style={styles.heading} accessibilityRole="header">
              {CHECK_TEXT.recent}
            </Text>
            {others.map((r, i) => (
              <Pressable
                key={r.garment.id}
                accessibilityRole="button"
                accessibilityLabel={`${r.garment.brand} ${r.garment.name}`}
                onPress={() => onOpenRecent(r.garment.id)}
                style={({ pressed }) => [styles.row, i > 0 && styles.rowRule, pressed && styles.pressed]}>
                <View style={styles.rowIcon}>
                  <GarmentIcon garment={r.garment} />
                </View>
                <View style={styles.rowText}>
                  <Text style={styles.rowName} numberOfLines={2}>
                    {r.garment.name}
                  </Text>
                  <Text style={styles.rowMeta} numberOfLines={1}>
                    {r.product.priceText ? `${r.garment.brand} · ${r.product.priceText}` : r.garment.brand}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}

        {unsupportedHosts && unsupportedHosts.length > 0 && (
          <ThemedText variant="small" tone="muted" testID="unsupported-hosts">
            {CHECK_TEXT.unsupportedHosts}: {unsupportedHosts.join(', ')}
          </ThemedText>
        )}
      </ScrollView>
    </KeypadHost>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { gap: spacing.lg, paddingTop: spacing.md, paddingHorizontal: spacing.md, paddingBottom: 40 },
  form: { gap: 6 },
  label: { fontFamily: fonts.textSemiBold, fontSize: 13, lineHeight: 18, color: colors.ink },
  // An underline, not a box: the website's .check__field.
  field: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1.5, borderBottomColor: colors.fieldEdge },
  fieldFocused: { borderBottomColor: colors.ink },
  input: { flex: 1, minHeight: 48, paddingVertical: 10, fontFamily: fonts.text, fontSize: 16, color: colors.ink },
  submit: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingLeft: 12 },
  submitText: { fontFamily: fonts.textSemiBold, fontSize: 15, lineHeight: 20, color: colors.ink },
  submitBusy: { color: colors.muted },
  scope: { fontFamily: fonts.text, fontSize: 12, lineHeight: 17, color: colors.muted },
  error: { gap: 10, alignItems: 'flex-start' },
  heading: { marginBottom: 4, fontFamily: fonts.display, fontSize: 22, lineHeight: 26, color: colors.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 10 },
  rowRule: { borderTopWidth: 1, borderTopColor: colors.line },
  rowIcon: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center', borderRadius: radius.s, backgroundColor: light.tint },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  rowName: { fontFamily: fonts.text, fontSize: 15, lineHeight: 20, color: colors.ink },
  rowMeta: { fontFamily: fonts.text, fontSize: 13, lineHeight: 18, color: colors.muted },
  pressed: { opacity: 0.7 },
});
