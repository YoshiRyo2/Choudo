/**
 * Choudo's palette, copied from app/src/ui/styles.css :root (the source of truth).
 * Light only, fixed brand colours (no system colours). An editorial hang tag: near-white ground,
 * plum ink, hairlines; the photos are the loudest thing on screen.
 *
 * Colour roles — keep each colour to its job:
 *   brand          the hang tag (and the mascot, tape and logo); a fill, never text.
 *   tint, tintStrong   quiet fills behind drawings, photos still loading and notes.
 *   blush          a fill only; never text.
 *   stamp          the "Suggested" tag on a size pill, and the measuring tape's marks.
 *   tape           the measuring tape only.
 *   fit*           fit results only (zone labels, verdicts, size dots, pins).
 *   ink            text, primary buttons, outlines. Muted for secondary text.
 * Contrast: ink is >= 7:1 on every fill. Muted, fit* and stamp are >= 4.5:1 on bg, surface,
 * form and tint only; never put them on brand or blush. No gradients, no blur, no grey
 * shadows: raise things with a line hairline.
 */
export const colors = {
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
