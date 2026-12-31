/**
 * The phone's own palette: a plum room, with photos and peach tags glowing on it. The website keeps
 * the light editorial look, and so do drawings here: `light` (below) is styles.css :root.
 *
 * Colour roles — keep each colour to its job:
 *   brand          the hang tag, a picked shop's block, a picked size, and the line under a chosen word;
 *                  a fill, never text.
 *   dark           text and marks on brand and tape.
 *   string         the string a tag hangs from, and the letter on its back; nothing else.
 *   tint, tintStrong   quiet fills behind photos still loading and notes.
 *   blush          a fill only; never text.
 *   stamp          the "Suggested" tag on a size pill, the ちょうど stamp, and the tape's labels.
 *   tape           the measuring tape only.
 *   fit*           fit results only (zone labels, verdicts, size dots).
 *   ink            text, primary buttons (with `surface` as their label), outlines. Muted for secondary text.
 * Contrast (contrast.test.ts): ink, muted, fit*, stamp and placeholder are >= 4.5:1 on bg, surface and
 * tint; dark is >= 7:1 on brand and tape. No gradients, no blur, no shadows: raise things with a line
 * hairline.
 */
export const colors = {
  bg: '#2a2140',
  surface: '#3a2f55',
  tint: '#332849',
  tintStrong: '#3a2f55',
  line: '#51456e',
  ink: '#fdfaf9',
  muted: '#c6bcd2',
  brand: '#ffb59e',
  dark: '#2a2140',
  string: '#ff4326',
  stamp: '#ff8a75',
  tape: '#f2c12e',
  fitGood: '#8fd6b0',
  fitWarn: '#f2b27c',
  fitBad: '#ff9d8f',
  /** A primary button that can't act yet. */
  inkDisabled: '#b3aeb8',
  /** A field's edge: 3:1 on bg, surface and tint. */
  fieldEdge: '#9a8db0',
  /** Placeholder text (our estimates). */
  placeholder: '#a99dba',
  form: '#332849',
  blush: '#ff9c86',
} as const;

/**
 * The light palette, copied from app/src/ui/styles.css :root (the source of truth), for drawings and
 * the panel under them: the garments, the mannequin, the tee diagram and the shared picture. Never mix
 * the two in one place: `light` text and lines are dark, and vanish on plum.
 */
export const light = {
  bg: '#fdfaf9',
  surface: '#ffffff',
  ink: '#2a2140',
  muted: '#6b5f73',
  brand: '#ffb59e',
  tintStrong: '#efe8e5',
  tint: '#f6f1ef',
  line: '#ece3e4',
  blush: '#ff9c86',
  stamp: '#c8372d',
  tape: '#f2c12e',
  form: '#fff7f2',
  fitGood: '#2b7353',
  fitWarn: '#a0571a',
  fitBad: '#c8372d',
  /** A primary button that can't act yet: ink 35% over bg (styles.css .button--primary[aria-disabled]). */
  inkDisabled: '#b3aeb8',
  /** A field's edge: ink and line half and half, 3:1 on the form fills (styles.css --field-edge). */
  fieldEdge: '#8b8292',
  /** Placeholder text (our estimates): muted at 55% on white (NumberInput.css ::placeholder). */
  placeholder: '#aea7b2',
} as const;
