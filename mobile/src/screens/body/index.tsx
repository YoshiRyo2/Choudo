import { useMemo, useState } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { estimateBody, validateBodyInput, type BodyInput, type BodyModel } from '@choudo/core/domain/body';
import { cmToIn, round } from '@choudo/core/domain/units';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import {
  braSizeProblemText,
  EMPTY_FORM,
  formToInput,
  inputToForm,
  switchUnits,
  type BodyForm,
  type OverrideField,
} from '@choudo/core/ui-logic/screens/bodyForm';
import {
  ALL_FIELDS,
  fieldErrors,
  forgetIfFixed,
  reveal,
  shownErrors,
  type FormField,
} from '@choudo/core/ui-logic/screens/bodyFieldErrors';
import {
  BODY_COPY,
  estimateNote,
  GIRTH_NOTE,
  girthHeading,
  moreMeasurementsLabel,
  overrideHint,
  overrideLabel,
} from '@choudo/core/ui-logic/screens/bodyText';

import { Button } from '@/components/button';
import { FieldError } from '@/components/field-error';
import { HangTag } from '@/components/hang-tag';
import { NumberField } from '@/components/number-field';
import { Segmented } from '@/components/segmented';
import { ThemedText } from '@/components/themed-text';
import { Wordmark } from '@/components/wordmark';
import { colors, fonts, spacing, type } from '@/theme';
import { DEV_TOOLS } from '@/utils/dev-tools';

import { EstimateList } from './estimate-list';

export interface BodyScreenProps {
  /** The stored body when editing (the Your size tab); null on the first run. */
  initial: BodyInput | null;
  /** First run: the app has brand products, so it leads to For you (the feed copy) instead of Check a link. */
  hasBrandFeed?: boolean;
  units: UnitSystem;
  onDone: (input: BodyInput, units: UnitSystem) => void;
  /**
   * Editing: what's on the form is what was just saved (the route knows; this screen remounts when the
   * stored body or units change). Shows "Saved" by the button until the next change.
   */
  saved?: boolean;
  /** Present when there's a saved body to go back to. */
  onCancel?: () => void;
  /** Editing only: the tee or style other tops are judged against. */
  fitReference?: FitReferenceProps;
  /** Editing only: the hidden switch for the 10-person fit test. Shown in development only. */
  testMode?: { on: boolean; onChange: (on: boolean) => void };
  /** Open the About sheet. */
  onAbout?: () => void;
}

interface FitReferenceProps {
  line: string;
  isSet: boolean;
  /** Leave for the fit-reference step, passing the form's body if it's valid. */
  onChange: (input: BodyInput | null, units: UnitSystem) => void;
  onRemove: () => void;
}

const MISSING = 'Enter your height and weight to continue.';

/** Asked for up front; the inseam is under More measurements. */
const GIRTH_FIELDS: readonly OverrideField[] = ['chest', 'waist', 'hips'];

/**
 * Your size, as on the website: the first thing a new user sees (then For you, or Check a link without brand products), and the Your size
 * tab where they change it later (Save stays on the tab and says Saved).
 */
export function BodyScreen({ initial, hasBrandFeed = false, units, onDone, saved = false, onCancel, fitReference, testMode, onAbout }: BodyScreenProps) {
  const [form, setForm] = useState<BodyForm>(() => (initial ? inputToForm(initial, units) : { ...EMPTY_FORM, units }));
  const [showMore, setShowMore] = useState(() => form.overrides.inseam !== '' || form.braSize !== '');
  const [submitted, setSubmitted] = useState(false);
  // Changed since it mounted: the Saved line goes.
  const [dirty, setDirty] = useState(false);
  // Fields whose error may show: each after it loses focus, all after a submit.
  const [revealed, setRevealed] = useState<ReadonlySet<FormField>>(() => new Set());

  const input = useMemo(() => formToInput(form), [form]);
  const braProblem = braSizeProblemText(form);
  const errors = useMemo(() => fieldErrors(form), [form]);
  const shown = shownErrors(errors, revealed);
  const model: BodyModel | null = useMemo(
    () => (input && validateBodyInput(input).length === 0 ? estimateBody(input) : null),
    [input],
  );

  const copy = BODY_COPY[initial ? 'editing' : hasBrandFeed ? 'feed' : 'check'];
  const womens = form.bodyType === 'womens';
  const metric = form.units === 'metric';
  const lengthUnit = metric ? 'cm' : 'in';
  /** Typing into a field: its error hides as soon as it's right, and shows again only on blur. */
  const edit = (field: FormField, next: BodyForm) => {
    setForm(next);
    setDirty(true);
    setRevealed((r) => forgetIfFixed(r, field, fieldErrors(next)));
  };
  const setOverride = (field: OverrideField, value: string) =>
    edit(field, { ...form, overrides: { ...form.overrides, [field]: value } });
  const blur = (field: FormField) => () => setRevealed((r) => reveal(r, [field]));

  const missing = !input;

  function submit() {
    setSubmitted(true);
    setRevealed((r) => reveal(r, ALL_FIELDS));
    if (input && model && !braProblem) {
      onDone(input, form.units);
      if (initial) {
        setDirty(false);
        // Queued, so VoiceOver says it after reading the button it just pressed, not instead of it.
        // The Saved line below isn't a live region: this is the one announcement.
        AccessibilityInfo.announceForAccessibilityWithOptions('Saved', { queue: true });
      }
      return;
    }
    // An error in there must be seen, or the button looks dead.
    if (errors.inseam || errors.braSize) setShowMore(true);
    // iOS has no live regions: say what's wrong out loud.
    const first = ALL_FIELDS.map((f) => errors[f]).find(Boolean);
    AccessibilityInfo.announceForAccessibility(missing ? MISSING : (first ?? MISSING));
  }

  /** Our estimate for a field, in the form's units — shown as the placeholder. */
  const estimate = (field: OverrideField) => {
    if (!model) return '';
    const cm = model.measurements[`${field}Cm` as const];
    return String(round(metric ? cm : cmToIn(cm), metric ? 0 : 1));
  };

  const estimateNoteFor = (field: OverrideField) => {
    const value = estimate(field);
    return value === '' ? undefined : estimateNote(value, lengthUnit);
  };
  /** Any change but typing in a field (units, body type, bra cup letters): the Saved line goes. */
  const change = (next: (f: BodyForm) => BodyForm) => {
    setForm(next);
    setDirty(true);
  };

  const fieldProps = (field: FormField) => ({
    onBlur: blur(field),
    invalid: Boolean(shown[field]),
    error: shown[field],
  });

  const overrideField = (field: OverrideField) => (
    <View key={field} style={styles.gridItem}>
      <NumberField
        label={overrideLabel(field, form.bodyType)}
        hint={overrideHint(field, form.bodyType)}
        unit={lengthUnit}
        variant="line"
        value={form.overrides[field]}
        placeholder={estimate(field)}
        estimateNote={estimateNoteFor(field)}
        onChangeText={(v) => setOverride(field, v)}
        showLabel
        {...fieldProps(field)}
      />
      <FieldError message={shown[field]} />
    </View>
  );

  return (
    <ScrollView
      testID="body-scroll"
      style={styles.scroll}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets>
      <View>
        <Wordmark />
        <View style={styles.titleRow}>
          <ThemedText variant="headline" accessibilityRole="header" style={styles.title}>
            {copy.title}
          </ThemedText>
          {!initial && <HangTag size="?" note="your size" scale="intro" decorative style={styles.tag} testID="first-run-tag" />}
        </View>
        <ThemedText tone="muted" style={styles.lede}>
          {copy.lede}
        </ThemedText>
      </View>

      <Segmented
        label="Units"
        value={form.units}
        options={[
          { value: 'metric', label: 'cm, kg' },
          { value: 'imperial', label: 'ft, lb' },
        ]}
        onChange={(u) => change((f) => switchUnits(f, u))}
      />
      <Segmented
        label="Size me in"
        value={form.bodyType}
        options={[
          { value: 'womens', label: 'Women’s clothes' },
          { value: 'mens', label: 'Men’s clothes' },
        ]}
        onChange={(bodyType) => change((f) => ({ ...f, bodyType }))}
      />

      <View>
        <ThemedText style={styles.legend}>Height</ThemedText>
        {metric ? (
          <NumberField
            label="Height"
            unit="cm"
            variant="line"
            value={form.heightCm}
            onChangeText={(heightCm) => edit('height', { ...form, heightCm })}
            autoFocus={!initial}
            {...fieldProps('height')}
          />
        ) : (
          <View style={styles.pair}>
            <NumberField
              label="Feet"
              unit="ft"
              variant="line"
              value={form.heightFt}
              onChangeText={(heightFt) => edit('height', { ...form, heightFt })}
              autoFocus={!initial}
              {...fieldProps('height')}
            />
            <NumberField
              label="Inches"
              unit="in"
              variant="line"
              value={form.heightIn}
              onChangeText={(heightIn) => edit('height', { ...form, heightIn })}
              {...fieldProps('height')}
            />
          </View>
        )}
        <FieldError message={shown.height} />
      </View>

      <View>
        <ThemedText style={styles.legend}>Weight</ThemedText>
        <NumberField
          label="Weight"
          unit={metric ? 'kg' : 'lb'}
          variant="line"
          value={form.weight}
          onChangeText={(weight) => edit('weight', { ...form, weight })}
          {...fieldProps('weight')}
        />
        <FieldError message={shown.weight} />
      </View>

      <View>
        <ThemedText variant="title" accessibilityRole="header">
          {girthHeading(form.bodyType)}
        </ThemedText>
        <ThemedText variant="small" tone="muted" style={styles.note}>
          {GIRTH_NOTE}
        </ThemedText>
        <View style={styles.grid}>{GIRTH_FIELDS.map(overrideField)}</View>
      </View>

      <View style={styles.more}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={moreMeasurementsLabel(form.bodyType)}
          accessibilityState={{ expanded: showMore }}
          onPress={() => setShowMore((s) => !s)}
          style={({ pressed }) => [styles.moreToggle, pressed && styles.pressed]}>
          <ThemedText style={styles.moreToggleText}>{moreMeasurementsLabel(form.bodyType)}</ThemedText>
          {/* Drawn, not ⌃ / ⌄: the app's fonts have neither, so they'd show in the system font. */}
          <View style={[styles.chevron, showMore ? styles.chevronUp : styles.chevronDown]} />
        </Pressable>
        {showMore && (
          <View style={styles.moreBody}>
            <View style={styles.grid}>{overrideField('inseam')}</View>
            {womens && (
              <View style={styles.bra}>
                <NumberField
                  label="Bra size"
                  hint="Optional. Used for your bust if Full bust is blank"
                  variant="line"
                  value={form.braSize}
                  placeholder="34C"
                  onChangeText={(braSize) => edit('braSize', { ...form, braSize })}
                  keyboardType="default"
                  autoCapitalize="characters"
                  showLabel
                  {...fieldProps('braSize')}
                />
                <Segmented
                  label="Cup letters"
                  value={form.braSystem}
                  options={[
                    { value: 'us', label: 'US' },
                    { value: 'uk', label: 'UK' },
                  ]}
                  onChange={(braSystem) => edit('braSize', { ...form, braSystem })}
                />
                <FieldError message={shown.braSize} />
              </View>
            )}
          </View>
        )}
      </View>

      {fitReference && (
        <View style={styles.fitRef}>
          <ThemedText style={styles.fitRefTitle} accessibilityRole="header">
            Your fit reference
          </ThemedText>
          <ThemedText tone="muted">{fitReference.line}</ThemedText>
          <View style={styles.row}>
            <Button
              variant="outline"
              size="sm"
              title={fitReference.isSet ? 'Change' : 'Add a tee you like'}
              onPress={() => fitReference.onChange(model ? input : null, form.units)}
            />
            {fitReference.isSet && (
              <Button variant="quiet" size="sm" title="Remove" onPress={fitReference.onRemove} />
            )}
          </View>
        </View>
      )}

      <View style={styles.actions}>
        <View style={styles.row}>
          {/* Stays ink while height or weight is missing: tapping it says what's needed. */}
          <Button title={copy.submit} onPress={submit} />
          {onCancel && <Button variant="quiet" title="Cancel" onPress={onCancel} />}
          {saved && !dirty && (
            <ThemedText tone="muted">
              Saved
            </ThemedText>
          )}
        </View>
        {submitted && missing && <FieldError message={MISSING} />}
      </View>

      <View style={styles.privacy}>
        <ThemedText variant="small" tone="muted">
          Your measurements stay on this device. No account, no photos.
        </ThemedText>
        {onAbout && <Button variant="quiet" size="sm" title="About Choudo" onPress={onAbout} />}
      </View>

      {DEV_TOOLS && testMode && (
        <View style={styles.testers}>
          <ThemedText variant="small" tone="muted">
            For fit testers
          </ThemedText>
          <View style={styles.switchRow}>
            <Switch
              value={testMode.on}
              onValueChange={testMode.onChange}
              trackColor={{ true: colors.ink }}
              accessibilityLabel="Test mode: record how clothes really fit, and download the results"
            />
            <ThemedText variant="small" style={styles.switchLabel}>
              Test mode: record how clothes really fit, and download the results
            </ThemedText>
          </View>
        </View>
      )}

      {model && <EstimateList model={model} units={form.units} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bg },
  content: { gap: 22, paddingHorizontal: spacing.md, paddingTop: 20, paddingBottom: 40 },
  // styles.css .body-screen__title: the title, and on a first run the tag pinned beside it.
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md, marginTop: spacing.lg },
  title: { flex: 1, lineHeight: 39 },
  tag: { transform: [{ rotate: '6deg' }], marginTop: 4 },
  lede: { marginTop: spacing.sm, maxWidth: 360 },
  // .measure legend: small, bold, muted.
  legend: { ...type.small, fontFamily: fonts.textSemiBold, color: colors.muted, marginBottom: 2 },
  note: { marginTop: 4, marginBottom: spacing.md },
  pair: { flexDirection: 'row', gap: 10 },
  more: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  moreToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 48,
    paddingVertical: 14,
  },
  moreToggleText: { flex: 1 },
  chevron: { width: 9, height: 9, marginHorizontal: 4, borderRightWidth: 2, borderBottomWidth: 2, borderColor: colors.ink },
  chevronDown: { transform: [{ translateY: -2 }, { rotate: '45deg' }] },
  chevronUp: { transform: [{ translateY: 2 }, { rotate: '-135deg' }] },
  pressed: { opacity: 0.7 },
  moreBody: { paddingBottom: 18, gap: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: spacing.md },
  gridItem: { flexBasis: '45%', flexGrow: 1 },
  bra: { gap: 12, marginTop: 2 },
  fitRef: { gap: 6, paddingBottom: spacing.md, borderBottomWidth: 1, borderColor: colors.line },
  fitRefTitle: { fontFamily: fonts.textSemiBold },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  actions: { gap: spacing.xs },
  privacy: { gap: 0 },
  testers: { gap: spacing.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  switchLabel: { flex: 1 },
});
