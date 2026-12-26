import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServer, isSupabaseServerConfigured } from '@/lib/supabase-server';
import { createTtlMemo } from '@/lib/ttl-memo';

/**
 * GET /api/public/news-by-tag
 *
 * Public read-only endpoint that returns published news posts
 * that match a set of search terms. Used by the catalog pages
 * (/universities/[slug], /programs/[slug], /scholarships/[slug])
 * to render a "Latest news about this [entity]" widget — the
 * reciprocal link to the S36 system that points the OTHER way
 * (post body → catalog).
 *
 * Query params:
 *   - terms  : comma-separated list of search terms. Each term
 *              is matched case-insensitively against the post's
 *              title_en / title_zh / excerpt_en / content_en /
 *              tags. The first match wins for the `matchedBy`
 *              field. Matched terms are OR'd — any term hits
 *              counts.
 *   - category : optional exact-match filter (e.g. 'scholarship',
 *              'university', 'partnership').
 *   - limit  : 1..10, default 5.
 *   - exclude : optional post id to skip (so the same post
 *              doesn't link to itself on a related-news strip).
 *
 * Response: { posts: Array<{ id, slug, title_en, title_zh,
 *           excerpt_en, cover_image, category, tags, published_at,
 *           read_time_minutes, matchedBy: string }> }
 *
 * Auth: none — this is a public endpoint for catalog pages
 * (university / program / scholarship) to render related news.
 * The RLS policy on news_posts already filters to status='published'
 * for the anon key, so we go through the regular Supabase client.
 *
 * Cost note (W2): the footer strip mounts on EVERY public page and
 * calls this with no terms. It used to read the 200 newest posts
 * INCLUDING full `content_en` bodies and slice 3 teasers in Node —
 * 200 article bodies transferred per page view, sitewide. The
 * no-terms path now selects teaser columns only and asks the database
 * for exactly `limit` rows, results are memoized for a minute, and
 * the response is CDN-cacheable.
 */
export const dynamic = 'force-dynamic';

const NEWS_CACHE_TTL_MS = 60_000;

/** Teaser/footer path — deliberately WITHOUT `content_en`. */
const TEASER_COLUMNS =
  'id, slug, title_en, title_zh, excerpt_en, excerpt_zh, cover_image, category, tags, published_at, read_time_minutes';

/** Term-matching path — needs the body it searches. */
const MATCH_COLUMNS = `${TEASER_COLUMNS}, content_en`;

type NewsPost = Record<string, unknown> & { matchedBy: string | null };

/**
 * Process-local memo. The footer URL is identical on every page, so
 * without this a single visitor browsing 10 pages issued 10 identical
 * queries. Admin news writes are not wired to an invalidation here —
 * a 60s TTL is the freshness contract.
 */
const newsMemo = createTtlMemo<NewsPost[]>(NEWS_CACHE_TTL_MS, {
  max: 200,
  // An empty result is far more often a transient Supabase error than
  // "there are genuinely no posts" — don't pin that in the cache for
  // a minute and serve an empty news strip to every visitor.
  keep: (posts) => posts.length > 0,
});

async function loadPosts({
  terms,
  category,
  limit,
  exclude,
}: {
  terms: string[];
  category: string | null;
  limit: number;
  exclude: string;
}): Promise<NewsPost[]> {
  const supabase = getSupabaseServer();
  if (!supabase) return [];

  // ── Teaser path: latest published posts, no matching needed ──────────
  if (terms.length === 0 && !category) {
    let query = supabase
      .from('news_posts')
      .select(TEASER_COLUMNS)
      .eq('status', 'published')
      .order('published_at', { ascending: false })
      .limit(limit);

    if (exclude) query = query.neq('id', exclude);

    const { data, error } = await query;
    if (error) {
      console.error('[public/news-by-tag] supabase error:', error);
      return [];
    }
    return (data || []).map((p) => ({
      ...(p as Record<string, unknown>),
      matchedBy: null,
    })) as NewsPost[];
  }

  // ── Term path ────────────────────────────────────────────────────────
  // The matcher spans title, excerpt, body AND tags, which PostgREST
  // can't do across columns in a single call, so the window is still
  // read and scored in Node. The 200-row window is unchanged on
  // purpose: narrowing it would silently drop matches.
  let query = supabase
    .from('news_posts')
    .select(MATCH_COLUMNS)
    .eq('status', 'published')
    .order('published_at', { ascending: false })
    .limit(200);

  if (category) query = query.eq('category', category);
  if (exclude) query = query.neq('id', exclude);

  const { data, error } = await query;
  if (error) {
    console.error('[public/news-by-tag] supabase error:', error);
    return [];
  }

  // Score each post by how many terms hit; also record the first
  // matching term in `matchedBy` so the UI can label "matched:
  // Tsinghua University". Order by score desc, then published_at desc.
  const scored = (data || []).map((p) => {
    const haystacks: { field: string; value: string }[] = [
      { field: 'title_en', value: p.title_en || '' },
      { field: 'title_zh', value: p.title_zh || '' },
      { field: 'excerpt_en', value: p.excerpt_en || '' },
      { field: 'content_en', value: p.content_en || '' },
      { field: 'tags', value: (p.tags || []).join(' ') },
    ];
    let score = 0;
    let firstMatchTerm: string | null = null;
    for (const term of terms) {
      for (const { value } of haystacks) {
        if (value && value.toLowerCase().includes(term)) {
          score += 1;
          if (!firstMatchTerm) firstMatchTerm = term;
          break; // one hit per term is enough
        }
      }
    }
    return { post: p, score, matchedBy: firstMatchTerm };
  });

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const aT = a.post.published_at ? new Date(a.post.published_at).getTime() : 0;
      const bT = b.post.published_at ? new Date(b.post.published_at).getTime() : 0;
      return bT - aT;
    })
    .slice(0, limit)
    .map((s) => ({ ...s.post, matchedBy: s.matchedBy })) as NewsPost[];
}

export async function GET(request: NextRequest) {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ posts: [] });
  }
  const supabase = getSupabaseServer();
  if (!supabase) {
    return NextResponse.json({ posts: [] });
  }

  const { searchParams } = new URL(request.url);
  const termsParam = (searchParams.get('terms') || '').trim();
  const category = searchParams.get('category');
  const limit = Math.min(10, Math.max(1, parseInt(searchParams.get('limit') || '5', 10)));
  const exclude = searchParams.get('exclude') || '';

  const terms = termsParam
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  const key = `${terms.join(',')}|${category ?? ''}|${limit}|${exclude}`;
  const posts = await newsMemo.get(key, () =>
    loadPosts({ terms, category, limit, exclude }),
  );

  return NextResponse.json(
    { posts },
    {
      headers: {
        'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=300',
      },
    },
  );
}
