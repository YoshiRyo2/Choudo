import Svg, { Path } from 'react-native-svg';

import { colors } from '@/theme';

/** The save heart: an ink outline, filled once saved. */
export function HeartIcon({ filled, size = 22, color = colors.ink }: { filled: boolean; size?: number; color?: string }) {
  return (
    <Svg viewBox="0 0 24 24" width={size} height={size} accessible={false}>
      <Path
        d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"
        fill={filled ? color : 'none'}
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
