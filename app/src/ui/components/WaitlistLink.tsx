import { CHECK_TEXT } from '@choudo/core/ui-logic/checkText';
import { WAITLIST_FORM } from '../../links/service';
import { track } from '../analytics';

/** "Get the iPhone app when it's out": the waitlist form in a new tab, or nothing without one. */
export function WaitlistLink({ className = 'button button--outline button--small' }: { className?: string }) {
  if (WAITLIST_FORM === null) return null;
  return (
    <a className={className} href={WAITLIST_FORM} target="_blank" rel="noopener noreferrer" onClick={() => track('waitlist-opened')}>
      {CHECK_TEXT.waitlist}
    </a>
  );
}
