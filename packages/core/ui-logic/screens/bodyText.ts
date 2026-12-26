/**
 * What the phone's Your size form says (mobile/src/screens/body). The website's height page and
 * men's form share its measurement names. Wording only: no React, no layout.
 */

import type { BodyType } from '../../domain/body';
import type { OverrideField } from './bodyForm';

export interface BodyCopy {
  title: string;
  lede: string;
  submit: string;
}

/** Editing, or a first run that leads to For you (`feed`) or to Check (`check`). */
export const BODY_COPY: { readonly editing: BodyCopy; readonly feed: BodyCopy; readonly check: BodyCopy } = {
  editing: { title: 'Your size', lede: 'Change anything here and every answer updates.', submit: 'Save' },
  feed: {
    title: 'Clothes from every brand, in your size.',
    lede: 'Tell us your size once. Every piece then says which size to buy.',
    submit: 'Show me clothes that fit',
  },
  check: {
    title: 'Know your size before you buy.',
    lede: 'Tell us your size once. Then paste a product link to see which size to buy.',
    submit: 'Start checking sizes',
  },
};

/** The girth fieldset's heading: a women's body measures the bust where a men's measures the chest. */
export const girthHeading = (bodyType: BodyType): string =>
  bodyType === 'womens' ? 'Bust, waist and hips' : 'Chest, waist and hips';

/** Under the girth heading. */
export const GIRTH_NOTE =
  'Optional. With your own numbers, most answers go from a rough guess to Fair or Good. A soft tape over light clothing is enough.';

/** The disclosure that holds the inseam (and, for a women's body, the bra size). */
export const moreMeasurementsLabel = (bodyType: BodyType): string =>
  bodyType === 'womens' ? 'More measurements (inseam, bra size)' : 'More measurements (inseam)';

/** Our estimate for an empty measurement, read out with its field. */
export const estimateNote = (value: string, unit: string): string => `Our estimate: ${value} ${unit}. Leave blank to use it.`;

const OVERRIDE_LABEL: Record<OverrideField, string> = {
  chest: 'Chest',
  waist: 'Waist',
  hips: 'Hips',
  inseam: 'Inseam',
};

const OVERRIDE_HINT: Record<OverrideField, string> = {
  chest: 'Fullest part, under the arms',
  waist: 'Where your trousers sit',
  hips: 'Fullest part of the seat',
  inseam: 'Crotch to floor, no shoes',
};

/** A women's body measures the full bust where a men's measures the chest. */
export const overrideLabel = (field: OverrideField, bodyType: BodyType): string =>
  field === 'chest' && bodyType === 'womens' ? 'Full bust' : OVERRIDE_LABEL[field];

export const overrideHint = (field: OverrideField, bodyType: BodyType): string =>
  field === 'chest' && bodyType === 'womens' ? 'Fullest part, tape level all round' : OVERRIDE_HINT[field];
