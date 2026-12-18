import { isSupabaseServerConfigured, supabaseServer } from '@/lib/supabase-server';
import { mapProgramFromDb, mapUniversityFromDb } from '@/lib/catalog-mappers';
import { catalogQueryString, catalogQueryTerms, normalizeCatalogText, catalogHref, type CatalogQuery, type CatalogRow, type CatalogFacet, type CatalogFilterKey, type CatalogSearchResult, type CatalogSuggestion } from '@/lib/catalog-search';

interface RpcResult {
  version: number;
  rows: Record<string, unknown>[];
  total: number;
  facets: Partial<Record<CatalogFilterKey, CatalogFacet[]>>;
}
export interface PublicCatalogResult extends CatalogSearchResult {
  /** Original mapped records preserve the existing API contract for other callers. */
  programs?: ReturnType<typeof mapProgramFromDb>[];
  universities?: ReturnType<typeof mapUniversityFromDb>[];
  matchedUniversitySlugs: string[];
}

// 2026-11-26: results kept 5 minutes (was 60 s) and up to 500 entries (was
// 200). catalog_search_v2 was ~90% of all database time; admin catalog writes
// still clear this immediately through invalidateCatalogSearchCache().
const RESULT_TTL_MS = 5 * 60_000;
const RESULT_CACHE_MAX = 500;
const cache = new Map<string, { at: number; value: PublicCatalogResult }>();
const suggestionCache = new Map<string, { at: number; value: CatalogSuggestion[] }>();
// 2026-12-18: a typeahead row set changes rarely, and every admin catalog
// write already clears this cache through invalidateCatalogSearchCache().
// The old 30 s / 100-entry window made students re-pay two catalog_search_v2
// RPCs every time they retyped a prefix; 10 minutes / 1000 entries only removes
// repeat calls and changes no results.
const SUGGESTION_TTL_MS = 10 * 60_000;
const SUGGESTION_CACHE_MAX = 1000;
let capability: { at: number; ready: boolean } | undefined;
const inFlight = new Map<string, Promise<PublicCatalogResult>>();
let generation = 0;

/**
 * Facets are computed inside `catalog_search_v2` by cross-joining every
 * matching document against 10 facet keys — on the order of 130k rows
 * for a program search. They depend only on the kind, the query text
 * and the filters: NOT on `sort`, `page` or `limit`.
 *
 * Caching them separately means page 2, 3, 4… of a result set, and a
 * re-sort of the same result set, reuse one facet computation instead
 * of repeating it. The RPC is then called with `include_facets: false`,
 * which short-circuits the facet cross join entirely.
 *
 * 30 minutes is safe because every admin catalog write already calls
 * `invalidateCatalogSearchCache()`, which clears this too.
 */
const FACET_TTL_MS = 30 * 60_000;
const FACET_CACHE_MAX = 200;
const facetCache = new Map<string, { at: number; value: RpcResult['facets'] }>();

function facetKey(query: CatalogQuery): string {
  return `${query.kind}:${query.q}:${JSON.stringify(query.filters)}`;
}

function readFacets(key: string): RpcResult['facets'] | undefined {
  const hit = facetCache.get(key);
  if (!hit) return undefined;
  if (Date.now() - hit.at >= FACET_TTL_MS) {
    facetCache.delete(key);
    return undefined;
  }
  return hit.value;
}

function writeFacets(key: string, facets: RpcResult['facets']): void {
  if (facetCache.size >= FACET_CACHE_MAX) facetCache.delete(facetCache.keys().next().value ?? '');
  facetCache.set(key, { at: Date.now(), value: facets });
}

/** Off by default. Missing migration or server credentials keeps the original finder available. */
export async function isCatalogSearchEnabled(): Promise<boolean> {
  if (process.env.CATALOG_SEARCH_V2 !== 'true' || !isSupabaseServerConfigured()) return false;
  if (capability && Date.now() - capability.at < RESULT_TTL_MS) return capability.ready;
  try {
    const { data, error } = await supabaseServer.rpc('catalog_search_version_v2');
    capability = { at: Date.now(), ready: !error && data === 2 };
  } catch {
    capability = { at: Date.now(), ready: false };
  }
  return capability.ready;
}

export function invalidateCatalogSearchCache(): void {
  generation += 1;
  cache.clear();
  suggestionCache.clear();
  facetCache.clear();
  // Don't let a query started before a write refill the cache after invalidation.
  inFlight.clear();
}

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value : '';
}
function numberValue(value: unknown): number | null {
  return value != null && Number.isFinite(Number(value)) ? Number(value) : null;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.trim() !== '') : [];
}

function toCatalogRow(row: Record<string, unknown>): CatalogRow {
  const reason = row.match_reason;
  return {
    slug: stringValue(row.slug), name: stringValue(row.name), nameCn: stringValue(row.name_cn),
    universitySlug: stringValue(row.university_slug), universityName: stringValue(row.university_name),
    universityNameCn: stringValue(row.university_name_cn), logo: stringValue(row.logo),
    city: stringValue(row.city), cityCn: stringValue(row.city_cn), degree: stringValue(row.degree),
    language: stringValue(row.language), duration: stringValue(row.duration), durationCn: stringValue(row.duration_cn),
    tuition: stringValue(row.tuition), intake: stringValue(row.intake), intakeCn: stringValue(row.intake_cn),
    scholarshipAvailable: typeof row.scholarship_available === 'boolean' ? row.scholarship_available : null,
    ranking: numberValue(row.ranking), qsWorldRanking: numberValue(row.qs_world_ranking),
    tags: stringList(row.tags), tagsCn: stringList(row.tags_cn), type: stringValue(row.type), typeCn: stringValue(row.type_cn),
    disciplines: stringList(row.disciplines),
    matchingProgramCount: numberValue(row.matching_program_count) ?? undefined,
    matchReason: reason === 'title' || reason === 'subject' || reason === 'location' || reason === 'university' ? reason : undefined,
  };
}

async function fetchCatalog(query: CatalogQuery, locale: 'en' | 'zh', includeFacets: boolean): Promise<PublicCatalogResult> {
  // Only ask the database for facets when this filter combination has
  // not already produced them.
  const fKey = includeFacets ? facetKey(query) : '';
  const cachedFacets = includeFacets ? readFacets(fKey) : undefined;
  const requestFacets = includeFacets && cachedFacets === undefined;

  const terms = catalogQueryTerms(query.q);
  const phrase = normalizeCatalogText(query.q);
  const unfilteredProgramBrowse =
    query.kind === 'programs' && terms.length === 0 && phrase === '' && Object.keys(query.filters).length === 0;
  const search = () => supabaseServer.rpc('catalog_search_v2', {
    catalog_kind: query.kind, terms, phrase,
    filters: query.filters, sort_key: query.sort, page_number: query.page, page_size: query.limit, include_facets: requestFacets,
  });

  // Empty, unfiltered program listings do not need the general text/filter
  // matcher. The browse RPC paginates base rows directly and defers JSON
  // construction until after LIMIT, avoiding JSON work for all 14k programs.
  let response = unfilteredProgramBrowse
    ? await supabaseServer.rpc('catalog_browse_programs_v2', {
      sort_key: query.sort, page_number: query.page, page_size: query.limit, include_facets: requestFacets,
    })
    : await search();

  // Keep application deploys safe when they happen before the SQL migration.
  if (
    unfilteredProgramBrowse && response.error &&
    (response.error.code === '42883' || response.error.code === 'PGRST202')
  ) {
    response = await search();
  }

  const { data, error } = response;
  if (error || !data || data.version !== 2) throw new Error('Catalog search is temporarily unavailable');
  const raw = data as RpcResult;
  if (requestFacets) writeFacets(fKey, raw.facets);
  const facets = includeFacets ? (cachedFacets ?? raw.facets) : raw.facets;
  let suggestions: string[] = [];
  if (raw.total === 0 && query.q.length >= 3 && includeFacets) {
    const spelling = await supabaseServer.rpc('catalog_spellings_v2', { query: query.q, catalog_kind: query.kind, locale });
    if (!spelling.error && Array.isArray(spelling.data)) suggestions = spelling.data.filter((value: unknown): value is string => typeof value === 'string' && normalizeCatalogText(value) !== normalizeCatalogText(query.q)).slice(0, 3);
  }
  return {
    kind: query.kind, rows: raw.rows.map(toCatalogRow), total: raw.total, page: query.page, limit: query.limit,
    totalPages: Math.ceil(raw.total / query.limit), facets, suggestions,
    ...(query.kind === 'programs' ? { programs: raw.rows.map(mapProgramFromDb) } : { universities: raw.rows.map(mapUniversityFromDb) }),
    matchedUniversitySlugs: [...new Set(raw.rows.filter((row) => row.match_reason === 'university').map((row) => stringValue(row.university_slug)).filter(Boolean))],
  };
}

export async function searchPublicCatalog(query: CatalogQuery, locale: 'en' | 'zh' = 'en', includeFacets = true): Promise<PublicCatalogResult> {
  const key = `${query.kind}:${locale}:${includeFacets}:${catalogQueryString(query)}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < RESULT_TTL_MS) return cached.value;
  const pending = inFlight.get(key);
  if (pending) return pending;
  const promise = fetchCatalog(query, locale, includeFacets);
  inFlight.set(key, promise);
  try {
    const value = await promise;
    if (inFlight.get(key) === promise) {
      if (cache.size >= RESULT_CACHE_MAX) cache.delete(cache.keys().next().value ?? '');
      cache.set(key, { at: Date.now(), value });
    }
    return value;
  } finally {
    if (inFlight.get(key) === promise) inFlight.delete(key);
  }
}

export async function getCatalogSuggestions(q: string, locale: 'en' | 'zh'): Promise<CatalogSuggestion[]> {
  if (q.trim().length < 2) return [];
  const key = `${locale}:${q.trim().toLowerCase()}`;
  const cached = suggestionCache.get(key);
  if (cached && Date.now() - cached.at < SUGGESTION_TTL_MS) return cached.value;
  const base = { q: q.trim().slice(0, 200), filters: {}, sort: 'relevance', page: 1, limit: 4 };
  const startedGeneration = generation;
  const [programs, universities] = await Promise.all([
    searchPublicCatalog({ ...base, kind: 'programs' }, locale, false),
    searchPublicCatalog({ ...base, kind: 'universities' }, locale, false),
  ]);
  const localized = (en: string | undefined, zh: string | undefined): string => locale === 'zh' && zh ? zh : en ?? '';
  const value: CatalogSuggestion[] = [
    ...programs.rows.map((row) => ({
      kind: 'programs' as const, label: localized(row.name, row.nameCn),
      sublabel: [localized(row.universityName, row.universityNameCn), row.degree, row.language].filter(Boolean).join(' · '),
      // A program suggestion is a search, so the student can compare other offerings.
      href: catalogHref({ kind: 'programs', q: localized(row.name, row.nameCn), filters: { university: row.universitySlug ?? '' }, sort: 'relevance', page: 1, limit: 24 }),
    })),
    ...universities.rows.map((row) => ({
      kind: 'universities' as const, label: localized(row.name, row.nameCn),
      sublabel: localized(row.city, row.cityCn), href: `/universities/${encodeURIComponent(row.slug)}`,
    })),
  ];
  if (suggestionCache.size >= SUGGESTION_CACHE_MAX) suggestionCache.delete(suggestionCache.keys().next().value ?? '');
  if (startedGeneration === generation) suggestionCache.set(key, { at: Date.now(), value });
  return value;
}

export function catalogClientResult(result: PublicCatalogResult): CatalogSearchResult {
  const { kind, rows, total, page, limit, totalPages, facets, suggestions } = result;
  return { kind, rows, total, page, limit, totalPages, facets, suggestions };
}
