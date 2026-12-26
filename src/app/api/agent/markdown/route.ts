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
 * Origin to fetch the HTML from. The Host header is only trusted when it
 * matches the configured site or a loopback dev server — otherwise a
 * forged Host could point the fetch at another machine.
 */
function resolveOrigin(request: Request): string {
  const host = (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '').split(',')[0].trim();
  if (!host) return SITE_URL;
  const siteHost = new URL(SITE_URL).host;
  const isLoopback = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  if (host !== siteHost && !isLoopback) return SITE_URL;
  const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'https';
  return `${proto}://${host}`;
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

  let html: string;
  try {
    const upstream = await fetch(`${origin}${target}`, {
      headers: {
        accept: 'text/html,application/xhtml+xml',
        [INTERNAL_HEADER]: '1',
        cookie: request.headers.get('cookie') ?? '',
        'user-agent': 'SICA-Agent-Markdown/1.0',
      },
      redirect: 'follow',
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
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
