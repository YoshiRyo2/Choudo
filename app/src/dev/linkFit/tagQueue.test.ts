import { describe, expect, it, vi } from 'vitest';
import type { RawRead } from './recheck';
import { keepTagging, MAX_TAGGED, READ_FIRST, TAGS_PER_CALL, tagSome, toTag, withTags } from './tagQueue';
import { garmentRead } from './testReads';
import type { ReaderOutput } from './types';

const img = (n: number) => `https://img.example/${n}.jpg`;

function saved(photos: ReaderOutput['photos'], pagePhotos: string[]): RawRead {
  const raw: ReaderOutput = { ...garmentRead({ photos }), chart: null, garmentSample: null };
  return { raw, checkText: '', photos: pagePhotos, readBy: 'code', localModel: 'not-needed' };
}

describe('toTag', () => {
  it("lists a reader's untagged photos first, then the page's other photos", () => {
    const s = saved([{ url: img(1), shows: 'other', view: 'front', colour: null }], [img(2), img(1), img(3)]);
    expect(toTag(s, {})).toEqual([img(1), img(2), img(3)]);
  });

  it('skips photos a reader already classified (Uniqlo) and photos already tagged', () => {
    const s = saved(
      [
        { url: img(1), shows: 'worn', view: 'front', colour: 'Black' },
        { url: img(2), shows: 'shirt-alone', view: 'front', colour: null },
        { url: img(3), shows: 'other', view: 'other', colour: null },
      ],
      [img(1), img(2), img(3), img(4), img(5)],
    );
    expect(toTag(s, { [img(4)]: 'worn' })).toEqual([img(3), img(5)]);
  });

  it(`tags at most ${MAX_TAGGED} photos of a read in all`, () => {
    const many = Array.from({ length: 30 }, (_, i) => img(i));
    expect(toTag(saved([], many))).toHaveLength(MAX_TAGGED);
    const kept = Object.fromEntries(many.slice(0, 10).map((u) => [u, 'other' as const]));
    // Ten of the first twelve are done: two are left, never the thirteenth.
    expect(toTag(saved([], many), kept)).toEqual([img(10), img(11)]);
  });

  it('tags a few per call', () => {
    expect(TAGS_PER_CALL).toBe(3);
  });
});

describe('withTags', () => {
  const read = garmentRead({
    photos: [
      { url: img(1), shows: 'worn', view: 'front', colour: 'Black' },
      { url: img(2), shows: 'other', view: 'back', colour: 'Black' },
    ],
  });

  it("never overrides a reader's own tag", () => {
    const r = withTags(read, { [img(1)]: 'shirt-alone' });
    expect(r.photos[0]!.shows).toBe('worn');
  });

  it("gives an untagged photo its tag and keeps the rest of it", () => {
    const r = withTags(read, { [img(2)]: 'shirt-alone' });
    expect(r.photos[1]).toEqual({ url: img(2), shows: 'shirt-alone', view: 'back', colour: 'Black' });
  });

  it("adds a tagged page photo the reader didn't list, unless it's other", () => {
    const r = withTags(read, { [img(3)]: 'shirt-alone', [img(4)]: 'other' });
    expect(r.photos.map((p) => p.url)).toEqual([img(1), img(2), img(3)]);
    expect(r.photos[2]).toEqual({ url: img(3), shows: 'shirt-alone', view: 'other', colour: null });
  });
});

describe('keepTagging', () => {
  const reply = (pending: number, tags: Record<string, 'worn'>, localModel: 'used' | 'off' = 'used') => ({ ok: true as const, tags, pending, localModel });

  it('asks again while photos are left and the last call tagged some', () => {
    expect(keepTagging(null, reply(2, { a: 'worn' }))).toBe(true);
    expect(keepTagging(reply(5, {}), reply(2, { a: 'worn' }))).toBe(true);
  });

  it('stops when none are left, the model is off, or a call made no progress', () => {
    expect(keepTagging(reply(2, { a: 'worn' }), reply(0, { a: 'worn', b: 'worn' }))).toBe(false);
    expect(keepTagging(null, reply(5, {}, 'off'))).toBe(false);
    expect(keepTagging(reply(2, { a: 'worn' }), reply(2, { a: 'worn' }))).toBe(false);
  });
});

describe('tagSome (the tags route)', () => {
  const page = Array.from({ length: 5 }, (_, i) => img(i));
  const deps = (up: boolean) => ({
    modelUp: vi.fn(async () => up),
    tag: vi.fn(async (urls: string[]) => Object.fromEntries(urls.map((u) => [u, 'worn' as const]))),
    save: vi.fn(async () => {}),
  });

  it('says to read the link first when there is no saved read (cache cleared, server restarted)', async () => {
    const d = deps(true);
    expect(await tagSome(null, {}, d)).toEqual({ ok: false, reason: 'error', message: 'Read this link first.' });
    expect(READ_FIRST).toBe('Read this link first.');
    expect(d.tag).not.toHaveBeenCalled();
  });

  it('tags the next few, saves them, and says how many are left', async () => {
    const d = deps(true);
    const r = await tagSome(saved([], page), { [img(0)]: 'other' }, d);
    expect(d.tag).toHaveBeenCalledWith([img(1), img(2), img(3)]);
    expect(d.save).toHaveBeenCalledTimes(1);
    expect(r).toEqual({ ok: true, tags: { [img(0)]: 'other', [img(1)]: 'worn', [img(2)]: 'worn', [img(3)]: 'worn' }, pending: 1, localModel: 'used' });
  });

  it('says the model is off and sends back what it kept, tagging nothing', async () => {
    const d = deps(false);
    const r = await tagSome(saved([], page), { [img(0)]: 'worn' }, d);
    expect(r).toEqual({ ok: true, tags: { [img(0)]: 'worn' }, pending: 4, localModel: 'off' });
    expect(d.tag).not.toHaveBeenCalled();
  });

  it("doesn't ask the model when nothing is left", async () => {
    const d = deps(true);
    const kept = Object.fromEntries(page.map((u) => [u, 'worn' as const]));
    expect(await tagSome(saved([], page), kept, d)).toEqual({ ok: true, tags: kept, pending: 0, localModel: 'used' });
    expect(d.modelUp).not.toHaveBeenCalled();
  });
});
