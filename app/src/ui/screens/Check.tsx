import { useState } from 'react';
import type { BodyModel, BodyType } from '@choudo/core/domain/body';
import type { PreferenceSpec } from '@choudo/core/domain/fit';
import type { Garment } from '@choudo/core/domain/garments';
import { BODY_CHARTS, type BrandProduct } from '@choudo/core/domain/links';
import type { BodyRecord, ShopBody } from '@choudo/core/domain/sizes';
import { bodyChartText, brandText, canRetry, CHECK_TEXT, checkErrorText, checkFieldText } from '@choudo/core/ui-logic/checkText';
import type { ReadyFetched } from '@choudo/core/ui-logic/state/fetched';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { ZARA_ON_WEB } from '../../links/service';
import type { CheckState } from '../../links/useLinkCheck';
import { GarmentIcon } from '../components/GarmentIcon';
import { WaitlistLink } from '../components/WaitlistLink';
import { Wordmark } from '../components/Wordmark';
import { BodyChartCard } from './check/BodyChartCard';
import { ResultCard } from './check/ResultCard';
import './Check.css';

export interface CheckProps {
  /** What she told us, and saving an answer given here. */
  record: BodyRecord;
  onRecordChange: (record: BodyRecord) => void;
  /** What the fit engine goes by, or null without a height: a Uniqlo or Zara result asks for it. */
  model: BodyModel | null;
  /** What a brand's chart goes by. */
  shop: ShopBody;
  preference: PreferenceSpec;
  units: UnitSystem;
  hasFitReference: boolean;
  state: CheckState;
  /** The latest fetched products, newest first (at most RECENT_CHECKS). */
  recent: readonly ReadyFetched[];
  onCheck: (text: string) => void;
  onRetry: () => void;
  onOpenRecent: (garmentId: string) => void;
  /** Whose piece it is, when the link doesn't say. */
  onTell: (sizing: BodyType) => void;
  /** Wear it in the Fitting room in this size, then go there. */
  onTryOn: (garment: Garment, size: string) => void;
  onEditBody: () => void;
  /** A colour chip: store the checked product in that colour. */
  onColor: (garmentId: string, colorCode: string) => void;
  /** The brand products a pasted link may be one of, and "These fit you better" picks from. */
  candidates: readonly BrandProduct[];
  onOpenItem: (item: Garment | BrandProduct) => void;
  /** Test mode: the measuring tape, as on the item page. */
  showTape: boolean;
  /** Test mode only: hosts of pasted links Choudo couldn't read. */
  unsupportedHosts?: readonly string[];
}

/**
 * The Check tab (the phone's CheckScreen): paste a Uniqlo US product link
 * (and Zara US with ZARA_ON_WEB; without it a Zara link points to the iPhone app), or a Princess Polly
 * US or Edikted one (answered from the brand's body chart), see the size to buy, why, and how far to trust it. Loading and errors show inline,
 * under the field. Enter in the field checks.
 */
export function Check({
  record,
  onRecordChange,
  model,
  shop,
  preference,
  units,
  hasFitReference,
  state,
  recent,
  onCheck,
  onRetry,
  onOpenRecent,
  onTell,
  onTryOn,
  onEditBody,
  onColor,
  candidates,
  onOpenItem,
  showTape,
  unsupportedHosts,
}: CheckProps) {
  const [text, setText] = useState('');
  const loading = state.kind === 'loading';
  const shownId = state.kind === 'result' ? state.fetched.garment.id : null;
  const others = recent.filter((r) => r.garment.id !== shownId);
  const reads = { zara: ZARA_ON_WEB, bodyCharts: true };
  const fieldText = checkFieldText(reads);

  return (
    <main className="check">
      <header>
        <Wordmark />
        <h1 className="visually-hidden">{CHECK_TEXT.title}</h1>
      </header>

      <form
        className="check__form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!loading) onCheck(text);
        }}
      >
        <label htmlFor="check-link">{CHECK_TEXT.fieldLabel}</label>
        <div className="check__field">
          <input
            id="check-link"
            type="url"
            inputMode="url"
            enterKeyHint="go"
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            placeholder={fieldText.field}
            aria-describedby="check-scope"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button type="submit" aria-disabled={loading}>
            {CHECK_TEXT.submit}
          </button>
        </div>
        <p id="check-scope" className="check__scope">{fieldText.scope}</p>
      </form>

      <WaitlistLink className="check__waitlist" />

      <div aria-live="polite" className="check__status">
        {state.kind === 'loading' && <p data-testid="check-loading">{brandText(state.brand).loading}</p>}
        {state.kind === 'error' && (
          <div className="check__error" data-testid="check-error">
            <p role="alert">{state.chart ? bodyChartText(BODY_CHARTS[state.chart]).noLink : checkErrorText(state.error, state.brand, reads)}</p>
            {canRetry(state.error) && (
              <button type="button" className="button button--outline button--small" onClick={onRetry}>
                {CHECK_TEXT.retry}
              </button>
            )}
          </div>
        )}
      </div>

      {state.kind === 'result' && (
        <ResultCard
          key={state.fetched.garment.id}
          fetched={state.fetched}
          model={model}
          record={record}
          onRecordChange={onRecordChange}
          preference={preference}
          units={units}
          hasFitReference={hasFitReference}
          onTryOn={onTryOn}
          onEditBody={onEditBody}
          onColor={(code) => onColor(state.fetched.garment.id, code)}
        />
      )}

      {state.kind === 'body-chart' && (
        <BodyChartCard
          key={state.link.url}
          link={state.link}
          told={state.told}
          onTell={onTell}
          record={record}
          shop={shop}
          units={units}
          onRecordChange={onRecordChange}
          candidates={candidates}
          onOpenItem={onOpenItem}
          onEditBody={onEditBody}
          showTape={showTape}
        />
      )}

      {others.length > 0 && (
        <section className="check__recent" aria-labelledby="check-recent-title" data-testid="check-recent">
          <h2 id="check-recent-title">{CHECK_TEXT.recent}</h2>
          <ul>
            {others.map((r) => (
              <li key={r.garment.id}>
                <button
                  type="button"
                  className="check__recent-row"
                  aria-label={`${r.garment.brand} ${r.garment.name}`}
                  onClick={() => onOpenRecent(r.garment.id)}
                >
                  <span className="check__recent-icon">
                    <GarmentIcon garment={r.garment} />
                  </span>
                  <span className="check__recent-text">
                    <span className="check__recent-name">{r.garment.name}</span>
                    <span className="check__recent-meta">
                      {r.product.priceText ? `${r.garment.brand} · ${r.product.priceText}` : r.garment.brand}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {unsupportedHosts && unsupportedHosts.length > 0 && (
        <p className="check__hosts" data-testid="unsupported-hosts">
          {CHECK_TEXT.unsupportedHosts}: {unsupportedHosts.join(', ')}
        </p>
      )}
    </main>
  );
}
