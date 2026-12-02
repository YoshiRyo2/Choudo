import { describe, expect, it } from 'vitest';
import { SECTION_LABEL, sectionsToOpen } from './sections';

const control = (tag: string, text: string, expanded: string | null, href: string | null, submits = false) => ({ tag, text, expanded, href, submits });

describe('sectionsToOpen', () => {
  it('opens closed sections with a measurement label, never a link or Add to Bag', () => {
    expect(
      sectionsToOpen([
        control('summary', 'Fit Information', null, null),
        control('button', 'Add to Bag', 'false', null),
        control('a', 'Details', 'false', '/x'),
        control('button', 'Size & Fit', 'false', null),
        control('button', 'Description', 'true', null),
      ]),
    ).toEqual([0, 3]);
  });

  it('reads the label tidied: spaces and case', () => {
    expect(sectionsToOpen([control('button', '  Product\n  details ', 'false', null), control('summary', 'MEASUREMENTS', 'false', null)])).toEqual([0, 1]);
  });

  it('never opens a control inside a link, nor one whose label only contains a section word', () => {
    expect(sectionsToOpen([control('summary', 'Details', null, '/products/other'), control('button', 'Details and returns policy', 'false', null)])).toEqual([]);
  });

  it('never clicks a button with no aria-expanded state', () => {
    expect(sectionsToOpen([control('button', 'Details', null, null)])).toEqual([]);
  });

  it('knows every label the plan lists', () => {
    for (const label of ['details', 'product details', 'fit information', 'fit', 'size & fit', 'size and fit', 'fit & size', 'measurements', 'garment measurements', 'description']) {
      expect(SECTION_LABEL.test(label)).toBe(true);
    }
  });

  it("never clicks a summary whose details are already open (the click would close them)", () => {
    expect(sectionsToOpen([control('summary', 'Description', 'true', null), control('summary', 'Details', 'false', null)])).toEqual([1]);
  });

  it('never clicks a button that submits a form (the product form: Add to Bag)', () => {
    expect(sectionsToOpen([control('button', 'Details', 'false', null, true)])).toEqual([]);
  });
});
