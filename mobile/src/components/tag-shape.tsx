import Svg, { Circle, G, Path } from 'react-native-svg';

import { colors } from '@/theme';

/** The tag in the logo (app/icons/choudo-mark.svg), upright: its box, its outline and the "c" on its back. */
const BOX = { x: -240, y: -326, width: 480, height: 650 };
const TAG = 'M-110-282H110L197-195V280H-197V-195Z';
/** The filled tag's outer edge, where its thick outline ends. */
const OUTLINE = 'M-128-320H128L235-211V281Q235 318 198 318H-198Q-235 318-235 281V-211Z';
const LETTER =
  'M397 -20Q223 -20 132 58Q40 136 40 275Q40 395 92 513Q144 631 236 728Q327 824 447 882Q567 940 703 940Q800 940 875 906Q950 873 992 816Q1035 759 1035 690Q1035 607 979 552Q923 496 842 496Q767 496 710 537Q653 578 653 660Q653 739 707 787Q761 835 837 835Q878 835 924 818Q969 800 1001 768Q1033 735 1033 690H1000Q1000 748 965 792Q930 837 879 862Q828 887 779 887Q705 887 644 832Q583 776 536 686Q490 597 458 494Q427 392 410 296Q394 200 394 133Q394 80 420 58Q445 36 485 36Q555 36 627 72Q699 108 764 164Q828 221 875 283L909 259Q855 194 784 130Q713 65 618 22Q523 -20 397 -20Z';
const HOLE_Y = -255;

export const tagHeight = (width: number) => (width * BOX.height) / BOX.width;
/** Where the string holds it, as a share of its height: a tag swings from here. */
export const TAG_HOLE = (HOLE_Y - BOX.y) / BOX.height;

/** The peach tag alone, with the hole punched in it; `back` is the side with the red "c". */
export function TagShape({ width, back = false }: { width: number; back?: boolean }) {
  return (
    <Svg viewBox={`${BOX.x} ${BOX.y} ${BOX.width} ${BOX.height}`} width={width} height={tagHeight(width)} accessible={false}>
      <Path d={TAG} fill={colors.brand} stroke={colors.brand} strokeWidth={86.4} strokeLinejoin="round" />
      <Circle cx={0} cy={HOLE_Y} r={34} fill={colors.bg} />
      {back && (
        <Path
          testID="tag-letter"
          d={LETTER}
          transform="translate(0 60) scale(0.3854 -0.3854) translate(-537.5 -460)"
          fill={colors.string}
          stroke={colors.string}
          strokeWidth={10}
          strokeLinejoin="round"
        />
      )}
    </Svg>
  );
}

/** Where a tag could hang: its outline, dashed, with a plus. */
export function EmptyTag({ width }: { width: number }) {
  // 2 pt lines at any width.
  const line = (2 * BOX.width) / width;
  return (
    <Svg viewBox={`${BOX.x} ${BOX.y} ${BOX.width} ${BOX.height}`} width={width} height={tagHeight(width)} accessible={false}>
      <G fill="none" stroke={colors.muted} strokeWidth={line} strokeLinecap="round" strokeLinejoin="round">
        <Path d={OUTLINE} strokeDasharray={[line * 2.5, line * 2.5]} />
        <Path d="M-52 40H52M0 -12V92" />
      </G>
    </Svg>
  );
}
