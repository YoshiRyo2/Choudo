import { useState } from 'react';

/**
 * Dev only (/dev/link-fit): paste a top's product link from almost any brand and see
 * its own photo on the mannequin at every size sold. Never built.
 */
export function LinkFitPage() {
  const [link, setLink] = useState('');
  return (
    <main className="linkfit">
      <h1>Link-fit test</h1>
      <p className="linkfit-note">Dev only. The link goes to the brand and to Claude; your body stays on this laptop.</p>
      <form className="linkfit-link" onSubmit={(e) => e.preventDefault()}>
        <input
          type="url"
          aria-label="Product link"
          placeholder="Paste a product link (a top, any brand)"
          value={link}
          onChange={(e) => setLink(e.target.value)}
        />
        <button type="submit">Read</button>
      </form>
    </main>
  );
}
