import { CHECK_TEXT } from '@choudo/core/ui-logic/checkText';
import { followUpUrl } from '../../links/forms';
import { FIT_FOLLOWUP_FORM } from '../../links/service';
import { track } from '../analytics';

/**
 * "Buying this? We'll ask how it fits": the fit follow-up form, prefilled with only the product's
 * cleaned link and the size Choudo suggests (never body numbers). Nothing without the form's address.
 */
export function FollowUpLink({ productUrl, suggestedSize }: { productUrl: string; suggestedSize: string | null }) {
  if (FIT_FOLLOWUP_FORM === null) return null;
  return (
    <a
      className="button button--outline button--small check-result__followup"
      href={followUpUrl(FIT_FOLLOWUP_FORM, productUrl, suggestedSize)}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="fit-followup"
      onClick={() => track('fit-followup-opened')}
    >
      {CHECK_TEXT.followUp}
    </a>
  );
}
