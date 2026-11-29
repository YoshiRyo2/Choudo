import { CHECK_TEXT } from '@choudo/core/ui-logic/checkText';

/** "Beta": ink on peach, at the top of the Check tab and beside the wordmark. */
export function BetaTag() {
  return (
    <span className="beta-tag" data-testid="beta-tag">
      {CHECK_TEXT.beta}
    </span>
  );
}
