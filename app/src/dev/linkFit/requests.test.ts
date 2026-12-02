import { describe, expect, it } from 'vitest';
import { ALLOWED_KEYS, checkRequest, cutCacheExtra, isLoopback } from './requests';

describe('isLoopback', () => {
  it('lets only this laptop in', () => {
    for (const a of ['127.0.0.1', '::1', '::ffff:127.0.0.1']) expect(isLoopback(a)).toBe(true);
    for (const a of ['192.168.1.20', '::ffff:192.168.1.20', '10.0.0.5', undefined]) expect(isLoopback(a)).toBe(false);
  });
});

describe('checkRequest', () => {
  it('accepts a read with just a link', () => {
    expect(checkRequest('read', { url: 'https://x.com/p' })).toEqual({ ok: true, body: { url: 'https://x.com/p' } });
  });

  it('refuses any other key, naming it (the body never leaves the laptop)', () => {
    const r = checkRequest('read', { url: 'https://x.com/p', height: 170 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('height');
  });

  it('needs every allowed key of the route', () => {
    expect(checkRequest('photo', { url: 'https://x.com/p' }).ok).toBe(false);
    expect(checkRequest('photo', { url: 'https://x.com/p', photoUrl: 'https://x.com/a.jpg' }).ok).toBe(true);
  });

  it('only takes https links', () => {
    expect(checkRequest('read', { url: 'http://x.com/p' }).ok).toBe(false);
    expect(checkRequest('read', { url: 'file:///etc/passwd' }).ok).toBe(false);
    expect(checkRequest('photo', { url: 'https://x.com/p', photoUrl: 'javascript:alert(1)' }).ok).toBe(false);
    expect(checkRequest('read', { url: 'not a link' }).ok).toBe(false);
  });

  it('accepts a tags request with just a link, nothing else', () => {
    expect(checkRequest('tags', { url: 'https://x.com/p' })).toEqual({ ok: true, body: { url: 'https://x.com/p' } });
    expect(checkRequest('tags', { url: 'https://x.com/p', colour: 'Red' }).ok).toBe(false);
  });

  it('refuses a body that is not an object', () => {
    expect(checkRequest('read', null).ok).toBe(false);
    expect(checkRequest('read', ['https://x.com/p']).ok).toBe(false);
  });

  const entry = {
    at: '2026-11-30T12:00:00.000Z',
    url: 'https://x.com/p',
    brand: 'X',
    found: 'product',
    shape: 'real',
    photo: 'shirt-alone',
    blocked: false,
    result: 'looked right',
    note: '',
    answerKeyMismatches: null,
    readBy: 'code',
  };

  it('takes a run warped from a model photo, with how much was filled in', () => {
    expect(checkRequest('log', { entry: { ...entry, photo: 'from-model', filledPct: 6.2 } }).ok).toBe(true);
    expect(checkRequest('log', { entry: { ...entry, filledPct: null } }).ok).toBe(true);
    expect(checkRequest('log', { entry }).ok).toBe(true); // lines from before have none
    expect(checkRequest('log', { entry: { ...entry, filledPct: '6' } }).ok).toBe(false);
    expect(checkRequest('log', { entry: { ...entry, filledPct: 140 } }).ok).toBe(false);
  });

  it("takes a run where Ryo warped a photo whose colour wasn't confirmed", () => {
    expect(checkRequest('log', { entry: { ...entry, photo: 'colour-unconfirmed' } }).ok).toBe(true);
  });

  it('takes a whole run-log entry as an object', () => {
    expect(checkRequest('log', { entry }).ok).toBe(true);
    expect(checkRequest('log', { entry: { ...entry, answerKeyMismatches: 2 } }).ok).toBe(true);
    expect(checkRequest('log', { entry: 'x' }).ok).toBe(false);
  });

  it('takes a forced photo and who read the page (or nobody)', () => {
    expect(checkRequest('log', { entry: { ...entry, photo: 'forced' } }).ok).toBe(true);
    expect(checkRequest('log', { entry: { ...entry, readBy: 'local-model' } }).ok).toBe(true);
    expect(checkRequest('log', { entry: { ...entry, readBy: null } }).ok).toBe(true);
    expect(checkRequest('log', { entry: { ...entry, readBy: 'gpt' } }).ok).toBe(false);
  });

  it('refuses a log entry missing a field, so the run log never draws a broken row', () => {
    const { at: _at, ...noTime } = entry;
    const r = checkRequest('log', { entry: noTime });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('at');
  });

  it('refuses a log entry whose values have the wrong type or an unknown choice', () => {
    expect(checkRequest('log', { entry: { ...entry, at: 5 } }).ok).toBe(false);
    expect(checkRequest('log', { entry: { ...entry, blocked: 'no' } }).ok).toBe(false);
    expect(checkRequest('log', { entry: { ...entry, result: 'great' } }).ok).toBe(false);
    expect(checkRequest('log', { entry: { ...entry, found: 'maybe' } }).ok).toBe(false);
    expect(checkRequest('log', { entry: { ...entry, answerKeyMismatches: '2' } }).ok).toBe(false);
  });

  it('refuses a log entry carrying anything but the run-log fields', () => {
    const r = checkRequest('log', { entry: { ...entry, heightCm: 170 } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('heightCm');
  });

  it('lists the allowed keys per route', () => {
    expect(ALLOWED_KEYS).toEqual({
      read: ['url'],
      photo: ['url', 'photoUrl'],
      'model-photo': ['url', 'photoUrl'],
      log: ['entry'],
      'answer-key': ['url'],
      tags: ['url'],
    });
  });

  it('takes a model photo to cut the top out of: the link and the photo, nothing else', () => {
    const body = { url: 'https://x.com/p', photoUrl: 'https://x.com/worn.jpg' };
    expect(checkRequest('model-photo', body)).toEqual({ ok: true, body });
    expect(checkRequest('model-photo', { ...body, weightKg: 60 }).ok).toBe(false);
    expect(checkRequest('model-photo', { url: 'https://x.com/p' }).ok).toBe(false);
  });
});

describe('cutCacheExtra', () => {
  it("keeps a model photo's cut-out apart from the same photo's whole-photo cut-out", () => {
    const photo = 'https://x.com/worn.jpg';
    expect(cutCacheExtra('model-photo', photo)).not.toBe(cutCacheExtra('photo', photo));
  });

  it("leaves the photo route's key as it was, so old cut-outs still open", () => {
    expect(cutCacheExtra('photo', 'https://x.com/a.jpg')).toBe('https://x.com/a.jpg');
    expect(cutCacheExtra('model-photo', 'https://x.com/a.jpg')).toBe('model-v2:https://x.com/a.jpg');
  });
});
