import { describe, expect, it } from 'vitest';
import { estimateBody } from '../domain/body';
import { bodyChartAnswer, BODY_CHARTS, inchesToCm, parseProductLink, type BodyChartAnswer } from '../domain/links';
import {
  bodyChartBody,
  bodyChartHeadline,
  bodyChartLoose,
  bodyChartOtherRange,
  bodyChartText,
  bodyChartTrust,
  bodyChartWhy,
  brandText,
  canRetry,
  CHECK_TEXT,
  checkErrorText,
  checkFieldText,
  colourLabel,
  linkError,
  notKindText,
  productBrand,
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

  it('names Uniqlo and the body-chart brands in the field, the scope line and the brand-naming errors', () => {
    expect(checkFieldText(web)).toEqual({
      field: 'Paste a Uniqlo, Princess Polly or Edikted link',
      scope: 'Works with Uniqlo US tops for now, and Princess Polly US and Edikted by their body charts.',
    });
    expect(checkErrorText('no-link', undefined, web)).toBe('Paste a product link from uniqlo.com, us.princesspolly.com or edikted.com.');
    expect(checkErrorText('unknown-brand', undefined, web)).toBe('Choudo can read Uniqlo, Princess Polly and Edikted links here for now. More brands soon.');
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
  const cm = (b: { bust?: number; waist?: number; hips?: number }) =>
    Object.fromEntries(Object.entries(b).map(([k, v]) => [k, inchesToCm(v)]));
  const answer = (chart = ED, handle = 's19743_burgundy', kind: 'top' | 'dress' | 'bottoms' = 'dress', body = {}) =>
    bodyChartAnswer(chart, handle, kind, cm(body)) as BodyChartAnswer;

  it('says the size by the brand’s chart, with the article it’s read with', () => {
    expect(bodyChartHeadline(PP, answer(PP, 'justina-bandage-top-cream', 'top', { bust: 34 }))).toBe('By Princess Polly’s chart, you’re a US 4');
    expect(bodyChartHeadline(ED, answer(ED, 'x', 'top', { bust: 35 }))).toBe('By Edikted’s chart, you’re an M');
    expect(bodyChartHeadline(ED, answer(ED, 'x', 'top', { bust: 31.8 }))).toBe('By Edikted’s chart, you’re an XS');
  });

  it('too big: their largest size, or this piece’s when the brand has a bigger range', () => {
    const big = answer(PP, 'justina-bandage-top-cream', 'top', { bust: 45 });
    expect(bodyChartHeadline(PP, big)).toBe('Bigger than this piece’s largest size (US 12) by their chart.');
    expect(bodyChartOtherRange(big)).toBe('Their Curve range goes up to US 20.');
    const huge = answer(PP, 'elaia-3-4-sleeve-top-black-curve', 'top', { bust: 60 });
    expect(bodyChartHeadline(PP, huge)).toBe('Bigger than their largest size (US 20) by their chart.');
    expect(bodyChartOtherRange(huge)).toBeNull();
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

  it('confidence: fair at most; a rough guess when a measurement it used is estimated', () => {
    const top = answer(ED, 'x', 'top', { bust: 35 });
    expect(bodyChartTrust(ED, top, [], 'womens')).toEqual({
      level: 'fair',
      line: 'Fair confidence: based on Edikted’s body chart, not this piece’s own measurements.',
      basis: null,
      action: null,
    });
    // The waist and hips are estimated, but a top only uses the bust.
    expect(bodyChartTrust(ED, top, ['waist', 'hips'], 'womens').level).toBe('fair');
    expect(bodyChartTrust(ED, answer(ED, 'x', 'bottoms', { waist: 28, hips: 38 }), ['waist', 'hips'], 'womens')).toEqual({
      level: 'rough',
      line: 'Rough guess: your waist and hips are estimated from height and weight.',
      basis: 'Based on Edikted’s body chart, not this piece’s own measurements.',
      action: 'Add your measurement',
    });
    expect(bodyChartTrust(ED, top, ['bust'], 'womens').line).toBe('Rough guess: your bust is estimated from height and weight.');
  });

  it('reads the body: typed numbers and a bra size count as not estimated', () => {
    const typed = bodyChartBody(estimateBody({ heightCm: 163, weightKg: 56, bodyType: 'womens', overrides: { chestCm: 88, hipsCm: 95 } }));
    expect(typed.cm).toMatchObject({ bust: 88, hips: 95 });
    expect(typed.estimated).toEqual(['waist']);
    const bra = bodyChartBody(estimateBody({ heightCm: 163, weightKg: 56, bodyType: 'womens', overrides: { braSize: { band: 34, cup: 'B', system: 'us' } } }));
    expect(bra.estimated).toEqual(['waist', 'hips']);
    expect(bodyChartBody(estimateBody({ heightCm: 163, weightKg: 56, bodyType: 'womens' })).estimated).toEqual(['bust', 'waist', 'hips']);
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
