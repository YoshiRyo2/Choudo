import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BrandProduct } from '@choudo/core/domain/links';
import type { Plate } from '@choudo/core/ui-logic/plateText';

import { useTagWidth } from '@/components/hang-tag';
import { HeartIcon } from '@/components/heart-icon';
import { ShopButton } from '@/components/shop-button';
import { TAG_HOLE, tagHeight } from '@/components/tag-shape';
import { toneColor } from '@/components/tone';
import { colors, fonts, radius } from '@/theme';
import { TAB_BAR } from '@/utils/tab-bar';
import { readFrom } from '@/utils/voice-over';

import { PhotoReel } from './photo-reel';
import { REST } from './pull';
import { PullTag, type PullTagHandle, type TagPlace } from './pull-tag';

export interface SlideProps {
  product: BrandProduct;
  plate: Plate;
  /** The window's: one slide is one screen. */
  height: number;
  /** The one on show: the only one VoiceOver has. */
  shown: boolean;
  /** On show, with For you on screen and the app open. */
  active: boolean;
  /** On show or next to it: its photos load. */
  near: boolean;
  /** Its photo is growing in from the wall, over it. */
  arriving: boolean;
  /** She opened it from the wall: VoiceOver goes to it, and `onRead` says so. */
  read: boolean;
  onRead: () => void;
  saved: boolean;
  /** "Pull the tag to save", until she has. */
  hint: boolean;
  onSave: (from: TagPlace, by: 'pull' | 'tap') => void;
  onHeart: (from: TagPlace) => void;
  /** Why this size, or the size we don't know yet. */
  onAsk: () => void;
  /** The shop's page opened over it, then closed. */
  onShopPage: (open: boolean) => void;
  /** How tall its photo is, from the window's top. Said again to a new `onPhotoHeight`: a slide already drawn isn't laid out again. */
  onPhotoHeight: (height: number) => void;
  /** Its photo is on screen, or there's none to wait for (PhotoReel's). */
  onShown: () => void;
}

/** The least of the photo that large text leaves. */
const MIN_PHOTO = 160;
/** The hint's height at the usual text size, with the gaps over and under it. */
const HINT_ROOM = 60;

/** One piece, full screen: its photos with the tag on them, then its words and buttons above the tab bar. */
export function Slide({ product, plate, height, shown, active, near, arriving, read, onRead, saved, hint, onSave, onHeart, onAsk, onShopPage, onPhotoHeight, onShown }: SlideProps) {
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const tag = useRef<PullTagHandle>(null);
  const [photo, setPhoto] = useState(0);
  const [photoHeight, setPhotoHeight] = useState(Infinity);
  useEffect(() => {
    if (photoHeight < Infinity) onPhotoHeight(photoHeight);
  }, [photoHeight, onPhotoHeight]);
  const reel = useRef<ViewInstance>(null);
  useEffect(() => {
    if (!read) return;
    readFrom(() => reel.current);
    onRead();
  }, [read]);
  const underTag = insets.top + REST + (1 - TAG_HOLE) * tagHeight(useTagWidth('feed')) + 12;
  const { trust } = plate;
  const line = [trust?.word, plate.rest, plate.ask].filter(Boolean).join(' ');

  return (
    <View
      testID={`slide-${product.id}`}
      style={[styles.slide, { height }]}
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}>
      <View testID="slide-photo" style={styles.photo} onLayout={(e) => setPhotoHeight(e.nativeEvent.layout.height)}>
        <PhotoReel
          ref={reel}
          product={product}
          active={active}
          near={near}
          arriving={arriving}
          onPhoto={setPhoto}
          onShown={onShown}
          onDoubleTap={() => onSave(tag.current!.place(), 'tap')}
          onNudge={(dx) => tag.current?.nudge(dx)}>
          <PullTag ref={tag} size={plate.size} saved={saved} active={active} onSnap={(from) => onSave(from, 'pull')} />
          {/* VoiceOver can't pull it: the heart is there for that. */}
          {hint && !saved && photoHeight >= underTag + HINT_ROOM * fontScale && (
            <View style={[styles.hint, { top: underTag }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Text style={styles.hintText}>Pull the tag to save</Text>
            </View>
          )}
        </PhotoReel>
      </View>
      <View style={styles.marks} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {product.photos.length > 1 &&
          product.photos.map((src, i) => <View key={src} testID="mark" style={[styles.mark, { backgroundColor: i === photo ? colors.ink : colors.line }]} />)}
      </View>
      {/* Scrolls only when large text makes it taller than its room. */}
      <ScrollView testID="plate" style={styles.plate} contentContainerStyle={styles.plateIn} alwaysBounceVertical={false} bounces={false} nestedScrollEnabled scrollsToTop={false}>
        <View style={styles.meta}>
          <Text style={styles.brand}>{plate.brand}</Text>
          {plate.price && <Text style={[styles.brand, styles.price]}>{plate.price}</Text>}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`${plate.name}. ${line}`} onPress={onAsk} style={({ pressed }) => [styles.why, pressed && styles.pressed]}>
          <Text style={styles.name} numberOfLines={2}>
            {plate.name}
          </Text>
          <Text style={styles.line}>
            {trust && <Text style={[styles.trust, { color: toneColor[trust.tone] }]}>{trust.word} </Text>}
            {plate.rest !== '' && `${plate.rest} `}
            <Text style={styles.ask}>{plate.ask}</Text>
          </Text>
        </Pressable>
        <View style={styles.acts}>
          <View style={styles.shop}>
            <ShopButton product={product} size={plate.size ?? undefined} buttonSize="lg" stretch onPage={onShopPage} />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={saved ? 'Saved' : 'Save'}
            accessibilityState={{ selected: saved }}
            onPress={() => onHeart(tag.current!.place())}
            style={({ pressed }) => [styles.heart, saved && styles.heartSaved, pressed && styles.pressed]}>
            <HeartIcon filled={saved} color={saved ? colors.dark : colors.ink} />
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  slide: { paddingBottom: TAB_BAR, backgroundColor: colors.bg },
  photo: { flexGrow: 1, flexShrink: 0, flexBasis: MIN_PHOTO, minHeight: MIN_PHOTO, overflow: 'hidden' },
  hint: { position: 'absolute', right: 14, paddingVertical: 9, paddingHorizontal: 12, borderRadius: radius.m, backgroundColor: colors.bg },
  hintText: { fontFamily: fonts.textBold, fontSize: 14, lineHeight: 18, color: colors.ink },
  marks: { flexDirection: 'row', gap: 4, height: 3 },
  mark: { flex: 1 },
  plate: { flexGrow: 0, flexShrink: 1 },
  plateIn: { paddingTop: 12, paddingHorizontal: 18, paddingBottom: 12 },
  meta: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  brand: { flexShrink: 1, fontFamily: fonts.text, fontSize: 13, lineHeight: 18, color: colors.muted },
  price: { flexShrink: 0, fontVariant: ['tabular-nums'] },
  why: { gap: 4, minHeight: 44, paddingTop: 3, paddingBottom: 10 },
  name: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, color: colors.ink },
  line: { fontFamily: fonts.text, fontSize: 13, lineHeight: 18, color: colors.muted },
  trust: { fontFamily: fonts.textBold },
  ask: { color: colors.ink, textDecorationLine: 'underline' },
  acts: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  shop: { flex: 1 },
  heart: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: colors.muted },
  heartSaved: { backgroundColor: colors.brand, borderColor: colors.brand },
  pressed: { opacity: 0.7 },
});
