import { afterEach, describe, expect, it, vi } from 'vitest';
import { answerKey, cutModelPhoto, cutOut, logRun, readLink, runLog, tags } from './api';
import { NOT_RUNNING } from './labels';
import { ALLOWED_KEYS, checkRequest } from './requests';

function mockFetch() {
  const calls: { url: string; body: string }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: String(init?.body ?? '') });
      return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
    }),
  );
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('api', () => {
  it('posts exactly the link to read', async () => {
    const calls = mockFetch();
    await readLink('https://x.com/p');
    expect(calls).toEqual([{ url: '/__dev/link-fit/read', body: '{"url":"https://x.com/p"}' }]);
  });

  it('asks for a fresh read with ?fresh=1, same body', async () => {
    const calls = mockFetch();
    await readLink('https://x.com/p', true);
    expect(calls[0]).toEqual({ url: '/__dev/link-fit/read?fresh=1', body: '{"url":"https://x.com/p"}' });
  });

  it('posts exactly the link and the photo to cut the top out of', async () => {
    const calls = mockFetch();
    await cutModelPhoto('https://x.com/p', 'https://x.com/worn.jpg');
    expect(calls).toEqual([{ url: '/__dev/link-fit/model-photo', body: '{"url":"https://x.com/p","photoUrl":"https://x.com/worn.jpg"}' }]);
  });

  it('sends only each route\'s allowed keys, never the body', async () => {
    const calls = mockFetch();
    await cutOut('https://x.com/p', 'https://x.com/a.jpg');
    await answerKey('https://x.com/p');
    await logRun({
      at: '2026-11-30T10:00:00Z',
      url: 'https://x.com/p',
      brand: 'B',
      found: 'product',
      shape: 'real',
      photo: 'shirt-alone',
      blocked: false,
      result: 'looked right',
      note: '',
      answerKeyMismatches: null,
      readBy: 'code',
    });
    const routes = ['photo', 'answer-key', 'log'] as const;
    calls.forEach((c, i) => {
      const body = JSON.parse(c.body) as Record<string, unknown>;
      expect(Object.keys(body).sort()).toEqual([...ALLOWED_KEYS[routes[i]!]].sort());
      expect(checkRequest(routes[i]!, body).ok).toBe(true);
      expect(c.body).not.toMatch(/height|weight|chest|waist|hips|inseam|bust/i);
    });
  });
});

describe('api, when the dev server has no link-fit reader', () => {
  const answer = (status: number, body = '') => vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status })));

  it('says the reader is not running on a 404, in plain words, instead of throwing', async () => {
    answer(404);
    expect(await readLink('https://x.com/p')).toEqual({ ok: false, reason: 'error', message: NOT_RUNNING });
    expect(NOT_RUNNING).toBe("The link-fit reader isn't running on this dev server. Stop every npm run dev, start one, and reload.");
    expect(await tags('https://x.com/p')).toEqual({ ok: false, reason: 'error', message: NOT_RUNNING });
    expect(await runLog()).toEqual({ ok: false, reason: 'error', message: NOT_RUNNING });
  });

  it('names any other status that came back without a reply', async () => {
    answer(500);
    expect(await readLink('https://x.com/p')).toEqual({ ok: false, reason: 'error', message: 'The dev server answered 500 without a reply.' });
    answer(502, '<html>Bad gateway</html>');
    expect(await runLog()).toEqual({ ok: false, reason: 'error', message: 'The dev server answered 502 without a reply.' });
  });
});
