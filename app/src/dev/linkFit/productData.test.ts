import { describe, expect, it } from 'vitest';
import { brandFromHost, descriptionLines, fromJsonLd, fromShopify, looksLikeCode, singleSizeMeasures, textFacts } from './productData';
import brandy from './__fixtures__/brandy-ava-shopify.json';

const SHOPIFY = {
  title: 'Boxy Crew Tee',
  vendor: 'Small Label',
  type: 'T-Shirts',
  options: [
    { name: 'Colour', position: 1, values: ['Black', 'Cream'] },
    { name: 'Size', position: 2, values: ['S', 'M', 'L'] },
  ],
  images: ['//cdn.shopify.com/black-front.jpg', '//cdn.shopify.com/cream-front.jpg', '//cdn.shopify.com/model.jpg'],
  variants: [
    { option1: 'Black', option2: 'S', available: true, featured_image: { src: '//cdn.shopify.com/black-front.jpg' } },
    { option1: 'Black', option2: 'M', available: true, featured_image: { src: '//cdn.shopify.com/black-front.jpg' } },
    { option1: 'Black', option2: 'L', available: false, featured_image: { src: '//cdn.shopify.com/black-front.jpg' } },
    { option1: 'Cream', option2: 'S', available: true, featured_image: { src: '//cdn.shopify.com/cream-front.jpg' } },
    { option1: 'Cream', option2: 'L', available: false, featured_image: null },
  ],
  description: '<p>Our everyday tee.</p><ul><li>Relaxed fit</li><li>Length: 22"</li><li>100% cotton</li></ul>',
};

describe('fromShopify', () => {
  const part = fromShopify(SHOPIFY, 'https://shop.example/products/boxy-crew-tee');

  it('reads the name, the brand and the sizes still sold', () => {
    expect(part.name).toBe('Boxy Crew Tee');
    expect(part.brand).toBe('Small Label');
    expect(part.sizesSold).toEqual(['S', 'M']);
  });

  it('reads each colour with its photos, and every photo with its colour (https)', () => {
    expect(part.colours).toEqual([
      { name: 'Black', photoUrls: ['https://cdn.shopify.com/black-front.jpg'] },
      { name: 'Cream', photoUrls: ['https://cdn.shopify.com/cream-front.jpg'] },
    ]);
    expect(part.photos).toEqual([
      { url: 'https://cdn.shopify.com/black-front.jpg', shows: 'other', view: 'other', colour: 'Black' },
      { url: 'https://cdn.shopify.com/cream-front.jpg', shows: 'other', view: 'other', colour: 'Cream' },
      { url: 'https://cdn.shopify.com/model.jpg', shows: 'other', view: 'other', colour: null },
    ]);
  });

  it("reads the description's fit words, sourced", () => {
    expect(part.fitWords).toEqual([{ raw: 'Relaxed fit', source: 'description › "Relaxed fit"', from: 'data' }]);
  });
});

describe('fromShopify, one colour', () => {
  it("gives a product's only colour every product photo", () => {
    const part = fromShopify(
      {
        title: 'Long Sleeve Top',
        options: [{ name: 'Color', values: ['Grey Marle'] }, { name: 'Size', values: ['S'] }],
        images: ['//cdn.shopify.com/a.jpg', '//cdn.shopify.com/b.jpg'],
        variants: [{ option1: 'Grey Marle', option2: 'S', available: true, featured_image: null }],
      },
      '',
    );
    expect(part.colours).toEqual([{ name: 'Grey Marle', photoUrls: ['https://cdn.shopify.com/a.jpg', 'https://cdn.shopify.com/b.jpg'] }]);
    expect(part.photos!.map((p) => p.colour)).toEqual(['Grey Marle', 'Grey Marle']);
  });
});

describe('fromJsonLd', () => {
  it('reads the first Product: name, brand, images, sizes and colours from its offers', () => {
    const part = fromJsonLd([
      { '@type': 'BreadcrumbList', itemListElement: [] },
      {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: 'Ribbed Tank',
        brand: { '@type': 'Brand', name: 'Shop Co' },
        image: ['https://img.example/1.jpg', 'https://img.example/2.jpg'],
        offers: [
          { '@type': 'Offer', size: 'XS', color: 'White', availability: 'https://schema.org/InStock' },
          { '@type': 'Offer', size: 'S', color: 'White', availability: 'https://schema.org/InStock' },
          { '@type': 'Offer', size: 'M', color: 'White', availability: 'https://schema.org/OutOfStock' },
        ],
      },
    ]);
    expect(part.name).toBe('Ribbed Tank');
    expect(part.brand).toBe('Shop Co');
    expect(part.sizesSold).toEqual(['XS', 'S']);
    expect(part.colours).toEqual([{ name: 'White', photoUrls: [] }]);
    expect(part.photos!.map((p) => p.url)).toEqual(['https://img.example/1.jpg', 'https://img.example/2.jpg']);
  });

  it('reads a ProductGroup inside an @graph, its variants giving sizes, colours and photos', () => {
    const part = fromJsonLd([
      {
        '@graph': [
          {
            '@type': 'ProductGroup',
            name: 'Polo',
            brand: 'Label',
            hasVariant: [
              { '@type': 'Product', size: 'S', color: 'Navy', image: 'https://img.example/navy.jpg' },
              { '@type': 'Product', size: 'M', color: 'Navy', image: 'https://img.example/navy.jpg' },
            ],
          },
        ],
      },
    ]);
    expect(part.name).toBe('Polo');
    expect(part.brand).toBe('Label');
    expect(part.sizesSold).toEqual(['S', 'M']);
    expect(part.colours).toEqual([{ name: 'Navy', photoUrls: ['https://img.example/navy.jpg'] }]);
  });

  it("takes a ProductGroup's own images when its variants have none", () => {
    const group = { '@type': 'ProductGroup', name: 'So Sweet Baby T Shirt', image: ['https://img.example/a.jpg', 'https://img.example/b.jpg'], hasVariant: [{ '@type': 'Product', size: 'S' }] };
    expect(fromJsonLd([group]).photos?.map((p) => p.url)).toEqual(['https://img.example/a.jpg', 'https://img.example/b.jpg']);
  });

  it('prefers the ProductGroup, with its whole gallery, over a one-image Product before it (Edikted)', () => {
    const product = { '@type': 'Product', name: 'So Sweet Baby T Shirt', image: 'https://img.example/look.jpg' };
    const group = { '@type': 'ProductGroup', name: 'So Sweet Baby T Shirt', image: ['https://img.example/a.jpg', 'https://img.example/b.jpg'], hasVariant: [{ '@type': 'Product', size: 'S' }] };
    expect(fromJsonLd([product, group]).photos?.map((p) => p.url)).toEqual(['https://img.example/a.jpg', 'https://img.example/b.jpg', 'https://img.example/look.jpg']);
  });

  it("never adds another product's images (a related or recommended product on the page)", () => {
    const group = { '@type': 'ProductGroup', name: 'So Sweet Baby T Shirt', image: ['https://img.example/a.jpg'], hasVariant: [{ '@type': 'Product', size: 'S' }] };
    const related = { '@type': 'Product', name: 'Ribbed Tank', image: 'https://img.example/other.jpg' };
    expect(fromJsonLd([group, related]).photos?.map((p) => p.url)).toEqual(['https://img.example/a.jpg']);
  });

  it('is empty with no Product', () => {
    expect(fromJsonLd([{ '@type': 'Organization', name: 'Shop' }])).toEqual({});
  });
});

describe('descriptionLines', () => {
  it('reads one-size measurements with their unit and line', () => {
    const r = descriptionLines('Bust 16 in\nLength: 22"\nPit to pit: 20 in\nMade in Portugal');
    expect(r.unit).toBe('in');
    expect(r.oneSizeValues).toEqual({
      bust: { raw: '16', source: 'description › "Bust 16 in"', from: 'data' },
      length: { raw: '22', source: 'description › "Length: 22""', from: 'data' },
      chest: { raw: '20', source: 'description › "Pit to pit: 20 in"', from: 'data' },
    });
  });

  it('reads cm, and never a number with no unit anywhere', () => {
    expect(descriptionLines('Pit to pit: 50 cm').unit).toBe('cm');
    expect(descriptionLines('Length 70')).toEqual({ fitWords: [], oneSizeValues: {}, unit: null });
  });

  it('reads number-first measurements, several on a line, taking the cm (Brandy Melville)', () => {
    const r = descriptionLines('Measurements: 20.5" (52cm) length, 15.5" (39cm) bust');
    expect(r.unit).toBe('cm');
    expect(r.oneSizeValues.length?.raw).toBe('52');
    expect(r.oneSizeValues.bust?.raw).toBe('39');
  });

  it('reads the cm of a measurement printed in both units, whichever comes first', () => {
    const r = descriptionLines('52 cm / 20.5 in length');
    expect(r.unit).toBe('cm');
    expect(r.oneSizeValues).toEqual({ length: { raw: '52', source: 'description › "52 cm / 20.5 in length"', from: 'data' } });
    expect(descriptionLines('20.5 in / 52 cm length').oneSizeValues.length?.raw).toBe('52');
  });

  it('reads "22" long" as a length, and "Length 22 in"', () => {
    expect(descriptionLines('22" long').oneSizeValues.length?.raw).toBe('22');
    expect(descriptionLines('Length 22 in').oneSizeValues.length?.raw).toBe('22');
  });

  it('splits a line on ; and · too, but never a decimal comma', () => {
    const r = descriptionLines('Bust 40 cm; Length 46,5 cm · Waist 36 cm');
    expect(r.oneSizeValues.bust?.raw).toBe('40');
    expect(r.oneSizeValues.length?.raw).toBe('46,5');
    expect(r.oneSizeValues.waist?.raw).toBe('36');
  });

  it("never reads a model's body as the garment, a label after the number over the one before, or one end of a range", () => {
    expect(descriptionLines("Model's height 178 cm, bust 82 cm, waist 60 cm, hips 88 cm, wears size S").oneSizeValues).toEqual({});
    expect(descriptionLines('Model is wearing a size S. Bust 82 cm').oneSizeValues).toEqual({});
    expect(descriptionLines('Fits true to size. Length 25 in from shoulder').oneSizeValues).toEqual({ length: { raw: '25', source: 'description › "Fits true to size. Length 25 in from shoulder"', from: 'data' } });
    expect(descriptionLines('Chest 26 – 28 in').oneSizeValues).toEqual({});
  });

  it('reads fit words, cropped and longline too', () => {
    expect(descriptionLines('Cropped, boxy shape\nLongline cut').fitWords.map((w) => w.raw)).toEqual(['Cropped, boxy shape', 'Longline cut']);
  });
});

describe('singleSizeMeasures', () => {
  it('reads one size\'s garment measurements (Urban Outfitters)', () => {
    const r = singleSizeMeasures('Content + Care\nMeasurements taken from size Small\n- Chest: 26"\n- Length: 17.5"\nMachine wash');
    expect(r).toMatchObject({ size: 'S', unit: 'in' });
    expect(r!.values.chest).toEqual({ raw: '26', source: '- Chest: 26"', from: 'text' });
    expect(r!.values.length?.raw).toBe('17.5');
  });

  it('finds a value printed lines after its label, and says length is from the shoulder (Abercrombie)', () => {
    const text =
      'Garment Measurements:\nTaken from size:\nS\nBody Length:\nHOW TO: MEASURE BODY LENGTH\nPlace one end of the measuring tape at the highest point of your shoulder & run down the length of the garment.\n24.00"';
    const r = singleSizeMeasures(text);
    expect(r).toMatchObject({ size: 'S', unit: 'in', lengthFrom: 'hps' });
    expect(r!.values.length?.raw).toBe('24.00');
    // The snippet is in the page, so the text check can find it.
    expect(text.replace(/\s+/g, ' ')).toContain(r!.values.length!.source.replace(/\s+/g, ' '));
  });

  it("stops at the first line after the sample that isn't a measurement (a model block below)", () => {
    const r = singleSizeMeasures('Measurements taken from size Small\n- Chest: 26"\n- Length: 17.5"\nModel info\nHeight: 5\'9"\nWaist: 24"\nHips: 35"');
    expect(Object.keys(r!.values).sort()).toEqual(['chest', 'length']);
  });

  it('reads XSmall as XS', () => {
    expect(singleSizeMeasures('Measurements taken from size XSmall\nLength: 20"')?.size).toBe('XS');
  });

  it('normalises size words', () => {
    expect(singleSizeMeasures('Measurements taken from size X-Small\nLength: 20"')?.size).toBe('XS');
    expect(singleSizeMeasures('Measurements taken from size Medium\nLength: 20"')?.size).toBe('M');
    expect(singleSizeMeasures('Measurements taken from size Extra Small\nLength: 50 cm')).toMatchObject({ size: 'XS', unit: 'cm' });
  });

  it('is null with no "taken from size" or no measurement after it', () => {
    expect(singleSizeMeasures('Chest: 26"')).toBeNull();
    expect(singleSizeMeasures('Measurements taken from size Small. Machine wash cold.')).toBeNull();
  });
});

describe('textFacts', () => {
  it('reads a t shirt and a short-sleeve shirt as tees, and only a buttoned or collared shirt as a button-up', () => {
    expect(textFacts('So Sweet Baby T Shirt', '')).toEqual({ isTop: true, garmentType: 'tee', sleeve: 'short' });
    expect(textFacts('Swiftly Tech Short-Sleeve Shirt 2.0 *Hip Length', '')).toEqual({ isTop: true, garmentType: 'tee', sleeve: 'short' });
    expect(textFacts('Swiftly Tech Long-Sleeve Shirt', '')).toEqual({ isTop: true, garmentType: 'long-sleeve-tee', sleeve: 'long' });
    expect(textFacts('Oxford Button-Down Shirt', '').garmentType).toBe('button-up');
    expect(textFacts('Organic Cotton Poplin Big Shirt', '').garmentType).toBe('button-up');
  });

  it('reads a top, its sleeve and its type from the name', () => {
    expect(textFacts('Oversized Long Sleeve Polo Shirt', '')).toEqual({ isTop: true, garmentType: 'polo', sleeve: 'long' });
    expect(textFacts('Short Sleeve Crew Tee', '')).toEqual({ isTop: true, garmentType: 'tee', sleeve: 'short' });
    expect(textFacts('Merino Hoodie', '')).toEqual({ isTop: true, garmentType: 'hoodie', sleeve: null });
  });

  it('knows a dress or pants are not tops', () => {
    expect(textFacts('Midi Dress', '')).toMatchObject({ isTop: false, garmentType: 'dress' });
    expect(textFacts('Wide Leg Pants', '')).toMatchObject({ isTop: false, garmentType: 'trousers' });
  });

  it('reads a halter, a cami and a strapless top as a sleeveless tee', () => {
    const sleeveless = (neckline: string) => ({ isTop: true, garmentType: 'tee', sleeve: 'none', neckline });
    expect(textFacts('Kaia Halter Neck Top', '')).toEqual(sleeveless('halter'));
    expect(textFacts('Satin Cami', '')).toEqual(sleeveless('cami'));
    expect(textFacts('Lace Trim Camisole Top', '')).toEqual(sleeveless('cami'));
    expect(textFacts('Ruched Strapless Top', '')).toEqual(sleeveless('strapless'));
    expect(textFacts('Ribbed Tube Top', '')).toEqual(sleeveless('strapless'));
    expect(textFacts('Bandeau', 'Tops')).toEqual(sleeveless('strapless'));
  });

  it("reads the style from the description when the name doesn't say", () => {
    const halter = 'Tie neck halter top. Open back. Ring detail. Model wears a size S.';
    expect(textFacts('Betsey Ring Detail Tie Neck Top', 'Tops', halter)).toEqual({ isTop: true, garmentType: 'tee', sleeve: 'none', neckline: 'halter' });
    expect(textFacts('Mila Top', '', 'Adjustable spaghetti straps, fully lined')).toMatchObject({ sleeve: 'none', neckline: 'cami' });
    expect(textFacts('Rae Top', '', 'Strapless with silicone grip at the top edge')).toMatchObject({ sleeve: 'none', neckline: 'strapless' });
  });

  it('keeps tees, long sleeves and other tops as they were', () => {
    // A strapless bra to wear under it doesn't make it strapless; a sleeve in the name beats the description.
    expect(textFacts('Satin Cami', '', 'Wear with a strapless bra')).toMatchObject({ neckline: 'cami' });
    expect(textFacts('Boxy Tee', '', 'Wear with a strapless bra.')).toEqual({ isTop: true, garmentType: 'tee', sleeve: 'short' });
    expect(textFacts('Long Sleeve Top', '', 'Layer it under a cami')).toEqual({ isTop: true, garmentType: 'long-sleeve-tee', sleeve: 'long' });
    expect(textFacts('Oxford Shirt', '', 'Layer it over a cami')).toEqual({ isTop: true, garmentType: 'button-up', sleeve: null });
    expect(textFacts('Halter Neck Midi Dress', '')).toMatchObject({ isTop: false, garmentType: 'dress' });
    // A sleeve the name says outright beats the style.
    expect(textFacts('Halter Neck Long Sleeve Top', '')).toEqual({ isTop: true, garmentType: 'long-sleeve-tee', sleeve: 'long' });
    expect(textFacts('Short Sleeve Cami Top', '', 'Halter neckline')).toEqual({ isTop: true, garmentType: 'tee', sleeve: 'short' });
  });

  it('uses the other text only when the name says nothing', () => {
    expect(textFacts('The Everyday', 'Home / Women / Tops')).toMatchObject({ isTop: true, garmentType: 'tee' });
    expect(textFacts('The Everyday', '')).toEqual({ isTop: false, garmentType: null, sleeve: null });
  });
});

describe('brand fallbacks', () => {
  it("doesn't take a product code in the vendor field for the brand", () => {
    expect(looksLikeCode('S19096_WHITE')).toBe(true);
    expect(looksLikeCode('Princess Polly Lower Impact')).toBe(false);
    expect(looksLikeCode('H&M')).toBe(false);
    expect(fromShopify({ title: 'So Sweet Baby T Shirt', vendor: 'S19096_WHITE' }, '').brand).toBeUndefined();
  });

  it("names the shop's brand when its vendor is a sub-line of it (Princess Polly Lower Impact)", () => {
    expect(fromShopify({ ...SHOPIFY, vendor: 'Princess Polly Lower Impact' }, 'https://us.princesspolly.com/products/x').brand).toBe('Princess Polly');
    expect(fromShopify({ ...SHOPIFY, vendor: 'Small Label' }, 'https://us.princesspolly.com/products/x').brand).toBe('Small Label');
  });

  it("names the shop from its host when no reader found a brand", () => {
    expect(brandFromHost('https://edikted.com/products/s19096_white')).toBe('Edikted');
    expect(brandFromHost('https://www.example.co.uk/p/1')).toBe('Example');
    expect(brandFromHost('not a url')).toBe('');
  });
});

describe('sizes sold when they are sold out', () => {
  const product = (sizes: string[], available: string[]) => ({
    title: 'Tee',
    options: [{ name: 'Size', position: 1, values: sizes }],
    variants: sizes.map((s) => ({ option1: s, available: available.includes(s) })),
  });

  it("reads a sold-out one-size top's size (Brandy Melville Ava, XS/S) with its cm measurements", () => {
    const part = fromShopify(brandy.shopify, 'https://us.brandymelville.com/products/ava-stay-weird-top');
    expect(part.sizesSold).toEqual(['XS/S']);
    expect(part.oneSize?.unit).toBe('cm');
    expect(part.oneSize?.values.length?.raw).toBe('52');
    expect(part.oneSize?.values.bust?.raw).toBe('39');
  });

  it('reads only the size still sold when the others are sold out: S, L sold out, M available', () => {
    expect(fromShopify(product(['S', 'M', 'L'], ['M']), '').sizesSold).toEqual(['M']);
  });

  it('reads no sizes when several are all sold out', () => {
    expect(fromShopify(product(['S', 'M', 'L'], []), '')).not.toHaveProperty('sizesSold');
  });

  it("reads a JSON-LD product's one size when it is sold out, and none of several sold out", () => {
    const offer = (size: string) => ({ '@type': 'Offer', size, availability: 'https://schema.org/OutOfStock' });
    expect(fromJsonLd([{ '@type': 'Product', name: 'Tee', offers: [offer('OS')] }]).sizesSold).toEqual(['OS']);
    expect(fromJsonLd([{ '@type': 'Product', name: 'Tee', offers: [offer('S'), offer('M')] }])).not.toHaveProperty('sizesSold');
  });
});
