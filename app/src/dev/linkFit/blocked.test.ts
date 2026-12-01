import { describe, expect, it } from 'vitest';
import { blockedError, hasProductData, looksBlocked, siteName } from './readerPrompt';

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

  it('is true when the shop sent the browser to a challenge page (Shein)', () => {
    const text = 'x'.repeat(179);
    expect(looksBlocked({ status: 200, title: 'SHEIN', text, finalUrl: 'https://us.shein.com/risk/challenge?captcha_type=909' })).toBe(true);
    expect(looksBlocked({ status: 200, title: 'Tee', text: longProduct, finalUrl: 'https://shop.example/px-captcha' })).toBe(true);
  });

  it("isn't fooled by a product whose name has a challenge or captcha word in it", () => {
    expect(looksBlocked({ status: 200, title: 'Tee', text: longProduct, finalUrl: 'https://shop.example/products/challenge-tee' })).toBe(false);
    expect(looksBlocked({ status: 200, title: 'Tee', text: longProduct, finalUrl: 'https://shop.example/products/captcha-print-tee?v=1' })).toBe(false);
  });

  it('is true for a near-blank page with no product data (H&M)', () => {
    expect(looksBlocked({ status: 200, title: 'H&M', text: 'y'.repeat(67), hasProductData: false })).toBe(true);
    // Whitespace doesn't count towards the length.
    expect(looksBlocked({ status: 200, title: 'H&M', text: `${'y '.repeat(100)}${' '.repeat(500)}`, hasProductData: false })).toBe(true);
  });

  it('is false for a thin page that still has product data (an app-style shop)', () => {
    expect(looksBlocked({ status: 200, title: 'Tee', text: 'z'.repeat(120), hasProductData: true })).toBe(false);
  });

  it('keeps a long page with "captcha" in its footer readable (Princess Polly)', () => {
    const polly = `${'Princess Polly tee, relaxed fit, 100% cotton. '.repeat(213)}This site is protected by reCAPTCHA.`;
    expect(polly.length).toBeGreaterThan(9800);
    expect(looksBlocked({ status: 200, title: 'Tee', text: polly, finalUrl: 'https://us.princesspolly.com/products/x', hasProductData: true })).toBe(false);
    expect(looksBlocked({ status: 200, title: 'Tee', text: polly, finalUrl: 'https://us.princesspolly.com/products/x', hasProductData: false })).toBe(false);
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

describe('hasProductData', () => {
  it('is true for a JSON-LD Product or ProductGroup, anywhere in a graph', () => {
    expect(hasProductData({ jsonLd: [{ '@type': 'Product', name: 'Tee' }], shopify: null })).toBe(true);
    expect(hasProductData({ jsonLd: [{ '@graph': [{ '@type': 'BreadcrumbList' }, { '@type': ['ProductGroup'] }] }], shopify: null })).toBe(true);
  });

  it("is true for Shopify's product", () => {
    expect(hasProductData({ jsonLd: [], shopify: { title: 'Tee', variants: [] } })).toBe(true);
  });

  it('is false with only a breadcrumb or nothing', () => {
    expect(hasProductData({ jsonLd: [{ '@type': 'BreadcrumbList' }], shopify: null })).toBe(false);
    expect(hasProductData({ jsonLd: [], shopify: null })).toBe(false);
  });
});
