import type { FIT_FOLLOWUP_FORM } from './service';

type FollowUpForm = NonNullable<typeof FIT_FOLLOWUP_FORM>;

/**
 * The fit follow-up form prefilled with only the product's link (without its query or fragment)
 * and the size Choudo suggests (left out when there's none). Never the body, or the size being looked at.
 */
export function followUpUrl(form: FollowUpForm, productUrl: string, suggestedSize: string | null): string {
  const params = new URLSearchParams({ usp: 'pp_url', [form.linkEntry]: productUrl.split(/[?#]/)[0]! });
  if (suggestedSize !== null) params.set(form.sizeEntry, suggestedSize);
  return `${form.url}?${params.toString()}`;
}
