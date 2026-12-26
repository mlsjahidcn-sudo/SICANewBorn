import { supabaseServer, isSupabaseServerConfigured } from '@/lib/supabase-server';
import { scholarships as staticScholarships } from '@/lib/data';
import { mapScholarshipFromDb } from '@/lib/catalog-mappers';
import { sanitizeOrTerm } from '@/lib/postgrest';
import { parseProgramQueryParams, queryPrograms } from '@/lib/program-query';
import { parseUniversityQueryParams, queryUniversities } from '@/lib/university-query';
import { checkPublicRateLimit } from '@/lib/rate-limit';
import {
  MCP_CAPABILITIES,
  MCP_PROTOCOL_VERSION,
  MCP_SERVER_DESCRIPTION,
  MCP_SERVER_NAME,
  MCP_SERVER_TITLE,
  MCP_SERVER_VERSION,
  MCP_TOOLS,
} from '@/lib/mcp-server';
import { SITE_URL } from '@/lib/site-url';

export const dynamic = 'force-dynamic';

/**
 * POST /api/mcp — SICA's read-only MCP endpoint (Streamable HTTP,
 * JSON responses; no server-initiated SSE stream).
 *
 * Implements the JSON-RPC 2.0 subset an MCP client needs: initialize,
 * notifications/initialized, ping, tools/list and tools/call. Every tool
 * is read-only and backed by the same public catalogue queries the
 * website uses, so an agent can never reach data a visitor could not.
 */

const MAX_LIMIT = 25;
const MAX_BATCH = 20;

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version',
  'Access-Control-Max-Age': '86400',
};

type JsonRpcId = string | number | null;

interface JsonRpcRequest {
  jsonrpc?: unknown;
  id?: JsonRpcId;
  method?: unknown;
  params?: unknown;
}

function rpcResult(id: JsonRpcId, result: unknown): Record<string, unknown> {
  return { jsonrpc: '2.0', id, result };
}

function rpcError(id: JsonRpcId, code: number, message: string): Record<string, unknown> {
  return { jsonrpc: '2.0', id, error: { code, message } };
}

function jsonResponse(body: unknown, status: number, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...CORS_HEADERS,
      ...extra,
    },
  });
}

function readString(args: Record<string, unknown>, key: string): string | null {
  const value = args[key];
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readLimit(args: Record<string, unknown>): number {
  const value = args.limit;
  const parsed = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(parsed)) return 10;
  return Math.min(MAX_LIMIT, Math.max(1, Math.trunc(parsed)));
}

/** The agent-facing shape of a scholarship row — no long prose fields. */
function summarizeScholarship(row: Record<string, unknown>): Record<string, unknown> {
  return {
    name: row.name,
    nameCn: row.nameCn,
    type: row.type,
    coverage: row.coverage,
    degreeLevels: row.degreeLevels,
    eligibleRegions: row.eligibleRegions,
    duration: row.duration,
    deadline: row.deadline,
    applicationMethod: row.applicationMethod,
    url: `${SITE_URL}/scholarships/${String(row.slug ?? '')}`,
  };
}

async function searchScholarships(
  args: Record<string, unknown>,
): Promise<{ scholarships: Record<string, unknown>[]; total: number }> {
  const search = readString(args, 'query');
  const type = readString(args, 'type');
  const degreeLevel = readString(args, 'degreeLevel');
  const limit = readLimit(args);

  if (isSupabaseServerConfigured() && supabaseServer) {
    let query = supabaseServer.from('scholarships').select('*', { count: 'exact' });
    if (type) query = query.eq('type', type);
    if (degreeLevel) query = query.contains('degree_levels', [degreeLevel]);
    const term = search ? sanitizeOrTerm(search) : '';
    if (term) query = query.or(`name.ilike.%${term}%,name_cn.ilike.%${term}%`);

    const { data, count, error } = await query.order('name', { ascending: true }).range(0, limit - 1);
    if (!error && data) {
      const hasFilters = Boolean(type || degreeLevel || term);
      if (data.length > 0 || hasFilters) {
        return {
          scholarships: data.map((row) => summarizeScholarship(mapScholarshipFromDb(row))),
          total: count ?? data.length,
        };
      }
    }
  }

  let filtered = [...staticScholarships];
  if (type) filtered = filtered.filter((s) => s.type === type);
  if (degreeLevel) filtered = filtered.filter((s) => s.degreeLevels.includes(degreeLevel));
  if (search) {
    const needle = search.toLowerCase();
    filtered = filtered.filter((s) => s.name.toLowerCase().includes(needle) || s.nameCn.includes(search));
  }
  return {
    scholarships: filtered.slice(0, limit).map((s) => summarizeScholarship({ ...s })),
    total: filtered.length,
  };
}

async function runTool(name: string, args: Record<string, unknown>): Promise<string> {
  switch (name) {
    case 'search_programs': {
      const params = new URLSearchParams();
      const query = readString(args, 'query');
      const degree = readString(args, 'degree');
      const language = readString(args, 'language');
      const city = readString(args, 'city');
      if (query) params.set('search', query);
      if (degree) params.set('degree', degree);
      if (language) params.set('language', language);
      if (city) params.set('city', city);
      if (args.scholarshipOnly === true) params.set('scholarship', '1');
      params.set('limit', String(readLimit(args)));

      const result = await queryPrograms(parseProgramQueryParams(params));
      return JSON.stringify({
        total: result.total,
        programs: result.programs.map((program) => ({
          name: program.name,
          nameCn: program.nameCn,
          degree: program.degree,
          language: program.language,
          discipline: program.discipline,
          duration: program.duration,
          tuition: program.tuition,
          scholarshipAvailable: program.scholarshipAvailable,
          intake: program.intake,
          universitySlug: program.universitySlug,
          url: `${SITE_URL}/programs/${program.slug}`,
        })),
      });
    }
    case 'search_universities': {
      const params = new URLSearchParams();
      const query = readString(args, 'query');
      const city = readString(args, 'city');
      const tag = readString(args, 'tag');
      const type = readString(args, 'type');
      if (query) params.set('search', query);
      if (city) params.set('city', city);
      if (tag) params.set('tag', tag);
      if (type) params.set('type', type);
      params.set('limit', String(readLimit(args)));

      const result = await queryUniversities(parseUniversityQueryParams(params));
      return JSON.stringify({
        total: result.total,
        universities: result.universities.map((university) => ({
          name: university.name,
          nameCn: university.nameCn,
          city: university.city,
          ranking: university.ranking,
          rating: university.rating,
          type: university.type,
          tags: university.tags,
          qsRanking: university.qsRanking,
          intake: university.intake,
          url: `${SITE_URL}/universities/${university.slug}`,
        })),
      });
    }
    case 'search_scholarships': {
      const result = await searchScholarships(args);
      return JSON.stringify({ total: result.total, scholarships: result.scholarships });
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

async function handleOne(raw: unknown): Promise<Record<string, unknown> | null> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return rpcError(null, -32600, 'Invalid Request');
  }

  const request = raw as JsonRpcRequest;
  const id: JsonRpcId = request.id ?? null;
  const isNotification = request.id === undefined;
  const method = typeof request.method === 'string' ? request.method : '';
  if (!method) return rpcError(id, -32600, 'Invalid Request');

  try {
    switch (method) {
      case 'initialize':
        return rpcResult(id, {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: MCP_CAPABILITIES,
          serverInfo: { name: MCP_SERVER_NAME, title: MCP_SERVER_TITLE, version: MCP_SERVER_VERSION },
          instructions: MCP_SERVER_DESCRIPTION,
        });
      case 'notifications/initialized':
      case 'notifications/cancelled':
        return isNotification ? null : rpcResult(id, {});
      case 'ping':
        return rpcResult(id, {});
      case 'tools/list':
        return rpcResult(id, { tools: MCP_TOOLS });
      case 'tools/call': {
        const params = (request.params ?? {}) as { name?: unknown; arguments?: unknown };
        const name = typeof params.name === 'string' ? params.name : '';
        if (!MCP_TOOLS.some((tool) => tool.name === name)) {
          return rpcError(id, -32602, `Unknown tool: ${name}`);
        }
        const args =
          params.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments)
            ? (params.arguments as Record<string, unknown>)
            : {};
        try {
          const text = await runTool(name, args);
          return rpcResult(id, { content: [{ type: 'text', text }], isError: false });
        } catch (error) {
          const message = error instanceof Error ? error.message : 'unexpected error';
          return rpcResult(id, { content: [{ type: 'text', text: `Tool failed: ${message}` }], isError: true });
        }
      }
      default:
        return isNotification ? null : rpcError(id, -32601, `Method not found: ${method}`);
    }
  } catch {
    return rpcError(id, -32603, 'Internal error');
  }
}

export async function POST(request: Request): Promise<Response> {
  const limit = checkPublicRateLimit({
    action: 'mcp',
    request,
    maxPerIp: 120,
    maxGlobal: 5000,
    windowMs: 60_000,
  });
  if (limit.blocked) {
    return jsonResponse(rpcError(null, -32000, 'Rate limit exceeded'), 429, {
      'Retry-After': String(limit.retryAfterSec),
    });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse(rpcError(null, -32700, 'Parse error'), 400);
  }

  if (Array.isArray(payload)) {
    if (payload.length === 0 || payload.length > MAX_BATCH) {
      return jsonResponse(rpcError(null, -32600, 'Invalid Request'), 400);
    }
    const responses: Record<string, unknown>[] = [];
    for (const item of payload) {
      const response = await handleOne(item);
      if (response) responses.push(response);
    }
    if (responses.length === 0) return new Response(null, { status: 202, headers: CORS_HEADERS });
    return jsonResponse(responses, 200);
  }

  const single = await handleOne(payload);
  if (!single) return new Response(null, { status: 202, headers: CORS_HEADERS });
  return jsonResponse(single, 200);
}

export function GET(): Response {
  return jsonResponse(rpcError(null, -32000, 'Send JSON-RPC requests with POST.'), 405, {
    Allow: 'POST, OPTIONS',
  });
}

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}
