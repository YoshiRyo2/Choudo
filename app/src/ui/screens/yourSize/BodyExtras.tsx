/** What the height page and the men's form have at their foot when editing. */
export interface BodyExtrasProps {
  /** The tee or style other tops are judged against. */
  reference: {
    line: string;
    isSet: boolean;
    onChange: () => void;
    onRemove: () => void;
  };
  onAbout: () => void;
  /** The hidden switch for fit tests, in development only. */
  testMode?: { on: boolean; onChange: (on: boolean) => void };
}

export function BodyExtras({ reference, onAbout, testMode }: BodyExtrasProps) {
  return (
    <div className="body-extras">
      <section aria-labelledby="fit-reference">
        <h2 id="fit-reference">Your fit reference</h2>
        <p>{reference.line}</p>
        <div className="body-extras__actions">
          <button type="button" className="your-size__link" onClick={reference.onChange}>
            {reference.isSet ? 'Change' : 'Add a tee you like'}
          </button>
          {reference.isSet && (
            <button type="button" className="your-size__link" onClick={reference.onRemove}>
              Remove
            </button>
          )}
        </div>
      </section>
      <button type="button" className="your-size__link" onClick={onAbout}>
        About Choudo
      </button>
      {/* Dev only: the build drops this switch (see ui/devTools.ts). */}
      {import.meta.env.DEV && testMode && (
        <label className="body-extras__testers">
          <input type="checkbox" checked={testMode.on} onChange={(e) => testMode.onChange(e.target.checked)} />
          Test mode: record how clothes really fit, and download the results
        </label>
      )}
    </div>
  );
}
