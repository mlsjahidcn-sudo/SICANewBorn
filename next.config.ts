import type { NextConfig } from 'next';
import path from 'node:path';
import { withSentryConfig } from '@sentry/nextjs';

const baseConfig: NextConfig = {
  // Pin Turbopack's workspace root to the SICA project directory so
  // it doesn't wander up the filesystem looking for parent lockfiles
  // (e.g. `~/package-lock.json`) and emit a "multiple lockfiles"
  // warning during dev. In production this is harmless but the
  // warning makes Railway logs noisy.
  turbopack: {
    root: path.resolve(__dirname),
  },
  allowedDevOrigins: ['*.dev.coze.site'],
  images: {
    // Phase 91: explicit host allowlist (was `hostname: '*'`, which let
    // the Next image optimizer proxy arbitrary hosts). Verified against
    // production data 2026-12-28: the legacy logo CDN has been retired.
    // universities.logo → university-media Storage + static-data.gaokao.cn;
    // universities.image → static-data.gaokao.cn +
    // images.unsplash.com; news_posts.cover_image → i.imgur.com; static
    // seed fallbacks → studyinchina.csc.edu.cn; documents / admission
    // notices / partner fee proofs render from signed URLs on the
    // Supabase storage host (not a secret — the anon key ships to every
    // browser anyway). When an admin starts using a new external image
    // host, add it to this list.
    remotePatterns: [
      // Retired CDN: reject stale crawler optimization requests before fetching.
      { protocol: 'https', hostname: 'static-data.gaokao.cn' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'studyinchina.csc.edu.cn' },
      { protocol: 'https', hostname: 'i.imgur.com' },
      { protocol: 'https', hostname: 'wbzdwwvtbaftjxecgdxk.supabase.co' },
    ],
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },
  compress: true,
  poweredByHeader: false,
  generateEtags: true,
  httpAgentOptions: {
    keepAlive: true,
  },
  // S59: raise the per-page static-generation budget. The build
  // pre-renders 6,074 pages — most of them the N²
  // university-comparison route (5,460 pairs from 105
  // universities) and a long tail of `[slug]/programs`,
  // `[slug]/scholarships`, and `[country]` SSG pages. Each page
  // does a full-table Supabase query at build time, and when 9
  // workers all hit the DB at once on Railway's tighter CPU,
  // individual pages can spike past the 60s default and abort
  // after 3 retries (= 3 min/page). Raising to 180s keeps the
  // build from bouncing and burning the 9-min retry budget.
  // Combined with the data-fetcher memoization in S59 (3× per
  // page → 1×) and the worker-count reduction below, the per-page
  // DB pressure drops enough that the timeout rarely fires.
  staticPageGenerationTimeout: 180,
  // S39: consolidate www. → apex. Both https://studyinchina.academy
  // and https://www.studyinchina.academy reach the same content,
  // but the sitemap / JSON-LD / canonical all emit the apex so SEO
  // sees a single canonical. 301 (permanent) redirect any host
  // matching the www variant to the apex, preserving the path and
  // query string. The `has` filter only matches the exact host,
  // so this is a no-op in dev (localhost) and a no-op for the
  // apex itself.
  async redirects() {
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.studyinchina.academy' }],
        destination: 'https://studyinchina.academy/:path*',
        permanent: true,
      },
      // Phase 146 (SEO Task 3): consolidate duplicate URLs. All of
      // these use statusCode: 301 (true Moved Permanently) rather
      // than `permanent: true` (which emits 308) — both work for
      // Google, the spec asked for 301.
      //
      // (1) Top-level university profile pages → /universities/<slug>.
      // The top-level GuidePage profiles duplicate the live
      // /universities/<slug> detail pages; the /universities/ URL is
      // the canonical (it is what the sitemap, the directory, and
      // internal links use).
      ...[
        'peking-university',
        'tsinghua-university',
        'fudan-university',
        'shanghai-jiao-tong-university',
        'zhejiang-university',
        'nanjing-university',
        'university-of-science-and-technology-of-china',
        'wuhan-university',
        'sun-yat-sen-university',
        'harbin-institute-of-technology',
      ].map((slug) => ({
        source: `/${slug}`,
        destination: `/universities/${slug}`,
        statusCode: 301,
      })),
      // (2) Legacy vs-pages → the /universities/compare/ routes.
      {
        source: '/peking-university-vs-tsinghua',
        destination: '/universities/compare/peking-university/vs/tsinghua-university',
        statusCode: 301,
      },
      {
        source: '/peking-university-vs-fudan',
        destination: '/universities/compare/peking-university/vs/fudan-university',
        statusCode: 301,
      },
      // (3) Pure exam-prep CSCA pages → cscaprep.academy (Option C in
      // docs/csca-overlap.md). SICA keeps the admissions-angle CSCA
      // pages; syllabus / study-plan content lives on CSCA Prep.
      // Next.js redirects support external destinations — the
      // www→apex rule above already redirects cross-origin.
      {
        source: '/csca-mathematics-guide',
        destination: 'https://cscaprep.academy/guides/mathematics',
        statusCode: 301,
      },
      {
        source: '/csca-physics-guide',
        destination: 'https://cscaprep.academy/guides/physics',
        statusCode: 301,
      },
      {
        source: '/csca-chemistry-guide',
        destination: 'https://cscaprep.academy/guides/chemistry',
        statusCode: 301,
      },
      {
        source: '/csca-exam-preparation',
        destination: 'https://cscaprep.academy/csca/study-plan-12-week',
        statusCode: 301,
      },
      // Phase 149: the dates themselves are CSCA Prep's home turf
      // (the exam organizer publishes the live calendar there).
      // SICA's keep+fix pages focus on admissions decisions (who
      // must sit, MBBS links, exemptions, scores) — anything time-
      // sensitive about *upcoming* sittings routes to CSCA Prep.
      // /csca-exam-dates itself is deleted from the codebase; this
      // 301 is the safety net for any external link still pointing
      // at the old URL.
      {
        source: '/csca-exam-dates',
        destination: 'https://cscaprep.academy/exam-dates',
        statusCode: 301,
      },
    ];
  },
  // Phase 91: baseline security headers on every response. S144
  // adds a Content-Security-Policy that still allows the current
  // Next.js and Google Analytics scripts:
  //
  //   • script-src allows 'self' + inline ('unsafe-inline'+) +
  //     googletagmanager.com (gtag.js loader) +
  //     static.cloudflareinsights.com (Cloudflare Web Analytics
  //     beacon). Next.js ships a hydration bootstrap and a few
  //     Next-dev-only scripts that are inlined; the next-script
  //     nonce machinery is opt-in and we don't need it for the
  //     SICA pages because we have no third-party widgets that
  //     require it. We add 'unsafe-eval' because Next.js' RSC
  //     streaming + the development error overlay both rely on
  //     eval-shaped string transforms at runtime — tightening
  //     this to 'unsafe-eval' off breaks production rendering.
  //     frame-src is restricted to SICA's own origin + the GA
  //     host; the WhatsApp / Resend / Supabase integrations
  //     never embed cross-origin iframes.
  //   • style-src allows 'self' + inline (Tailwind 4 ships CSS
  //     custom properties through inline <style> at runtime).
  //   • img-src / media-src allow the CDN hosts we proxy
  //     (cdn.urongda.com, static-data.gaokao.cn, supabase storage
  //      signed URLs, the static seed image host) plus GA's
  //     image-pixel fallback hosts (*.google-analytics.com,
  //     *.googletagmanager.com).
  //   • connect-src allows SICA's API surface + Supabase + GA.
  //     The *.analytics.google.com wildcard does not match the
  //     bare host analytics.google.com, so that host is listed
  //     explicitly, along with *.g.doubleclick.net, www.google.com
  //     (gtag transport) and cloudflareinsights.com.
  //   • frame-ancestors 'self' (paired with X-Frame-Options).
  //   • base-uri 'self' so an injected <base> can't reframe
  //     relative URLs.
  //
  // We do NOT use a per-response nonce here — adding one would
  // require threading it through every server component. The
  // 'unsafe-inline' on script-src is the practical trade-off;
  // tighten with a documented nonce next tick if a way to add
  // third-party widgets arrives.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://*.googletagmanager.com https://static.cloudflareinsights.com",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob: https://cdn.urongda.com https://static-data.gaokao.cn https://images.unsplash.com https://studyinchina.csc.edu.cn https://i.imgur.com https://*.supabase.co https://*.google-analytics.com https://*.googletagmanager.com https://www.google.com https://*.g.doubleclick.net",
              "media-src 'self' https://*.supabase.co",
              "font-src 'self' data:",
              "connect-src 'self' https://*.supabase.co https://*.google-analytics.com https://*.analytics.google.com https://analytics.google.com https://*.g.doubleclick.net https://www.google.com https://cloudflareinsights.com https://*.googletagmanager.com",
              "frame-src 'self' https://*.googletagmanager.com",
              "frame-ancestors 'self'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join('; '),
          },
        ],
      },
    ];
  },
  experimental: {
    // `next upgrade --agent=security` writes this policy so future
    // advisories surface themselves: `next dev` / `next build` then show an
    // "Upgrade now" reminder (with a copyable agent prompt) instead of
    // silently running a version that has a known CVE. The November 2026
    // Next.js security release (16.4.5) is exactly what this would have
    // caught — 16.4.1 fixed the October advisories but not those.
    // Set to `false` to disable the reminder.
    agentUpgrade: 'security',
    optimizeCss: true,
    optimizePackageImports: ['lucide-react', 'react-icons'],
    // S59: reduce the static-export concurrency from the Next default
    // (8) to 4 to ease pressure on Supabase's connection pool during
    // the build. Many pages all querying at once was the root cause
    // of per-page spikes past 60s on Railway. NOTE: this is the
    // PER-WORKER concurrency (next/dist/export/worker.js:233), so
    // total concurrent page renders = `cpus` (below) × this value.
    // Before Phase 176 the worker count was whatever the builder's
    // CPU count implied, so on a 64-CPU box the real total was
    // 63 × 4 = 252 concurrent renders, not 4.
    staticGenerationMaxConcurrency: 4,
    // Phase 176: cap the build's worker-process count.
    //
    // Next derives it from `os.cpus().length - 1`
    // (next/dist/build/index.js → getNumberOfWorkers) and reuses that
    // ONE number for both "Collecting page data" AND "Generating
    // static pages". The Hostinger build container reports 64 CPUs,
    // so Next spawned 63 worker CHILD PROCESSES. Each one loads
    // @next/swc, whose Rust runtime starts its own tokio thread pool
    // — so the build tried to create ~4,000 threads, hit the
    // container's pid limit, and `spawn` failed with EAGAIN:
    //   "OS can't spawn worker thread: Resource temporarily
    //    unavailable (os error 11)" → fatal runtime error → SIGABRT
    //   → "Next.js build worker exited with code: null".
    //
    // Setting `cpus` explicitly takes the user-override branch of
    // getNumberOfWorkers, so the count no longer depends on how many
    // CPUs the builder happens to expose. This key is read by
    // NOTHING outside the build (verified by grep across
    // next/dist) — no effect on runtime, static generation semantics
    // or image optimization.
    //
    // 2 worker processes ≈ 150 threads in the worst case (no CPU
    // quota) and keeps memory well under a small build container's
    // ceiling. Total page-render concurrency becomes 2 × 4 = 8.
    // Raise it with NEXT_BUILD_WORKERS on a beefier builder.
    cpus: Number(process.env.NEXT_BUILD_WORKERS) || 2,
  },
  async rewrites() {
    return {
      beforeFiles: [
        // /sitemap.xml is the index. Next's sitemap.ts convention only
        // emits a urlset, so the index is a route handler and this
        // rewrite keeps the public URL crawlers already fetch.
        { source: '/sitemap.xml', destination: '/sitemap-index' },
        // MCP Server Card (SEP-1649). The route handler lives under
        // /api so the file-system router never has to deal with a
        // dot-prefixed directory; these rewrites publish the canonical
        // well-known URLs. The second path is the newer single-file
        // location some clients probe first — same document.
        { source: '/.well-known/mcp/server-card.json', destination: '/api/mcp/server-card' },
        { source: '/.well-known/mcp/server-card', destination: '/api/mcp/server-card' },
        { source: '/.well-known/mcp.json', destination: '/api/mcp/server-card' },
      ],
    };
  },
};

// Phase 67: wrap with @next/bundle-analyzer when ANALYZE=true.
// Off by default — adds ~30s to the build and emits ~50MB of HTML
// (treemap + sunburst visualizations). Run with `ANALYZE=true npx
// next build` or `ANALYZE=true bash scripts/build.sh` to investigate
// where the 1.3MB of homepage JS is coming from. Using eval-require
// here because next.config.ts is loaded by Node directly (not bundled),
// and @next/bundle-analyzer is a devDependency that's only installed
// for local analysis — the lazy require prevents a production deploy
// from breaking if the package is missing.
const withBundleAnalyzer = process.env.ANALYZE === 'true'
  ? eval('require')('@next/bundle-analyzer')({ enabled: true })
  : (nextConfig: unknown) => nextConfig;

// Wrap with @sentry/nextjs build-time tooling only when a real DSN
// is configured. Skipping the wrapper when SENTRY_DSN is unset
// keeps build logs clean for local dev and preview deploys that
// don't ship errors to Sentry. The runtime SDK is also env-gated
// (see src/instrumentation.ts) so this just removes build hooks.
const sentryDsn = process.env.SENTRY_DSN;
const sentryWrapped = sentryDsn
  ? withSentryConfig(baseConfig, {
      // Org + project slugs. Optional — only required if you want
      // source-map upload + release tracking via `sentry-cli`. SICA
      // isn't set up for source-map upload yet (manual step), so we
      // pass empty strings to silence the wizard prompt. Wire these
      // up when the user has a Sentry account.
      org: process.env.SENTRY_ORG ?? '',
      project: process.env.SENTRY_PROJECT ?? '',
      // Don't fail the build on missing source maps
      disableLogger: true,
      // Don't print tree-shaking messages
      silent: !process.env.CI,
      // Wider bundles are fine for a server app — Next's per-route
      // tree-shaking already keeps the client lean.
      widenClientFileUpload: true,
      // Strip uploaded source maps from the .next output after
      // Sentry ingests them (default-true in v10). Don't leak raw
      // TS to the public bundle.
      sourcemaps: {
        deleteSourcemapsAfterUpload: true,
      },
    })
  : baseConfig;

// Phase 67: apply bundle analyzer wrapper last so it observes the
// Sentry-wrapped config (or plain baseConfig if Sentry is off).
export default withBundleAnalyzer(sentryWrapped);
