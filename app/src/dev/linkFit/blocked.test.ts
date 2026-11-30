import { describe, expect, it } from 'vitest';
import { blockedError, looksBlocked, siteName } from './readerPrompt';

const longProduct = `Crew Neck T-Shirt. ${'Soft cotton jersey, a regular fit with a ribbed crew neck. '.repeat(20)} Size guide. Footer: protected by reCAPTCHA.`;

describe('looksBlocked', () => {
  it('is true for a 403, 429 or 503', () => {
    expect(looksBlocked({ status: 403, title: 'Crew Tee', text: longProduct })).toBe(true);
    expect(looksBlocked({ status: 429, title: '', text: '' })).toBe(true);
    expect(looksBlocked({ status: 503, title: '', text: '' })).toBe(true);
  });

  it('is true for a short "Access Denied" or robot check page', () => {
    expect(looksBlocked({ status: 200, title: 'Access Denied', text: "You don't have permission to access this page." })).toBe(true);
    expect(looksBlocked({ status: 200, title: 'Shop', text: 'Pardon Our Interruption. Please verify you are human.' })).toBe(true);
  });

  it('is false for a long product page that mentions a captcha in its footer', () => {
    expect(looksBlocked({ status: 200, title: 'Crew Neck T-Shirt', text: longProduct })).toBe(false);
  });

  it('is false for an ordinary short page with no blocking words', () => {
    expect(looksBlocked({ status: 200, title: 'Tee', text: 'Tee. $20.' })).toBe(false);
  });
});

describe('blockedError', () => {
  it('reads a dropped or refused connection as a block', () => {
    expect(blockedError('page.goto: net::ERR_HTTP2_PROTOCOL_ERROR at https://www.zara.com/x')).toBe(true);
    expect(blockedError('net::ERR_CONNECTION_RESET')).toBe(true);
    expect(blockedError('net::ERR_NAME_NOT_RESOLVED')).toBe(false);
    expect(blockedError('Timeout 30000ms exceeded.')).toBe(false);
  });
});

describe('siteName', () => {
  it('names the shop by its host, without www', () => {
    expect(siteName('https://www.uniqlo.com/us/en/products/E424873-000')).toBe('uniqlo.com');
    expect(siteName('https://us.princesspolly.com/products/x')).toBe('us.princesspolly.com');
    expect(siteName('not a link')).toBe('this shop');
  });
});
