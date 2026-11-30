import { describe, expect, it } from 'vitest';
import { modelListed, parsePhotoTag, PHOTO_TAG_SCHEMA, photoTagPrompt, toReadPart } from './photoTags';

describe('photo tags', () => {
  it('asks for the shirt by itself, naming flat lays and ghost mannequins', () => {
    const prompt = photoTagPrompt();
    expect(prompt).toMatch(/flat lay/i);
    expect(prompt).toMatch(/ghost mannequin/i);
    expect(prompt).toContain('shirt-alone');
    expect(PHOTO_TAG_SCHEMA.properties.shows.enum).toEqual(['shirt-alone', 'worn', 'other']);
  });

  it("reads the model's answer", () => {
    expect(parsePhotoTag('{"shows":"worn"}')).toBe('worn');
    expect(parsePhotoTag(' {"shows": "shirt-alone"} ')).toBe('shirt-alone');
  });

  it('reads anything else as other', () => {
    expect(parsePhotoTag('I think it is worn')).toBe('other');
    expect(parsePhotoTag('{"shows":"flat"}')).toBe('other');
    expect(parsePhotoTag('')).toBe('other');
  });
});

describe('modelListed', () => {
  it("is true only when Ollama lists the model, a bare name matching its :latest", () => {
    const tags = { models: [{ name: 'qwen2.5vl:7b' }, { name: 'llava:latest' }] };
    expect(modelListed(tags, 'qwen2.5vl:7b')).toBe(true);
    expect(modelListed(tags, 'llava')).toBe(true);
    expect(modelListed(tags, 'qwen2.5vl:32b')).toBe(false);
    expect(modelListed({}, 'qwen2.5vl:7b')).toBe(false);
  });
});

describe('toReadPart', () => {
  it("keeps what the model found, as text or image values so the page's text still checks them", () => {
    const part = toReadPart(
      JSON.stringify({
        found: 'product',
        brand: 'Shop',
        name: 'Tee',
        isTop: true,
        garmentType: 'tee',
        sleeve: 'short',
        neckline: 'unknown',
        colours: [],
        photos: [],
        sizesSold: [],
        fitWords: [],
        chart: {
          kind: 'garment',
          unit: 'cm',
          girth: 'flat',
          lengthFrom: 'hps',
          sleeveFrom: 'unknown',
          cells: [{ size: 'M', measurement: 'chest', raw: '52', source: 'M 52', from: 'text' }],
        },
      }),
    );
    expect(part).toMatchObject({ brand: 'Shop', name: 'Tee', isTop: true, garmentType: 'tee', sleeve: 'short' });
    expect(part.chart!.rows[0]!.values.chest).toEqual({ raw: '52', source: 'M 52', from: 'text' });
    expect('found' in part).toBe(false);
    expect(part.colours).toBeUndefined();
    expect(part.neckline).toBeUndefined();
  });

  it('is empty for an answer that is not JSON', () => {
    expect(toReadPart('sorry')).toEqual({});
  });
});
