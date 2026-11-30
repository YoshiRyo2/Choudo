import { describe, expect, it } from 'vitest';
import { ALLOWED_KEYS, checkRequest, isLoopback } from './requests';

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

  it('refuses a body that is not an object', () => {
    expect(checkRequest('read', null).ok).toBe(false);
    expect(checkRequest('read', ['https://x.com/p']).ok).toBe(false);
  });

  it('takes a log entry as an object', () => {
    expect(checkRequest('log', { entry: { result: 'looked right' } }).ok).toBe(true);
    expect(checkRequest('log', { entry: 'x' }).ok).toBe(false);
  });

  it('refuses a log entry carrying anything but the run-log fields', () => {
    const r = checkRequest('log', { entry: { result: 'looked right', heightCm: 170 } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('heightCm');
  });

  it('lists the allowed keys per route', () => {
    expect(ALLOWED_KEYS).toEqual({ read: ['url'], photo: ['url', 'photoUrl'], log: ['entry'], 'answer-key': ['url'] });
  });
});
