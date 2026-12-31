import { useEffect, useImperativeHandle, useRef, useState, type Ref, type RefObject } from 'react';
import { AccessibilityInfo, Keyboard, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import type { BrandKey, PieceKind } from '@choudo/core/domain/links';
import { shopBody, type BodyRecord } from '@choudo/core/domain/sizes';
import { firstNamed, railHeadline, railSays, railTag, restsOn } from '@choudo/core/ui-logic/screens/myShops';
import { canSize, KIND_LABEL, measured, openingView, withGirth } from '@choudo/core/ui-logic/screens/yourSize';
import { sizeTrust } from '@choudo/core/ui-logic/sizeTrust';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { KeypadHost } from '@/components/keypad';
import { Wordmark } from '@/components/wordmark';
import { useFresh } from '@/hooks/use-fresh';
import { colors, fonts } from '@/theme';

import { Link, pageScroll, UnitSwitch } from './body-fields';
import { Choices } from './choice';
import { GirthFields } from './girth-fields';
import { Headline } from './headline';
import { Rail, type RailHandle } from './rail';
import { useGirths, type GirthKey } from './use-girths';

const KINDS = (['top', 'bottoms', 'dress'] as const).map((kind) => ({ value: kind, label: KIND_LABEL[kind] }));

export interface YourSizeHandle {
  /** She is leaving the tab: the numbers she was typing count now, and tags still coming down do it quietly. */
  leave(): void;
}

export interface YourSizeProps {
  ref?: Ref<YourSizeHandle>;
  record: BodyRecord;
  units: UnitSystem;
  onChange: (record: BodyRecord) => void;
  onUnitsChange: (units: UnitSystem) => void;
  /** The kind of clothes on show when the page was last open. */
  lastKind: PieceKind;
  onKind: (kind: PieceKind) => void;
  /** Her shops, in her order: a tag each. */
  shops: readonly BrandKey[];
  /** Opens what she wears at a shop, on this kind. */
  onShop: (shop: BrandKey, kind: PieceKind) => void;
  onAddShop: () => void;
  /** Each new value drops the tags. 0: they're simply there. */
  drop: number;
  /** Opens the height and weight page. */
  onHeight: () => void;
  /** Absent on the first visit. */
  onAbout?: () => void;
}

/**
 * Your size: a hang tag for each of her shops with her size there, and her bust, waist and hips. Women's clothes
 * only. The tab stays there while she's on another, so what's told or switched there starts the fields afresh.
 */
export function YourSize({ ref, record, units, onChange, onUnitsChange, lastKind, onKind, shops, onShop, onAddShop, drop, onHeight, onAbout }: YourSizeProps) {
  const fresh = useFresh(record, units);
  // One tap can both save a typed number and move on: each must see the other's change.
  const latest = useRef(record);
  latest.current = record;
  const scroll = useRef<ScrollViewInstance>(null);
  const fields = useRef<FieldsHandle>(null);
  const rail = useRef<RailHandle>(null);
  const reduceMotion = useReducedMotion();
  const [again, setAgain] = useState(0);

  const [kind, setKind] = useState(() => openingView(shopBody(record), lastKind).kind);
  // Her first sizes, from here or a sheet over it, show on a kind that has them. After that the kind stays.
  const [before, setBefore] = useState(record);
  function settle(from: BodyRecord, to: BodyRecord) {
    setBefore(to);
    setKind((now) => measured({ kind: now, open: null, ask: null }, shopBody(from), shopBody(to)).kind);
  }
  if (before !== record) settle(before, record);
  useEffect(() => onKind(kind), [onKind, kind]);

  const body = shopBody(record);
  const tags = shops.map((shop) => railTag(shop, kind, body));
  const title = railHeadline(tags, kind, body);
  const says = railSays(tags, kind) || title;
  const said = useRef(says);
  useEffect(() => {
    if (said.current === says) return;
    said.current = says;
    AccessibilityInfo.announceForAccessibilityWithOptions(says, { queue: true });
  }, [says]);

  useImperativeHandle(ref, () => ({
    leave() {
      fields.current?.saveWaiting();
      rail.current?.hush();
    },
  }));
  /** What every tap does first. A tap leaves her in the field, so the pad has to be put away too. */
  const leaving = <A extends unknown[]>(go: (...args: A) => void) => (...args: A) => {
    fields.current?.saveWaiting();
    Keyboard.dismiss();
    go(...args);
  };
  const rests = restsOn(body);

  return (
    <KeypadHost scroll={scroll}>
      <ScrollView ref={scroll} {...pageScroll}>
        <Wordmark nameOnly />
        <View style={styles.title}>
          <Headline read={drop > 0}>{title}</Headline>
        </View>
        <View style={styles.kinds}>
          <Choices label="Kind of clothes" value={kind} options={KINDS} onChange={leaving(setKind)} />
        </View>
        <Rail ref={rail} tags={tags} kind={kind} drop={drop + again} onShop={leaving((shop: BrandKey) => onShop(shop, kind))} onAdd={leaving(onAddShop)} />
        {rests && (
          <View style={styles.rests}>
            <Text style={[styles.note, styles.sentence]}>{rests}</Text>
            <Link
              title="Change"
              onPress={leaving(() => {
                const named = firstNamed(body)!;
                onShop(named.shop, named.kind);
              })}
            />
          </View>
        )}

        <Fields
          key={fresh.key}
          ref={fields}
          record={record}
          latest={latest}
          units={units}
          kind={kind}
          onChange={(next) => {
            // Now, so a kind picked by the same tap is the one that stays.
            settle(latest.current, next);
            latest.current = next;
            fresh.mine({ record: next });
            onChange(next);
          }}
          onUnitsChange={(next) => {
            fresh.mine({ units: next });
            onUnitsChange(next);
          }}
          onHeight={leaving(onHeight)}
        />
        {!reduceMotion && tags.length > 0 && (
          <Link
            title="Drop the tags again"
            onPress={leaving(() => {
              scroll.current?.scrollTo({ y: 0, animated: true });
              setAgain((n) => n + 1);
            })}
          />
        )}
        {onAbout && <Link title="About Choudo" onPress={onAbout} />}
      </ScrollView>
    </KeypadHost>
  );
}

interface FieldsHandle {
  saveWaiting(): void;
}

interface FieldsProps extends Pick<YourSizeProps, 'record' | 'units' | 'onChange' | 'onUnitsChange' | 'onHeight'> {
  ref: Ref<FieldsHandle>;
  latest: RefObject<BodyRecord>;
  kind: PieceKind;
}

/** Her three numbers, how sure the sizes are, and the way to add more. */
function Fields({ ref, record, latest, units, kind, onChange, onUnitsChange, onHeight }: FieldsProps) {
  const body = shopBody(record);
  function saveGirth(key: GirthKey, cm: number | undefined) {
    if (latest.current.overrides?.[key] !== cm) onChange(withGirth(latest.current, key, cm));
  }
  const girths = useGirths({ record, units, onSave: saveGirth, onUnitsChange });
  useImperativeHandle(ref, () => ({ saveWaiting: girths.saveWaiting }));
  const trust = canSize(body)[kind] ? sizeTrust(kind, body, 'page') : null;

  return (
    <>
      <View style={styles.fields}>
        <GirthFields state={girths} body={body} />
      </View>
      {trust && (
        <Text style={[styles.note, styles.trust]}>
          <Text style={styles.confidence}>{trust.lead}</Text>
          {trust.rest}
        </Text>
      )}
      <View style={styles.more}>
        <Link title="Add height, weight or bra size" onPress={onHeight} />
        <UnitSwitch units={units} onChange={girths.switchTo} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  title: { marginTop: 24 },
  kinds: { marginTop: 8, marginBottom: 12 },
  rests: { marginTop: 14, flexDirection: 'row', alignItems: 'center', columnGap: 16 },
  sentence: { flex: 1 },
  note: { fontFamily: fonts.text, fontSize: 14, lineHeight: 20, color: colors.muted },
  fields: { marginTop: 16 },
  trust: { marginTop: 16, marginBottom: 4 },
  confidence: { fontFamily: fonts.textBold },
  more: { marginTop: 4, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 16 },
});
