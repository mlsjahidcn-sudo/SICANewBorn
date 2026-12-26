import { SITE_URL } from '@/lib/site-url';

/**
 * Single source of truth for the SICA MCP server identity.
 *
 * The endpoint (/api/mcp) and the published Server Card
 * (/.well-known/mcp/server-card.json) both read from here, so the
 * protocolVersion, name and version a client discovers can never drift
 * from what the transport actually negotiates.
 */

export const MCP_PROTOCOL_VERSION = '2025-06-18';
export const MCP_SERVER_NAME = 'studyinchina.academy';
export const MCP_SERVER_TITLE = 'SICA — Study in China';
export const MCP_SERVER_VERSION = '1.0.0';
export const MCP_SERVER_DESCRIPTION =
  "Read-only access to SICA's catalogue of Chinese universities, degree programs and scholarships for international students. Search by keyword, city, degree level, teaching language or scholarship availability and get canonical page URLs back.";

export const MCP_ENDPOINT_PATH = '/api/mcp';
export const MCP_ENDPOINT_URL = `${SITE_URL}${MCP_ENDPOINT_PATH}`;

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export const MCP_CAPABILITIES = {
  tools: { listChanged: false },
} as const;

export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'search_programs',
    description:
      'Search SICA degree programs taught in China by keyword, degree level, teaching language, city or scholarship availability. Returns program name, university slug, degree, language, duration, tuition and the canonical page URL. Use this to answer "what can I study in China" questions.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Free-text keyword: program name, university name or field.' },
        degree: { type: 'string', description: 'Degree level, e.g. Bachelor, Master, PhD, Non-degree.' },
        language: { type: 'string', description: 'Teaching language, e.g. English or Chinese.' },
        city: { type: 'string', description: 'City the university is located in, e.g. Beijing.' },
        scholarshipOnly: { type: 'boolean', description: 'Only programs that offer scholarships.' },
        limit: { type: 'number', description: 'Maximum results (1-25, default 10).' },
      },
      additionalProperties: false,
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
  },
];
