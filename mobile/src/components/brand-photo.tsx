import { Image, type ImageProps } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { BODY_CHARTS, type BrandProduct } from '@choudo/core/domain/links';

import { colors } from '@/theme';

/** The same photo at a smaller size (Shopify's image server resizes on request), so a grid doesn't load full-size ones. */
export const atWidth = (src: string, width: number) => `${src}${src.includes('?') ? '&' : '?'}width=${width}`;

export interface BrandPhotoProps {
  product: BrandProduct;
  /** The frame: the photo fills it, cropped, never stretched. */
  style?: StyleProp<ViewStyle>;
  /** Which of its photos to start from. */
  index?: number;
  /** The width (px) to ask Shopify for. */
  width?: number;
  /** Which part stays when it's cropped; its middle unless given. */
  contentPosition?: ImageProps['contentPosition'];
  /** Where it's kept once loaded: on disk unless given. In memory it can be drawn again at once (capped in app/_layout.tsx). */
  cachePolicy?: ImageProps['cachePolicy'];
}

/**
 * The brand's own photo, as it is (cropped to fill its frame, never warped or recoloured), on a
 * tintStrong fill while it loads; the next one when it doesn't load. Give it a `key` per product.
 */
export function BrandPhoto({ product, style, index = 0, width = 800, contentPosition, cachePolicy }: BrandPhotoProps) {
  const [at, setAt] = useState(index);
  const src = product.photos[at];
  return (
    <View style={[styles.frame, style]}>
      {src !== undefined && (
        <Image
          source={[{ uri: atWidth(src, width) }]}
          contentFit="cover"
          contentPosition={contentPosition}
          cachePolicy={cachePolicy}
          style={StyleSheet.absoluteFill}
          accessibilityLabel={`${BODY_CHARTS[product.chartKey].name} ${product.title}`}
          recyclingKey={product.id}
          onError={() => setAt(at + 1)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', backgroundColor: colors.tintStrong },
});
