import { useLayoutEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import type { BrandKey, PieceKind } from '@choudo/core/domain/links';
import { shopBody, type ShopBody } from '@choudo/core/domain/sizes';
import { listShops, SEARCH_FROM } from '@choudo/core/ui-logic/screens/myShops';

import { Button } from '@/components/button';
import { FieldError } from '@/components/field-error';
import { NEW_RECORD } from '@/hooks/use-record';
import { colors, fonts, radius } from '@/theme';
import { TAB_BAR } from '@/utils/tab-bar';

import { Link, pageScroll } from '../your-size/body-fields';
import { Foot } from '../your-size/foot';
import { Headline } from '../your-size/headline';

const FIND = 'Find a shop';
const NOTHING_KNOWN = shopBody(NEW_RECORD);
/** A picked shop tips onto its block, past its lean and back. */
const TIP_MS = 350;
const TIP = Easing.bezier(0.3, 2, 0.5, 1);

export interface ShopsProps {
  title: string;
  lead: string;
  shops: readonly BrandKey[];
  /** Her size beside each name; null before there are any. */
  body: ShopBody | null;
  kind: PieceKind;
  onToggle: (shop: BrandKey) => void;
  action: { title: string; disabled?: boolean; onPress: () => void };
  skip?: { title: string; onPress: () => void };
  /** The tab bar is showing under it. */
  overTabs?: boolean;
}

/** Every shop by name, set large: the ones she picked sit on a peach block. Her first question, and Your shops later. */
export function Shops({ title, lead, shops, body, kind, onToggle, action, skip, overTabs = false }: ShopsProps) {
  const [query, setQuery] = useState('');
  const known = body ?? NOTHING_KNOWN;
  const all = listShops('', kind, known);
  const many = all.length >= SEARCH_FROM;
  const found = many ? listShops(query, kind, known) : all;
  // By its place in the whole list, so a search doesn't swing a picked one over.
  const tiltOf = (shop: BrandKey) => (all.findIndex((s) => s.shop === shop) % 2 ? 1.6 : -2);

  return (
    <View style={styles.page}>
      <ScrollView {...pageScroll}>
        <Headline>{title}</Headline>
        <Text style={styles.lead}>{lead}</Text>
        {many && <Search value={query} onChange={setQuery} />}
        <View style={styles.names}>
          {found.map(({ shop, name, size }) => (
            <Shop
              key={shop}
              shop={shop}
              name={name}
              size={size}
              small={many}
              picked={shops.includes(shop)}
              tilt={tiltOf(shop)}
              onPress={() => onToggle(shop)}
            />
          ))}
        </View>
        {found.length === 0 && <FieldError message="We don’t have that shop yet." />}
      </ScrollView>
      <Foot bottom={overTabs ? TAB_BAR : undefined}>
        <Button title={action.title} disabled={action.disabled} onPress={() => !action.disabled && action.onPress()} stretch />
        {skip && <Link title={skip.title} onPress={skip.onPress} centred />}
      </Foot>
    </View>
  );
}

interface ShopProps {
  shop: BrandKey;
  name: string;
  size: string | null;
  small: boolean;
  picked: boolean;
  /** How it leans once picked, in degrees. */
  tilt: number;
  onPress: () => void;
}

function Shop({ shop, name, size, small, picked, tilt, onPress }: ShopProps) {
  const level = useReducedMotion();
  const { fontScale } = useWindowDimensions();
  const to = picked && !level ? tilt : 0;
  // Starts where it belongs: one picked before the page opened doesn't move.
  const turn = useSharedValue(to);
  useLayoutEffect(() => {
    turn.value = withTiming(to, { duration: TIP_MS, easing: TIP });
  }, [to]);
  const tipped = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));

  return (
    <Animated.View style={[styles.tip, tipped]}>
      <Pressable
        testID={`shop-${shop}`}
        accessibilityRole="button"
        accessibilityLabel={size ? `${name}, ${size}` : name}
        accessibilityState={{ selected: picked }}
        onPress={onPress}
        style={({ pressed }) => [styles.shop, picked && styles.picked, pressed && styles.pressed]}>
        <View style={styles.words}>
          <Text style={[styles.name, small && styles.nameSmall, picked && styles.onPeach]}>{name}</Text>
          {/* Down from the top of the line to the top of the name's capitals. */}
          {size && <Text style={[styles.size, { marginTop: (small ? 1 : 3) * fontScale }, picked && styles.onPeach]}>{size}</Text>}
        </View>
      </Pressable>
    </Animated.View>
  );
}

function Search({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.search}>
      {/* The field says it. */}
      <Text style={styles.label} accessibilityElementsHidden importantForAccessibility="no">
        {FIND}
      </Text>
      <TextInput
        accessibilityLabel={FIND}
        value={value}
        onChangeText={onChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        clearButtonMode="while-editing"
        returnKeyType="search"
        style={[styles.input, focused && styles.focused]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  lead: { marginTop: 8, fontFamily: fonts.text, fontSize: 16, lineHeight: 23, color: colors.muted },
  search: { marginTop: 20 },
  label: { fontFamily: fonts.textSemiBold, fontSize: 14, lineHeight: 19, color: colors.muted },
  input: { minHeight: 48, fontFamily: fonts.text, fontSize: 17, color: colors.ink, borderBottomWidth: 1.5, borderBottomColor: colors.fieldEdge },
  focused: { borderBottomColor: colors.ink },
  // Out to the left by a block's own padding, so the names are level with the title.
  names: { marginTop: 24, marginLeft: -10, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, rowGap: 8 },
  tip: { maxWidth: '100%' },
  shop: { minHeight: 48, paddingHorizontal: 10, justifyContent: 'center', borderRadius: radius.s },
  // The size sits high after the name.
  words: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  picked: { backgroundColor: colors.brand },
  pressed: { opacity: 0.7 },
  name: { flexShrink: 1, fontFamily: fonts.display, fontSize: 35, lineHeight: 42, color: colors.ink },
  nameSmall: { fontSize: 25, lineHeight: 31 },
  size: { fontFamily: fonts.textBold, fontSize: 13, lineHeight: 18, color: colors.muted },
  onPeach: { color: colors.dark },
});
