/**
 * How sure a size from a shop's body chart is, and what it rests on. Never better than fair: the
 * chart isn't the piece's own measurements. The table is in
 * docs/superpowers/specs/2026-12-24-opening-design.md, "How sure".
 */

import { BODY_CHARTS, MEASURES_FOR, type BrandKey, type PieceKind } from '../domain/links';
import { decidingPart, type PartSource, type ShopBody, type WornFit } from '../domain/sizes';

/** "Fair confidence" in bold, then the reason as it follows it (", from your measurements."). */
export interface Trust {
  level: 'fair' | 'rough';
  lead: string;
  rest: string;
}

export const fairTrust = (rest: string): Trust => ({ level: 'fair', lead: 'Fair confidence', rest });
export const roughTrust = (rest: string): Trust => ({ level: 'rough', lead: 'Rough guess', rest });

const shopName = (shop: BrandKey): string => BODY_CHARTS[shop].name;

/**
 * How sure the sizes for one kind are (one `missingNeed` has nothing to ask for): the first line that
 * applies. On the page her one shop is in view, so it isn't named; `elsewhere` it is.
 */
export function sizeTrust(kind: PieceKind, body: ShopBody, where: 'page' | 'elsewhere'): Trust {
  const used = MEASURES_FOR[kind].flatMap((measure) => decidingPart(body, measure) ?? []);
  const from = (source: PartSource) => used.some((part) => part.source === source);
  const apart = used.find((part) => part.apart)?.apart;

  if (from('height')) return roughTrust(', from your height and weight.');
  if (kind !== 'dress' && from('worn-dress')) return roughTrust(', from your dress size.');
  if (apart) return roughTrust(`. Your sizes at ${shopName(apart[0])} and ${shopName(apart[1])} don’t match.`);
  if (from('tape') || (kind === 'dress' && from('bra'))) return fairTrust(', from your measurements.');
  if (from('bra')) return fairTrust(', from your bra size.');

  // Sizes she gave for this kind, one a shop: not every shop behind a part, where a dress size may fill in.
  const told = body.worn.filter((w) => w.kind === kind);
  const shops = new Set(told.map((w) => w.shop)).size;
  if (shops > 1) return fairTrust(`, from ${shops} shops you wear.`);
  const [one] = told;
  if (one) return fairTrust(where === 'page' ? '' : `, from your ${one.size} at ${shopName(one.shop)}.`);
  return fairTrust(', from your tops and bottoms.');
}

/** How sure her own size is at the shop where she wears it. */
export const ownSizeTrust = ({ size, fit }: { size: string; fit: WornFit }): Trust =>
  fairTrust(fit === 'right' ? ': it’s the size you wear there.' : `, from your ${size} here.`);
