export { COLOR_BASES, colorHex, DARK_MIX, LIGHT_MIX } from './colors';
export { cutFromName, uniqloCut } from './cut';
export type { NameCut, UniqloCut } from './cut';
export { titleCase } from './names';
export { SHOP_KEYS, shopKey } from './shopKey';
export type { ShopKey } from './shopKey';
export { linkBrand, parseBodyChartLink, parseProductLink } from './parse';
export type { BodyChartLink, BodyChartPage, BrandLinkReason, LinkBrand, ProductLink, UniqloLink, UnknownLink, ZaraLink } from './parse';
export { BODY_CHART_KEYS, BODY_CHARTS, BODY_MEASURES, BRAND_KEYS, bodyChartForHost, chartSizesCm, chartsOf, inchesToCm, mainChart, soldSizes } from './bodyCharts';
export type { BodyChart, BodyChartKey, BodyMeasure, BrandKey, ChartSizeCm, PrintedSize, PrintedValue, SizeRange } from './bodyCharts';
export { answerFromPlaces, bodyChartName, MEASURES_FOR, measureRanges, PIECE_KINDS, pieceKindOf, pieceSizingOf, pieceType, placeByCm } from './bodyChartFit';
export type { BodyChartAnswer, ChartPlace, MeasurePlace, PieceKind, PlacedMeasure } from './bodyChartFit';
export { BRAND_SKIPS, DROP_REASONS, earnsCommission, fromShopifyProduct, outboundUrl, productReading, productUrl, readBrandProduct, readShopifyProduct } from './brandProducts';
export type { BrandProduct, DropReason, ProductReading } from './brandProducts';
export {
  FETCHED_COLOR,
  isMissingProduct,
  readyFetchedGarment,
  UNIQLO_NOTES,
  UNIQLO_PART_KEYS,
  uniqloGarmentId,
  uniqloColor,
  uniqloToSeedGarment,
} from './uniqlo';
export { UNIQLO_PRODUCT_CODE, uniqloUrls } from './urls';
export type { FetchedColor, FetchedProduct, UniqloFailure, UniqloResult } from './uniqlo';
export {
  isMissingZara,
  isMissingZaraGuide,
  ZARA_MEASURE_KEYS,
  ZARA_NOTES,
  zaraGarmentId,
  zaraProduct,
  zaraSizeGuideId,
  zaraToSeedGarment,
} from './zara';
export type { ZaraColor, ZaraProduct, ZaraResult } from './zara';
export { ZARA_PRODUCT_ID, ZARA_SEO_ID, zaraUrls } from './zaraUrls';
export { AFFILIATE_HOSTS, AFFILIATE_PROGRAMS, affiliateUrl, isValidProgram, taggedBrands } from './affiliate';
export type { AffiliateNetwork, AffiliateProgram } from './affiliate';
