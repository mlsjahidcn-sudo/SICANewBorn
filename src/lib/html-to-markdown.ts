/**
 * html-to-markdown.ts
 *
 * Dependency-free HTML → Markdown conversion used to serve agents a
 * cheap, readable representation of a page when they ask for
 * `Accept: text/markdown` (see src/middleware.ts + /api/agent/markdown).
 *
 * Why hand-rolled: the alternative is pulling a converter package into a
 * production runtime for one route. This module only has to handle the
 * HTML this site actually emits (React SSR output), and it degrades to
 * plain text rather than throwing on anything it does not understand.
 *
 * Deliberate omissions: navigation, footers, scripts, styles, SVG and
 * form controls are dropped — an agent reading a page wants the content,
 * not the chrome. Anything marked `aria-hidden="true"` or
 * `data-agent-skip` is dropped too, so a page can opt an element out.
 */

export interface HtmlToMarkdownOptions {
  /** Absolute origin used to resolve relative href/src values. */
  baseUrl?: string;
  /** Hard cap on the returned string. Default 200,000 characters. */
  maxChars?: number;
}

interface TextNode {
  type: 'text';
  value: string;
}

interface ElementNode {
  type: 'element';
  tag: string;
  attrs: Record<string, string>;
  children: Node[];
}

type Node = TextNode | ElementNode;

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

/** Tags whose content is raw text and must not be parsed as markup. */
const RAW_TEXT_TAGS = new Set(['script', 'style', 'textarea', 'title']);

const SKIP_TAGS = new Set([
  'script', 'style', 'noscript', 'svg', 'template', 'head', 'iframe',
  'canvas', 'input', 'select', 'option', 'textarea', 'nav', 'footer',
  'link', 'meta', 'base', 'audio', 'video',
]);

const BLOCK_TAGS = new Set([
  'address', 'article', 'aside', 'blockquote', 'details', 'div', 'dl', 'dd',
  'dt', 'fieldset', 'figcaption', 'figure', 'form', 'h1', 'h2', 'h3', 'h4',
  'h5', 'h6', 'header', 'hgroup', 'hr', 'li', 'main', 'ol', 'p', 'pre',
  'section', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'ul',
]);

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  hellip: '…', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘',
  rdquo: '”', ldquo: '“', middot: '·', bull: '•', copy: '©',
  reg: '®', trade: '™', times: '×', deg: '°', euro: '€',
  pound: '£', yen: '¥',
};

export function decodeEntities(value: string): string {
  if (!value.includes('&')) return value;
  return value.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]*);/g, (match: string, body: string) => {
    if (body.startsWith('#')) {
      const hex = body[1] === 'x' || body[1] === 'X';
      const code = Number.parseInt(hex ? body.slice(2) : body.slice(1), hex ? 16 : 10);
      if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
        try {
          return String.fromCodePoint(code);
        } catch {
          return match;
        }
      }
      return match;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? match;
  });
}

const TAG_RE = /<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)((?:"[^"]*"|'[^']*'|[^>])*?)(\/?)>/y;
const ATTR_RE = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

function parseAttributes(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  if (!raw) return attrs;
  ATTR_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = ATTR_RE.exec(raw)) !== null) {
    const name = match[1].toLowerCase();
    const value = match[3] ?? match[4] ?? match[5] ?? '';
    attrs[name] = decodeEntities(value);
  }
  return attrs;
}

function parseHtml(html: string): ElementNode {
  const root: ElementNode = { type: 'element', tag: '#root', attrs: {}, children: [] };
  const stack: ElementNode[] = [root];
  let index = 0;

  const pushText = (value: string): void => {
    if (!value) return;
    const parent = stack[stack.length - 1];
    parent.children.push({ type: 'text', value });
  };

  while (index < html.length) {
    const lt = html.indexOf('<', index);
    if (lt === -1) {
      pushText(html.slice(index));
      break;
    }
    if (lt > index) pushText(html.slice(index, lt));

    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4);
      index = end === -1 ? html.length : end + 3;
      continue;
    }
    const next = html[lt + 1];
    if (next === '!' || next === '?') {
      const end = html.indexOf('>', lt);
      index = end === -1 ? html.length : end + 1;
      continue;
    }

    TAG_RE.lastIndex = lt;
    const match = TAG_RE.exec(html);
    if (!match) {
      pushText('<');
      index = lt + 1;
      continue;
    }

    const [full, closing, rawTag, rawAttrs, selfClosing] = match;
    const tag = rawTag.toLowerCase();
    index = lt + full.length;

    if (closing) {
      for (let i = stack.length - 1; i > 0; i -= 1) {
        if (stack[i].tag === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }

    if (RAW_TEXT_TAGS.has(tag)) {
      const closeTag = `</${tag}`;
      const closeIndex = html.toLowerCase().indexOf(closeTag, index);
      if (closeIndex === -1) {
        index = html.length;
      } else {
        const gt = html.indexOf('>', closeIndex);
        index = gt === -1 ? html.length : gt + 1;
      }
      continue;
    }

    const node: ElementNode = { type: 'element', tag, attrs: parseAttributes(rawAttrs), children: [] };
    stack[stack.length - 1].children.push(node);
    if (!VOID_TAGS.has(tag) && !selfClosing) stack.push(node);
  }

  return root;
}

function shouldSkip(node: ElementNode): boolean {
  if (SKIP_TAGS.has(node.tag)) return true;
  if (node.attrs['aria-hidden'] === 'true') return true;
  if ('data-agent-skip' in node.attrs) return true;
  return false;
}

function escapeMarkdown(text: string): string {
  return text.replace(/([\\`*_[\]])/g, '\\$1');
}

function collapseInline(text: string): string {
  return text
    .replace(/[^\S\n]+/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .trim();
}

function resolveUrl(raw: string | undefined, baseUrl?: string): string | null {
  const value = (raw ?? '').trim();
  if (!value) return null;
  if (value.startsWith('#')) return null;
  if (/^(javascript|data|vbscript|mailto|tel):/i.test(value)) return null;
  if (value.startsWith('//')) return `https:${value}`;
  if (/^[a-z][a-z\d+.-]*:/i.test(value)) return value;
  if (!baseUrl) return value;
  try {
    return new URL(value, baseUrl).toString();
  } catch {
    return value;
  }
}

interface RenderContext {
  baseUrl?: string;
}

function rawText(nodes: Node[]): string {
  let out = '';
  for (const node of nodes) {
    if (node.type === 'text') {
      out += decodeEntities(node.value);
      continue;
    }
    if (SKIP_TAGS.has(node.tag)) continue;
    out += rawText(node.children);
  }
  return out;
}

function renderInline(nodes: Node[], ctx: RenderContext): string {
  let out = '';
  for (const node of nodes) {
    if (node.type === 'text') {
      out += escapeMarkdown(decodeEntities(node.value));
      continue;
    }
    if (shouldSkip(node)) continue;
    out += renderInlineElement(node, ctx);
  }
  return collapseInline(out);
}

function renderInlineElement(node: ElementNode, ctx: RenderContext): string {
  switch (node.tag) {
    case 'br':
      return '\n';
    case 'img': {
      const src = resolveUrl(node.attrs.src, ctx.baseUrl);
      if (!src) return '';
      const alt = (node.attrs.alt ?? '').trim();
      return `![${escapeMarkdown(alt)}](${src})`;
    }
    case 'a': {
      const href = resolveUrl(node.attrs.href, ctx.baseUrl);
      const text = renderInline(node.children, ctx).trim();
      if (!href) return text;
      if (!text) return '';
      return `[${text}](${href})`;
    }
    case 'strong':
    case 'b': {
      const text = renderInline(node.children, ctx).trim();
      return text ? `**${text}**` : '';
    }
    case 'em':
    case 'i': {
      const text = renderInline(node.children, ctx).trim();
      return text ? `*${text}*` : '';
    }
    case 'code': {
      const text = rawText(node.children).trim();
      return text ? `\`${text.replace(/\`/g, "'")}\`` : '';
    }
    default:
      return renderInline(node.children, ctx);
  }
}

function renderList(node: ElementNode, ctx: RenderContext): string {
  const ordered = node.tag === 'ol';
  const items = node.children.filter(
    (child): child is ElementNode => child.type === 'element' && child.tag === 'li' && !shouldSkip(child),
  );
  const lines: string[] = [];
  items.forEach((item, position) => {
    const marker = ordered ? `${position + 1}. ` : '- ';
    const inner = renderBlocks(item.children, ctx).join('\n\n').trim();
    if (!inner) return;
    lines.push(
      inner
        .split('\n')
        .map((line, lineIndex) => (lineIndex === 0 ? marker + line : `  ${line}`))
        .join('\n'),
    );
  });
  return lines.join('\n');
}

function renderTable(node: ElementNode, ctx: RenderContext): string {
  const rows: string[][] = [];

  const collect = (parent: ElementNode): void => {
    for (const child of parent.children) {
      if (child.type !== 'element' || shouldSkip(child)) continue;
      if (child.tag === 'tr') {
        const cells: string[] = [];
        for (const cell of child.children) {
          if (cell.type === 'element' && (cell.tag === 'td' || cell.tag === 'th')) {
            cells.push(
              renderInline(cell.children, ctx)
                .replace(/\n/g, ' ')
                .replace(/\|/g, '\\|')
                .trim(),
            );
          }
        }
        if (cells.length > 0) rows.push(cells);
      } else if (child.tag === 'thead' || child.tag === 'tbody' || child.tag === 'tfoot') {
        collect(child);
      }
    }
  };

  collect(node);
  if (rows.length === 0) return '';

  const width = Math.max(...rows.map((row) => row.length));
  const pad = (row: string[]): string[] => {
    const copy = [...row];
    while (copy.length < width) copy.push('');
    return copy;
  };

  const header = pad(rows[0]);
  const lines = [`| ${header.join(' | ')} |`, `| ${header.map(() => '---').join(' | ')} |`];
  for (const row of rows.slice(1)) lines.push(`| ${pad(row).join(' | ')} |`);
  return lines.join('\n');
}

function renderCodeBlock(node: ElementNode): string {
  let language = '';
  const findCode = (parent: ElementNode): void => {
    for (const child of parent.children) {
      if (child.type !== 'element') continue;
      if (child.tag === 'code') {
        const match = /(?:^|\s)language-([\w-]+)/.exec(child.attrs.class ?? '');
        if (match) language = match[1];
        return;
      }
      findCode(child);
    }
  };
  findCode(node);
  const text = rawText(node.children).replace(/\n+$/, '');
  return `\`\`\`${language}\n${text}\n\`\`\``;
}

function renderBlockElement(node: ElementNode, ctx: RenderContext): string[] {
  switch (node.tag) {
    case 'h1':
    case 'h2':
    case 'h3':
    case 'h4':
    case 'h5':
    case 'h6': {
      const level = Number(node.tag.slice(1));
      const text = renderInline(node.children, ctx).trim();
      return text ? [`${'#'.repeat(level)} ${text}`] : [];
    }
    case 'hr':
      return ['---'];
    case 'pre': {
      const block = renderCodeBlock(node);
      return block ? [block] : [];
    }
    case 'blockquote': {
      const inner = renderBlocks(node.children, ctx);
      if (inner.length === 0) return [];
      return [inner.join('\n\n').split('\n').map((line) => `> ${line}`.trimEnd()).join('\n')];
    }
    case 'ul':
    case 'ol': {
      const list = renderList(node, ctx);
      return list ? [list] : [];
    }
    case 'table': {
      const table = renderTable(node, ctx);
      return table ? [table] : [];
    }
    default:
      return renderBlocks(node.children, ctx);
  }
}

function renderBlocks(nodes: Node[], ctx: RenderContext): string[] {
  const blocks: string[] = [];
  let inline = '';

  const flush = (): void => {
    const text = inline.trim();
    if (text) blocks.push(text);
    inline = '';
  };

  for (const node of nodes) {
    if (node.type === 'text') {
      inline += escapeMarkdown(decodeEntities(node.value));
      continue;
    }
    if (shouldSkip(node)) continue;
    if (BLOCK_TAGS.has(node.tag)) {
      flush();
      blocks.push(...renderBlockElement(node, ctx));
    } else {
      inline += renderInlineElement(node, ctx);
    }
  }
  flush();

  return blocks.filter((block) => block.trim().length > 0);
}

function extractBody(html: string): string {
  const match = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(html);
  return match ? match[1] : html;
}

export function extractTitle(html: string): string | null {
  const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  if (!match) return null;
  const title = collapseInline(decodeEntities(match[1]));
  return title || null;
}

export function extractMetaDescription(html: string): string | null {
  const match = /<meta[^>]+name=["']description["'][^>]*>/i.exec(html);
  if (!match) return null;
  const content = /content=["']([^"']*)["']/i.exec(match[0]);
  if (!content) return null;
  const description = collapseInline(decodeEntities(content[1]));
  return description || null;
}

export function htmlToMarkdown(html: string, options: HtmlToMarkdownOptions = {}): string {
  const root = parseHtml(extractBody(html));
  const blocks = renderBlocks(root.children, { baseUrl: options.baseUrl });
  let out = blocks.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();

  const maxChars = options.maxChars ?? 200_000;
  if (out.length > maxChars) {
    out = `${out.slice(0, maxChars)}\n\n… truncated at ${maxChars} characters.`;
  }
  return out;
}
