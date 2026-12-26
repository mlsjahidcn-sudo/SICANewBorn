import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site-url';
import { renderSitemapIndex } from '@/lib/sitemap-xml';
import { loadSitemapPartsCached } from '@/lib/sitemap-cache';

export const revalidate = 3600;

/**
 * The newest lastmod inside a child sitemap — the honest "this sitemap
 * changed" date for the index entry.
 */
function newestLastmod(entries: MetadataRoute.Sitemap): Date | null {
  let newest: number | null = null;
  for (const entry of entries) {
    if (!entry.lastModified) continue;
    const value =
      entry.lastModified instanceof Date
        ? entry.lastModified.getTime()
        : Date.parse(String(entry.lastModified));
    if (Number.isFinite(value) && (newest === null || value > newest)) newest = value;
  }
  return newest === null ? null : new Date(newest);
}

export async function GET(): Promise<Response> {
  const { pages, programs } = await loadSitemapPartsCached();
  const xml = renderSitemapIndex([
    { loc: `${SITE_URL}/sitemap-pages.xml`, lastmod: newestLastmod(pages) },
    { loc: `${SITE_URL}/sitemap-programs.xml`, lastmod: newestLastmod(programs) },
  ]);
  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=3600',
    },
  });
}
