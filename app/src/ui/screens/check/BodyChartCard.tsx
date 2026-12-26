import { useState } from 'react';
import type { BodyType } from '@choudo/core/domain/body';
import { bodyChartName, BODY_CHARTS, earnsCommission, PIECE_KINDS, pieceKindOf, pieceSizingOf, soldSizes, type BodyChartLink, type BrandProduct, type PieceKind } from '@choudo/core/domain/links';
import { namedShop, pageChart, type BodyRecord, type ShopBody } from '@choudo/core/domain/sizes';
import { bothSystems, brandAnswer, brandChartAnswer, COMMISSION_LINE, priceText } from '@choudo/core/ui-logic/brandText';
import { BODY_WORD } from '@choudo/core/ui-logic/catalogueText';
import { BODY_CHART_TEXT, bodyChartRefusal, bodyChartText, notKindText, PIECE_KIND_LABEL } from '@choudo/core/ui-logic/checkText';
import { needsBetterFit, shopButtonSize } from '@choudo/core/ui-logic/itemText';
import { betterFits, catalogueMatch, similarForLess } from '@choudo/core/ui-logic/state/feed';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { AskMissing } from '../../components/AskMissing';
import { BrandFit } from '../../components/BrandFit';
import { BrandPhoto } from '../../components/BrandPhoto';
import { FollowUpLink } from '../../components/FollowUpLink';
import { ForLess } from '../../components/ForLess';
import { SizeTag } from '../../components/HangTag';
import { ShopLink } from '../../components/ShopLink';
import { BetterFits } from './BetterFits';

export interface BodyChartCardProps {
  link: BodyChartLink;
  /** Whose piece it is, once someone has said: asked when the link doesn't. */
  told: BodyType | null;
  onTell: (sizing: BodyType) => void;
  record: BodyRecord;
  shop: ShopBody;
  units: UnitSystem;
  /** She answered what was missing. */
  onRecordChange: (record: BodyRecord) => void;
  /** The brand products the link may be one of, and "These fit you better" and "Similar for less" pick from. */
  candidates: readonly BrandProduct[];
  onOpenItem: (item: BrandProduct) => void;
  /** "Add your measurement" opens Your size. */
  onEditBody: () => void;
  /** Test mode: the measuring tape. */
  showTape: boolean;
}

/**
 * A body-chart brand's product (Princess Polly, Edikted), size by size by the brand's body chart. Nothing
 * is fetched: its photo, price and stock show only when Choudo's catalogue has it. Every chart is a women's one,
 * so a men's piece gets no size, and a link that doesn't say asks first. Give it a `key` per link.
 */
export function BodyChartCard({ link, told, onTell, record, shop, units, onRecordChange, candidates, onOpenItem, onEditBody, showTape }: BodyChartCardProps) {
  // Oh Polly's letters: they're what the page asks for, so her own size there counts.
  const chart = pageChart(BODY_CHARTS[link.chart].brand);
  const text = bodyChartText(chart);
  const match = catalogueMatch({ chartKey: link.chart, handle: link.handle }, candidates);
  // The link first: Alo lists some men's pieces for women too. The catalogue keeps only women's (readBrandProduct).
  const said = pieceSizingOf(link) ?? (match ? chart.sizing : null);
  const sizing = said ?? told;
  const chartApplies = sizing === chart.sizing;
  const refusal = bodyChartRefusal(chart, sizing, link.handle);
  const [kind, setKind] = useState<PieceKind | null>(() => match?.kind ?? pieceKindOf(link));
  const [picking, setPicking] = useState(kind === null);
  /** The size picked for this kind; your size until then. */
  const [picked, setPicked] = useState<string | null>(null);

  // Without stock to go by, nothing is marked sold out.
  const sizes = [...soldSizes(chart, link.handle).sizes];
  const piece = chartApplies && kind ? { ...(match ?? { chartKey: chart.key, handle: link.handle, sizes, sizesInStock: sizes }), kind } : null;
  const answer = piece && brandAnswer(piece, shop);
  const yours = piece && answer && piece.sizes.includes(answer.size) ? answer.size : null;
  const places = piece && brandChartAnswer(piece, shop);
  // Too big for every size: the largest is the closest.
  const size = picked ?? yours ?? (places?.kind === 'too-big' ? places.largest : (match?.sizes ?? sizes)[0]!);
  const better = piece && places && needsBetterFit(places) ? betterFits(piece, candidates, shop) : [];
  // Only a piece in the catalogue has a price to beat.
  const cheaper = match && piece ? similarForLess({ ...match, kind: piece.kind }, candidates.filter((p) => !better.includes(p)), shop) : [];
  // A size she told us stays here: at a shop she named, what we'd suggest may be that one.
  const suggested = namedShop(record, chart.brand) ? null : answer?.size || null;
  // Under the Women's / Men's question when it's asked: above it, an answer would push the chips down.
  const kindLine = chartApplies && kind && !picking && (
    <p className="check-result__meta">
      {PIECE_KIND_LABEL[kind]} ·{' '}
      <button type="button" className="link-button" data-testid="change-kind" onClick={() => setPicking(true)}>
        {notKindText(kind)}
      </button>
    </p>
  );

  return (
    <section className="check-result" aria-labelledby="body-chart-name" data-testid="body-chart-result">
      {match && (
        <div className="check-result__hero">
          <BrandPhoto product={match} className="check-result__img" sizes="(min-width: 768px) 400px, 288px" />
          <span className="check-result__credit">Photo: {chart.name}, shown unchanged</span>
          {yours !== null && <SizeTag size={size} yours={yours} />}
        </div>
      )}

      <header>
        <p className="check-result__brand">
          <span>{chart.name}</span> {match?.price && <span className="num">{priceText(match.price)}</span>}
        </p>
        <h2 id="body-chart-name">{match?.title ?? bodyChartName(link.handle) ?? text.unnamed}</h2>
        {said !== null && kindLine}
      </header>

      {said !== chart.sizing && (
        <div>
          {said === null && (
            <div className="body-chart__kinds">
              <p id="body-chart-sizing-label">{BODY_CHART_TEXT.askSizing}</p>
              <p id="body-chart-sizing-help" className="check-result__meta">
                {BODY_CHART_TEXT.askSizingHelp}
              </p>
              <div className="body-chart__kind-row" role="group" aria-labelledby="body-chart-sizing-label" aria-describedby="body-chart-sizing-help">
                {(['womens', 'mens'] as const).map((s) => (
                  <button key={s} type="button" className={`size-chip${s === told ? ' is-selected' : ''}`} aria-pressed={s === told} onClick={() => onTell(s)}>
                    <span className="size-chip__label">{BODY_WORD[s]}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {/* Here, empty, before a tap on Men's fills it: that's what gets the lines read out. */}
          <div className="brand-fit__first body-chart__refusal" aria-live="polite">
            {refusal && (
              <>
                <p>{refusal.title}</p>
                <p>{refusal.why}</p>
              </>
            )}
          </div>
        </div>
      )}

      {said === null && kindLine}

      {chartApplies && picking && (
        <div className="body-chart__kinds">
          <p id="body-chart-kind-label">{BODY_CHART_TEXT.askKind}</p>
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
                  setPicked(null);
                  setPicking(false);
                }}
              >
                <span className="size-chip__label">{PIECE_KIND_LABEL[k]}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {piece && answer && (
        <AskMissing kind={piece.kind} need={answer.need} from={chart.brand} record={record} units={units} onChange={onRecordChange}>
          <BrandFit
            product={piece}
            shop={shop}
            yours={yours}
            tagged={match !== null && yours !== null}
            headline={match ? null : bothSystems(chart.brand, link.handle, piece.kind, shop)}
            size={size}
            onSelect={setPicked}
            showTape={showTape}
            onEditBody={onEditBody}
            where="check"
          />
        </AskMissing>
      )}

      <div className="check-result__actions">
        {match ? (
          <ShopLink product={match} className="button button--primary" size={yours === null ? undefined : shopButtonSize(size, match.sizesInStock)} />
        ) : (
          <a className="button button--primary" href={link.url} target="_blank" rel="noopener noreferrer">
            {text.openAt}
          </a>
        )}
        {answer && <FollowUpLink productUrl={link.url} suggestedSize={suggested} />}
        {match && earnsCommission(match) && <p className="check-result__meta">{COMMISSION_LINE}</p>}
      </div>

      {kind && better.length > 0 && <BetterFits items={better} kind={kind} shop={shop} onOpenItem={onOpenItem} />}
      {match && <ForLess from={match} items={cheaper} shop={shop} onOpenItem={onOpenItem} />}
    </section>
  );
}
