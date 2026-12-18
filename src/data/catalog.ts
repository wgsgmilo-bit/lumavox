import rawCatalog from './voice-catalog.json';

export interface CatalogVariant {
  id: string;
  name: string;
  names: Record<string, string>;
  fileUrl: string | null;
  downloadPageUrl: string | null;
  tags: string[];
}

export interface CatalogSinger {
  id: string;
  name: string;
  names: Record<string, string>;
  owners: string[];
  authors: string[];
  homepageUrl: string | null;
  variants: CatalogVariant[];
}

export interface VoiceCatalog {
  source: string;
  sourceName: string;
  license: string;
  updated: string;
  singerCount: number;
  variantCount: number;
  singers: CatalogSinger[];
}

export const VOICE_CATALOG = rawCatalog as VoiceCatalog;
export const CATALOG_SINGERS = VOICE_CATALOG.singers;
export const CATALOG_SINGER_COUNT = CATALOG_SINGERS.length;
export const CATALOG_VARIANT_COUNT = CATALOG_SINGERS.reduce(
  (total, singer) => total + singer.variants.length,
  0,
);

function buildSearchText(singer: CatalogSinger): string {
  const parts: string[] = [singer.name, ...Object.values(singer.names), ...singer.owners, ...singer.authors];
  for (const variant of singer.variants) {
    parts.push(variant.name, ...Object.values(variant.names), ...variant.tags);
  }
  return parts.join(' ').toLowerCase();
}

const SEARCH_INDEX = new Map(CATALOG_SINGERS.map((singer) => [singer.id, buildSearchText(singer)]));

export function filterCatalog(query: string): CatalogSinger[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return CATALOG_SINGERS;
  return CATALOG_SINGERS.filter((singer) => {
    const haystack = SEARCH_INDEX.get(singer.id) ?? '';
    return terms.every((term) => haystack.includes(term));
  });
}

export function singerTags(singer: CatalogSinger): string[] {
  const counts = new Map<string, number>();
  for (const variant of singer.variants) {
    for (const tag of variant.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag]) => tag);
}

export function safeExternalUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

export function singerAltNames(singer: CatalogSinger): string[] {
  return Object.entries(singer.names)
    .filter(([key, value]) => key !== 'en' && value && value !== singer.name)
    .map(([, value]) => value);
}
