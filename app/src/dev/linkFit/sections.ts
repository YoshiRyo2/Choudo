/**
 * Closed page sections ("Details", "Size & Fit") that may hold a garment's
 * measurements, chosen in plain code so openPage.ts opens them before reading the
 * page's text. Only a <summary> or a control that says it's closed
 * (aria-expanded="false") with a section's label is opened: never a link, never
 * "Add to Bag" or any other button.
 */

export const SECTION_LABEL = /^(details|product details|fit information|fit|size & fit|size and fit|fit & size|measurements|garment measurements|description)$/i;

/** One control as the page shows it: its tag, its text, its aria-expanded and the href it (or a link around it) has. */
export interface SectionControl {
  tag: string;
  text: string;
  expanded: string | null;
  href: string | null;
}

const tidy = (text: string) => text.replace(/\s+/g, ' ').trim();

/** The indexes of the controls to click open. */
export function sectionsToOpen(controls: SectionControl[]): number[] {
  return controls.flatMap((c, i) => {
    if (c.href !== null || !SECTION_LABEL.test(tidy(c.text))) return [];
    return c.tag.toLowerCase() === 'summary' || c.expanded === 'false' ? [i] : [];
  });
}
