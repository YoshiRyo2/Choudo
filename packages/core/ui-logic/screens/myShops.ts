/**
 * Her shops on the phone: where Your size opens, the shops she picked, and what the rail of hang tags
 * says (one tag a shop, with her size there). The website keeps yourSize.ts's rows of every shop.
 * Women's clothes only, as every chart is. Pure.
 */

import { PIECE_KINDS, type BrandKey, type PieceKind } from '../../domain/links';
import { missingNeed, pageChart, SHOP_ORDER, shopSize, type BodyRecord, type ShopBody } from '../../domain/sizes';
import { canSize, hasSizes, KIND_LABEL } from './yourSize';

/** What Your size shows: where she shops, what she wears at one of those shops, or her sizes. */
export type Stage = 'shops' | 'size' | 'rail';

/** `shops` is null until she's been asked where she shops: someone with sizes from before is asked only that. */
export function openingStage(record: BodyRecord, shops: readonly BrandKey[] | null): Stage {
  if (shops === null) return 'shops';
  return hasSizes(record) ? 'rail' : 'size';
}

const isShop = (key: string): key is BrandKey => (SHOP_ORDER as readonly string[]).includes(key);

/** The stored shops this version has, each once, in her order. */
export const knownShops = (saved: readonly string[] | null): BrandKey[] | null => saved && [...new Set(saved.filter(isShop))];

export const toggleShop = (shops: readonly BrandKey[], shop: BrandKey): BrandKey[] =>
  shops.includes(shop) ? shops.filter((s) => s !== shop) : [...shops, shop];

/** The shop the size question asks about. */
export const askedShop = (shops: readonly BrandKey[]): BrandKey => shops[0] ?? SHOP_ORDER[0]!;

/**
 * Shops for someone who picked none: those selling her size, the ones with it in the most kinds first.
 * When none does, the first few, so the page can say they stop before it.
 */
export function starterShops(body: ShopBody, count = 3): BrandKey[] {
  const can = canSize(body);
  const sold = (shop: BrandKey) => PIECE_KINDS.filter((kind) => can[kind] && shopSize(shop, kind, body).kind === 'size').length;
  const selling = SHOP_ORDER.filter((shop) => sold(shop) > 0).sort((a, b) => sold(b) - sold(a));
  return (selling.length > 0 ? selling : [...SHOP_ORDER]).slice(0, count);
}

export interface RailTag {
  shop: BrandKey;
  name: string;
  /** Her size there; null when the shop stops before it, or there's nothing to go on yet. */
  size: string | null;
  /** "you wear" (she told us), "for you" (worked out), "stops at XL", or null with nothing to go on. */
  note: string | null;
  /** The tag's accessible name. */
  says: string;
}

export function railTag(shop: BrandKey, kind: PieceKind, body: ShopBody): RailTag {
  const { name } = pageChart(shop);
  const cell = shopSize(shop, kind, body);
  switch (cell.kind) {
    case 'missing':
      return { shop, name, size: null, note: null, says: `${name}, no size yet` };
    case 'stops': {
      const note = `stops at ${cell.largest}`;
      return { shop, name, size: null, note, says: `${name}, ${note}` };
    }
    case 'size': {
      // The size to buy, which isn't the one she wears when that one is tight or loose.
      const wears = body.worn.some((w) => w.shop === shop && w.kind === kind && w.size === cell.size);
      const note = wears ? 'you wear' : 'for you';
      return { shop, name, size: cell.size, note, says: `${name}, ${cell.size}, ${note}` };
    }
  }
}

const COUNT_WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];
/** "an M", "a US 4": by how the size is said. */
const withArticle = (size: string): string => `${/^[SMLX]/.test(size) ? 'an' : 'a'} ${size}`;

/** The page's headline: what her tags show together, or what they still need. */
export function railHeadline(tags: readonly RailTag[], kind: PieceKind, body: ShopBody): string {
  if (tags.length === 0) return 'Add a shop to see your size there.';
  const need = missingNeed(kind, body);
  if (need) {
    const can = canSize(body);
    if (kind === 'dress' && (can.top || can.bottoms)) return `Dresses need your ${need === 'bust' ? 'top' : 'bottoms'} size too.`;
    return `What do you wear for ${KIND_LABEL[kind].toLowerCase()}?`;
  }
  const sizes = tags.flatMap((tag) => tag.size ?? []);
  const [first] = tags;
  if (sizes.length === 0) return `${tags.length === 1 ? `${first!.name} stops` : 'Your shops stop'} before your size.`;
  if (sizes.length < tags.length) return `${sizes.length} of your ${tags.length} shops ${sizes.length === 1 ? 'goes' : 'go'} up to your size.`;
  if (tags.length === 1) return `You’re ${withArticle(sizes[0]!)} at ${first!.name}.`;
  const labels = new Set(sizes).size;
  if (labels === 1) return `${sizes[0]} at ${tags.length === 2 ? 'both' : `all ${tags.length}`}. Rare.`;
  return `One you. ${COUNT_WORDS[labels] ?? labels} labels.`;
}

/** What a screen reader hears after a change: every tag at once. Nothing when there's no size to say. */
export function railSays(tags: readonly RailTag[], kind: PieceKind): string {
  const said = tags.flatMap(({ name, size, note }) => (size ?? note ? `${name} ${size ?? note}` : []));
  return said.length > 0 ? `${KIND_LABEL[kind]}: ${said.join(', ')}.` : '';
}

const listed = (items: readonly string[]): string => (items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

/** The sizes she told us, by shop: what her other sizes are worked out from. Null when she named none. */
export function restsOn({ worn }: ShopBody): string | null {
  const parts = SHOP_ORDER.flatMap((shop) => {
    const sizes = PIECE_KINDS.flatMap((kind) => {
      const size = worn.find((w) => w.shop === shop && w.kind === kind)?.size;
      return size ? `${size} ${KIND_LABEL[kind].toLowerCase()}` : [];
    });
    return sizes.length > 0 ? `the ${listed(sizes)} you wear at ${pageChart(shop).name}` : [];
  });
  if (parts.length === 0) return null;
  const last = parts.pop()!;
  return `From ${parts.length > 0 ? `${parts.join(', ')}, and ` : ''}${last}.`;
}

/** The first size `restsOn` names: the one its Change opens. */
export function firstNamed({ worn }: ShopBody): { shop: BrandKey; kind: PieceKind } | null {
  for (const shop of SHOP_ORDER)
    for (const kind of PIECE_KINDS) if (worn.some((w) => w.shop === shop && w.kind === kind)) return { shop, kind };
  return null;
}

export interface ListedShop {
  shop: BrandKey;
  name: string;
  size: string | null;
}

/** Every shop whose name has `query` in it, A to Z, with her size there. */
export function listShops(query: string, kind: PieceKind, body: ShopBody): ListedShop[] {
  const wanted = query.trim().toLowerCase();
  return SHOP_ORDER.map((shop) => railTag(shop, kind, body))
    .filter(({ name }) => name.toLowerCase().includes(wanted))
    .map(({ shop, name, size }) => ({ shop, name, size }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** From this many shops on, the list has a search field and smaller names. */
export const SEARCH_FROM = 12;
