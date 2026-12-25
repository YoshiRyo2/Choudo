// @vitest-environment jsdom
import '../test/dom';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { fitGarment, preferenceSpec, sampleFit } from '@choudo/core/domain/fit';
import { findGarment } from '@choudo/core/domain/garments';
import { bodyModel, type BodyRecord } from '@choudo/core/domain/sizes';
import { FitReadout } from './FitReadout';

afterEach(cleanup);

const tee = findGarment('gildan-5000')!;

function readout(record: BodyRecord) {
  const model = bodyModel(record)!;
  const preference = preferenceSpec(null, null);
  const odds = sampleFit(model, tee, preference, { samples: 20 });
  render(<FitReadout garment={tee} fit={fitGarment(model, tee, 'M')} units="metric" odds={odds} preference={preference} hint={null} onEditBody={() => {}} />);
}

it('says what the estimates rest on: height and weight, or her height and the sizes she wears', () => {
  readout({ bodyType: 'womens', heightCm: 165, weightKg: 60 });
  expect(screen.getByText(/^Some of your numbers are estimates from height and weight\./)).toBeTruthy();
  cleanup();
  readout({ bodyType: 'womens', heightCm: 165, worn: [{ shop: 'edikted', kind: 'top', size: 'M', fit: 'right' }] });
  expect(screen.getByText(/^Some of your numbers are estimates from your height and the sizes you wear\./)).toBeTruthy();
  expect(screen.getByText(/^Fair confidence: your bust is estimated from the sizes you wear\./)).toBeTruthy();
});
