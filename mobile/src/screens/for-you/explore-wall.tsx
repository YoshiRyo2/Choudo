import { useMemo, useState, type Ref } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BodyType } from '@choudo/core/domain/body';
import type { CatalogueScope } from '@choudo/core/domain/garments';
import type { BrandProduct } from '@choudo/core/domain/links';
import type { BodyRecord, ShopBody } from '@choudo/core/domain/sizes';
import { catalogueToggle } from '@choudo/core/ui-logic/catalogueText';
import { hasWord, wallPieces, wordsFor, type ExploreWord } from '@choudo/core/ui-logic/state/explore';

import { Button } from '@/components/button';
import { Wall, type WallHandle, type WallProps } from '@/components/wall';
import { Words } from '@/components/words';
import type { Closet } from '@/hooks/use-closet';
import { colors, fonts, spacing } from '@/theme';
import { TAB_BAR } from '@/utils/tab-bar';

export interface ExploreWallProps {
  /** `toTop` goes back to the wall's first photo. */
  ref?: Ref<WallHandle>;
  products: readonly BrandProduct[];
  shop: ShopBody;
  record: BodyRecord;
  closet: Closet;
  /** How many Saved shows. */
  savedCount: number;
  /** Changes whenever the route wants a fresh wall (saves changed in another tab). */
  exploreKey: number;
  catalogue: CatalogueScope;
  onCatalogueChange: (scope: CatalogueScope) => void;
  onOpenPiece: WallProps['onOpen'];
  onOpenCheck: () => void;
  /** What the words start under: For you | Explore. */
  top: number;
  /** Explore is on show: a tap on the status bar goes to the wall's top, and only now is a fresh wall built. */
  active: boolean;
}

/** Everything that comes in her size, as a wall of photos, with big words that filter it fixed above. */
export function ExploreWall({ ref, products, shop, record, closet, savedCount, exploreKey, catalogue, onCatalogueChange, onOpenPiece, onOpenCheck, top, active }: ExploreWallProps) {
  const insets = useSafeAreaInsets();
  const build = (round: number) => ({ round, products, record, exploreKey, pieces: wallPieces(products, { swipes: closet.swipes, body: shop }) });
  // Fixed until her record, the products or the route's key change, so saving never reshuffles it. Changed while she's
  // elsewhere, it's built as she comes back, before the old one is drawn.
  const [built, setBuilt] = useState(() => build(0));
  if (active && (built.products !== products || built.record !== record || built.exploreKey !== exploreKey)) setBuilt(build(built.round + 1));

  const [chosen, setChosen] = useState<ExploreWord>('all');
  const words = useMemo(() => wordsFor(built.pieces), [built]);
  const word = words.some((w) => w.value === chosen) ? chosen : 'all';
  // Everything for good: a later wall with her old word in it doesn't go back to it by itself.
  if (word !== chosen) setChosen(word);
  const shown = useMemo(() => built.pieces.filter((piece) => hasWord(piece, word)), [built, word]);

  return (
    <View style={styles.screen}>
      <View style={{ paddingTop: top }}>
        <Words label="Show" value={word} options={words} onChange={setChosen} />
      </View>
      <Wall
        // Another word, or fresh pieces: a new wall, from its top.
        key={`${built.round} ${word}`}
        ref={ref}
        pieces={shown}
        shop={shop}
        saved={closet.liked}
        onOpen={onOpenPiece}
        header={record.bodyType === 'mens' ? <ScopeButton bodyType="mens" catalogue={catalogue} onChange={onCatalogueChange} style={styles.scope} /> : undefined}
        footer={word === 'all' ? <End empty={shown.length === 0} hasSaved={savedCount > 0} onOpenCheck={onOpenCheck} /> : undefined}
        paddingBottom={Math.max(insets.bottom, TAB_BAR) + spacing.xl}
        scrollsToTop={active}
      />
    </View>
  );
}

/** Under the last photo, or in place of the first: then Check a link is the way on. */
function End({ empty, hasSaved, onOpenCheck }: { empty: boolean; hasSaved: boolean; onOpenCheck: () => void }) {
  return (
    <View style={styles.end}>
      <Text style={styles.endText}>{empty && !hasSaved ? 'Nothing here comes in your size yet.' : 'That’s everything in your size.'}</Text>
      {empty && <Button title="Check a link" onPress={onOpenCheck} stretch />}
    </View>
  );
}

interface ScopeButtonProps {
  bodyType: BodyType;
  catalogue: CatalogueScope;
  onChange: (scope: CatalogueScope) => void;
  style?: StyleProp<ViewStyle>;
}

/** "Show: All": whose clothes she sees, and the way to the other choice. */
export function ScopeButton({ bodyType, catalogue, onChange, style }: ScopeButtonProps) {
  const scope = catalogueToggle(bodyType, catalogue);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={scope.accessibleName}
      onPress={() => onChange(scope.next)}
      style={({ pressed }) => [styles.button, style, pressed && styles.pressed]}>
      <Text style={styles.text}>
        Show: <Text style={styles.value}>{scope.label}</Text>
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scope: { marginHorizontal: 16 },
  end: { gap: 24, paddingVertical: 48, paddingHorizontal: 24 },
  endText: { fontFamily: fonts.display, fontSize: 20, lineHeight: 23, color: colors.ink, textAlign: 'center' },
  button: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  text: { fontFamily: fonts.text, fontSize: 13, lineHeight: 18, color: colors.muted },
  value: { color: colors.ink, textDecorationLine: 'underline' },
  pressed: { opacity: 0.7 },
});
