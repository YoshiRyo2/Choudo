import { describe, expect, it } from 'vitest';
import { followUpUrl } from './forms';
import { FIT_FOLLOWUP_FORM } from './service';

const FORM = { url: 'https://docs.google.com/forms/d/e/x/viewform', linkEntry: 'entry.1', sizeEntry: 'entry.2' };

describe('followUpUrl', () => {
  it('prefills only the product link and the suggested size', () => {
    const url = new URL(followUpUrl(FORM, 'https://www.uniqlo.com/us/en/products/E424873-000/00', 'M'));
    expect(`${url.origin}${url.pathname}`).toBe(FORM.url);
    expect([...url.searchParams]).toEqual([
      ['usp', 'pp_url'],
      ['entry.1', 'https://www.uniqlo.com/us/en/products/E424873-000/00'],
      ['entry.2', 'M'],
    ]);
  });

  it('drops the link’s query and fragment, and encodes a label with spaces as it is', () => {
    const url = new URL(followUpUrl(FORM, 'https://us.princesspolly.com/products/lucia?variant=9#reviews', 'US 4'));
    expect(url.searchParams.get('entry.1')).toBe('https://us.princesspolly.com/products/lucia');
    expect(url.searchParams.get('entry.2')).toBe('US 4');
  });

  it('leaves the size out when Choudo has none to suggest', () => {
    const url = new URL(followUpUrl(FORM, 'https://www.uniqlo.com/us/en/products/E424873-000', null));
    expect([...url.searchParams.keys()]).toEqual(['usp', 'entry.1']);
  });

  it('uses the real form’s two entries', () => {
    expect(FIT_FOLLOWUP_FORM).not.toBeNull();
    const url = new URL(followUpUrl(FIT_FOLLOWUP_FORM!, 'https://www.uniqlo.com/us/en/products/E424873-000', 'L'));
    expect(url.hostname).toBe('docs.google.com');
    expect(url.searchParams.get('entry.1646612076')).toBe('https://www.uniqlo.com/us/en/products/E424873-000');
    expect(url.searchParams.get('entry.448297407')).toBe('L');
  });
});
