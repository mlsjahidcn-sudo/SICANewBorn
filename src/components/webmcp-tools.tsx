'use client';

import { useEffect } from 'react';

/**
 * WebMCP tool registration for in-browser agents.
 *
 * On page load this registers read-only tools on `navigator.modelContext`
 * (and `document.modelContext` where a runtime exposes it there instead),
 * so an agent browsing the page can search the catalogue and read the
 * current page as Markdown instead of scraping the DOM.
 *
 * Everything here runs as the visitor, against the same public endpoints
 * the page itself calls — no new data surface. Registration is
 * feature-detected and wrapped in try/catch: a browser without WebMCP,
 * or a runtime that rejects a tool, must never break the page.
 */

interface ModelContextToolResult {
  content: Array<{ type: 'text'; text: string }>;
}

interface ModelContextTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: { readOnlyHint?: boolean };
  execute: (input: Record<string, unknown>) => Promise<ModelContextToolResult>;
}

interface ModelContextLike {
  registerTool: (tool: ModelContextTool) => unknown;
  unregisterTool?: (name: string) => unknown;
  waitForToolsUntil?: (promise: Promise<unknown>) => unknown;
}

declare global {
  interface Navigator {
    modelContext?: ModelContextLike;
  }
  interface Document {
    modelContext?: ModelContextLike;
  }
}

const MAX_RESULTS = 25;

function clampLimit(value: unknown, fallback = 10): number {
  const parsed = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(MAX_RESULTS, Math.max(1, Math.trunc(parsed)));
}

function textResult(text: string): ModelContextToolResult {
  return { content: [{ type: 'text', text }] };
}

function readString(input: Record<string, unknown>, key: string): string | null {
  const value = input[key];
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function absolute(path: string): string {
  return typeof window === 'undefined' ? path : `${window.location.origin}${path}`;
}

function pick(source: Record<string, unknown>, keys: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    const value = source[key];
    if (value !== undefined && value !== null && value !== '') out[key] = value;
  }
  return out;
}

function rowsOf(data: Record<string, unknown>, key: string): Record<string, unknown>[] {
  const value = data[key];
  return Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
}

async function fetchJson(path: string, params: URLSearchParams): Promise<Record<string, unknown>> {
  const query = params.toString();
  const response = await fetch(query ? `${path}?${query}` : path, {
    credentials: 'same-origin',
    headers: { accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`${path} responded ${response.status}`);
  return (await response.json()) as Record<string, unknown>;
}

const WEB_MCP_TOOLS: ModelContextTool[] = [
  {
    name: 'search_programs',
    description:
      'Search SICA degree programs taught in China by keyword, degree level, teaching language or scholarship availability. Returns program name, degree, language, duration, tuition and the canonical page URL. Use this before answering questions about what to study in China.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Free-text keyword: program name, university name or field.' },
        degree: { type: 'string', description: 'Degree level, e.g. Bachelor, Master, PhD, Non-degree.' },
        language: { type: 'string', description: 'Teaching language, e.g. English or Chinese.' },
        scholarshipOnly: { type: 'boolean', description: 'Only programs that offer scholarships.' },
        limit: { type: 'number', description: 'Maximum results (1-25, default 10).' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
    execute: async (input) => {
      const params = new URLSearchParams();
      const query = readString(input, 'query');
      const degree = readString(input, 'degree');
      const language = readString(input, 'language');
      if (query) params.set('search', query);
      if (degree) params.set('degree', degree);
      if (language) params.set('language', language);
      if (input.scholarshipOnly === true) params.set('scholarship', '1');
      params.set('limit', String(clampLimit(input.limit)));

      const data = await fetchJson('/api/programs', params);
      const rows = rowsOf(data, 'programs');
      return textResult(
        JSON.stringify({
          total: data.total ?? rows.length,
          programs: rows.map((row) => ({
            ...pick(row, ['name', 'nameCn', 'degree', 'language', 'discipline', 'duration', 'tuition', 'scholarshipAvailable', 'intake']),
            universitySlug: row.universitySlug,
            url: absolute(`/programs/${String(row.slug ?? '')}`),
          })),
        }),
      );
    },
  },
  {
    name: 'search_universities',
    description:
      'Search Chinese universities listed on SICA by keyword, city, tag (985 / 211 / Double First Class) or type. Returns name, city, ranking, rating, tags and the canonical page URL.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Free-text keyword: university name (English or Chinese) or city.' },
        city: { type: 'string', description: 'City filter, e.g. Shanghai.' },
        tag: { type: 'string', description: 'Tag filter, e.g. 985, 211, Double First Class.' },
        type: { type: 'string', description: 'Public or Private.' },
        limit: { type: 'number', description: 'Maximum results (1-25, default 10).' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
    execute: async (input) => {
      const params = new URLSearchParams();
      const query = readString(input, 'query');
      const city = readString(input, 'city');
      const tag = readString(input, 'tag');
      const type = readString(input, 'type');
      if (query) params.set('search', query);
      if (city) params.set('city', city);
      if (tag) params.set('tag', tag);
      if (type) params.set('type', type);
      params.set('limit', String(clampLimit(input.limit)));

      const data = await fetchJson('/api/universities', params);
      const rows = rowsOf(data, 'universities');
      return textResult(
        JSON.stringify({
          total: data.total ?? rows.length,
          universities: rows.map((row) => ({
            ...pick(row, ['name', 'nameCn', 'city', 'ranking', 'rating', 'type', 'tags', 'qsRanking', 'intake']),
            url: absolute(`/universities/${String(row.slug ?? '')}`),
          })),
        }),
      );
    },
  },
  {
    name: 'search_scholarships',
    description:
      'Search scholarships for international students in China by keyword, coverage type (Full / Partial) or degree level. Returns name, coverage, eligible regions, deadline and the canonical page URL.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Free-text keyword, e.g. CSC or Confucius Institute.' },
        type: { type: 'string', description: 'Full or Partial.' },
        degreeLevel: { type: 'string', description: 'Degree level the scholarship covers, e.g. Master.' },
        limit: { type: 'number', description: 'Maximum results (1-25, default 10).' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
    execute: async (input) => {
      const params = new URLSearchParams();
      const query = readString(input, 'query');
      const type = readString(input, 'type');
      const degreeLevel = readString(input, 'degreeLevel');
      if (query) params.set('search', query);
      if (type) params.set('type', type);
      if (degreeLevel) params.set('degreeLevel', degreeLevel);
      params.set('limit', String(clampLimit(input.limit)));

      const data = await fetchJson('/api/scholarships', params);
      const rows = rowsOf(data, 'scholarships');
      return textResult(
        JSON.stringify({
          total: data.total ?? rows.length,
          scholarships: rows.map((row) => ({
            ...pick(row, ['name', 'nameCn', 'type', 'coverage', 'degreeLevels', 'eligibleRegions', 'duration', 'deadline', 'applicationMethod']),
            url: absolute(`/scholarships/${String(row.slug ?? '')}`),
          })),
        }),
      );
    },
  },
  {
    name: 'get_page_markdown',
    description:
      'Read the current page as Markdown — the same content the visitor sees, without navigation, scripts or styling. Use this to summarise or quote the page instead of scraping its HTML.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
    execute: async () => {
      const path = `${window.location.pathname}${window.location.search}`;
      const response = await fetch(`/api/agent/markdown?path=${encodeURIComponent(path)}`, {
        credentials: 'same-origin',
        headers: { accept: 'text/markdown' },
      });
      if (!response.ok) return textResult(`Could not read this page as Markdown (HTTP ${response.status}).`);
      return textResult(await response.text());
    },
  },
];

function collectCleanup(
  handle: unknown,
  context: ModelContextLike,
  name: string,
  cleanups: Array<() => void>,
): void {
  if (typeof handle === 'function') {
    cleanups.push(handle as () => void);
    return;
  }
  if (handle && typeof (handle as { unregister?: unknown }).unregister === 'function') {
    cleanups.push(() => (handle as { unregister: () => void }).unregister());
    return;
  }
  if (typeof context.unregisterTool === 'function') {
    cleanups.push(() => {
      context.unregisterTool?.(name);
    });
  }
}

export function WebMcpTools(): null {
  useEffect(() => {
    if (typeof navigator === 'undefined' || typeof document === 'undefined') return;

    // Current Chromium exposes the per-document API; retain support for
    // older runtimes exposing navigator.modelContext without double registration.
    const context = document.modelContext ?? navigator.modelContext;
    if (!context || typeof context.registerTool !== 'function') return;
    const cleanups: Array<() => void> = [];
    const pending: Promise<unknown>[] = [];
    let disposed = false;

    const cleanupSafely = (callback: () => void) => {
      try { callback(); } catch { /* A registry must never break the page. */ }
    };
    const rememberHandle = (handle: unknown, name: string) => {
      if (disposed) {
        const late: Array<() => void> = [];
        // A late async registration may return its own disposer. Avoid
        // unregistering by name after a newer React mount has registered it.
        collectCleanup(handle, { registerTool: context.registerTool }, name, late);
        late.forEach(cleanupSafely);
      } else {
        collectCleanup(handle, context, name, cleanups);
      }
    };
    for (const tool of WEB_MCP_TOOLS) {
      try {
        const handle = context.registerTool(tool);
        if (handle && typeof (handle as Promise<unknown>).then === 'function') {
          pending.push(Promise.resolve(handle).then((value) => rememberHandle(value, tool.name), () => undefined));
        } else {
          rememberHandle(handle, tool.name);
        }
      } catch { /* Unsupported or rejected registration is non-fatal. */ }
    }
    if (pending.length) {
      try { context.waitForToolsUntil?.(Promise.allSettled(pending)); } catch { /* Older runtime. */ }
    }
    return () => {
      disposed = true;
      cleanups.forEach(cleanupSafely);
    };
  }, []);

  return null;
}
