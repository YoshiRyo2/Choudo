import { describe, expect, it } from 'vitest';
import type { BodyType } from '../domain/body';
import { BODY_CHARTS, inchesToCm, parseProductLink, type BodyChart, type BodyChartAnswer, type ChartPlace, type PieceKind } from '../domain/links';
import { chartAnswer, shopBody, type BodyRecord, type ShopBody, type WornFit, type WornSize } from '../domain/sizes';
import {
  bodyChartHeadline,
  bodyChartLoose,
  bodyChartMarks,
  bodyChartOtherRange,
  bodyChartRefusal,
  bodyChartText,
  bodyChartTrust,
  bodyChartWhy,
  brandText,
  canRetry,
  CHECK_TEXT,
  garmentShopText,
  checkErrorText,
  checkFieldText,
  colourLabel,
  countsToward,
  linkError,
  needText,
  notKindText,
  productBrand,
  twoSystemsHeadline,
  type CheckError,
} from './checkText';

const errorOf = (text: string) => linkError(parseProductLink(text));

describe('linkError', () => {
  it('passes a Uniqlo US or Zara US product link', () => {
    expect(errorOf('https://www.uniqlo.com/us/en/products/E424873-000/00')).toBeNull();
    expect(errorOf('https://www.zara.com/us/en/-p04174639.html')).toBeNull();
  });

  it('names what is wrong with anything else', () => {
    expect(errorOf('crew neck tee')).toBe('no-link');
    expect(errorOf('https://www.uniqlo.com/us/en/women/tops')).toBe('no-link');
    expect(errorOf('https://www.uniqlo.com/jp/ja/products/E424873-000')).toBe('other-region');
    expect(errorOf('https://www.zara.com/es/en/-p04174639.html')).toBe('other-region');
    expect(errorOf('https://www.zara.com/us/en/woman-tshirts-l1362.html')).toBe('no-link');
    expect(errorOf('https://www.hm.com/us/product/1234')).toBe('unknown-brand');
  });
});

describe('check error wording', () => {
  const all: CheckError[] = ['no-link', 'unknown-brand', 'other-region', 'network', 'not-found', 'unsupported-parts', 'no-sizes', 'unreadable-chart', 'bad-response'];

  it('uses the agreed lines', () => {
    expect(checkErrorText('no-link', 'uniqlo')).toBe('Paste a product link from uniqlo.com.');
    expect(checkErrorText('unknown-brand')).toBe('Choudo can read Uniqlo and Zara links for now. More brands soon.');
    expect(checkErrorText('other-region')).toBe('Only Uniqlo US links for now.');
    expect(checkErrorText('network')).toBe('Couldn’t reach Uniqlo. Check your connection and try again.');
    expect(checkErrorText('unsupported-parts')).toBe('Choudo can only check tops from Uniqlo for now.');
  });

  it('keeps every Uniqlo line word for word', () => {
    expect(all.map((e) => checkErrorText(e, 'uniqlo'))).toEqual([
      'Paste a product link from uniqlo.com.',
      'Choudo can read Uniqlo and Zara links for now. More brands soon.',
      'Only Uniqlo US links for now.',
      'Couldn’t reach Uniqlo. Check your connection and try again.',
      'Uniqlo has no product at this link. Paste another product link.',
      'Choudo can only check tops from Uniqlo for now.',
      'Uniqlo doesn’t list garment measurements for this product. Try another one.',
      'Choudo can’t read this product’s size chart yet. Try another product.',
      'Couldn’t read Uniqlo’s size chart. Try again in a moment.',
    ]);
    expect(brandText('uniqlo')).toEqual({ loading: 'Reading Uniqlo’s size chart…', openAt: 'Open at Uniqlo', photoCredit: 'Photo: Uniqlo' });
  });

  it('names Zara for a Zara link', () => {
    expect(checkErrorText('no-link', 'zara')).toBe('Paste a product link from zara.com.');
    expect(checkErrorText('other-region', 'zara')).toBe('Only Zara US links for now.');
    expect(checkErrorText('network', 'zara')).toBe('Couldn’t reach Zara. Check your connection and try again.');
    expect(checkErrorText('not-found', 'zara')).toBe('Zara has no product at this link. Paste another product link.');
    expect(checkErrorText('unsupported-parts', 'zara')).toBe('Choudo can only check tops from Zara for now.');
    expect(checkErrorText('no-sizes', 'zara')).toBe('Zara doesn’t list garment measurements for this product. Try another one.');
    expect(checkErrorText('bad-response', 'zara')).toBe('Couldn’t read Zara’s size chart. Try again in a moment.');
    expect(brandText('zara')).toEqual({ loading: 'Reading Zara’s size chart…', openAt: 'Open at Zara', photoCredit: 'Photo: Zara' });
  });

  it('names both sites when there is no link at all, and both brands on the field', () => {
    expect(checkErrorText('no-link')).toBe('Paste a product link from uniqlo.com or zara.com.');
    expect(CHECK_TEXT.title).toBe('Check a link');
    expect(CHECK_TEXT.field).toBe('Paste a Uniqlo or Zara link');
    expect(CHECK_TEXT.scope).toBe('Works with Uniqlo US and Zara US tops for now.');
  });

  it('never blames ("you pasted", "invalid", "wrong"), at most two sentences', () => {
    for (const brand of [undefined, 'uniqlo', 'zara'] as const) {
      for (const e of all) {
        const text = checkErrorText(e, brand);
        expect(text, e).not.toMatch(/\byou (entered|typed|pasted|gave)\b|\binvalid\b|\bwrong\b|\bbad\b/i);
        expect(text.split(/[.!?](\s|$)/).filter((s) => s.trim().length > 1).length, e).toBeLessThanOrEqual(2);
      }
    }
  });

  it('offers Retry only where trying again can help', () => {
    expect(all.filter(canRetry)).toEqual(['network', 'bad-response']);
  });

  it("says the brand isn't answering when it turned Choudo away, never blaming her connection, and offers Retry", () => {
    expect(checkErrorText('blocked', 'uniqlo')).toBe('Uniqlo isn’t answering Choudo right now. Try again in a moment.');
    expect(checkErrorText('blocked', 'zara')).toBe('Zara isn’t answering Choudo right now. Try again in a moment.');
    expect(canRetry('blocked')).toBe(true);
  });
});

describe('the website without Zara (zara: false)', () => {
  const web = { zara: false };

  it('names only Uniqlo in the field, the scope line and the brand-naming errors', () => {
    expect(checkFieldText(web)).toEqual({ field: 'Paste a Uniqlo link', scope: 'Works with Uniqlo US tops for now.' });
    expect(checkFieldText()).toEqual({ field: CHECK_TEXT.field, scope: CHECK_TEXT.scope });
    expect(checkErrorText('no-link', undefined, web)).toBe('Paste a product link from uniqlo.com.');
    expect(checkErrorText('unknown-brand', 'uniqlo', web)).toBe('Choudo can read Uniqlo links here for now. More brands soon.');
    expect(checkErrorText('network', 'uniqlo', web)).toBe(checkErrorText('network', 'uniqlo'));
  });

  it('every zara.com link is app-only, with no Retry; Uniqlo links read as before', () => {
    for (const text of [
      'https://www.zara.com/us/en/interlock-long-sleeve-t-shirt-p04174639.html?v1=616513993',
      'https://www.zara.com/es/en/-p04174639.html',
      'https://www.zara.com/us/en/woman-tshirts-l1362.html',
    ]) {
      expect(linkError(parseProductLink(text), web)).toBe('app-only');
      expect(linkError(parseProductLink(text))).not.toBe('app-only');
    }
    expect(linkError(parseProductLink('https://www.uniqlo.com/us/en/products/E424873-000/00'), web)).toBeNull();
    expect(linkError(parseProductLink('https://www2.hm.com/en_us/productpage.1234567001.html'), web)).toBe('unknown-brand');
    expect(checkErrorText('app-only', 'zara', web)).toBe('Zara links work in Choudo’s iPhone app for now, not on the website. Paste a Uniqlo link here.');
    expect(canRetry('app-only')).toBe(false);
  });
});

describe('the website with body charts (bodyCharts: true)', () => {
  const web = { zara: false, bodyCharts: true };

  it('names each body-chart brand once in the scope line and the brand-naming errors; the field just asks for a link', () => {
    expect(checkFieldText(web)).toEqual({
      field: 'Paste a product link',
      scope: 'Works with Uniqlo US tops for now, and Princess Polly US, Edikted, Alo Yoga, Oh Polly US, White Fox and Meshki US by their women’s body charts.',
    });
    expect(checkErrorText('no-link', undefined, web)).toBe(
      'Paste a product link from uniqlo.com, us.princesspolly.com, edikted.com, www.aloyoga.com, us.ohpolly.com, whitefoxboutique.com or www.meshki.us.',
    );
    expect(checkErrorText('unknown-brand', undefined, web)).toBe(
      'Choudo can read Uniqlo, Princess Polly, Edikted, Alo Yoga, Oh Polly, White Fox and Meshki links here for now. More brands soon.',
    );
  });

  it('the phone (Zara too) names the same brands', () => {
    expect(checkFieldText({ bodyCharts: true })).toEqual({
      field: 'Paste a product link',
      scope: 'Works with Uniqlo US and Zara US tops for now, and Princess Polly US, Edikted, Alo Yoga, Oh Polly US, White Fox and Meshki US by their women’s body charts.',
    });
  });

  it('leaves the phone’s wording (Uniqlo and Zara) as it was', () => {
    expect(checkFieldText()).toEqual({ field: 'Paste a Uniqlo or Zara link', scope: 'Works with Uniqlo US and Zara US tops for now.' });
    expect(checkErrorText('no-link')).toBe('Paste a product link from uniqlo.com or zara.com.');
    expect(checkErrorText('unknown-brand')).toBe('Choudo can read Uniqlo and Zara links for now. More brands soon.');
  });
});

describe('body-chart wording', () => {
  const PP = BODY_CHARTS.princesspolly;
  const ED = BODY_CHARTS.edikted;
  /** Bust, waist and hips typed in inches. */
  const typed = ({ bust, waist, hips }: { bust?: number; waist?: number; hips?: number }): ShopBody =>
    shopBody({
      bodyType: 'womens',
      overrides: {
        ...(bust && { chestCm: inchesToCm(bust) }),
        ...(waist && { waistCm: inchesToCm(waist) }),
        ...(hips && { hipsCm: inchesToCm(hips) }),
      },
    });
  const answer = (chart = ED, handle = 's19743_burgundy', kind: 'top' | 'dress' | 'bottoms' = 'dress', body = {}) =>
    chartAnswer(chart, chart.ranges, handle, kind, typed(body)) as BodyChartAnswer;

  it('says the size by the brand’s chart, with the article it’s read with', () => {
    expect(bodyChartHeadline(PP, answer(PP, 'justina-bandage-top-cream', 'top', { bust: 34 }), 'womens')).toBe('By Princess Polly’s chart, you’re a US 4');
    expect(bodyChartHeadline(ED, answer(ED, 'x', 'top', { bust: 35 }), 'womens')).toBe('By Edikted’s chart, you’re an M');
    expect(bodyChartHeadline(ED, answer(ED, 'x', 'top', { bust: 31.8 }), 'womens')).toBe('By Edikted’s chart, you’re an XS');
  });

  it('a shop that sells in letters and in numbers: both, letters first', () => {
    expect(twoSystemsHeadline('S', '4', '14')).toBe('You’re an S, or a 4 if it’s sold in numbers.');
    expect(twoSystemsHeadline('M', '8', '14')).toBe('You’re an M, or an 8 if it’s sold in numbers.');
    expect(twoSystemsHeadline('XXL', null, '14')).toBe('You’re an XXL. Their number sizes stop at 14.');
  });

  it('too big: their largest size, or this piece’s when the brand has a bigger range', () => {
    const big = answer(PP, 'justina-bandage-top-cream', 'top', { bust: 45 });
    expect(bodyChartHeadline(PP, big, 'womens')).toBe('Bigger than this piece’s largest size (US 12) by their chart.');
    expect(bodyChartOtherRange(big)).toBe('Their Curve range goes up to US 20.');
    const huge = answer(PP, 'elaia-3-4-sleeve-top-black-curve', 'top', { bust: 60 });
    expect(bodyChartHeadline(PP, huge, 'womens')).toBe('Bigger than their largest size (US 20) by their chart.');
    expect(bodyChartOtherRange(huge)).toBeNull();
  });

  it('a men’s body: the size, or that it’s too big, by their women’s chart', () => {
    expect(bodyChartHeadline(ED, answer(ED, 'x', 'top', { bust: 35 }), 'mens')).toBe('By Edikted’s women’s chart, you’re an M');
    expect(bodyChartHeadline(PP, answer(PP, 'justina-bandage-top-cream', 'top', { bust: 45 }), 'mens')).toBe(
      'Bigger than this piece’s largest size (US 12) by their women’s chart.',
    );
  });

  it('a men’s piece: no size, and why. Nothing while nobody has said whose it is, or when the chart is for it', () => {
    const tee = 'm1204r-the-triumph-crew-neck-tee-black';
    expect(bodyChartRefusal(BODY_CHARTS.alo, 'mens', tee)).toEqual({
      title: 'Choudo can’t size this one yet.',
      why: 'It comes in men’s sizes, and Choudo only has Alo Yoga’s women’s chart.',
    });
    expect(bodyChartRefusal(BODY_CHARTS.alo, null, tee)).toBeNull();
    expect(bodyChartRefusal(BODY_CHARTS.alo, 'womens', tee)).toBeNull();
  });

  it('a men’s piece the brand lists for women too: says so, as its name ends in “Womens”', () => {
    expect(bodyChartRefusal(BODY_CHARTS.alo, 'mens', 'm3245r-double-take-hoodie-dune-grass-womens')?.why).toBe(
      'Alo Yoga sells it to women in men’s sizes, and Choudo only has their women’s chart.',
    );
  });

  it('why: the deciding measurement first, “so” when they differ or fall between sizes', () => {
    expect(bodyChartWhy(answer(ED, 'x', 'dress', { bust: 33, waist: 26, hips: 37.5 }), 'womens')).toBe(
      'Your hips are in their M, your bust and waist are both in their S, so M.',
    );
    expect(bodyChartWhy(answer(ED, 'x', 'dress', { bust: 35, waist: 28, hips: 38 }), 'womens')).toBe('Your bust, waist and hips are all in their M.');
    expect(bodyChartWhy(answer(ED, 'x', 'top', { bust: 34 }), 'womens')).toBe('Your bust is between their S and M, so M.');
    expect(bodyChartWhy(answer(ED, 'x', 'top', { bust: 35 }), 'mens')).toBe('Your chest is in their M.');
    expect(bodyChartWhy(answer(ED, 'x', 'bottoms', { waist: 40, hips: 38 }), 'womens')).toBe(
      'Your waist is above their largest size, your hips are in their M.',
    );
  });

  it('below the chart: the smallest, which may be loose', () => {
    const small = answer(ED, 'x', 'top', { bust: 29 });
    expect(bodyChartWhy(small, 'womens')).toBe('Your bust is below their smallest size.');
    expect(bodyChartLoose(ED, small)).toBe('XS is their smallest size, so it may be loose.');
    expect(bodyChartLoose(PP, answer(PP, 'elaia-3-4-sleeve-top-black-curve', 'top', { bust: 34 }))).toBe(
      'US 14 is the smallest size this piece comes in, so it may be loose.',
    );
    expect(bodyChartLoose(ED, answer(ED, 'x', 'top', { bust: 35 }))).toBeNull();
  });

  describe('confidence: fair at most, what it rests on, and always whose chart it is', () => {
    const SIZE = { heightCm: 163, weightKg: 56 };
    const wears = (kind: PieceKind, size: string, fit: WornFit = 'right'): WornSize => ({ shop: 'edikted', kind, size, fit });
    const trust = (kind: PieceKind, record: Omit<BodyRecord, 'bodyType'>, { bodyType = 'womens', chart = ED }: { bodyType?: BodyType; chart?: BodyChart } = {}) => {
      const body = shopBody({ bodyType, ...record });
      const { level, lead, rest, basis, action } = bodyChartTrust(chart, kind, chartAnswer(chart, chart.ranges, 'x', kind, body) as BodyChartAnswer, body);
      return { level, line: lead + rest, basis, action };
    };
    const basis = 'Based on Edikted’s body chart, not this piece’s own measurements.';

    it('fair for what was typed; the waist and hips are estimated, but a top only uses the bust', () => {
      expect(trust('top', { ...SIZE, overrides: { chestCm: 88 } })).toEqual({
        level: 'fair',
        line: 'Fair confidence, from your measurements.',
        basis,
        action: null,
      });
    });

    it('a rough guess when a measurement it used is estimated', () => {
      expect(trust('bottoms', SIZE)).toEqual({
        level: 'rough',
        line: 'Rough guess, from your height and weight.',
        basis,
        action: 'Add your measurement',
      });
    });

    it('a men’s body: a rough guess however it was measured, because the chart is a women’s one', () => {
      expect(trust('top', { ...SIZE, overrides: { chestCm: 88 } }, { bodyType: 'mens' })).toEqual({
        level: 'rough',
        line: 'Rough guess: this is a women’s chart, and you’re sized in men’s clothes.',
        basis,
        action: null,
      });
      expect(trust('top', SIZE, { bodyType: 'mens' })).toEqual({
        level: 'rough',
        line: 'Rough guess: this is a women’s chart, and your chest is estimated from height and weight.',
        basis,
        action: 'Add your measurement',
      });
      expect(trust('dress', SIZE, { bodyType: 'mens' }).line).toBe(
        'Rough guess: this is a women’s chart, and your chest and hips are estimated from height and weight.',
      );
      // Chest and hips typed in, an estimated waist left out: adding it would still help.
      expect(trust('dress', { ...SIZE, overrides: { chestCm: 88, hipsCm: 96 } }, { bodyType: 'mens' })).toMatchObject({
        line: 'Rough guess: this is a women’s chart, and you’re sized in men’s clothes.',
        action: 'Add your measurement',
      });
    });

    it('from a size she wears: names the shop elsewhere, and at that shop says it’s her size', () => {
      const alo = BODY_CHARTS.alo;
      expect(trust('top', { worn: [wears('top', 'M')] }, { chart: alo })).toMatchObject({ level: 'fair', line: 'Fair confidence, from your M at Edikted.', action: null });
      expect(trust('top', { worn: [wears('top', 'M')] })).toEqual({ level: 'fair', line: 'Fair confidence: it’s the size you wear there.', basis, action: null });
      // What we'd guess from her height and weight plays no part.
      expect(trust('bottoms', { ...SIZE, worn: [wears('bottoms', 'M', 'tight')] })).toEqual({ level: 'fair', line: 'Fair confidence, from your M here.', basis, action: null });
    });

    it('offers to add a measurement where one would make it surer', () => {
      expect(trust('top', { worn: [wears('dress', 'M')] })).toMatchObject({ line: 'Rough guess, from your dress size.', action: 'Add your measurement' });
      expect(trust('bottoms', { worn: [wears('bottoms', 'M')] }, { chart: BODY_CHARTS.alo })).toMatchObject({ level: 'fair', action: 'Add your measurement' });
    });
  });

  it('says what a piece needs before it can be sized', () => {
    expect(needText('bust')).toBe('Add your bust');
    expect(needText('waist-or-hips')).toBe('Add your waist or hips');
  });

  describe('a body from height and weight only: the estimated waist doesn’t decide', () => {
    const womens = (heightCm: number, weightKg: number, overrides = {}) => shopBody({ heightCm, weightKg, bodyType: 'womens', overrides });
    const answerFor = (chart: BodyChart, handle: string, kind: PieceKind, body: ShopBody) => chartAnswer(chart, chart.ranges, handle, kind, body) as BodyChartAnswer;
    const PP_DRESS = 'lucky-one-lace-mini-dress-black';

    it('Princess Polly dress, 165 cm / 57 kg: US 4 by bust and hips, the waist shown as not used', () => {
      const body = womens(165, 57);
      const a = answerFor(PP, PP_DRESS, 'dress', body);
      expect(a).toMatchObject({ kind: 'size', size: 'US 4' });
      expect(a.places.find((p) => p.measure === 'waist')).toMatchObject({ unused: true });
      expect(bodyChartWhy(a, 'womens')).toBe(
        'Your bust and hips are both in their US 4. Your waist is estimated, so it isn’t used. Add your waist to count it.',
      );
      expect(bodyChartTrust(PP, 'dress', a, body)).toMatchObject({
        level: 'rough',
        rest: ', from your height and weight.',
        action: 'Add your measurement',
      });
      const waistAt = countsToward(a.places.find((p) => p.measure === 'waist')!.place)!;
      expect(bodyChartMarks(a, waistAt, 'womens')).toEqual(['waist (not used)']);
      expect(bodyChartMarks(a, 'US 4', 'womens')).toEqual(['bust', 'hips']);
    });

    it('the same body with a typed waist in US 8: US 8, decided by the waist', () => {
      const body = womens(165, 57, { waistCm: inchesToCm(31) });
      const a = answerFor(PP, PP_DRESS, 'dress', body);
      expect(a).toMatchObject({ kind: 'size', size: 'US 8', deciding: 'waist' });
      expect(a.places.some((p) => p.unused)).toBe(false);
      expect(bodyChartWhy(a, 'womens')).not.toContain('isn’t used');
    });

    it('typed bust and hips, estimated waist: fair, with the link to add the waist', () => {
      const body = womens(165, 57, { chestCm: inchesToCm(34), hipsCm: inchesToCm(37) });
      const a = answerFor(PP, PP_DRESS, 'dress', body);
      expect(a).toMatchObject({ size: 'US 4' });
      expect(bodyChartTrust(PP, 'dress', a, body)).toMatchObject({ level: 'fair', action: 'Add your measurement' });
    });

    it('Edikted bottoms, 170 cm / 72 kg: XL by the hips, not bigger than their largest', () => {
      const body = womens(170, 72);
      expect(answerFor(ED, 's12822_black', 'bottoms', body)).toMatchObject({ kind: 'size', size: 'XL', deciding: 'hips' });
    });

    it('tops are unchanged: the bust decides', () => {
      const body = womens(165, 57);
      expect(answerFor(PP, 'justina-bandage-top-cream', 'top', body)).toEqual(
        answerFor(PP, 'justina-bandage-top-cream', 'top', shopBody({ bodyType: 'womens', overrides: { chestCm: body.parts.bust!.cm } })),
      );
    });

    it('20 bodies (155–175 cm, BMI 19–25), dresses and bottoms on both brands: never above both the bust’s and the hips’ size', () => {
      const charts = [
        [PP, PP_DRESS, 'anjelena-faux-leather-midi-skirt-red'],
        [ED, 's19743_burgundy', 's12822_black'],
      ] as const;
      for (const heightCm of [155, 160, 165, 170, 175]) {
        for (const bmi of [19, 21, 23, 25]) {
          const weightKg = Math.round(bmi * (heightCm / 100) ** 2);
          const body = womens(heightCm, weightKg);
          for (const [chart, dress, bottoms] of charts) {
            const labels = chart.sizes.map((s) => s.label);
            const index = (place: ChartPlace) => (place.at === 'above' ? labels.length : labels.indexOf(countsToward(place)!));
            for (const [kind, handle] of [['dress', dress], ['bottoms', bottoms]] as const) {
              const a = answerFor(chart, handle, kind, body);
              const at = (m: string) => a.places.find((p) => p.measure === m)?.place;
              const bustOrHips = Math.max(...[at('bust'), at('hips')].filter((p) => p !== undefined).map(index));
              const got = a.kind === 'size' ? labels.indexOf(a.size) : labels.length;
              expect(got, `${chart.name} ${kind} ${heightCm} cm / ${weightKg} kg`).toBeLessThanOrEqual(bustOrHips);
            }
          }
        }
      }
    });
  });

  it('names the brand in the other lines, and the chip that changes a guessed kind', () => {
    expect(bodyChartText(PP)).toEqual({
      openAt: 'Open at Princess Polly',
      noLink: 'Paste a product link from us.princesspolly.com.',
      basis: 'Based on Princess Polly’s body chart, not this piece’s own measurements.',
      noTryOn: 'Choudo can’t draw this on you: Princess Polly’s chart measures bodies, not this piece.',
      unnamed: 'Princess Polly piece',
    });
    expect(notKindText('dress')).toBe('Not a dress?');
    expect(notKindText('top')).toBe('Not a top?');
    expect(notKindText('bottoms')).toBe('Not bottoms?');
  });
});

describe('productBrand', () => {
  it('reads the brand from the garment', () => {
    expect(productBrand({ brand: 'Zara' })).toBe('zara');
    expect(productBrand({ brand: 'Uniqlo' })).toBe('uniqlo');
  });
});

describe('colourLabel', () => {
  it('reads a colour name in title case', () => {
    expect(colourLabel('OFF WHITE')).toBe('Off White');
    expect(colourLabel('DARK  GRAY')).toBe('Dark Gray');
    expect(colourLabel('black')).toBe('Black');
  });
});

describe('garmentShopText', () => {
  it('names the size when there is one to buy', () => {
    expect(garmentShopText('Uniqlo', 'M')).toBe('Shop the M at Uniqlo');
    expect(garmentShopText('Uniqlo')).toBe('Open at Uniqlo');
  });
});
