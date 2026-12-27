import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { estimateBody, type BodyInput, type BodyModel } from '@choudo/core/domain/body';
import { preferenceSpec } from '@choudo/core/domain/fit';
import { bodyModel, type BodyRecord } from '@choudo/core/domain/sizes';
import { parseProductLink, readyFetchedGarment, uniqloToSeedGarment, zaraToSeedGarment, type UniqloLink, type ZaraLink } from '@choudo/core/domain/links';
import uniqloChart from '@choudo/core/domain/links/__fixtures__/uniqlo-size-charts-E424873-000.json';
import uniqloProduct from '@choudo/core/domain/links/__fixtures__/uniqlo-details-E424873-000.json';
import zaraGuide from '@choudo/core/domain/links/__fixtures__/zara-guide-616513993.json';
import zaraSearch from '@choudo/core/domain/links/__fixtures__/zara-search-04174639.json';
import { fittingHeadline, yourSize } from '@choudo/core/ui-logic/fitText';
import type { ReadyFetched } from '@choudo/core/ui-logic/state/fetched';
import { garmentOdds } from '@choudo/core/ui-logic/state/odds';

import { KeypadHost } from '@/components/keypad';
import { done, field, forgetField, type, wait } from '@/tests/typing';

import { ResultCard, type ResultCardProps } from './result-card';

const UNIQLO_URL = 'https://www.uniqlo.com/us/en/products/E424873-000/09';
const ZARA_URL = 'https://www.zara.com/us/en/interlock-long-sleeve-t-shirt-p04174639.html?v1=616513993';
const WOMENS: BodyInput = { heightCm: 163, weightKg: 56, bodyType: 'womens' };
/** Too big for every size of the tee: nothing to recommend. */
const TOO_BIG: BodyInput = { heightCm: 190, weightKg: 150, bodyType: 'mens' };
const preference = preferenceSpec(null, null);

const ready = (converted: ReturnType<typeof uniqloToSeedGarment>): ReadyFetched => {
  if (!converted.ok) throw new Error(converted.reason);
  return { garment: readyFetchedGarment(converted.garment)!, product: converted.product, fetchedAt: '2026-11-28T00:00:00.000Z' };
};
const uniqlo = ready(uniqloToSeedGarment(uniqloChart, uniqloProduct, parseProductLink(UNIQLO_URL) as UniqloLink, '2026-11-26'));
const zara = ready(zaraToSeedGarment(zaraSearch, zaraGuide, parseProductLink(ZARA_URL) as ZaraLink, '2026-11-28'));

async function show(fetched: ReadyFetched, model: BodyModel = estimateBody(WOMENS)) {
  const props: ResultCardProps = {
    fetched,
    model,
    record: WOMENS,
    onRecordChange: jest.fn(),
    preference,
    units: 'metric',
    hasFitReference: false,
    onTryOn: jest.fn(),
    onOpenProduct: jest.fn(),
    onEditBody: jest.fn(),
    onColor: jest.fn(),
  };
  await render(<ResultCard {...props} />);
  return props;
}

const card = () => within(screen.getByTestId('check-result'));
const tabs = () => within(card().getByLabelText('Sizes')).getAllByRole('button');
const picked = () => tabs().find((t) => t.props.accessibilityState?.selected)!.props.accessibilityLabel.replace(/^Size /, '');
const pick = (size: string) => fireEvent.press(within(card().getByLabelText('Sizes')).getByRole('button', { name: `Size ${size}` }));
const tag = () => card().queryByLabelText(/, (your size|trying on)$/)?.props.accessibilityLabel;

describe.each([
  ['Uniqlo', uniqlo, 'Crew Neck T-Shirt'],
  ['Zara', zara, 'Interlock Long-Sleeve T-Shirt'],
] as const)('a %s result', (brand, fetched, name) => {
  const model = estimateBody(WOMENS);
  const odds = garmentOdds(model, fetched.garment, preference);
  const rec = odds.recommended!;
  const other = fetched.garment.sizes.map((s) => s.label).find((s) => s !== rec)!;

  test('the brand’s photo with your size on its tag, size tabs, and no mannequin preview', async () => {
    expect(yourSize(odds)).toBe(rec);
    await show(fetched);
    expect(card().getByRole('header', { name })).toBeTruthy();
    expect(card().getByText(brand)).toBeTruthy();
    expect(card().getByTestId('check-photo').props.resizeMode).toBe('contain');
    expect(card().getByText(`Photo: ${brand}`)).toBeTruthy();
    expect(tag()).toBe(`${rec}, your size`);
    expect(tabs().map((t) => t.props.accessibilityLabel.replace(/^Size /, ''))).toEqual(fetched.garment.sizes.map((s) => s.label));
    expect(picked()).toBe(rec);
    expect(card().getByText(fittingHeadline(odds, rec, fetched.garment).headline)).toBeTruthy();
    expect(screen.queryByText('On you')).toBeNull();
    expect(screen.queryByTestId('check-preview')).toBeNull();
  });

  test('another size: the answer and the tag follow it; Shop names it; Try it on wears it', async () => {
    const props = await show(fetched);
    await pick(other);
    expect(picked()).toBe(other);
    expect(tag()).toBe(`${other}, trying on`);
    expect(card().getByText(fittingHeadline(odds, other, fetched.garment).headline)).toBeTruthy();

    await fireEvent.press(card().getByRole('button', { name: `Shop the ${other} at ${brand}` }));
    expect(props.onOpenProduct).toHaveBeenCalledWith(fetched.product.productUrl);
    await fireEvent.press(card().getByRole('button', { name: 'Try it on' }));
    expect(props.onTryOn).toHaveBeenCalledWith(fetched.garment, other);
  });
});

test('no size of yours: no tag, the tabs still work, and the link reads Open at <brand>', async () => {
  const model = estimateBody(TOO_BIG);
  expect(yourSize(garmentOdds(model, uniqlo.garment, preference))).toBeNull();
  const props = await show(uniqlo, model);
  expect(tag()).toBeUndefined();
  const last = uniqlo.garment.sizes.at(-1)!.label;
  await pick(last);
  expect(picked()).toBe(last);
  expect(tag()).toBeUndefined();
  await fireEvent.press(card().getByRole('button', { name: 'Open at Uniqlo' }));
  expect(props.onOpenProduct).toHaveBeenCalledWith(uniqlo.product.productUrl);
});

test('a colour swatch stores the product in that colour', async () => {
  const props = await show(uniqlo);
  const black = card().getByRole('radio', { name: 'Colour: Black' });
  expect(black.props.accessibilityState).toMatchObject({ selected: true });
  await fireEvent.press(card().getByRole('radio', { name: 'Colour: White' }));
  expect(props.onColor).toHaveBeenCalledWith('00');
});

test('the photo is at most 360 pt tall, so the sizes and the answer start on the first screen', async () => {
  await show(uniqlo);
  const hero = StyleSheet.flatten(card().getByTestId('check-hero').props.style);
  expect(hero.height).toBeLessThanOrEqual(360);
  expect(hero.width).toBe((hero.height * 3) / 4);
});

describe('without a height', () => {
  const onTryOn = jest.fn();
  const onOpenProduct = jest.fn();
  /** Sizes she wears, so a height is all that's missing. */
  const NAMED: BodyRecord = {
    bodyType: 'womens',
    worn: [
      { shop: 'edikted', kind: 'top', size: 'M', fit: 'right' },
      { shop: 'edikted', kind: 'bottoms', size: 'M', fit: 'right' },
    ],
  };
  function Kept() {
    const [record, setRecord] = useState(NAMED);
    return (
      <KeypadHost>
        <ResultCard
          fetched={uniqlo}
          model={bodyModel(record)}
          record={record}
          onRecordChange={setRecord}
          preference={preference}
          units="metric"
          hasFitReference={false}
          onTryOn={onTryOn}
          onOpenProduct={onOpenProduct}
          onEditBody={jest.fn()}
          onColor={jest.fn()}
        />
      </KeypadHost>
    );
  }
  beforeEach(() => {
    jest.useFakeTimers();
    forgetField();
  });
  afterEach(() => jest.useRealTimers());

  test('the photo, name, price and shop button, and the question where the sizes go', async () => {
    await render(<Kept />);
    expect(card().getByTestId('check-photo')).toBeTruthy();
    expect(card().getByRole('header', { name: 'Crew Neck T-Shirt' })).toBeTruthy();
    expect(card().getByText(/\$14\.90/)).toBeTruthy();
    expect(card().getByRole('header', { name: 'How tall are you?' })).toBeTruthy();
    expect(card().queryByLabelText('Sizes')).toBeNull();
    expect(card().queryByRole('button', { name: 'Try it on' })).toBeNull();
    expect(tag()).toBeUndefined();
    await fireEvent.press(card().getByRole('button', { name: 'Open at Uniqlo' }));
    expect(onOpenProduct).toHaveBeenCalledWith(uniqlo.product.productUrl);
  });

  test('her height brings the sizes, on the suggested one, and Try it on', async () => {
    await render(<Kept />);
    await type('Height, centimetres', '175');
    await wait(700);
    await wait(1);
    // Still in the field: the question stays while she's in it.
    expect(field('Height, centimetres')).toBeTruthy();
    const model = bodyModel({ ...NAMED, heightCm: 175 })!;
    const suggested = garmentOdds(model, uniqlo.garment, preference).recommended!;
    expect(picked()).toBe(suggested);
    await done();
    expect(card().queryByText('How tall are you?')).toBeNull();
    await fireEvent.press(card().getByRole('button', { name: 'Try it on' }));
    expect(onTryOn).toHaveBeenCalledWith(uniqlo.garment, suggested);
  });
});
