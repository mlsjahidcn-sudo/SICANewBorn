import { loadSitemapPartsCached } from '@/lib/sitemap-cache';
import { renderUrlSet } from '@/lib/sitemap-xml';

export const revalidate = 3600;

export async function GET(): Promise<Response> {
  const { pages } = await loadSitemapPartsCached();
  return new Response(renderUrlSet(pages), {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=3600',
    },
  });
}
