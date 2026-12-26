import { describe, expect, it } from 'vitest';
import { decodeEntities, extractMetaDescription, extractTitle, htmlToMarkdown } from '@/lib/html-to-markdown';

describe('htmlToMarkdown', () => {
  it('converts headings, paragraphs and emphasis', () => {
    const md = htmlToMarkdown('<body><h1>Study in China</h1><p>Learn <strong>fast</strong> and <em>well</em>.</p></body>');
    expect(md).toContain('# Study in China');
    expect(md).toContain('Learn **fast** and *well*.');
  });

  it('drops navigation, footer, scripts and aria-hidden chrome', () => {
    const md = htmlToMarkdown(`
      <body>
        <nav><a href="/universities">Universities</a></nav>
        <main><h2>Programs</h2><p>Body copy</p></main>
        <footer><p>All rights reserved</p></footer>
        <script>console.log("tracking")</script>
        <div aria-hidden="true">decorative</div>
      </body>`);
    expect(md).toBe('## Programs\n\nBody copy');
  });

  it('resolves relative links and images against the base URL', () => {
    const md = htmlToMarkdown(
      '<body><p><a href="/programs">Programs</a> <img src="/logo.png" alt="SICA"></p></body>',
      { baseUrl: 'https://studyinchina.academy' },
    );
    expect(md).toContain('[Programs](https://studyinchina.academy/programs)');
    expect(md).toContain('![SICA](https://studyinchina.academy/logo.png)');
  });

  it('never emits javascript: or anchor-only links', () => {
    const md = htmlToMarkdown('<body><p><a href="javascript:alert(1)">Click</a> <a href="#top">Top</a></p></body>');
    expect(md).not.toContain('javascript:');
    expect(md).toContain('Click');
    expect(md).toContain('Top');
  });

  it('renders ordered and unordered lists', () => {
    const md = htmlToMarkdown('<body><ul><li>One</li><li>Two</li></ul><ol><li>First</li></ol></body>');
    expect(md).toContain('- One\n- Two');
    expect(md).toContain('1. First');
  });

  it('renders tables as GFM pipe tables', () => {
    const md = htmlToMarkdown(
      '<body><table><thead><tr><th>University</th><th>City</th></tr></thead><tbody><tr><td>Tsinghua</td><td>Beijing</td></tr></tbody></table></body>',
    );
    expect(md).toContain('| University | City |');
    expect(md).toContain('| --- | --- |');
    expect(md).toContain('| Tsinghua | Beijing |');
  });

  it('renders pre blocks as fenced code with the language hint', () => {
    const md = htmlToMarkdown('<body><pre><code class="language-json">{"a":1}</code></pre></body>');
    expect(md).toContain('\`\`\`json');
    expect(md).toContain('{"a":1}');
  });

  it('decodes entities and escapes markdown control characters', () => {
    expect(decodeEntities('Tom &amp; Jerry &#8212; &#x4e2d;')).toBe('Tom & Jerry — 中');
    const md = htmlToMarkdown('<body><p>2 * 3 = 6 [note]</p></body>');
    expect(md).toContain('2 \\* 3 = 6 \\[note\\]');
  });

  it('survives malformed markup without throwing', () => {
    expect(() => htmlToMarkdown('<body><div><p>Unclosed <b>bold</div></body>')).not.toThrow();
    expect(htmlToMarkdown('<body><p>Fine</p>')).toContain('Fine');
  });

  it('truncates very long documents', () => {
    const body = `<body><p>${'x'.repeat(500)}</p></body>`;
    const md = htmlToMarkdown(body, { maxChars: 100 });
    expect(md.length).toBeLessThan(200);
    expect(md).toContain('truncated at 100 characters');
  });
});

describe('metadata helpers', () => {
  it('reads the title and meta description', () => {
    const html = '<html><head><title>SICA | Study in China</title><meta name="description" content="Top Chinese universities"></head><body></body></html>';
    expect(extractTitle(html)).toBe('SICA | Study in China');
    expect(extractMetaDescription(html)).toBe('Top Chinese universities');
  });

  it('returns null when the tags are absent', () => {
    expect(extractTitle('<html><body>hi</body></html>')).toBeNull();
    expect(extractMetaDescription('<html><body>hi</body></html>')).toBeNull();
  });
});
