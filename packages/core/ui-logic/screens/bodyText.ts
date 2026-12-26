/** What the body fields are called, on the website and the phone. */

import type { BodyType } from '../../domain/body';
import type { OverrideField } from './bodyForm';

const OVERRIDE_LABEL: Record<OverrideField, string> = {
  chest: 'Chest',
  waist: 'Waist',
  hips: 'Hips',
  inseam: 'Inseam',
};

/** A women's body measures the full bust where a men's measures the chest. */
export const overrideLabel = (field: OverrideField, bodyType: BodyType): string =>
  field === 'chest' && bodyType === 'womens' ? 'Full bust' : OVERRIDE_LABEL[field];
