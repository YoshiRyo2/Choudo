import * as Haptics from 'expo-haptics';
import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Keyboard, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import type { BrandKey } from '@choudo/core/domain/links';
import { forgetSize, pageChart, shopBody, tellSize, type BodyRecord } from '@choudo/core/domain/sizes';
import { askedShop } from '@choudo/core/ui-logic/screens/myShops';
import { hasSizes, KIND_LABEL, shopRow, withGirth } from '@choudo/core/ui-logic/screens/yourSize';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { Button } from '@/components/button';
import { KeypadHost } from '@/components/keypad';
import { SizePills } from '@/components/size-pills';
import { useFresh } from '@/hooks/use-fresh';
import { colors, fonts } from '@/theme';
import { TAB_BAR } from '@/utils/tab-bar';

import { Link, pageScroll, UnitSwitch } from './body-fields';
import { Choices } from './choice';
import { Foot } from './foot';
import { GirthFields } from './girth-fields';
import { Headline } from './headline';
import { useGirths, type GirthKey } from './use-girths';

/** A dress size is worked out from these two. */
const ASKED = ['top', 'bottoms'] as const;

export interface FirstSizeProps {
  record: BodyRecord;
  /** The shops she picked; empty when she shops at none, which starts on measurements. */
  shops: readonly BrandKey[];
  units: UnitSystem;
  onUnitsChange: (units: UnitSystem) => void;
  /** Her sizes or numbers, saved once, when she presses Show my sizes. */
  onDone: (record: BodyRecord) => void;
  onHeight: () => void;
  /** The tab bar is showing under it. */
  overTabs?: boolean;
}

/** What she has answered here, not saved yet. */
type Answers = Pick<BodyRecord, 'bodyType' | 'worn' | 'overrides'>;

/** Onto the record as it is now: the height page can change it with this one still open. */
function withAnswers(record: BodyRecord, { worn = [], overrides = {} }: Answers): BodyRecord {
  const sized = worn.reduce((r, size) => tellSize(r, size), record);
  return Object.entries(overrides).reduce((r, [key, cm]) => withGirth(r, key as GirthKey, cm), sized);
}

/** The second question: a size she wears at one of her shops, or a measurement. One answer sizes every shop. */
export function FirstSize({ record, shops, units, onUnitsChange, onDone, onHeight, overTabs = false }: FirstSizeProps) {
  const fresh = useFresh(record, units);
  const scroll = useRef<ScrollViewInstance>(null);
  const [shop, setShop] = useState(() => askedShop(shops));
  const [measuring, setMeasuring] = useState(shops.length === 0);
  const [answers, setAnswers] = useState<Answers>({ bodyType: record.bodyType });
  const questions = useRef<QuestionsHandle>(null);
  // One tap can both count a typed number and pick a size.
  const latest = useRef(answers);
  function answer(change: (now: Answers) => Answers) {
    latest.current = change(latest.current);
    setAnswers(latest.current);
  }
  const draft = withAnswers(record, answers);

  return (
    <KeypadHost scroll={scroll}>
      <ScrollView ref={scroll} testID="first-size-scroll" {...pageScroll}>
        <Headline key={measuring ? 'measurements' : 'size'} read>
          {measuring ? 'What are your measurements?' : `What do you wear at ${pageChart(shop).name}?`}
        </Headline>
        <Text style={styles.lead}>
          {measuring ? 'One is enough to start. They stay on this phone.' : 'One size here gives us your size everywhere else.'}
        </Text>
        <Questions
          key={fresh.key}
          ref={questions}
          draft={draft}
          shops={shops}
          shop={shop}
          onShop={setShop}
          measuring={measuring}
          units={units}
          onUnitsChange={(next) => {
            fresh.mine({ units: next });
            onUnitsChange(next);
          }}
          onAnswer={answer}
          onHeight={onHeight}
        />
      </ScrollView>
      <Foot bottom={overTabs ? TAB_BAR : undefined}>
        <Button
          title="Show my sizes"
          stretch
          disabled={!hasSizes(draft)}
          onPress={() => {
            if (!questions.current!.ready()) return;
            const next = withAnswers(record, latest.current);
            if (hasSizes(next)) onDone(next);
          }}
        />
        {shops.length > 0 && (
          <Link
            title={measuring ? 'Use a size I wear instead' : 'Use my measurements instead'}
            centred
            onPress={() => {
              questions.current!.leave();
              setMeasuring(!measuring);
            }}
          />
        )}
      </Foot>
    </KeypadHost>
  );
}

interface QuestionsHandle {
  /** Counts a number still being typed and puts the pad away. */
  leave(): void;
  /** For Show my sizes: the same, but a wrong number on show stops it. She's taken to that field, and the pad stays. */
  ready(): boolean;
}

interface QuestionsProps extends Pick<FirstSizeProps, 'shops' | 'units' | 'onUnitsChange' | 'onHeight'> {
  ref: Ref<QuestionsHandle>;
  draft: BodyRecord;
  shop: BrandKey;
  onShop: (shop: BrandKey) => void;
  measuring: boolean;
  onAnswer: (change: (now: Answers) => Answers) => void;
}

function Questions({ ref, draft, shops, shop, onShop, measuring, units, onUnitsChange, onAnswer, onHeight }: QuestionsProps) {
  const body = shopBody(draft);
  const girths = useGirths({ record: draft, units, onSave: (key, cm) => onAnswer((now) => withGirth(now, key, cm)), onUnitsChange });
  function leaveFields() {
    girths.saveWaiting();
    Keyboard.dismiss();
  }
  useImperativeHandle(ref, () => ({
    leave: leaveFields,
    ready() {
      girths.saveWaiting();
      if (measuring && !girths.check()) return false;
      Keyboard.dismiss();
      return true;
    },
  }));

  return (
    <>
      {measuring ? (
        <>
          <View style={styles.fields}>
            <GirthFields state={girths} body={body} />
          </View>
          <View style={styles.more}>
            <Link
              title="Use height and weight"
              onPress={() => {
                leaveFields();
                onHeight();
              }}
            />
            <UnitSwitch units={units} onChange={girths.switchTo} />
          </View>
        </>
      ) : (
        <>
          {shops.length > 1 && (
            <View style={styles.shops}>
              <Choices label="Shop" value={shop} options={shops.map((s) => ({ value: s, label: pageChart(s).name }))} onChange={onShop} />
            </View>
          )}
          {ASKED.map((kind) => {
            const { sizes } = shopRow(shop, { kind, open: shop, ask: null }, body, units);
            const title = `${KIND_LABEL[kind]}${sizes.some((s) => s.label !== s.size) ? ', US' : ''}`;
            return (
              <View key={kind} style={styles.group}>
                <Text style={styles.kind}>{title}</Text>
                <SizePills
                  label={title}
                  kind={kind}
                  edge
                  sizes={sizes}
                  onPick={(size, picked) => {
                    if (!picked) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                    onAnswer((now) => (picked ? forgetSize(now, shop, kind) : tellSize(now, { shop, kind, size, fit: 'right' })));
                  }}
                />
              </View>
            );
          })}
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  lead: { marginTop: 8, fontFamily: fonts.text, fontSize: 16, lineHeight: 23, color: colors.muted },
  shops: { marginTop: 16 },
  group: { marginTop: 20, gap: 10 },
  kind: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26, color: colors.ink },
  fields: { marginTop: 24 },
  more: { marginTop: 4, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 16 },
});
