import type { MetadataRoute } from 'next';
import { createTtlMemo } from '@/lib/ttl-memo';
import { loadSitemapParts } from '@/lib/sitemap-entries';

/**
 * Shared hour-long memo for the two sitemap routes.
 *
 * Both routes call the builder and each discards half the result, so
 * the full catalogue scan — every program, university and scholarship
 * row, paged — ran twice per regeneration. One memo lets a single scan
 * serve both.
 *
 * Deliberately its own module rather than memoizing `loadSitemapParts`
 * itself, for two reasons: the unit tests mutate the mocked catalogue
 * between calls and expect a fresh read, and the SEO audit test strips
 * block comments from the sitemap source with a naive regex that pairs
 * a stray opener sitting inside a line comment with the next closer in
 * the file — so appending any block comment to that file swallows
 * everything after it.
 */
const sitemapMemo = createTtlMemo<{
  pages: MetadataRoute.Sitemap;
  programs: MetadataRoute.Sitemap;
}>(60 * 60 * 1000, { max: 1 });

export function loadSitemapPartsCached(): Promise<{
  pages: MetadataRoute.Sitemap;
  programs: MetadataRoute.Sitemap;
}> {
  return sitemapMemo.get('all', loadSitemapParts);
}
