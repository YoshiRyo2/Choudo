import { afterEach, describe, expect, it, vi } from 'vitest';
import { answerKey, cutOut, logRun, readLink } from './api';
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
