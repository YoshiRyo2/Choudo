import { describe, expect, it } from 'vitest';
import { chatRequest, collectChat, finishedAnswer, modelListed, parsePhotoTag, PHOTO_TAG_SCHEMA, photoTagPrompt, toReadPart, worthTagging } from './photoTags';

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

describe('chatRequest', () => {
  it("asks Ollama for room for four screenshots and the page text (its default 4,096 tokens refuses a 10,448-token page)", () => {
    const body = chatRequest('qwen2.5vl:7b', 'system', 'text', ['aW1n'], { type: 'object' }, 4096);
    expect(body.options).toEqual({ temperature: 0, num_ctx: 32_768, num_predict: 4096 });
    expect(body).toMatchObject({ model: 'qwen2.5vl:7b', stream: true, format: { type: 'object' } });
    expect(body.messages).toEqual([
      { role: 'system', content: 'system' },
      { role: 'user', content: 'text', images: ['aW1n'] },
    ]);
  });
});

describe('collectChat', () => {
  it("joins a streamed answer's pieces", () => {
    const stream = ['{"message":{"content":"{\\"sh"},"done":false}', '{"message":{"content":"ows\\": \\"worn\\"}"},"done":false}', '{"message":{"content":""},"done":true,"done_reason":"stop"}', ''].join('\n');
    expect(collectChat(stream)).toEqual({ content: '{"shows": "worn"}', cutOff: false });
  });

  it('says when the answer was cut off at the length cap', () => {
    const stream = '{"message":{"content":"{\\"a\\": ["},"done":false}\n{"done":true,"done_reason":"length"}\n';
    expect(collectChat(stream)).toEqual({ content: '{"a": [', cutOff: true });
  });

  it("throws Ollama's error when one comes mid-stream", () => {
    expect(() => collectChat('{"error":"model ran out of memory"}\n')).toThrow('model ran out of memory');
  });
});

describe('worthTagging', () => {
  it('never asks about an icon: an SVG, or a picture under 400 px on a side', () => {
    expect(worthTagging({ format: 'svg', width: 1200, height: 1200 })).toBe(false);
    expect(worthTagging({ format: 'png', width: 71, height: 71 })).toBe(false);
    expect(worthTagging({ format: 'jpeg', width: 1600, height: 399 })).toBe(false);
    expect(worthTagging({ format: 'jpeg' })).toBe(false);
  });

  it('asks about a product photo', () => {
    expect(worthTagging({ format: 'jpeg', width: 1500, height: 2000 })).toBe(true);
    expect(worthTagging({ format: 'webp', width: 400, height: 400 })).toBe(true);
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

describe('finishedAnswer', () => {
  it('is the answer when the reply finished', () => {
    expect(finishedAnswer('{"message":{"content":"{}"},"done":true,"done_reason":"stop"}\n')).toBe('{}');
  });

  it('fails a reply cut off at the length cap, so the read is marked failed rather than saved as used', () => {
    expect(() => finishedAnswer('{"message":{"content":"{\\"a\\": ["}}\n{"done":true,"done_reason":"length"}\n')).toThrow('cut off');
  });
});
