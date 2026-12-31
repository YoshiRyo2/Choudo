import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BrandKey, PieceKind } from '@choudo/core/domain/links';
import { shopBody, type ShopBody } from '@choudo/core/domain/sizes';
import { listShops, SEARCH_FROM } from '@choudo/core/ui-logic/screens/myShops';

import { Button } from '@/components/button';
import { FieldError } from '@/components/field-error';
import { NEW_RECORD } from '@/hooks/use-record';
import { colors, fonts, radius } from '@/theme';
import { TAB_BAR } from '@/utils/tab-bar';

import { Link, pageScroll } from '../your-size/body-fields';
import { Headline } from '../your-size/headline';

const FIND = 'Find a shop';
const NOTHING_KNOWN = shopBody(NEW_RECORD);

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
  const insets = useSafeAreaInsets();
  const level = useReducedMotion();
  const [query, setQuery] = useState('');
  const known = body ?? NOTHING_KNOWN;
  const many = listShops('', kind, known).length >= SEARCH_FROM;
  const found = listShops(many ? query : '', kind, known);

  return (
    <View style={styles.page}>
      <ScrollView {...pageScroll}>
        <Headline>{title}</Headline>
        <Text style={styles.lead}>{lead}</Text>
        {many && <Search value={query} onChange={setQuery} />}
        <View style={styles.names}>
          {found.map(({ shop, name, size }, i) => {
            const picked = shops.includes(shop);
            return (
              <Pressable
                key={shop}
                testID={`shop-${shop}`}
                accessibilityRole="button"
                accessibilityLabel={size ? `${name}, ${size}` : name}
                accessibilityState={{ selected: picked }}
                onPress={() => onToggle(shop)}
                style={({ pressed }) => [styles.shop, picked && styles.picked, picked && !level && (i % 2 ? styles.right : styles.left), pressed && styles.pressed]}>
                <Text style={[styles.name, many && styles.nameSmall, picked && styles.onPeach]}>{name}</Text>
                {size && <Text style={[styles.size, picked && styles.onPeach]}>{size}</Text>}
              </Pressable>
            );
          })}
        </View>
        {found.length === 0 && <FieldError message="We don’t have that shop yet." />}
      </ScrollView>
      <View style={[styles.foot, { paddingBottom: overTabs ? TAB_BAR : 12 + insets.bottom }]}>
        <Button title={action.title} disabled={action.disabled} onPress={() => !action.disabled && action.onPress()} stretch />
        {skip && (
          <View style={styles.skip}>
            <Link title={skip.title} onPress={skip.onPress} />
          </View>
        )}
      </View>
    </View>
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
  shop: { minHeight: 48, maxWidth: '100%', paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.s },
  picked: { backgroundColor: colors.brand },
  left: { transform: [{ rotate: '-2deg' }] },
  right: { transform: [{ rotate: '1.6deg' }] },
  pressed: { opacity: 0.7 },
  name: { flexShrink: 1, fontFamily: fonts.display, fontSize: 35, lineHeight: 42, color: colors.ink },
  nameSmall: { fontSize: 25, lineHeight: 31 },
  size: { fontFamily: fonts.textBold, fontSize: 13, lineHeight: 18, color: colors.muted },
  onPeach: { color: colors.dark },
  foot: { paddingTop: 12, paddingHorizontal: 24, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.line },
  skip: { alignItems: 'center' },
});
