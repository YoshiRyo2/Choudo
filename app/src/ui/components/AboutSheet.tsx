import { CHECK_TEXT } from '@choudo/core/ui-logic/checkText';
import { Sheet } from './Sheet';
import { WaitlistLink } from './WaitlistLink';
import './AboutSheet.css';

/** What Choudo is, that the user's data stays on this device, and what is counted. */
export function AboutSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="About Choudo" onClose={onClose}>
      <div className="about">
        <p>
          Choudo shows how each size of a shirt or pair of pants would fit you before you buy. Enter your height
          and weight, and it compares each size’s real measurements, from the brand’s size chart, with yours, zone
          by zone, in centimetres.
        </p>
        <p>{CHECK_TEXT.betaLine}</p>
        <p>
          <WaitlistLink />
        </p>
        <h3>Your data stays on this device</h3>
        <p>
          There’s no account and none of it is uploaded: your body, likes, folders and outfits are saved in this
          browser only. Clearing the site’s data removes them.
        </p>
        <p>
          When you check a Uniqlo link, the link’s product code is sent to Choudo’s fetch service, which asks
          Uniqlo for that product’s size chart. Your measurements are never sent, and the service keeps no logs of
          what you check. Zara links work in the iPhone app for now.
        </p>
        <p>
          The waitlist and the “how it fits” follow-up are Google Forms that open in a new tab. Nothing goes to
          Google until you send the form; the follow-up comes filled in with only the product’s link and the size
          Choudo suggested.
        </p>
        <p>
          We count anonymous visits, and which screens are opened, with GoatCounter. When a link is from a shop
          Choudo can’t read yet, we count which shop it is, never the link. No cookies, and never your
          measurements, sizes or the clothes you pick.
        </p>
        <p>
          <a href="privacy.html">Privacy policy</a>
        </p>
        <p className="about__disclosure">Affiliate disclosure: to come.</p>
      </div>
    </Sheet>
  );
}
