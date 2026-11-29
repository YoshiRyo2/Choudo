import { useMemo, useState } from 'react';
import type { BodyModel, BodyType } from '@choudo/core/domain/body';
import {
  bodyChartAnswer,
  bodyChartName,
  BODY_CHARTS,
  PIECE_KINDS,
  pieceKindOf,
  soldSizes,
  type BodyChart,
  type BodyChartAnswer,
  type BodyMeasure,
  type BodyChartLink,
  type ChartPlace,
  type PieceKind,
} from '@choudo/core/domain/links';
import {
  BODY_CHART_TEXT,
  bodyChartBody,
  bodyChartHeadline,
  bodyChartLoose,
  bodyChartOtherRange,
  bodyChartText,
  bodyChartTrust,
  bodyChartWhy,
  measureName,
  notKindText,
  PIECE_KIND_LABEL,
} from '@choudo/core/ui-logic/checkText';
import { FollowUpLink } from '../../components/FollowUpLink';

export interface BodyChartCardProps {
  link: BodyChartLink;
  model: BodyModel;
  /** "Add your measurement" opens Edit body. */
  onEditBody: () => void;
}

/** The size a measurement's place counts toward on the row (none above the chart). */
const countsToward = (place: ChartPlace): string | null =>
  place.at === 'in' ? place.size : place.at === 'between' ? place.upper : place.at === 'below' ? place.smallest : null;

/**
 * A body-chart brand's product (Princess Polly, Edikted): the size by the brand's body chart, why in
 * the chart's own terms, how far to trust it (fair at most), and the piece's sizes with yours marked.
 * Nothing is fetched, so no photo, no drawing and no "Try it on". Give it a `key` per link.
 */
export function BodyChartCard({ link, model, onEditBody }: BodyChartCardProps) {
  const chart = BODY_CHARTS[link.chart];
  const text = bodyChartText(chart);
  const guessed = useMemo(() => pieceKindOf(link), [link]);
  const [kind, setKind] = useState<PieceKind | null>(guessed);
  const [picking, setPicking] = useState(guessed === null);
  const body = useMemo(() => bodyChartBody(model), [model]);
  const bodyType = model.measurements.bodyType;
  const answer: BodyChartAnswer | null = useMemo(() => (kind ? bodyChartAnswer(chart, link.handle, kind, body.cm) : null), [chart, link, kind, body]);
  const sizes = soldSizes(chart, link.handle).sizes;

  return (
    <section className="check-result" aria-labelledby="body-chart-name" data-testid="body-chart-result">
      <div className="check-result__product">
        <p className="check-result__brand">{chart.name}</p>
        <h2 id="body-chart-name" className="check-result__name">
          {bodyChartName(link.handle) ?? text.unnamed}
        </h2>
        {kind && !picking && (
          <p className="check-result__meta">
            {PIECE_KIND_LABEL[kind]} ·{' '}
            <button type="button" className="link-button" data-testid="change-kind" onClick={() => setPicking(true)}>
              {notKindText(kind)}
            </button>
          </p>
        )}
      </div>

      {picking && (
        <div className="body-chart__kinds">
          <p className="check-result__label" id="body-chart-kind-label">
            {BODY_CHART_TEXT.askKind}
          </p>
          <div className="body-chart__kind-row" role="group" aria-labelledby="body-chart-kind-label">
            {PIECE_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                className={`size-chip${k === kind ? ' is-selected' : ''}`}
                aria-pressed={k === kind}
                data-testid={`kind-${k}`}
                onClick={() => {
                  setKind(k);
                  setPicking(false);
                }}
              >
                <span className="size-chip__label">{PIECE_KIND_LABEL[k]}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {answer && <ChartAnswer chart={chart} answer={answer} estimated={body.estimated} bodyType={bodyType} onEditBody={onEditBody} />}

      {answer && (
        <div className="body-chart__sizes-block">
          <p className="check-result__label" id="body-chart-sizes-label">
            {BODY_CHART_TEXT.sizes}
          </p>
          <ol className="body-chart__sizes" aria-labelledby="body-chart-sizes-label" data-testid="body-chart-sizes">
            {sizes.map((size) => {
              const marks = answer.places.filter((p) => countsToward(p.place) === size).map((p) => measureName(p.measure, bodyType));
              const suggested = answer.kind === 'size' && answer.size === size;
              return (
                <li key={size} className="body-chart__size">
                  <span className={`size-chip${suggested ? ' is-selected' : ''}`} aria-current={suggested ? 'true' : undefined}>
                    <span className="size-chip__label">{size}</span>
                  </span>
                  {marks.length > 0 && <span className="body-chart__marks">{marks.join(', ')}</span>}
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {answer && <FollowUpLink productUrl={link.url} suggestedSize={answer.kind === 'size' ? answer.size : null} />}

      <p className="check-result__note">{text.noTryOn}</p>

      <div className="check-result__actions">
        <a className="button button--ink-outline" href={link.url} target="_blank" rel="noopener noreferrer">
          {text.openAt}
        </a>
      </div>
    </section>
  );

}

/** The answer, the why-line, a loose / other-range line, and how far to trust it. */
function ChartAnswer({
  chart,
  answer,
  estimated,
  bodyType,
  onEditBody,
}: {
  chart: BodyChart;
  answer: BodyChartAnswer;
  estimated: readonly BodyMeasure[];
  bodyType: BodyType;
  onEditBody: () => void;
}) {
  const trust = bodyChartTrust(chart, answer, estimated, bodyType);
  const extra = bodyChartLoose(chart, answer) ?? bodyChartOtherRange(answer);
  return (
    <div className="fit-answer" aria-live="polite" data-testid="body-chart-answer">
      <p className={`fit-answer__headline${answer.kind === 'size' ? '' : ' is-fallback'}`}>{bodyChartHeadline(chart, answer)}</p>
      <p className="fit-answer__why">{bodyChartWhy(answer, bodyType)}</p>
      {extra && <p className="fit-answer__why">{extra}</p>}
      <p className={`fit-answer__trust is-${trust.level}`} data-testid="body-chart-trust">
        {trust.line}
        {trust.action && (
          <>
            {' '}
            <button type="button" className="link-button" onClick={onEditBody}>
              {trust.action}
            </button>
          </>
        )}
      </p>
      {trust.basis && <p className="fit-answer__trust">{trust.basis}</p>}
    </div>
  );
}
