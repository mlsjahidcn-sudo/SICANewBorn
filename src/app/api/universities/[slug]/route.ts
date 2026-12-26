import { invalidateCatalogSearchCache } from '@/lib/catalog-search-server';
import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { supabaseServer, isSupabaseServerConfigured } from '@/lib/supabase-server';
import { universities as staticUniversities } from '@/lib/data';
import { CACHE_TAGS } from '@/lib/cache';
import { universitySchema } from '@/lib/validators/university';
import { validationErrorResponse, pickSentFields } from '@/lib/validators/shared';
import { requireAdmin } from '@/lib/supabase-auth';
// Track 1.3 U2: DB mappers consolidated into src/lib/catalog-mappers.ts.
import { mapUniversityFromDb, mapUniversityToDb } from '@/lib/catalog-mappers';
import { invalidateLiveCatalogCache } from '@/lib/ai/live-data-context';
import { importUniversityMediaFields } from '@/lib/university-media';
// Track 1.3 U4 #1: cascade delete helpers (refuse with counts
// unless ?force=true, then delete children first).
import { isForceDelete, summarizeCascade } from '@/lib/cascade-delete';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  // Unauthenticated reads are public data, so let the CDN hold them for
  // a minute instead of hitting the DB per request. Anything carrying a
  // Bearer token (the admin edit form) stays uncached, so a save is
  // never followed by a stale read.
  const cacheControl = request.headers.has('authorization')
    ? 'no-store'
    : 'public, max-age=0, s-maxage=60, stale-while-revalidate=300';

  // Try Supabase first
  if (isSupabaseServerConfigured() && supabaseServer) {
    const { data, error } = await supabaseServer
      .from('universities')
      .select('*')
      .eq('slug', slug)
      .single();

    if (!error && data) {
      return NextResponse.json(
        { university: mapUniversityFromDb(data) },
        { headers: { 'Cache-Control': cacheControl } },
      );
    }
  }

  // Fallback to static data
  const university = staticUniversities.find((u) => u.slug === slug);
  if (!university) {
    return NextResponse.json(
      { error: 'University not found' },
      { status: 404, headers: { 'Cache-Control': cacheControl } },
    );
  }
  return NextResponse.json({ university }, { headers: { 'Cache-Control': cacheControl } });
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  // Phase 71: catalog mutations are admin-only. This route uses the
  // service-role client (RLS bypass), so without this gate anyone
  // could rewrite the catalog.
  const auth = await requireAdmin(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!isSupabaseServerConfigured() || !supabaseServer) {
    return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
  }

  const { slug } = await params;
  try {
    // Track 1.3 U2: partial PUT — fetch the existing row first, then
    // overlay only the fields the client sent. Previously the full
    // schema's zod defaults ('' / [] / 0) blanked any omitted field.
    const { data: existing, error: fetchError } = await supabaseServer
      .from('universities')
      .select('*')
      .eq('slug', slug)
      .single();

    if (fetchError || !existing) {
      return NextResponse.json({ error: 'University not found' }, { status: 404 });
    }

    const raw = await request.json();
    const parsed = universitySchema.partial().safeParse(raw);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    // Slug is excluded from the update payload: the path slug is the
    // identifier and renaming slugs is out of scope for PUT (U4).
    const merged = { ...mapUniversityFromDb(existing), ...pickSentFields(parsed.data, raw) };

    // Phase 175: download external logo/banner/gallery → WebP before
    // update. Partial failures keep the original URL; row still saves.
    // mapUniversityFromDb returns Record-derived unknowns for media
    // fields — coerce before the typed import helper.
    const mergedLogo = typeof merged.logo === 'string' ? merged.logo : null;
    const mergedImage = typeof merged.image === 'string' ? merged.image : null;
    const mergedGallery = Array.isArray(merged.gallery)
      ? merged.gallery.filter((u): u is string => typeof u === 'string')
      : null;
    const media = await importUniversityMediaFields({
      slug,
      logo: mergedLogo,
      image: mergedImage,
      gallery: mergedGallery,
    });
    const withMedia = {
      ...merged,
      logo: media.logo ?? mergedLogo,
      image: media.image ?? mergedImage,
      gallery: media.gallery ?? mergedGallery,
    };

    const { slug: _ignored, ...updateRecord } = mapUniversityToDb(withMedia);

    const { data, error } = await supabaseServer
      .from('universities')
      .update(updateRecord)
      .eq('slug', slug)
      .select()
      .single();

    if (error) {
      console.error('[universities/:slug PUT] supabase error:', error);
      return NextResponse.json({ error: 'Failed to update university' }, { status: 400 });
    }
    if (!data) return NextResponse.json({ error: 'University not found' }, { status: 404 });
    revalidateTag(CACHE_TAGS.universities, 'default');
    revalidateTag(CACHE_TAGS.university(slug), 'default');
    // Phase 121: the chatbot's RAG catalog has its own 5-min cache.
    invalidateLiveCatalogCache();
    invalidateCatalogSearchCache();
    // Phase 72: fire university.updated webhook
    return NextResponse.json({
      university: mapUniversityFromDb(data),
      mediaImport: media.report,
    });
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  // Phase 71: admin-only (see PUT above).
  const auth = await requireAdmin(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!isSupabaseServerConfigured() || !supabaseServer) {
    return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
  }

  const { slug } = await params;
  const url = new URL(request.url);
  const force = isForceDelete(url);

  // Track 1.3 U4 #1: count dependents before deleting. programs
  // has no FK to universities, so the parent delete would otherwise
  // orphan the children silently.
  const [{ count: programCount }, { count: promoCount }] = await Promise.all([
    supabaseServer
      .from('programs')
      .select('id', { count: 'exact', head: true })
      .eq('university_slug', slug),
    supabaseServer
      .from('partner_promotions')
      .select('id', { count: 'exact', head: true })
      .eq('university_slug', slug),
  ]);

  const summary = summarizeCascade({
    programs: programCount ?? 0,
    partnerPromotions: promoCount ?? 0,
  });

  if (!summary.ok) {
    // Refuse — return counts + force flag hint so the admin UI can
    // show the impact before destruction.
    return NextResponse.json(
      {
        error: summary.hint,
        code: 'CASCADE_BLOCKED',
        counts: summary.counts,
        requiresForce: true,
      },
      { status: 409 },
    );
  }

  // When force=true and counts > 0, delete children first so the
  // parent delete doesn't fail on FKs (partner_promotions has a
  // real FK; programs has none but we still cascade for cleanliness).
  if (force && (programCount ?? 0) > 0) {
    const { error: progErr } = await supabaseServer
      .from('programs')
      .delete()
      .eq('university_slug', slug);
    if (progErr) {
      console.error('[universities/:slug DELETE] programs cascade error:', progErr);
      return NextResponse.json(
        { error: 'Failed to delete dependent programs', code: 'CASCADE_FAILED' },
        { status: 500 },
      );
    }
  }
  if (force && (promoCount ?? 0) > 0) {
    const { error: promoErr } = await supabaseServer
      .from('partner_promotions')
      .delete()
      .eq('university_slug', slug);
    if (promoErr) {
      console.error('[universities/:slug DELETE] promotions cascade error:', promoErr);
      return NextResponse.json(
        { error: 'Failed to delete dependent promotions', code: 'CASCADE_FAILED' },
        { status: 500 },
      );
    }
  }

  const { error, count: deletedCount } = await supabaseServer
    .from('universities')
    .delete({ count: 'exact' })
    .eq('slug', slug);

  if (error) {
    console.error('[universities/:slug DELETE] supabase error:', error);
    return NextResponse.json({ error: 'Failed to delete university' }, { status: 400 });
  }

  revalidateTag(CACHE_TAGS.universities, 'default');
  revalidateTag(CACHE_TAGS.university(slug), 'default');
  invalidateLiveCatalogCache();
    invalidateCatalogSearchCache();
  // Phase 72: fire university.deleted webhook
  return NextResponse.json({
    success: true,
    counts: {
      programs: programCount ?? 0,
      partnerPromotions: promoCount ?? 0,
    },
    deleted: (deletedCount ?? 0) > 0,
  });
}

