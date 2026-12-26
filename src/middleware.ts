import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { corsPreflightHeaders } from '@/lib/v1-cors';
import { acceptsMarkdown } from '@/lib/agent-markdown';

/**
 * Middleware for cookie-based i18n, private HTML caching and CORS preflight.
 *
 * Phase 67:
 *   1. When a visitor arrives with `?lang=en` or `?lang=zh`, we set the
 *      `sica-locale` cookie so that server components render the requested
 *      language. SameSite=Lax + 1-year expiry, matching the client-side
 *      language switcher in `src/lib/i18n.tsx`.
 *   2. GET requests to public pages get `Cache-Control:
 *      private, no-store, max-age=0` because HTML varies by locale cookie. Excludes /api/* (always dynamic), /_next/*
 *      (Next's own static asset pipeline already sets these headers), AND
 *      authenticated surfaces (Phase S144): /admin, /student, /partner.
 *      Caching a logged-in user's HTML on the CDN would let the next
 *      visitor get a copy of the previous user's nav state, role badge,
 *      notifications, etc.
 *
 * Phase 73 (C-6):
 *   3. CORS preflight (OPTIONS) for /v1/*. The preflight is the part
 *      the browser sends BEFORE the real request, and it does NOT carry
 *      the Authorization header — so we can't know which key is calling.
 *      Standard pattern: trust the Origin header alone, echo it back if
 *      it looks valid (https or localhost). The actual request will then
 *      enforce the per-key allowlist in src/lib/v1-cors.ts.
 *
 * Phase 133: file is back to `src/middleware.ts`. Next.js 16.3.0's
 * Turbopack has a regression on the new proxy.ts file convention: when
 * it bundles the renamed file as a Node-side chunk and tries to run
 * PostCSS inside the child process, the child Node exits 0 before
 * Turbopack can connect, killing the build. This only manifests on
 * the Hostinger Linux build container — local macOS builds pass fine.
 * The deprecation warning Next prints is cosmetic; we ride middleware.ts
 * until Next ships a Turbopack patch that fixes the regression.
 */
const AUTH_PREFIXES = ['/admin', '/student', '/partner'] as const;

function isAuthenticatedSurface(pathname: string): boolean {
  return AUTH_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const lang = request.nextUrl.searchParams.get('lang');
  const isApi = pathname.startsWith('/api/');
  const isNext = pathname.startsWith('/_next/');
  const isV1 = pathname.startsWith('/v1/');
  const isAuth = isAuthenticatedSurface(pathname);

  // CORS preflight for /v1/* — respond before the route runs.
  if (isV1 && request.method === 'OPTIONS') {
    const preflight = corsPreflightHeaders(request);
    if (preflight) {
      return new NextResponse(null, { status: 204, headers: preflight });
    }
    // No valid Origin header — return 403. Browsers don't typically
    // send a preflight without Origin, but defense-in-depth.
    return new NextResponse(null, { status: 403 });
  }

  // Agent content negotiation: a client that explicitly asks for
  // text/markdown gets the converted page instead of HTML. Only an
  // explicit markdown media type qualifies (see acceptsMarkdown), so
  // browsers and generic crawlers are untouched.
  //
  // The rewrite targets /api/agent/markdown, which fetches the HTML of
  // the requested path from this same origin. The internal header stops
  // the handler's own fetch from being negotiated a second time.
  const wantsMarkdown =
    request.method === 'GET' &&
    !isApi &&
    !isNext &&
    !isV1 &&
    !isAuth &&
    !request.headers.has('x-sica-agent-markdown-source') &&
    acceptsMarkdown(request.headers.get('accept'));

  if (wantsMarkdown) {
    const target = request.nextUrl.clone();
    target.pathname = '/api/agent/markdown';
    target.search = '';
    target.searchParams.set('path', `${pathname}${request.nextUrl.search}`);
    const markdownHeaders = new Headers(request.headers);
    markdownHeaders.set('x-sica-agent-markdown-source', '1');
    // A rewritten request keeps its original URL inside the route
    // handler, so the target path travels as a header, not a query param.
    markdownHeaders.set('x-sica-agent-path', `${pathname}${request.nextUrl.search}`);
    const markdownResponse = NextResponse.rewrite(target, { request: { headers: markdownHeaders } });
    markdownResponse.headers.set('Vary', 'Accept');
    return markdownResponse;
  }

  // The requested language must reach this render, not only the next request.
  const requestHeaders = new Headers(request.headers);
  if (lang === 'en' || lang === 'zh') {
    const cookie = request.cookies.getAll()
      .filter((item) => item.name !== 'sica-locale')
      .map((item) => `${item.name}=${item.value}`);
    cookie.push(`sica-locale=${lang}`);
    requestHeaders.set('cookie', cookie.join('; '));
  }
  const response = NextResponse.next({ request: { headers: requestHeaders } });

  if (lang === 'en' || lang === 'zh') {
    response.cookies.set('sica-locale', lang, {
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
      sameSite: 'lax',
    });
  }

  // Cookie-localized HTML must not be reused by shared caches. Excludes:
  //   - /api/* (always dynamic, never cached)
  //   - /_next/* (Next's own static asset pipeline)
  //   - /admin /student /partner — every page in these subtrees
  //     is gated on a logged-in session and would leak the
  //     previous viewer's HTML/state to the next CDN hit. The
  //     browser still gets a normal 200; the CDN just can't reuse
  //     it. The layout's auth gate keeps the data fetch in
  //     /api/admin/* uncached anyway, so the cost is just an
  //     HTML render per request — acceptable.
  if (
    request.method === 'GET' &&
    !isApi &&
    !isNext &&
    !isAuth
  ) {
    response.headers.set(
      'Cache-Control',
      'private, no-store, max-age=0',
    );
    // The body varies by Accept now that markdown is negotiable.
    response.headers.set('Vary', 'Accept');
  }

  return response;
}

export const config = {
  // Match everything except Next assets. /api/* + /v1/* both run
  // through this middleware (the function body filters).
  matcher: ['/((?!_next|.*\\..*).*)'],
};