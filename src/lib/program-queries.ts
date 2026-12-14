import { timeCatalogLookup } from '@/lib/catalog-query-timing';
import { readCatalogVerification } from '@/lib/validators/catalog-verification';
import { unstable_cache } from 'next/cache';
import { supabaseServer, isSupabaseServerConfigured } from '@/lib/supabase-server';
import { programs as staticPrograms, type Program } from '@/lib/data';
import { CACHE_TAGS } from '@/lib/cache';
import { fetchProgramRows } from '@/lib/program-rows';

async function fetchProgramBySlug(slug: string): Promise<Program | null> {
  if (isSupabaseServerConfigured() && supabaseServer) {
    const { data, error } = await timeCatalogLookup('program-by-slug', supabaseServer
      .from('programs')
      .select('*')
      .eq('slug', slug)
      .eq('is_published', true)
      .is('archived_at', null)
      .maybeSingle());

    if (error) throw new Error('Unable to load this program');
    return data ? mapPublicProgramFromDb(data) : null;
  }

  return staticPrograms.find((p) => p.slug === slug) ?? null;
}

/**
 * Server-only helper for fetching a single program by slug.
 * Tries Supabase first, then falls back to the curated static data.
 * Cached per slug so repeated RSC/API calls avoid hitting the DB.
 */
export const getProgramBySlug = unstable_cache(
  fetchProgramBySlug,
  ['program-by-slug'],
  {
    tags: [CACHE_TAGS.programs],
    revalidate: 300,
  },
);

/**
 * NOTE (Phase 173): the list fetcher `getPrograms()` that used to live
 * here was removed. It defaulted to `limit = Infinity`, so the only
 * caller — the /programs page — shipped the entire catalogue to the
 * browser. It also carried its own copy of `mapProgramFromDb`, which is
 * how the client and API filter implementations drifted apart in the
 * first place. The replacement is `queryPrograms()` in
 * `src/lib/program-query.ts`, which is shared by the API route and the
 * RSC page and returns a single paginated page.
 *
 * `getProgramBySlug` and `getProgramsByUniversity` below are unchanged
 * and still in use by the detail pages.
 */
async function fetchProgramsByUniversity(universitySlug: string, limit = 50): Promise<Program[]> {
  if (isSupabaseServerConfigured() && supabaseServer) {
    const { data, error } = await fetchProgramRows(supabaseServer, { universitySlug, limit });

    if (error) throw new Error('Unable to load university programs');
    return (data ?? []).map(mapPublicProgramFromDb);
  }

  return staticPrograms
    .filter((p) => p.universitySlug === universitySlug)
    .slice(0, limit);
}

/**
 * Server-only helper for fetching programs linked to a university.
 * Tries Supabase first, then falls back to the curated static data.
 */
export const getProgramsByUniversity = unstable_cache(
  fetchProgramsByUniversity,
  ['programs-by-university'],
  {
    tags: [CACHE_TAGS.programs],
    revalidate: 300,
  },
);

function cnFallback(slug: string, key: 'disciplineCn' | 'durationCn' | 'intakeCn'): string | undefined {
  const row = staticPrograms.find((p) => p.slug === slug);
  return (row?.[key] as string | undefined) ?? undefined;
}

function toStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === 'string') return value.split(/[\n•·]+/).map((s) => s.trim()).filter(Boolean);
  return [];
}

export function mapPublicProgramFromDb(row: Record<string, unknown>): Program {
  const slug = String(row.slug);
  return {
    detailVerification: readCatalogVerification(row.detail_verification),
    slug,
    name: String(row.name ?? ''),
    nameCn: String(row.name_cn || row.name || ''),
    universitySlug: String(row.university_slug ?? ''),
    degree: String(row.degree ?? 'Bachelor') as Program['degree'],
    discipline: String(row.discipline ?? ''),
    disciplineCn: row.discipline_cn ? String(row.discipline_cn) : cnFallback(slug, 'disciplineCn') ?? '',
    language: String(row.language || 'To be confirmed') as Program['language'],
    duration: String(row.duration ?? ''),
    durationCn: row.duration_cn ? String(row.duration_cn) : cnFallback(slug, 'durationCn') || String(row.duration ?? ''),
    tuition: String(row.tuition ?? ''),
    description: String(row.description ?? ''),
    descriptionCn: String(row.description_cn || row.description || ''),
    requirements: toStringArray(row.requirements),
    requirementsCn: toStringArray(row.requirements_cn).length ? toStringArray(row.requirements_cn) : toStringArray(row.requirements),
    curriculum: toStringArray(row.curriculum),
    curriculumCn: toStringArray(row.curriculum_cn).length ? toStringArray(row.curriculum_cn) : toStringArray(row.curriculum),
    scholarshipAvailable: row.scholarship_available == null ? null : Boolean(row.scholarship_available),
    intake: String(row.intake ?? ''),
    intakeCn: row.intake_cn ? String(row.intake_cn) : cnFallback(slug, 'intakeCn') || String(row.intake ?? ''),
  };
}
