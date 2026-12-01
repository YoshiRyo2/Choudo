/**
 * Closed page sections ("Details", "Size & Fit") that may hold a garment's
 * measurements, chosen in plain code so openPage.ts opens them before reading the
 * page's text. Only a <summary> or a control that says it's closed
 * (aria-expanded="false") with a section's label is opened: never a link, never a
 * button that submits a form, never "Add to Bag" or any other button. A <summary>
 * whose <details> is already open is left alone (a click would close it).
 */

export const SECTION_LABEL = /^(details|product details|fit information|fit|size & fit|size and fit|fit & size|measurements|garment measurements|description)$/i;

/**
 * One control as the page shows it: its tag, its text, whether it's open
 * (aria-expanded; for a <summary>, its <details>' open as 'true' / 'false'), the href
 * it (or a link around it) has, and whether a click submits a form.
 */
export interface SectionControl {
  tag: string;
  text: string;
  expanded: string | null;
  href: string | null;
  submits: boolean;
}

const tidy = (text: string) => text.replace(/\s+/g, ' ').trim();

/** The indexes of the controls to click open. */
export function sectionsToOpen(controls: SectionControl[]): number[] {
  return controls.flatMap((c, i) => {
    if (c.href !== null || c.submits || !SECTION_LABEL.test(tidy(c.text))) return [];
    return (c.tag.toLowerCase() === 'summary' && c.expanded !== 'true') || c.expanded === 'false' ? [i] : [];
  });
}
