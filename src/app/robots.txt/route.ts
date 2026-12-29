import { SITE_URL } from '@/lib/site-url';

export const revalidate = 3600;

/**
 * robots.txt as a route handler rather than app/robots.ts.
 *
 * Next's MetadataRoute.Robots type has no way to emit a custom
 * directive, and the Content-Signal line (how AI systems may use this
 * content) is exactly that. So the policy is written out here in full.
 *
 * Policy, unchanged from the previous robots.ts:
 *   - every crawler may read the public site
 *   - /api/, /static/, /admin/, /student/, /partner/, /login/ are blocked
 *   - the major AI / LLM crawlers are explicitly allowed (minus the
 *     internals above) so SICA stays indexable in ChatGPT, Claude,
 *     Perplexity, Google AI Overviews and Gemini
 *   - /_next/ is deliberately NOT blocked: that would block
 *     /_next/static CSS/JS and /_next/image
 */

const DEFAULT_DISALLOW = ['/api/', '/static/', '/admin/', '/student/', '/partner/', '/login/'];
const AI_DISALLOW = ['/api/', '/admin/', '/student/', '/partner/', '/login/'];

const AI_USER_AGENTS = [
  'GPTBot',
  'ChatGPT-User',
  'OAI-SearchBot',
  'ClaudeBot',
  'Claude-Web',
  'PerplexityBot',
  'Perplexity-User',
  'Google-Extended',
  'Googlebot',
  'Applebot-Extended',
];

export function GET(): Response {
  const lines: string[] = [
    '# SICA — https://studyinchina.academy',
    '# Content-Signal declares how this content may be used by AI systems:',
    '# searchable and quotable in AI answers, not licensed for model training.',
    '',
    'User-agent: *',
    'Content-Signal: search=yes, ai-train=no, ai-input=yes',
    'Allow: /',
    ...DEFAULT_DISALLOW.map((path) => `Disallow: ${path}`),
  ];

  for (const agent of AI_USER_AGENTS) {
    lines.push('', `User-agent: ${agent}`, 'Content-Signal: search=yes, ai-train=no, ai-input=yes', 'Allow: /', ...AI_DISALLOW.map((path) => `Disallow: ${path}`));
  }

  lines.push('', `Sitemap: ${SITE_URL}/sitemap.xml`, '');

  return new Response(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
