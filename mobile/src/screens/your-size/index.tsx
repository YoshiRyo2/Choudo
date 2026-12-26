import * as Haptics from 'expo-haptics';
import { useEffect, useImperativeHandle, useRef, useState, type Ref, type RefObject } from 'react';
import {
  AccessibilityInfo,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import type { BrandKey, PieceKind } from '@choudo/core/domain/links';
import { SHOP_ORDER, shopBody, type BodyRecord } from '@choudo/core/domain/sizes';
import {
  announcement,
  canSize,
  hasSizes,
  headline,
  KIND_LABEL,
  measured,
  openingView,
  shopRow,
  tapFit,
  tapKind,
  tapShop,
  tapSize,
  withGirth,
  type YourSizeView,
} from '@choudo/core/ui-logic/screens/yourSize';
import { sizeTrust } from '@choudo/core/ui-logic/sizeTrust';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { KeypadHost } from '@/components/keypad';
import { Wordmark } from '@/components/wordmark';
import { colors, fonts } from '@/theme';
import { scrollOn } from '@/utils/scroll-on';

import { quiet, UnitSwitch } from './body-fields';
import { Choices } from './choice';
import { GirthFields } from './girth-fields';
import { Headline } from './headline';
import { ShopRow } from './shop-row';
import { useGirths, type GirthKey } from './use-girths';

const KINDS = (['top', 'bottoms', 'dress'] as const).map((kind) => ({ value: kind, label: KIND_LABEL[kind] }));
/** Shorter than this, everything on the first look needs less room to fit. */
const COMPACT_BELOW = 700;
/** The floating tab bar and the home indicator, with a little room over them. */
const TAB_BAR = 96;

export interface YourSizeHandle {
  /** The numbers she was typing count now: she is leaving the tab. */
  saveWaiting(): void;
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
  /** Opens the height and weight page. */
  onHeight: () => void;
  /** Absent on the first visit. */
  onAbout?: () => void;
}

/**
 * Your size: her bust, waist and hips, and her size at every shop. Either fills in the other. Women's clothes only
 * (the website's YourSize). The tab stays there while she's on another, so what's told or switched there starts it afresh.
 */
export function YourSize({ record, units, onChange, onUnitsChange, ...rest }: YourSizeProps) {
  const [known, setKnown] = useState({ round: 0, record: JSON.stringify(record), units });
  if (known.record !== JSON.stringify(record) || known.units !== units) {
    setKnown({ round: known.round + 1, record: JSON.stringify(record), units });
  }
  // One tap can both save a typed number and pick a size: each must see the other's change.
  const latest = useRef(record);
  latest.current = record;
  const scroll = useRef<ScrollViewInstance>(null);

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
        <Page
          key={known.round}
          record={record}
          latest={latest}
          scroll={scroll}
          units={units}
          onChange={(next) => {
            latest.current = next;
            setKnown((k) => ({ ...k, record: JSON.stringify(next) }));
            onChange(next);
          }}
          onUnitsChange={(next) => {
            setKnown((k) => ({ ...k, units: next }));
            onUnitsChange(next);
          }}
          {...rest}
        />
      </ScrollView>
    </KeypadHost>
  );
}

interface PageProps extends YourSizeProps {
  latest: RefObject<BodyRecord>;
  scroll: RefObject<ScrollViewInstance | null>;
}

function Page({ ref, record, latest, scroll, units, onChange, onUnitsChange, lastKind, onKind, onHeight, onAbout }: PageProps) {
  const body = shopBody(record);
  const [view, setView] = useState(() => openingView(body, lastKind));
  const latestView = useRef(view);
  latestView.current = view;
  const { height } = useWindowDimensions();
  const compact = height < COMPACT_BELOW;
  const reduceMotion = useReducedMotion();
  useEffect(() => onKind(view.kind), [onKind, view.kind]);

  /** One tap can fill the sizes in twice, for a number and a size: only the last is said. */
  const saying = useRef('');
  function look(next: YourSizeView, say: string) {
    latestView.current = next;
    setView(next);
    if (saying.current === '' && say !== '') {
      setTimeout(() => {
        if (saying.current) AccessibilityInfo.announceForAccessibilityWithOptions(saying.current, { queue: true });
        saying.current = '';
      });
    }
    saying.current = say;
  }
  function save(next: { record: BodyRecord; view: YourSizeView }) {
    onChange(next.record);
    look(next.view, announcement(next.view, shopBody(next.record), units));
  }

  function saveGirth(key: GirthKey, cm: number | undefined) {
    const before = latest.current;
    if (before.overrides?.[key] === cm) return;
    const after = withGirth(before, key, cm);
    save({ record: after, view: measured(latestView.current, shopBody(before), shopBody(after)) });
  }
  const girths = useGirths({ record, units, onSave: saveGirth, onUnitsChange });
  useImperativeHandle(ref, () => ({ saveWaiting: girths.saveWaiting }));
  /** What every tap does first. A tap leaves her in the field, so the pad has to be put away too. */
  function leaveFields() {
    girths.saveWaiting();
    Keyboard.dismiss();
  }

  function pickKind(kind: PieceKind) {
    leaveFields();
    const known = shopBody(latest.current);
    const next = tapKind(latestView.current, kind, known);
    look(next, announcement(next, known, units));
  }
  /** Opens a shop, or closes the open one: what she saw when she tapped, as a number saved by the tap may have closed it. */
  function pickShop(shop: BrandKey) {
    leaveFields();
    const next = latestView.current;
    if ((next.open === shop) === (view.open === shop)) look(tapShop(next, shop, shopBody(latest.current)), '');
  }
  /** The height page starts from the record as it is then. */
  function openHeight() {
    leaveFields();
    onHeight();
  }
  /** Scrolls by the least that shows an opened shop's sizes. */
  const showWhole = (row: ViewInstance) =>
    // Once it's laid out.
    void setTimeout(() =>
      row.measureInWindow((_x, y, _width, h) => {
        const below = y + h - (height - TAB_BAR);
        if (below > 0 && scroll.current) scrollOn(scroll.current, below, !reduceMotion);
      }),
    );

  const shown = hasSizes(record);
  const starting = !shown && !view.open;
  const trust = canSize(body)[view.kind] && !view.open ? sizeTrust(view.kind, body, 'page') : null;

  return (
    <>
      <Wordmark nameOnly />
      <View style={compact ? styles.titleCompact : styles.title}>
        <Headline>{headline(view, body)}</Headline>
      </View>
      <View style={compact ? styles.fieldsCompact : styles.fields}>
        <GirthFields state={girths} body={body} />
      </View>

      <View style={[styles.lead, compact && styles.leadCompact]}>
        {starting ? (
          <Text style={styles.or}>Or tap a shop you already buy from.</Text>
        ) : (
          <Choices label="Kind of clothes" value={view.kind} options={KINDS} onChange={pickKind} />
        )}
      </View>

      <View style={styles.shops}>
        {SHOP_ORDER.map((shop) => (
          <ShopRow
            key={shop}
            row={shopRow(shop, view, body, units)}
            kind={view.kind}
            compact={compact}
            onToggle={() => pickShop(shop)}
            // For the size she was asked, which is the one on show: a number saved by the tap may change the kind.
            onSize={(size, picked) => {
              leaveFields();
              if (!picked) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              save(tapSize(latest.current, view, shop, size));
            }}
            onFit={(fit) => {
              leaveFields();
              save(tapFit(latest.current, view, shop, fit));
            }}
            onOpened={showWhole}
          />
        ))}
      </View>

      {starting && (
        <View style={[styles.foot, compact && styles.footCompact]}>
          <Link title="Use height and weight" onPress={openHeight} />
          <Text style={quiet.note}>Stays on this device.</Text>
        </View>
      )}
      {trust && (
        <>
          <Text style={styles.trust}>
            <Text style={styles.confidence}>{trust.lead}</Text>
            {trust.rest}
          </Text>
          <View style={styles.more}>
            <Link title="Add height, weight or bra size" onPress={openHeight} />
            <UnitSwitch units={units} onChange={girths.switchTo} />
          </View>
          {onAbout && <Link title="About Choudo" onPress={onAbout} />}
        </>
      )}
    </>
  );
}

export function Link({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [quiet.target, styles.link, pressed && styles.pressed]}>
      <Text style={quiet.link}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 24, paddingTop: 8, paddingBottom: 32 },
  title: { marginTop: 28 },
  titleCompact: { marginTop: 8 },
  fields: { marginTop: 20 },
  fieldsCompact: { marginTop: 8 },
  lead: { minHeight: 44, marginTop: 12, marginBottom: 8, justifyContent: 'center' },
  leadCompact: { marginTop: 4, marginBottom: 4 },
  or: { fontFamily: fonts.text, fontSize: 16, lineHeight: 23, color: colors.muted },
  shops: { borderBottomWidth: 1, borderBottomColor: colors.line },
  foot: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 16 },
  footCompact: { marginTop: 4 },
  trust: { marginTop: 16, marginBottom: 4, fontFamily: fonts.text, fontSize: 14, lineHeight: 20, color: colors.muted },
  confidence: { fontFamily: fonts.textBold },
  more: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 16 },
  link: { alignSelf: 'flex-start' },
  pressed: { opacity: 0.6 },
});
