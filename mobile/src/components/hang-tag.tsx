import { StyleSheet, Text, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, fonts } from '@/theme';

import { TAG_HOLE, tagHeight, TagShape } from './tag-shape';

export type TagScale = 'card' | 'item' | 'feed' | 'rail' | 'wall';

export interface HangTagProps {
  size: string;
  /** '' draws none. */
  note?: string;
  /** `card` on a For you photo; `item`, larger, hanging off the item page's photo; `feed`, the one to pull; `rail`, the largest, on Your size; `wall`, the smallest, on a wall of photos. */
  scale?: TagScale;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const WIDTH: Record<TagScale, number> = { card: 44, item: 70, feed: 86, rail: 108, wall: 36 };
const NOTE: Record<TagScale, number> = { card: 9, item: 11, feed: 12, rail: 13, wall: 9 };
/** The words are part of the drawing, so with large text the whole tag grows, this far. */
const GROWS_TO = 1.3;

const useGrowth = () => Math.min(GROWS_TO, Math.max(1, useWindowDimensions().fontScale));
/** How wide a tag is, at the phone's text size. */
export const useTagWidth = (scale: TagScale) => WIDTH[scale] * useGrowth();

/** How much smaller a longer size is set, so it stays on the tag. */
export function tagTextScale(size: string): number {
  if (size.length <= 1) return 1;
  return size.length <= 3 ? 0.82 : 0.62;
}

/**
 * The peach size label, the logo's tag: a punched hole, the size in Bodoni, a note under it.
 * VoiceOver reads it as "M, your size".
 */
export function HangTag({ size, note = 'for you', scale = 'card', style, testID }: HangTagProps) {
  const width = useTagWidth(scale);
  const height = tagHeight(width);
  const fontSize = 0.51 * width * tagTextScale(size);
  const noteSize = NOTE[scale] * useGrowth();
  return (
    <View
      testID={testID}
      style={[{ width, height }, TILT[scale], style]}
      accessible
      accessibilityLabel={note === '' ? size : `${size}, ${note}`}>
      <TagShape width={width} />
      {/* A one-letter size's line, whatever the size, so they all sit on one height. */}
      <Text allowFontScaling={false} numberOfLines={1} style={[styles.size, { top: height / 3 - 0.03 * width, lineHeight: 0.56 * width, fontSize }]}>
        {size}
      </Text>
      {note !== '' && (
        <Text allowFontScaling={false} numberOfLines={1} style={[styles.note, { bottom: 0.08 * height, fontSize: noteSize, lineHeight: noteSize * 1.3 }]}>
          {note}
        </Text>
      )}
    </View>
  );
}

/** The tag on one piece's photo: your size, or the one you're looking at (the web SizeTag). */
export const sizeTagNote = (size: string, yours: string): string => (size === yours ? 'your size' : 'trying on');

// Swings from the hole, as the web's transform-origin 50% 8px.
const transformOrigin = `50% ${(TAG_HOLE * 100).toFixed(1)}%`;

const TILT = StyleSheet.create({
  card: { transformOrigin, transform: [{ rotate: '-5deg' }] },
  item: { transformOrigin, transform: [{ rotate: '4deg' }] },
  feed: {},
  rail: {},
  wall: {},
});

const styles = StyleSheet.create({
  size: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontFamily: fonts.displayBold, color: colors.dark },
  note: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontFamily: fonts.textBold, color: colors.dark },
});
