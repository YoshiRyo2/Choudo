import { useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BodyModel } from '@choudo/core/domain/body';
import { fitAllSizes, measurementHint, type PreferenceSpec, type UnderLayer } from '@choudo/core/domain/fit';
import type { Garment } from '@choudo/core/domain/garments';
import { modelNeeds, type BodyRecord } from '@choudo/core/domain/sizes';
import { layerNoteLines } from '@choudo/core/ui-logic/fitText';
import { garmentOdds } from '@choudo/core/ui-logic/state/odds';
import { defaultSize } from '@choudo/core/ui-logic/state/outfit';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { AskHeight } from '@/components/ask-height';
import { Button } from '@/components/button';
import { FitReadout } from '@/components/fit-readout';
import { KeypadHost } from '@/components/keypad';
import { SizePicker } from '@/components/size-picker';
import { ThemedText } from '@/components/themed-text';
import { colors, spacing } from '@/theme';

export interface FitDetailsProps {
  garment: Garment;
  /** Null until there's a height, asked for in place of the readout. */
  model: BodyModel | null;
  record: BodyRecord;
  onRecordChange: (record: BodyRecord) => void;
  preference: PreferenceSpec;
  /** The size to open on: her suggested one without it. */
  initialSize?: string;
  units: UnitSystem;
  /** The one button's text for a size, and what it does. */
  actionLabel: (size: string) => string;
  onAction: (size: string) => void;
  onEditBody: () => void;
  /** Worn under this garment (the Fitting room's top under a jacket): fit and odds over it. */
  under?: UnderLayer;
  /** Test mode: each zone's chances and how they were worked out. Never shown to users otherwise. */
  showOdds?: boolean;
}

/** A garment's full fit (the web FitSheet): zone by zone (each label's chance in Test mode), a size picker and one action. */
export function FitDetails({ garment, model, record, onRecordChange, preference, initialSize, units, actionLabel, onAction, onEditBody, under, showOdds }: FitDetailsProps) {
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);
  const answer = useRef<ViewInstance>(null);
  const [picked, setPicked] = useState(initialSize);
  const size = model && (picked ?? defaultSize(model, garment, preference));

  return (
    <KeypadHost scroll={scroll}>
      <View style={styles.sheet}>
        <ScrollView
          ref={scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets>
          <View>
            <ThemedText variant="small" tone="muted">
              {garment.brand}
            </ThemedText>
            <ThemedText variant="title" accessibilityRole="header">
              {garment.name}
            </ThemedText>
          </View>
          <AskHeight needs={modelNeeds(record)} record={record} units={units} onChange={onRecordChange} answer={answer} />
          {model && size && (
            <View ref={answer} style={styles.fit}>
              <Fit garment={garment} model={model} preference={preference} units={units} size={size} onSelect={setPicked} onEditBody={onEditBody} under={under} showOdds={showOdds} />
            </View>
          )}
        </ScrollView>
        {/* The main action stays in reach while the details scroll under it. */}
        {size && (
          <View style={[styles.actions, { paddingBottom: 14 + insets.bottom }]}>
            <Button title={actionLabel(size)} onPress={() => onAction(size)} stretch />
          </View>
        )}
      </View>
    </KeypadHost>
  );
}

type FitProps = Pick<FitDetailsProps, 'garment' | 'preference' | 'units' | 'onEditBody' | 'under' | 'showOdds'> & {
  model: BodyModel;
  size: string;
  onSelect: (size: string) => void;
};

/** Every size, and the picked one zone by zone. */
function Fit({ garment, model, preference, units, size, onSelect, onEditBody, under, showOdds = false }: FitProps) {
  const fits = useMemo(() => fitAllSizes(model, garment, under), [model, garment, under]);
  const odds = useMemo(() => garmentOdds(model, garment, preference, under), [model, garment, preference, under]);
  const hint = useMemo(
    () => measurementHint(model, garment, preference, { current: odds.recommended, under }),
    [model, garment, preference, odds, under],
  );
  const fit = fits.find((f) => f.sizeLabel === size)!;

  return (
    <>
      <SizePicker fits={fits} selected={size} recommended={odds.recommended} odds={odds} onSelect={onSelect} />
      <FitReadout
        garment={garment}
        fit={fit}
        units={units}
        odds={odds}
        preference={preference}
        hint={hint}
        showOdds={showOdds}
        layerNotes={layerNoteLines(model, under, { garment, sizeLabel: size }, units)}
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

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: colors.surface },
  content: { gap: 18, paddingHorizontal: spacing.md, paddingTop: spacing.lg, paddingBottom: spacing.lg },
  fit: { gap: 18 },
  actions: {
    paddingTop: 10,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
});
