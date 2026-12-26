/**
 * What a For you card says: the size on its hang tag, one fit line and one confidence word.
 * The wording is the rest of the app's (brandText.ts, fitText.ts); this only picks which line fits a card.
 */

import type { BodyInput, BodyModel } from '../domain/body';
import type { FitTone, PreferenceSpec } from '../domain/fit';
import type { Garment } from '../domain/garments';
import { BODY_CHARTS, type BrandProduct } from '../domain/links';
import { fullBody, SHOP_ORDER, type BodyRecord, type ShopBody } from '../domain/sizes';
import { cmToFeetInches, kgToLb } from '../domain/units';
import { brandAnswer, priceText } from './brandText';
import { sizeLine, verdictLine, yourSize } from './fitText';
import { reliability, type ReliabilityLevel } from './reliability';
import { garmentOdds } from './state/odds';
import { suggestedFit } from './state/outfit';
import type { UnitSystem } from './state/stored';

export interface FeedCard {
  brand: string;
  name: string;
  price: string | null;
  /** The size on the hang tag: your size, when you can buy it. */
  tag: string | null;
  /** Empty for a garment until there's a height to fit it to. */
  line: string;
  /** Null when there's no size to be sure of yet. */
  trust: ReliabilityLevel | null;
}

/** The confidence word and its colour. A rough guess isn't a bad fit, so it stays muted. */
export const TRUST_WORD: Record<ReliabilityLevel, { word: string; tone: FitTone }> = {
  good: { word: 'Good.', tone: 'good' },
  fair: { word: 'Fair.', tone: 'warn' },
  rough: { word: 'Rough guess.', tone: 'unknown' },
};

/** A brand's own product, sized by the brand's body chart. */
export function brandFeedCard(product: BrandProduct, body: ShopBody): FeedCard {
  const answer = brandAnswer(product, body);
  const canBuy = product.sizesInStock.includes(answer.size);
  return {
    brand: BODY_CHARTS[product.chartKey].name,
    name: product.title,
    price: priceText(product.price),
    tag: canBuy ? answer.size : null,
    // A note (may be loose, sold out) says more than the size, which the tag already shows.
    line: answer.size === '' ? answer.headline : (answer.notes.at(-1) ?? answer.headline),
    trust: answer.trust?.level ?? null,
  };
}

/** A catalogue garment, sized by the fit engine; just the garment while there's no body to fit it to. */
export function garmentFeedCard(garment: Garment, model: BodyModel | null, preference: PreferenceSpec): FeedCard {
  if (!model) return { brand: garment.brand, name: garment.name, price: null, tag: null, line: '', trust: null };
  const { fit, recommended } = suggestedFit(model, garment, preference);
  const odds = garmentOdds(model, garment, preference);
  return {
    brand: garment.brand,
    name: garment.name,
    price: null,
    tag: yourSize(odds),
    line: recommended ? verdictLine(odds, fit.sizeLabel, garment).headline : sizeLine(fit.sizeLabel, false),
    trust: reliability(fit, garment, { hasFitReference: preference.source === 'anchor' }).level,
  };
}

/** "Sized for 5′5″, 130 lb" */
export function sizedForText({ heightCm, weightKg }: Pick<BodyInput, 'heightCm' | 'weightKg'>, units: UnitSystem): string {
  if (units === 'metric') return `Sized for ${Math.round(heightCm)} cm, ${Math.round(weightKg)} kg`;
  const { feet, inches } = cmToFeetInches(heightCm);
  return `Sized for ${feet}′${inches}″, ${Math.round(kgToLb(weightKg))} lb`;
}

/** What the sizes on For you rest on, best source first: "Sized from your measurements", "Sized from Edikted". */
export function sizedFromText(body: ShopBody, record: BodyRecord, units: UnitSystem): string {
  const parts = Object.values(body.parts);
  if (parts.some((p) => p.source === 'tape')) return 'Sized from your measurements';
  const shops = SHOP_ORDER.filter((shop) => body.worn.some((w) => w.shop === shop)).map((shop) => BODY_CHARTS[shop].name);
  if (shops.length > 2) return `Sized from ${shops.length} shops you wear`;
  if (shops.length > 0) return `Sized from ${shops.join(' and ')}`;
  const full = fullBody(record);
  if (full) return sizedForText(full, units);
  return parts.some((p) => p.source === 'bra') ? 'Sized from your bra size' : 'Add your size';
}
