import { extractMetaDescription, extractTitle, htmlToMarkdown } from '@/lib/html-to-markdown';
import { SITE_URL } from '@/lib/site-url';

export const dynamic = 'force-dynamic';

/**
 * GET /api/agent/markdown?path=/universities/tsinghua-university
 *
 * Serves the Markdown representation of a public page. Reached through
 * the middleware rewrite when a client sends `Accept: text/markdown`,
 * and directly by agents that already know the endpoint.
 *
 * The page is fetched from this same origin (never an arbitrary host),
 * the HTML is converted, and the result is returned as text/markdown.
 */

const INTERNAL_HEADER = 'x-sica-agent-markdown-source';

/** Prefixes that are never converted: APIs, auth-gated portals, build assets. */
const BLOCKED_PREFIXES = ['/api/', '/admin', '/student', '/partner', '/_next/', '/v1/'];

const MAX_MARKDOWN_CHARS = 200_000;

/**
 * Validate the requested path. Returns the path (with query) or null.
 * Rejects anything that is not a same-origin absolute path so the
 * handler can never be turned into a fetch proxy.
 */
function sanitizePath(raw: string | null): string | null {
  if (!raw) return null;
  if (!raw.startsWith('/') || raw.startsWith('//')) return null;
  if (/[\\\u0000-\u001f]/.test(raw)) return null;

  let url: URL;
  try {
    url = new URL(raw, 'https://sica.invalid');
  } catch {
    return null;
  }
  if (url.origin !== 'https://sica.invalid') return null;

  const pathname = url.pathname;
  if (pathname.includes('..')) return null;
  if (BLOCKED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix))) return null;

  return `${pathname}${url.search}`;
}

/**
 * Origin to fetch the HTML from. Do not trust forwarded host or protocol
 * headers; only the configured site or local development is supported.
 */
function resolveOrigin(request: Request): string {
  // Only the configured origin is trusted in production. For local
  // development, the Request URL (not forwarded host/proto) may be loopback.
  if (process.env.NODE_ENV !== 'production') {
    const url = new URL(request.url);
    if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') return url.origin;
  }
  return SITE_URL;
}

export async function GET(request: Request): Promise<Response> {
  // The path arrives either as a query parameter (direct call) or as a
  // header set by the middleware rewrite. A rewritten request keeps the
  // ORIGINAL url, so its query string never reaches this handler.
  const { searchParams } = new URL(request.url);
  const target = sanitizePath(searchParams.get('path') ?? request.headers.get('x-sica-agent-path'));
  if (!target) {
    return new Response('Invalid or disallowed path.', {
      status: 400,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  const origin = resolveOrigin(request);
  const requestedLocale = new URL(target, origin).searchParams.get('lang');
  const cookieLocale = request.headers.get('cookie')?.match(/(?:^|;\s*)sica-locale=(en|zh)(?:;|$)/)?.[1];
  const locale = requestedLocale === 'en' || requestedLocale === 'zh' ? requestedLocale : cookieLocale;

  let html: string;
  try {
    const upstream = await fetch(`${origin}${target}`, {
      headers: {
        accept: 'text/html,application/xhtml+xml',
        [INTERNAL_HEADER]: '1',
        // Public rendition only. Never forward visitor authentication cookies.
        ...(locale ? { cookie: `sica-locale=${locale}` } : {}),
        'user-agent': 'SICA-Agent-Markdown/1.0',
      },
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    if (!upstream.ok) {
      return new Response(`Upstream returned ${upstream.status}.`, {
        status: 502,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
    html = await upstream.text();
  } catch {
    return new Response('Could not fetch the page.', {
      status: 502,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  const title = extractTitle(html);
  const description = extractMetaDescription(html);
  const canonical = `${SITE_URL}${target}`;
  const body = htmlToMarkdown(html, { baseUrl: origin, maxChars: MAX_MARKDOWN_CHARS });

  const header: string[] = [];
  const bodyStartsWithTitle = title !== null && body.toLowerCase().startsWith(`# ${title.toLowerCase()}`);
  if (title && !bodyStartsWithTitle) header.push(`# ${title}`);
  if (description) header.push(`> ${description}`);
  header.push(`Source: ${canonical}`);

  const markdown = `${header.join('\n\n')}\n\n${body}`.trim() + '\n';

  return new Response(markdown, {
    status: 200,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Vary': 'Accept',
      'Content-Signal': 'search=yes, ai-train=no, ai-input=yes',
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
