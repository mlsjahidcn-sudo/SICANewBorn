/**
 * Content negotiation for agent clients.
 *
 * A browser asks for `text/html`; an agent that wants the cheap
 * representation asks for `text/markdown`. The middleware rewrites those
 * requests to /api/agent/markdown, which converts the page.
 */

/**
 * True when the client explicitly prefers Markdown over HTML.
 *
 * Only an explicit `text/markdown` (or `text/md`) counts — the wildcard
 * media range is what every browser and crawler sends by default, and
 * switching those to Markdown would break the site for humans.
 * `text/markdown` wins only when its q-value is not below HTML's.
 */
export function acceptsMarkdown(accept: string | null | undefined): boolean {
  if (!accept) return false;

  const entries = accept
    .split(',')
    .map((part, index) => {
      const [rawType, ...params] = part.trim().split(';');
      const qParam = params.map((p) => p.trim().toLowerCase()).find((p) => p.startsWith('q='));
      const parsed = qParam ? Number.parseFloat(qParam.slice(2)) : 1;
      return { type: (rawType ?? '').trim().toLowerCase(), q: Number.isFinite(parsed) ? parsed : 0, index };
    })
    .filter((entry) => entry.type.length > 0);

  const markdown = entries.filter((entry) => entry.type === 'text/markdown' || entry.type === 'text/md');
  if (markdown.length === 0) return false;

  const markdownQ = Math.max(...markdown.map((entry) => entry.q));
  if (markdownQ <= 0) return false;

  const html = entries.filter(
    (entry) => entry.type === 'text/html' || entry.type === 'application/xhtml+xml',
  );
  if (html.length === 0) return true;

  return markdownQ >= Math.max(...html.map((entry) => entry.q));
}
