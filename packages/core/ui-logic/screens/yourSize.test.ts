import { describe, expect, it } from 'vitest';
import { inchesToCm, PIECE_KINDS, type BodyMeasure, type BrandKey, type PieceKind } from '../../domain/links';
import { missingNeed, SHOP_ORDER, shopBody, type BodyRecord, type WornFit, type WornSize } from '../../domain/sizes';
import {
  announcement,
  askMissing,
  canSize,
  columns,
  FIRST_VIEW,
  girthField,
  hasSizes,
  headline,
  measured,
  openingView,
  shopRow,
  tapFit,
  tapKind,
  tapShop,
  tapSize,
  withGirth,
  type YourSizeView,
} from './yourSize';

const FIRST = 'Know your size before you buy.';
const SIZED = 'Your size, shop by shop.';
/** 5′5″, 143 lb. */
const SIZE = { heightCm: 165.1, weightKg: 143 * 0.45359237 };

const wears = (shop: BrandKey, kind: PieceKind, size: string, fit: WornFit = 'right'): WornSize => ({ shop, kind, size, fit });
const womens = (rest: Omit<BodyRecord, 'bodyType'> = {}): BodyRecord => ({ bodyType: 'womens', ...rest });
const wearing = (...worn: WornSize[]) => womens({ worn });
const inches = ({ bust, waist, hips }: Partial<Record<BodyMeasure, number>>) =>
  womens({
    overrides: {
      ...(bust && { chestCm: inchesToCm(bust) }),
      ...(waist && { waistCm: inchesToCm(waist) }),
      ...(hips && { hipsCm: inchesToCm(hips) }),
    },
  });

const NOTHING = shopBody(womens());
const BUST = shopBody(inches({ bust: 34.5 }));
const WAIST = shopBody(inches({ waist: 28 }));
const HIPS = shopBody(inches({ hips: 39.5 }));
const TAPED = shopBody(inches({ bust: 34.5, waist: 28, hips: 39.5 }));
const ED_TOP = wears('edikted', 'top', 'M');
const ED_BOTTOMS = wears('edikted', 'bottoms', 'L');
const EDIKTED = shopBody(wearing(ED_TOP, ED_BOTTOMS));

const on = (kind: PieceKind, open: BrandKey | null = null, ask: YourSizeView['ask'] = null): YourSizeView => ({ kind, open, ask });

describe('which kinds have sizes', () => {
  it('tops from a bust, bottoms from a waist or hips, dresses from both', () => {
    expect(canSize(NOTHING)).toEqual({ top: false, bottoms: false, dress: false });
    expect(canSize(BUST)).toEqual({ top: true, bottoms: false, dress: false });
    expect(canSize(WAIST)).toEqual({ top: false, bottoms: true, dress: false });
    expect(canSize(EDIKTED)).toEqual({ top: true, bottoms: true, dress: true });
  });

  it('hasSizes: a women’s record that can size tops or bottoms', () => {
    expect(hasSizes(null)).toBe(false);
    expect(hasSizes(womens())).toBe(false);
    expect(hasSizes(womens({ heightCm: 165 }))).toBe(false);
    expect(hasSizes(inches({ bust: 34.5 }))).toBe(true);
    expect(hasSizes(inches({ waist: 28 }))).toBe(true);
    expect(hasSizes(wearing(ED_BOTTOMS))).toBe(true);
    expect(hasSizes(womens(SIZE))).toBe(true);
  });

  it('hasSizes: a men’s record with a height and weight', () => {
    expect(hasSizes({ bodyType: 'mens', ...SIZE })).toBe(true);
    expect(hasSizes({ bodyType: 'mens', heightCm: 180, overrides: { chestCm: 100 }, worn: [ED_TOP] })).toBe(false);
  });
});

describe('the first look', () => {
  it('asks for nothing and every row is a name only', () => {
    expect(FIRST_VIEW).toEqual(on('top'));
    expect(headline(FIRST_VIEW, NOTHING)).toBe(FIRST);
    expect(SHOP_ORDER.map((shop) => shopRow(shop, FIRST_VIEW, NOTHING, 'imperial').name)).toEqual([
      'Edikted',
      'Princess Polly',
      'Alo Yoga',
      'White Fox',
      'Oh Polly',
      'Meshki',
    ]);
    for (const shop of SHOP_ORDER) {
      const { name, ...rest } = shopRow(shop, FIRST_VIEW, NOTHING, 'imperial');
      expect(rest).toEqual({
        shop,
        open: false,
        dim: false,
        size: null,
        tag: false,
        stops: null,
        measures: null,
        fitLine: null,
        question: null,
        sizes: [],
        fit: null,
        says: name,
      });
    }
  });

  it('opens on the first kind it can size', () => {
    expect(openingView(NOTHING)).toEqual(FIRST_VIEW);
    expect(openingView(TAPED)).toEqual(on('top'));
    expect(openingView(HIPS)).toEqual(on('bottoms'));
    // Coming back: the last kind on show, if it has sizes.
    expect(openingView(TAPED, 'bottoms')).toEqual(on('bottoms'));
    expect(openingView(HIPS, 'dress')).toEqual(on('bottoms'));
    expect(openingView(NOTHING, 'bottoms')).toEqual(FIRST_VIEW);
  });
});

describe('typing a measurement', () => {
  it('the first one goes to a kind it can size', () => {
    expect(measured(FIRST_VIEW, NOTHING, BUST)).toEqual(on('top'));
    expect(measured(FIRST_VIEW, NOTHING, WAIST)).toEqual(on('bottoms'));
    expect(measured(FIRST_VIEW, NOTHING, HIPS)).toEqual(on('bottoms'));
    expect(measured(on('dress', 'alo'), NOTHING, BUST)).toEqual(on('top'));
    expect(headline(on('bottoms'), HIPS)).toBe(SIZED);
  });

  it('a second one never changes the kind', () => {
    expect(measured(on('top'), BUST, TAPED)).toEqual(on('top'));
    expect(measured(on('bottoms'), HIPS, TAPED)).toEqual(on('bottoms'));
    // Another bust while bottoms are asked for: still asking.
    const asking = measured(tapKind(on('top'), 'bottoms', BUST), BUST, shopBody(inches({ bust: 36 })));
    expect(asking).toEqual(on('bottoms', null, 'bottoms'));
  });

  it('answers what an open shop asked for, and closes it', () => {
    const asking = tapKind(on('top'), 'bottoms', shopBody(wearing(ED_TOP)));
    const after = shopBody({ ...wearing(ED_TOP), ...inches({ hips: 39.5 }) });
    expect(measured(asking, shopBody(wearing(ED_TOP)), after)).toEqual(on('bottoms'));
    expect(headline(on('bottoms'), after)).toBe(SIZED);
  });

  it('emptying the only waist while on Bottoms stays there and asks', () => {
    const before = shopBody(inches({ bust: 34.5, waist: 28 }));
    const view = measured(on('bottoms'), before, BUST);
    expect(view.kind).toBe('bottoms');
    expect(view.open).toBeNull();
    expect(headline(view, BUST)).toBe('Bottoms need your waist or hips.');
    // With a shop she named, that shop asks.
    const named = shopBody(wearing(ED_TOP));
    const asking = measured(on('bottoms'), shopBody({ ...wearing(ED_TOP), ...inches({ waist: 28 }) }), named);
    expect(asking).toEqual(on('bottoms', 'edikted', 'bottoms'));
    expect(headline(asking, named)).toBe('Bottoms need your waist or hips.');
  });

  it('emptying everything keeps the kind until a new measurement', () => {
    const view = measured(on('bottoms'), WAIST, NOTHING);
    expect(view).toEqual(on('bottoms'));
    expect(headline(view, NOTHING)).toBe(FIRST);
    expect(measured(view, NOTHING, BUST)).toEqual(on('top'));
  });
});

describe('tapping a size', () => {
  const open = tapShop(FIRST_VIEW, 'edikted', NOTHING);

  it('closes the row, keeps the kind and takes it as just right', () => {
    const { record, view } = tapSize(womens(SIZE), open, 'edikted', 'M');
    expect(record).toEqual(womens({ ...SIZE, worn: [ED_TOP] }));
    expect(view).toEqual(on('top'));
    expect(headline(view, shopBody(record))).toBe(SIZED);
  });

  it('the picked one again clears it and leaves the row open', () => {
    expect(tapSize(wearing(ED_TOP), open, 'edikted', 'M')).toEqual({ record: womens(), view: open });
    expect(tapSize(wearing({ ...ED_TOP, fit: 'tight' }), open, 'edikted', 'M')).toEqual({ record: womens(), view: open });
  });

  it('a different one starts at just right', () => {
    const { record } = tapSize(wearing({ ...ED_TOP, fit: 'tight' }), open, 'edikted', 'L');
    expect(record.worn).toEqual([wears('edikted', 'top', 'L')]);
  });

  it('records the kind the shop asks for, and stays on the kind on show', () => {
    const before = wearing(ED_TOP);
    const asking = tapKind(on('top'), 'dress', shopBody(before));
    const { record, view } = tapSize(before, asking, 'edikted', 'L');
    expect(record.worn).toEqual([ED_TOP, ED_BOTTOMS]);
    expect(view).toEqual(on('dress'));
    expect(headline(view, shopBody(record))).toBe(SIZED);
  });
});

describe('saying how it fits', () => {
  it('keeps the size, records the fit and closes the row', () => {
    const open = tapShop(on('top'), 'edikted', EDIKTED);
    expect(tapFit(wearing(ED_TOP), open, 'edikted', 'tight')).toEqual({
      record: wearing({ ...ED_TOP, fit: 'tight' }),
      view: on('top'),
    });
  });

  it('changes nothing without a size', () => {
    const open = tapShop(on('top'), 'alo', EDIKTED);
    expect(tapFit(wearing(ED_TOP), open, 'alo', 'tight')).toEqual({ record: wearing(ED_TOP), view: open });
  });
});

describe('a kind we can’t size yet', () => {
  const top = shopBody(wearing(ED_TOP));
  const bottoms = shopBody(wearing(ED_BOTTOMS));

  it('the shop she named opens for the missing size', () => {
    expect(tapKind(on('top'), 'bottoms', top)).toEqual(on('bottoms', 'edikted', 'bottoms'));
    expect(tapKind(on('top'), 'dress', top)).toEqual(on('dress', 'edikted', 'bottoms'));
    expect(tapKind(on('bottoms'), 'dress', bottoms)).toEqual(on('dress', 'edikted', 'top'));
  });

  it('the first shop in the page’s order, when she named several', () => {
    const body = shopBody(wearing(wears('meshki', 'top', 'M'), wears('alo', 'top', 'S')));
    expect(tapKind(on('top'), 'bottoms', body).open).toBe('alo');
  });

  it('nothing opens when she named none', () => {
    const view = tapKind(on('top'), 'bottoms', BUST);
    expect(view.open).toBeNull();
    expect(headline(view, BUST)).toBe('Bottoms need your waist or hips.');
    // A shop she then taps asks for the missing size, not a dress size.
    const dress = tapShop(tapKind(on('top'), 'dress', BUST), 'alo', BUST);
    expect(shopRow('alo', dress, BUST, 'imperial').question).toBe('Your bottoms size');
    expect(headline(dress, BUST)).toBe('Dresses need your bottoms size too.');
  });

  it('a shop already open stays open', () => {
    const open = tapShop(on('top'), 'meshki', top);
    expect(tapKind(open, 'bottoms', top)).toEqual(on('bottoms', 'meshki', 'bottoms'));
    expect(tapKind(tapShop(on('top'), 'meshki', EDIKTED), 'dress', EDIKTED)).toEqual(on('dress', 'meshki'));
  });

  it('closing the shop goes back to a kind that has sizes', () => {
    expect(tapShop(tapKind(on('top'), 'dress', top), 'edikted', top)).toEqual(on('top'));
    expect(tapShop(tapKind(on('bottoms'), 'dress', bottoms), 'edikted', bottoms)).toEqual(on('bottoms'));
    expect(tapShop(tapShop(on('dress'), 'alo', EDIKTED), 'alo', EDIKTED)).toEqual(on('dress'));
  });

  it('says what’s missing', () => {
    const say = (kind: PieceKind, body: typeof BUST) => headline(tapKind(on('top'), kind, body), body);
    expect(say('bottoms', BUST)).toBe('Bottoms need your waist or hips.');
    expect(say('top', HIPS)).toBe('Tops need your bust.');
    expect(say('dress', BUST)).toBe('Dresses need your waist or hips too.');
    expect(say('dress', HIPS)).toBe('Dresses need your bust too.');
    expect(say('bottoms', top)).toBe('Bottoms need your waist or hips.');
    expect(say('top', bottoms)).toBe('Tops need your bust.');
    expect(say('dress', top)).toBe('Dresses need your bottoms size too.');
    expect(say('dress', bottoms)).toBe('Dresses need your top size too.');
  });
});

describe('asking for a missing size in place', () => {
  const heading = (kind: PieceKind, body: typeof BUST) => askMissing(kind, missingNeed(kind, body)!, body).heading;

  it('the shop she named: her other size there, or the measurements', () => {
    const top = shopBody(wearing(ED_TOP));
    expect(askMissing('dress', 'waist-or-hips', top)).toEqual({
      heading: 'What size bottoms do you wear at Edikted?',
      pick: { shop: 'edikted', kind: 'bottoms', sizes: ['XS', 'S', 'M', 'L', 'XL'].map((size) => ({ size, label: size })) },
      fields: ['waist', 'hips'],
    });
    expect(heading('bottoms', top)).toBe('What size bottoms do you wear at Edikted?');
    expect(askMissing('top', 'bust', shopBody(wearing(ED_BOTTOMS)))).toMatchObject({
      heading: 'What size top do you wear at Edikted?',
      pick: { shop: 'edikted', kind: 'top' },
      fields: ['chest'],
    });
  });

  it('several shops: the first in the page’s order', () => {
    expect(heading('dress', shopBody(wearing(wears('meshki', 'top', 'M'), wears('alo', 'top', 'S'))))).toBe('What size bottoms do you wear at Alo Yoga?');
  });

  it('Princess Polly’s sizes go without the US the question gives', () => {
    const { heading: question, pick } = askMissing('dress', 'waist-or-hips', shopBody(wearing(wears('princesspolly', 'top', 'US 4'))));
    expect(question).toBe('What US size bottoms do you wear at Princess Polly?');
    expect(pick!.sizes[1]).toEqual({ size: 'US 2', label: '2' });
  });

  it('several shops: the one the piece is from if she named it, else the first in the page’s order', () => {
    const body = shopBody(wearing(ED_TOP, wears('whitefox', 'top', 'M')));
    const shop = (from?: BrandKey) => askMissing('dress', 'waist-or-hips', body, from).pick!.shop;
    expect(shop('whitefox')).toBe('whitefox');
    expect(askMissing('dress', 'waist-or-hips', body, 'whitefox').heading).toBe('What size bottoms do you wear at White Fox?');
    expect(shop('alo')).toBe('edikted');
    expect(shop()).toBe('edikted');
  });

  it('no shop: only the measurements, by what the kind needs', () => {
    expect(askMissing('dress', 'waist-or-hips', BUST)).toEqual({ heading: 'Dresses need your waist or hips too.', pick: null, fields: ['waist', 'hips'] });
    expect(heading('bottoms', BUST)).toBe('Bottoms need your waist or hips.');
    expect(heading('top', HIPS)).toBe('Tops need your bust.');
    expect(heading('dress', HIPS)).toBe('Dresses need your bust too.');
    expect(heading('dress', NOTHING)).toBe('Dresses need your bust.');
  });

  it('a men’s body has a chest', () => {
    expect(heading('top', shopBody({ bodyType: 'mens' }))).toBe('Tops need your chest.');
  });
});

describe('a shop open before anything is known', () => {
  it('its question follows the kind, and a size is recorded for that kind', () => {
    const open = tapShop(FIRST_VIEW, 'edikted', NOTHING);
    for (const [kind, question] of [
      ['top', 'Your top size'],
      ['bottoms', 'Your bottoms size'],
      ['dress', 'Your dress size'],
    ] as const) {
      const view = tapKind(open, kind, NOTHING);
      expect(view).toEqual(on(kind, 'edikted'));
      expect(headline(view, NOTHING)).toBe(FIRST);
      expect(shopRow('edikted', view, NOTHING, 'imperial').question).toBe(question);
      expect(tapSize(womens(), view, 'edikted', 'M')).toEqual({ record: wearing(wears('edikted', kind, 'M')), view: on(kind) });
    }
  });
});

it('“Your size, shop by shop.” only stands over sizes', () => {
  const measures = [{}, { bust: 34.5 }, { waist: 28 }, { hips: 39.5 }, { bust: 34.5, waist: 28 }, { bust: 34.5, hips: 39.5 }, { waist: 28, hips: 39.5 }];
  const worn = [[], [ED_TOP], [ED_BOTTOMS], [wears('edikted', 'dress', 'M')]];
  const asks = [null, 'top', 'bottoms'] as const;
  for (const typed of measures)
    for (const sizes of worn)
      for (const kind of PIECE_KINDS)
        for (const open of [null, ...SHOP_ORDER])
          for (const ask of asks) {
            const body = shopBody({ ...inches(typed), worn: sizes });
            const { size, stops } = shopRow('edikted', on(kind), body, 'imperial');
            const has = size !== null || stops !== null;
            expect(headline(on(kind, open, ask), body) === SIZED, JSON.stringify({ typed, sizes, kind, open, ask })).toBe(has);
          }
});

describe('what a shop’s row says', () => {
  const row = (shop: BrandKey, view: YourSizeView, body = EDIKTED, units: 'imperial' | 'metric' = 'imperial') => shopRow(shop, view, body, units);

  it('her own size, on a peach tag', () => {
    expect(row('edikted', on('top'))).toMatchObject({
      size: 'M',
      tag: true,
      stops: null,
      measures: 'Bust 34–35.5',
      fitLine: 'fits just right',
      says: 'Edikted, M, Bust 34–35.5, fits just right',
    });
    expect(row('edikted', on('bottoms'))).toMatchObject({ size: 'L', tag: true, measures: 'Waist 30–32, hips 39–40.5', fitLine: 'fits just right' });
  });

  it('a size worked out, plain', () => {
    expect(row('edikted', on('dress'))).toMatchObject({
      size: 'L',
      tag: false,
      measures: 'Bust 35.5–38, waist 30–32, hips 39–40.5',
      fitLine: null,
      says: 'Edikted, L, Bust 35.5–38, waist 30–32, hips 39–40.5',
    });
    expect(row('princesspolly', on('top'))).toMatchObject({ size: 'US 4', tag: false, measures: 'Bust 34', fitLine: null });
  });

  it('what to buy when hers is tight or loose', () => {
    const tight = shopBody(wearing({ ...ED_TOP, fit: 'tight' }));
    expect(row('edikted', on('top'), tight)).toMatchObject({ size: 'L', tag: true, measures: 'Bust 35.5–38', fitLine: 'your M is a bit tight' });
    const loose = shopBody(wearing(wears('princesspolly', 'top', 'US 4', 'loose')));
    expect(row('princesspolly', on('top'), loose)).toMatchObject({ size: 'US 2', tag: true, measures: 'Bust 32', fitLine: 'your US 4 is a bit loose' });
  });

  it('where a shop stops', () => {
    const big = shopBody(wearing(wears('princesspolly', 'top', 'US 12'), wears('princesspolly', 'bottoms', 'US 14')));
    expect(row('edikted', on('top'), big)).toMatchObject({
      size: null,
      tag: false,
      stops: 'Stops at XL',
      measures: 'Bust to 39.5',
      fitLine: null,
      says: 'Edikted, Stops at XL, Bust to 39.5',
    });
    expect(row('edikted', on('dress'), big).measures).toBe('Bust to 39.5, waist to 34, hips to 43');
    // Her own size there, and she needs the next one up.
    const tight = shopBody(wearing(wears('edikted', 'top', 'XL', 'tight')));
    expect(row('edikted', on('top'), tight)).toMatchObject({ size: null, tag: false, stops: 'Stops at XL', fitLine: 'your XL is a bit tight' });
  });

  it('measurements in her units, as printed where the shop prints them', () => {
    expect(row('ohpolly', on('top'), shopBody(wearing(wears('ohpolly', 'top', 'M')))).measures).toBe('Bust 36–38');
    expect(row('edikted', on('top'), EDIKTED, 'metric').measures).toBe('Bust 86–90');
    const whiteFox = shopBody(wearing(wears('whitefox', 'top', '3XS')));
    expect(row('whitefox', on('top'), whiteFox, 'metric').measures).toBe('Bust 72.5–75.5');
  });

  it('open: its question and sizes, no answer', () => {
    const open = tapShop(on('top'), 'edikted', EDIKTED);
    expect(row('edikted', open)).toEqual({
      shop: 'edikted',
      name: 'Edikted',
      open: true,
      dim: false,
      size: null,
      tag: false,
      stops: null,
      measures: null,
      fitLine: null,
      question: 'Your top size',
      sizes: ['XS', 'S', 'M', 'L', 'XL'].map((size) => ({ size, label: size, picked: size === 'M' })),
      fit: 'right',
      says: 'Edikted',
    });
  });

  it('the other shops go grey: they keep their sizes, without the tag', () => {
    expect(row('edikted', tapShop(on('top'), 'alo', EDIKTED))).toMatchObject({ dim: true, size: 'M', tag: false, measures: 'Bust 34–35.5', fitLine: null });
  });

  it('Princess Polly’s sizes go without the US the question gives', () => {
    const pp = row('princesspolly', tapShop(FIRST_VIEW, 'princesspolly', NOTHING), NOTHING);
    expect(pp.question).toBe('Your top size, US');
    expect(pp.sizes).toHaveLength(11);
    expect(pp.sizes[2]).toEqual({ size: 'US 4', label: '4', picked: false });
    expect(pp.fit).toBeNull();
  });

  it('a name only while the kind has no sizes', () => {
    expect(row('alo', on('bottoms'), BUST)).toMatchObject({ dim: false, size: null, stops: null, measures: null, says: 'Alo Yoga' });
  });
});

describe('her three numbers', () => {
  it('estimates to the nearest half inch or whole cm', () => {
    const body = shopBody(wearing(ED_TOP));
    expect(girthField('bust', body, 'imperial')).toEqual({ estimate: '35' });
    expect(girthField('bust', body, 'metric')).toEqual({ estimate: '88' });
    expect(girthField('hips', body, 'imperial')).toEqual({ estimate: null });
    expect(girthField('waist', EDIKTED, 'imperial')).toEqual({ estimate: '31' });
  });

  it('none over a typed number, nor a waist from height and weight', () => {
    expect(girthField('bust', TAPED, 'imperial')).toEqual({ estimate: null });
    const body = shopBody(womens(SIZE));
    expect(girthField('waist', body, 'imperial')).toEqual({ estimate: null });
    expect(girthField('hips', body, 'imperial').estimate).not.toBeNull();
  });

  it('come back when the typed one is emptied', () => {
    const typed: BodyRecord = { ...wearing(ED_TOP), ...inches({ bust: 34 }) };
    expect(girthField('bust', shopBody(typed), 'imperial').estimate).toBeNull();
    expect(girthField('bust', shopBody({ ...typed, overrides: {} }), 'imperial').estimate).toBe('35');
  });
});

describe('what the website and the phone both say', () => {
  const at = (kind: PieceKind, more: Partial<YourSizeView> = {}): YourSizeView => ({ kind, open: null, ask: null, ...more });

  it('sizes sit in whole rows', () => {
    expect([5, 8, 11].map(columns)).toEqual([5, 4, 6]);
  });

  it('one measurement typed or emptied leaves the rest as it is', () => {
    const bra = { band: 34, cup: 'C', system: 'us' } as const;
    const her = womens({ heightCm: 165, overrides: { braSize: bra, waistCm: 71 } });
    expect(withGirth(her, 'chestCm', 88)).toEqual({ ...her, overrides: { braSize: bra, waistCm: 71, chestCm: 88 } });
    expect(withGirth(her, 'waistCm', undefined)).toEqual({ ...her, overrides: { braSize: bra } });
    expect(withGirth(womens({ overrides: { waistCm: 71 } }), 'waistCm', undefined)).toEqual(womens());
  });

  it('after a change: every shop’s size, or what the kind on show still needs', () => {
    expect(announcement(at('top'), NOTHING, 'imperial')).toBe('');
    expect(announcement(at('top'), BUST, 'imperial')).toBe('Tops: Edikted M, Princess Polly US 4, Alo Yoga S, White Fox S, Oh Polly S, Meshki S.');
    expect(announcement(at('dress'), BUST, 'imperial')).toBe('Dresses need your waist or hips too.');
    expect(announcement(at('top', { open: 'alo' }), BUST, 'imperial')).toBe('');
  });
});
