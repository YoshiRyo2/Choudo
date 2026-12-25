import { fitGarment, preferenceSpec, sampleFit } from '@choudo/core/domain/fit';
import { findGarment } from '@choudo/core/domain/garments';
import { bodyModel, type BodyRecord } from '@choudo/core/domain/sizes';
import { render, screen } from '@testing-library/react-native';

import { FitReadout } from './fit-readout';

const tee = findGarment('gildan-5000')!;

async function readout(record: BodyRecord) {
  const model = bodyModel(record)!;
  const preference = preferenceSpec(null, null);
  const odds = sampleFit(model, tee, preference, { samples: 20 });
  await render(
    <FitReadout garment={tee} fit={fitGarment(model, tee, 'M')} units="metric" odds={odds} preference={preference} hint={null} onEditBody={jest.fn()} />,
  );
}

test('height and weight: the estimates say so', async () => {
  await readout({ bodyType: 'womens', heightCm: 165, weightKg: 60 });
  expect(screen.getByText(/^Some of your numbers are estimates from height and weight\./)).toBeTruthy();
});

test('no weight: the estimates rest on her height and the sizes she wears', async () => {
  await readout({ bodyType: 'womens', heightCm: 165, worn: [{ shop: 'edikted', kind: 'top', size: 'M', fit: 'right' }] });
  expect(screen.getByText(/^Some of your numbers are estimates from your height and the sizes you wear\./)).toBeTruthy();
});
