import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import type { BodyInput } from '@choudo/core/domain/body';
import { inchesToCm, parseBodyChartLink, type BodyChartLink, type BrandProduct } from '@choudo/core/domain/links';
import { shopBody, type BodyRecord, type WornSize } from '@choudo/core/domain/sizes';
import { brandSizeLine } from '@choudo/core/ui-logic/itemText';

import { bustBody, bustMShop, fakeProduct } from '@/tests/fixtures/brand-products';

import { BodyChartCard, type BodyChartCardProps } from './body-chart-card';
import Storage from 'expo-sqlite/kv-store';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';
import { forgetThisLaunch } from '@/hooks/use-persistent-state';

jest.mock('expo-web-browser', () => ({ __esModule: true, openBrowserAsync: jest.fn(async () => ({ type: 'dismiss' })) }));
const WebBrowser = jest.requireMock('expo-web-browser') as { openBrowserAsync: jest.Mock };

const PP_DRESS = 'https://us.princesspolly.com/products/lucky-one-lace-mini-dress-black';
const OLD_DRESS = 'https://edikted.com/products/old-lace-dress';
const TYPED: BodyInput = {
  heightCm: 165,
  weightKg: 58,
  bodyType: 'womens',
  overrides: { chestCm: inchesToCm(34), waistCm: inchesToCm(27), hipsCm: inchesToCm(37) },
};
const inches = (bust: number, waist: number, hips: number): BodyInput => ({
  ...TYPED,
  overrides: { chestCm: inchesToCm(bust), waistCm: inchesToCm(waist), hipsCm: inchesToCm(hips) },
});
/** All in Edikted's M. */
const ALL_M = inches(34.5, 28, 37.5);
/** Edikted: bust and waist in M, hips between M and L. Princess Polly: all in US 6. */
const SPLIT = inches(35.4, 29, 38.8);

/** FAKE: made-up dresses, sized by the brands' real charts (as the website's tests). */
const dress = (n: number, more: Partial<BrandProduct> = {}): BrandProduct =>
  fakeProduct(n, {
    handle: `lace-dress-${n}`,
    title: `Lace Dress ${n}`,
    url: `https://edikted.com/products/lace-dress-${n}`,
    sizesInStock: ['S', 'M', 'L', 'XL'],
    kind: 'dress',
    ...more,
  });
const PP_SIZES = ['US 0', 'US 2', 'US 4', 'US 6'];
const polly = (n: number, more: Partial<BrandProduct> = {}) =>
  dress(n, { id: `princesspolly:${n}`, chartKey: 'princesspolly', title: `Polly Dress ${n}`, sizes: PP_SIZES, sizesInStock: PP_SIZES, ...more });

const linkOf = (url: string) => parseBodyChartLink(url) as BodyChartLink;

async function show(url: string, body: BodyInput = TYPED, more: Partial<BodyChartCardProps> = {}) {
  const props: BodyChartCardProps = {
    link: linkOf(url),
    record: body,
    shop: shopBody(body),
    units: 'imperial',
    onRecordChange: jest.fn(),
    candidates: [],
    testing: false,
    onOpenItem: jest.fn(),
    onOpenProduct: jest.fn(),
    onEditBody: jest.fn(),
    ...more,
  };
  await render(<BodyChartCard {...props} />);
  return props;
}

const card = () => within(screen.getByTestId('body-chart-result'));
const tabs = () => within(card().getByLabelText('Sizes')).getAllByRole('button');
const picked = () => tabs().find((t) => t.props.accessibilityState?.selected)!.props.accessibilityLabel.replace(/^Size /, '');
const pick = (size: string) => fireEvent.press(within(card().getByLabelText('Sizes')).getByRole('button', { name: `Size ${size}` }));
const tag = () => card().queryByLabelText(/, (your size|trying on)$/)?.props.accessibilityLabel;
const better = () => screen.queryByTestId('better-fits');
const tiles = () => within(better()!).getAllByRole('button');


/** "How did it fit?" is kept per launch and in storage: each test starts from neither. */
beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
});

describe('a piece in the catalogue', () => {
  test('Shop here is kept for the piece\'s item page to ask "How did it fit?", not asked on the card', async () => {
    const top = fakeProduct(1);
    await render(
      <BodyChartCard
        link={linkOf(top.url)}
        record={bustBody(87)}
        shop={bustMShop}
        units="imperial"
        onRecordChange={jest.fn()}
        candidates={[top]}
        testing={false}
        onOpenItem={jest.fn()}
        onOpenProduct={jest.fn()}
        onEditBody={jest.fn()}
      />,
    );
    await fireEvent.press(card().getByRole('button', { name: 'Shop the M at Edikted' }));
    expect(JSON.parse(Storage.getItemSync(STORAGE_KEYS.fitFeedback)!)).toEqual([expect.objectContaining({ productId: top.id, size: 'M' })]);
    expect(card().queryByLabelText('How did the M fit?')).toBeNull();
  });

  test('the brand’s photo and credit, your size pinned to it, and a sentence for every size', async () => {
    const top = fakeProduct(1);
    await render(
      <BodyChartCard
        link={linkOf(top.url)}
        record={bustBody(87)}
        shop={bustMShop}
        units="imperial"
        onRecordChange={jest.fn()}
        candidates={[fakeProduct(2), top]}
        testing={false}
        onOpenItem={jest.fn()}
        onOpenProduct={jest.fn()}
        onEditBody={jest.fn()}
      />,
    );
    expect(card().getByRole('header', { name: 'Lace Top 1' })).toBeTruthy();
    expect(card().getByLabelText('Edikted Lace Top 1')).toBeTruthy();
    expect(card().getByText('Photo: Edikted, shown unchanged')).toBeTruthy();
    expect(card().getByText('$34.50')).toBeTruthy();
    expect(picked()).toBe('M');
    expect(tag()).toBe('M, your size');
    expect(card().getByText(brandSizeLine(top, bustMShop, 'M'))).toBeTruthy();

    await fireEvent.press(card().getByRole('button', { name: 'Shop the M at Edikted' }));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(expect.stringContaining('https://edikted.com/products/lace-top-1'));

    await pick('L');
    expect(tag()).toBe('L, trying on');
    expect(card().getByText(brandSizeLine(top, bustMShop, 'L'))).toBeTruthy();
    expect(card().getByRole('button', { name: 'Shop the L at Edikted' })).toBeTruthy();
  });

  test('a style code’s kind comes from the catalogue, so nothing is asked', async () => {
    const coded = dress(1, { handle: 's19743_burgundy' });
    await show('https://edikted.com/collections/mini-dresses/products/s19743_burgundy?variant=1', ALL_M, { candidates: [coded] });
    expect(card().queryByText('What kind of piece is it?')).toBeNull();
    expect(card().getByRole('button', { name: 'Not a dress?' })).toBeTruthy();
  });
});

describe('a piece that isn’t in the catalogue', () => {
  test('no photo or tag, tabs over the chart’s sizes with none sold out, and Open at <brand> to the pasted link', async () => {
    const props = await show(OLD_DRESS, SPLIT, { candidates: [polly(1)] });
    expect(card().queryByText(/^Photo:/)).toBeNull();
    expect(tag()).toBeUndefined();
    expect(tabs().map((t) => t.props.accessibilityLabel.replace(/^Size /, ''))).toEqual(['XS', 'S', 'M', 'L', 'XL']);
    expect(picked()).toBe('L');
    await fireEvent.press(card().getByRole('button', { name: 'Open at Edikted' }));
    expect(props.onOpenProduct).toHaveBeenCalledWith(OLD_DRESS);
    // Other pieces may still fit better.
    expect(better()).not.toBeNull();
  });

  test('the sizes a Princess Polly dress is sold in, opening on yours', async () => {
    await show(PP_DRESS);
    expect(tabs().map((t) => t.props.accessibilityLabel.replace(/^Size /, ''))).toEqual(['US 0', 'US 2', 'US 4', 'US 6', 'US 8', 'US 10', 'US 12']);
    expect(picked()).toBe('US 4');
  });

  test('bigger than a regular piece’s sizes: says so, points to the Curve range, and opens on the largest', async () => {
    await show(PP_DRESS, { ...TYPED, overrides: { chestCm: inchesToCm(45), waistCm: inchesToCm(27), hipsCm: inchesToCm(37) } });
    expect(card().getByText('Bigger than this piece’s largest size (US 12) by their chart.')).toBeTruthy();
    expect(card().getByText('Their Curve range goes up to US 20.')).toBeTruthy();
    expect(picked()).toBe('US 12');
  });

  test('Open at <brand> opens the cleaned link', async () => {
    const props = await show(`${PP_DRESS}?variant=4567&utm_source=ig`);
    await fireEvent.press(card().getByRole('button', { name: 'Open at Princess Polly' }));
    expect(props.onOpenProduct).toHaveBeenCalledWith(PP_DRESS);
  });
});

describe('men’s pieces and men’s bodies: every chart here is a women’s one', () => {
  /** Height and weight only, sized in men's clothes. */
  const MENS_BODY: BodyInput = { heightCm: 178, weightKg: 75, bodyType: 'mens' };
  const WOMENS_BODY: BodyInput = { heightCm: 163, weightKg: 56, bodyType: 'womens' };
  const MENS_TEE = 'https://www.aloyoga.com/products/m1204r-the-triumph-crew-neck-tee-black';
  const WOMENS_TANK = 'https://www.aloyoga.com/products/w2791r-ribbed-delicate-lounge-tank-taupe';
  /** A unisex style: Alo's link doesn't say. */
  const UNISEX_JACKET = 'https://www.aloyoga.com/products/u4061p-alpine-hooded-jacket-espresso-heather';
  const TITLE = 'Choudo can’t size this one yet.';
  const WHY_NOT = 'It comes in men’s sizes, and Choudo only has Alo Yoga’s women’s chart.';

  const sizeRow = () => card().queryByLabelText('Sizes');
  const question = () => card().queryByLabelText('Is it a women’s or men’s piece?');
  const whose = (name: string) => within(question()!).getByRole('button', { name });

  function expectNoSize(why = WHY_NOT) {
    expect(card().getByText(TITLE)).toBeTruthy();
    expect(card().getByText(why)).toBeTruthy();
    expect(sizeRow()).toBeNull();
    expect(card().queryByText(/you’re an? /)).toBeNull();
  }

  test.each([
    ['men’s', MENS_BODY],
    ['women’s', WOMENS_BODY],
  ])('a men’s tee, a %s body: no size, and why; the way to the piece stays', async (_, body) => {
    const props = await show(MENS_TEE, body);
    expectNoSize();
    // Nothing to ask: no answer would give it a size.
    expect(question()).toBeNull();
    expect(card().queryByRole('button', { name: 'Not a top?' })).toBeNull();
    await fireEvent.press(card().getByRole('button', { name: 'Open at Alo Yoga' }));
    expect(props.onOpenProduct).toHaveBeenCalledWith(MENS_TEE);
  });

  test('a men’s body on a women’s piece: a size, said to be by a women’s chart and only a rough guess', async () => {
    await show(WOMENS_TANK, MENS_BODY);
    expect(question()).toBeNull();
    expect(card().getByText('By Alo Yoga’s women’s chart, you’re an L')).toBeTruthy();
    expect(picked()).toBe('L');
    expect(card().getByText(/this is a women’s chart, and your chest is estimated from height and weight\./)).toBeTruthy();
    expect(card().getByText('Rough guess')).toBeTruthy();
  });

  test('a link that doesn’t say: asks before giving a size, and either answer can be changed', async () => {
    await show(UNISEX_JACKET, MENS_BODY);
    expect(card().getByText('The link doesn’t say. If it’s unisex, pick the sizes you wear.')).toBeTruthy();
    expect(card().getByRole('button', { name: 'Open at Alo Yoga' })).toBeTruthy();
    expect(sizeRow()).toBeNull();
    expect(card().queryByText(WHY_NOT)).toBeNull();
    expect(card().queryByRole('button', { name: 'Not a top?' })).toBeNull();

    await fireEvent.press(whose('Women’s piece'));
    expect(whose('Women’s piece').props.accessibilityState).toEqual({ selected: true });
    expect(card().getByText('By Alo Yoga’s women’s chart, you’re an L')).toBeTruthy();
    expect(card().getByRole('button', { name: 'Not a top?' })).toBeTruthy();

    await fireEvent.press(whose('Men’s piece'));
    expect(whose('Women’s piece').props.accessibilityState).toEqual({ selected: false });
    expectNoSize();

    await fireEvent.press(whose('Women’s piece'));
    expect(picked()).toBe('L');
    expect(card().queryByText(WHY_NOT)).toBeNull();
  });

  test('what an answer adds comes after the chips, so they stay where they were tapped', async () => {
    await show(UNISEX_JACKET, MENS_BODY);
    await fireEvent.press(whose('Women’s piece'));
    const names = card().getAllByRole('button').map((b) => b.props.accessibilityLabel ?? within(b).getByText(/./).props.children);
    expect(names.slice(0, 4)).toEqual(['Women’s piece', 'Men’s piece', 'Not a top?', 'Size XXS']);
  });

  test('asks a women’s body too, then sizes it as always', async () => {
    await show(UNISEX_JACKET, WOMENS_BODY);
    expect(sizeRow()).toBeNull();
    await fireEvent.press(whose('Women’s piece'));
    expect(card().getByText(/^By Alo Yoga’s chart, you’re an? /)).toBeTruthy();
    expect(card().getByText(/, from your height and weight\.$/)).toBeTruthy();
    expect(card().queryByText(/women’s chart/)).toBeNull();
  });

  test('asks whose it is before what kind it is, one question at a time', async () => {
    await show('https://www.aloyoga.com/products/u3031rg-accolade-crew-neck-pullover-vintage-pink', MENS_BODY);
    expect(card().queryByText('What kind of piece is it?')).toBeNull();
    await fireEvent.press(whose('Women’s piece'));
    expect(card().getByText('What kind of piece is it?')).toBeTruthy();
    await fireEvent.press(whose('Men’s piece'));
    expectNoSize();
    expect(card().queryByText('What kind of piece is it?')).toBeNull();
  });

  test('a tap on Men’s is read out; a tap on Women’s leaves the size to be found', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockClear();
    await show(UNISEX_JACKET, MENS_BODY);
    await fireEvent.press(whose('Women’s piece'));
    expect(announce).not.toHaveBeenCalled();
    await fireEvent.press(whose('Men’s piece'));
    // After VoiceOver has read the chip it just pressed.
    expect(announce.mock.calls).toEqual([[`${TITLE} ${WHY_NOT}`, { queue: true }]]);
  });

  test('the same piece pasted again from a men’s collection: the link beats the tap', async () => {
    const props = await show(UNISEX_JACKET, MENS_BODY);
    await fireEvent.press(whose('Women’s piece'));
    const again = linkOf('https://www.aloyoga.com/collections/mens-jackets/products/u4061p-alpine-hooded-jacket-espresso-heather');
    await screen.rerender(<BodyChartCard {...props} link={again} />);
    expectNoSize();
    expect(question()).toBeNull();
  });

  describe('a piece in the catalogue', () => {
    const alo = (handle: string, title: string, kind: BrandProduct['kind'] = 'top') =>
      fakeProduct(1, {
        id: `alo:${handle}`,
        chartKey: 'alo',
        handle,
        title,
        url: `https://www.aloyoga.com/products/${handle}`,
        sizes: ['S', 'M', 'L', 'XL', '2XL'],
        sizesInStock: ['S', 'M', 'L', 'XL', '2XL'],
        kind,
      });

    test('men’s joggers Alo lists for women too: no size, nor anything picked by one', async () => {
      const womens = alo('w51369r-waffle-weekend-escape-jogger-black', 'Waffle Weekend Escape Jogger - Black', 'bottoms');
      const relisted = alo('m5198r-edition-sueded-jogger-black-womens', 'Edition Sueded Jogger - Black', 'bottoms');
      const candidates = [womens, relisted, polly(2, { title: 'Polly Joggers', kind: 'bottoms' })];
      // Alo: waist and hips in different sizes. Princess Polly: both in one.
      const props = await show(womens.url, inches(34, 28, 39), { candidates });
      expect(tag()).toMatch(/, your size$/);
      expect(better()).not.toBeNull();

      await screen.rerender(<BodyChartCard {...props} key={relisted.url} link={linkOf(relisted.url)} />);
      expectNoSize('Alo Yoga sells it to women in men’s sizes, and Choudo only has their women’s chart.');
      expect(card().getByRole('button', { name: 'Shop at Alo Yoga' })).toBeTruthy();
      expect(tag()).toBeUndefined();
      expect(better()).toBeNull();
    });

    test('a unisex one it lists for women: nothing to ask', async () => {
      const listed = alo('u3041rg-accolade-full-zip-hoodie-gravel', 'Accolade Full Zip Hoodie - Gravel');
      await show(listed.url, ALL_M, { candidates: [listed] });
      expect(question()).toBeNull();
      expect(tag()).toMatch(/, your size$/);
    });
  });
});

describe('These fit you better', () => {
  test('measurements in different sizes: up to four dresses that fit in one; a tile opens its page', async () => {
    const props = await show(OLD_DRESS, SPLIT, { candidates: [dress(9), ...[1, 2, 3, 4, 5].map((n) => polly(n))] });
    expect(within(better()!).getByRole('header', { name: 'These fit you better' })).toBeTruthy();
    expect(within(better()!).getByText('Similar dresses where your measurements land in one size')).toBeTruthy();
    expect(tiles()).toHaveLength(4);
    expect(within(tiles()[0]!).getByText('US 6 for you')).toBeTruthy();
    await fireEvent.press(tiles()[1]!);
    expect(props.onOpenItem).toHaveBeenCalledWith(polly(2));
  });

  test('not when your measurements are all in one size', async () => {
    await show(OLD_DRESS, ALL_M, { candidates: [polly(1), dress(2)] });
    expect(better()).toBeNull();
    expect(screen.queryByText('These fit you better')).toBeNull();
  });

  test('not when no other piece fits in one size', async () => {
    await show(OLD_DRESS, SPLIT, { candidates: [dress(2)] });
    expect(screen.queryByText('These fit you better')).toBeNull();
  });

  test('not without candidates (a store build without the brand feed)', async () => {
    await show(OLD_DRESS, SPLIT, { candidates: [] });
    expect(screen.queryByText('These fit you better')).toBeNull();
  });

  test('another kind: the size, its sentence and these all follow it, from your size for that kind', async () => {
    const shop = shopBody(inches(30.8, 23.8, 33.8));
    const pasted = dress(1);
    // Edikted: bust and waist below XS, hips in it. Princess Polly: all in US 0.
    await show(pasted.url, inches(30.8, 23.8, 33.8), { candidates: [pasted, polly(1), polly(2, { kind: 'top', title: 'Polly Top' })] });
    expect(card().getByText(/^Your hips are in their XS, /)).toBeTruthy();
    expect(tiles().map((t) => t.props.accessibilityLabel)).toEqual([expect.stringContaining('Polly Dress 1')]);
    await pick('L');

    await fireEvent.press(card().getByRole('button', { name: 'Not a dress?' }));
    await fireEvent.press(card().getByRole('button', { name: 'Kind: Top' }));
    expect(picked()).toBe('XS, sold out');
    expect(card().getByText(brandSizeLine({ ...pasted, kind: 'top' }, shop, 'XS'))).toBeTruthy();
    expect(card().getByText(/^Your bust is below their smallest size\./)).toBeTruthy();
    expect(tiles().map((t) => t.props.accessibilityLabel)).toEqual([expect.stringContaining('Polly Top')]);
    expect(within(better()!).getByText('Similar tops where your measurements land in one size')).toBeTruthy();
  });
});

test('“Not a dress?” changes the kind, and the answer uses only what that kind needs', async () => {
  // Bust in US 4, hips in US 10: as a dress the hips decide; as a top only the bust counts.
  await show(PP_DRESS, { ...TYPED, overrides: { chestCm: inchesToCm(34), waistCm: inchesToCm(27), hipsCm: inchesToCm(43) } });
  expect(card().getByText('By Princess Polly’s chart, you’re a US 10')).toBeTruthy();
  expect(picked()).toBe('US 10');

  await fireEvent.press(card().getByRole('button', { name: 'Not a dress?' }));
  expect(card().getByText('What kind of piece is it?')).toBeTruthy();
  await fireEvent.press(card().getByRole('button', { name: 'Kind: Top' }));
  expect(card().getByText('By Princess Polly’s chart, you’re a US 4')).toBeTruthy();
  expect(picked()).toBe('US 4');
  expect(card().getByRole('button', { name: 'Not a top?' })).toBeTruthy();
});

describe('a piece she can’t be sized for yet', () => {
  const ED_TOP: WornSize = { shop: 'edikted', kind: 'top', size: 'M', fit: 'right' };
  const NAMED: BodyRecord = { bodyType: 'womens', worn: [ED_TOP] };

  /** Keeps what the card saves, as the Check tab does. */
  function Kept({ url, start }: { url: string; start: BodyRecord }) {
    const [record, setRecord] = useState(start);
    return (
      <BodyChartCard
        link={linkOf(url)}
        record={record}
        shop={shopBody(record)}
        units="imperial"
        onRecordChange={setRecord}
        candidates={[]}
        testing={false}
        onOpenItem={jest.fn()}
        onOpenProduct={jest.fn()}
        onEditBody={jest.fn()}
      />
    );
  }

  test('a dress with only a top given: the question in the answer’s place, then the answer on the same card', async () => {
    await render(<Kept url={OLD_DRESS} start={NAMED} />);
    expect(card().getByRole('header', { name: 'What size bottoms do you wear at Edikted?' })).toBeTruthy();
    expect(card().getByRole('button', { name: 'Open at Edikted' })).toBeTruthy();
    expect(card().queryByLabelText('Sizes')).toBeNull();
    expect(tag()).toBeUndefined();
    expect(card().queryByText(/confidence|Rough guess|Based on/)).toBeNull();

    await fireEvent.press(card().getByRole('button', { name: 'M' }));
    expect(card().queryByText('What size bottoms do you wear at Edikted?')).toBeNull();
    expect(picked()).toBe('M');
    expect(card().getByText(/confidence|Rough guess/)).toBeTruthy();
  });

  test('her own size at that shop is said to be hers', async () => {
    await render(<Kept url="https://edikted.com/products/old-lace-top" start={NAMED} />);
    expect(picked()).toBe('M');
    expect(card().getByText(brandSizeLine({ chartKey: 'edikted', handle: 'old-lace-top', kind: 'top', sizes: ['M'], sizesInStock: ['M'] }, shopBody(NAMED), 'M', 'check'))).toBeTruthy();
    expect(card().queryByText(/^By Edikted’s chart, you’re/)).toBeNull();
  });

  test('Oh Polly, which sells in letters and in numbers: both', async () => {
    await render(<Kept url="https://us.ohpolly.com/products/old-lace-top" start={NAMED} />);
    expect(card().getByText('You’re an S, or a 4 if it’s sold in numbers.')).toBeTruthy();
    expect(picked()).toBe('S');
  });
});

const TAPE = 'Where your bust, waist and hips fall on Princess Polly’s sizes';

test('no measuring tape outside Test mode', async () => {
  await show(PP_DRESS);
  expect(screen.queryByLabelText(TAPE)).toBeNull();
});

test('the measuring tape in Test mode', async () => {
  await show(PP_DRESS, TYPED, { testing: true });
  expect(screen.getByLabelText(TAPE)).toBeTruthy();
});
