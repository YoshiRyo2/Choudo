import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { BrandKey } from '@choudo/core/domain/links';
import type { RailTag } from '@choudo/core/ui-logic/screens/myShops';

import { HangTag, useTagWidth } from '@/components/hang-tag';
import { EmptyTag, TAG_HOLE, tagHeight, TagShape } from '@/components/tag-shape';
import { colors, fonts } from '@/theme';

/** From the rail to the top of a tag. */
const STRING = 20;
/** Around a tag: three fit across a phone, and a fourth peeks in. */
const GAP = 7;

interface RailProps {
  tags: readonly RailTag[];
  onShop: (shop: BrandKey) => void;
  onAdd: () => void;
}

/** Her shops on a rail: a hang tag each, with her size there, then the way to add one. */
export function Rail({ tags, onShop, onAdd }: RailProps) {
  const width = useTagWidth('rail');
  const slot = { width: width + GAP };
  return (
    <View style={styles.rail}>
      <View style={styles.line} />
      <ScrollView
        testID="rail"
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.tags, tags.length <= 2 && styles.few]}>
        {tags.map(({ shop, name, size, note, says }) => (
          <Pressable
            key={shop}
            accessibilityRole="button"
            accessibilityLabel={says}
            onPress={() => onShop(shop)}
            style={({ pressed }) => [styles.slot, slot, pressed && styles.pressed]}>
            {/* Nothing to go on yet: its back. A shop that stops before her size: a dash. */}
            {note === null ? <TagShape width={width} back /> : <HangTag scale="rail" size={size ?? '–'} note={note} />}
            {/* Through the hole, so it's drawn over the tag. */}
            <View style={[styles.string, { height: STRING + TAG_HOLE * tagHeight(width) }]} />
            <Text style={styles.name}>{name}</Text>
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" accessibilityLabel="Add a shop" onPress={onAdd} style={({ pressed }) => [styles.slot, slot, pressed && styles.pressed]}>
          <EmptyTag width={width} />
          <Text style={[styles.name, styles.add]}>Add a shop</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  // Out to the edges of the screen, past the page's own padding.
  rail: { marginHorizontal: -24 },
  line: { height: 2, backgroundColor: colors.muted },
  tags: { paddingHorizontal: 16 },
  few: { flexGrow: 1, justifyContent: 'center' },
  slot: { paddingTop: STRING, alignItems: 'center' },
  pressed: { opacity: 0.7 },
  string: { position: 'absolute', top: 0, width: 2, backgroundColor: colors.string },
  name: { marginTop: 8, paddingHorizontal: 4, textAlign: 'center', fontFamily: fonts.textBold, fontSize: 14, lineHeight: 19, color: colors.ink },
  add: { color: colors.muted },
});
