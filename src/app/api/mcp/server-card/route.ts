import {
  MCP_CAPABILITIES,
  MCP_ENDPOINT_URL,
  MCP_PROTOCOL_VERSION,
  MCP_SERVER_DESCRIPTION,
  MCP_SERVER_NAME,
  MCP_SERVER_TITLE,
  MCP_SERVER_VERSION,
  MCP_TOOLS,
} from '@/lib/mcp-server';
import { SITE_URL } from '@/lib/site-url';

export const revalidate = 3600;

/**
 * MCP Server Card (SEP-1649), served at
 * /.well-known/mcp/server-card.json through the next.config.ts rewrite.
 *
 * The card carries both shapes in circulation — the SEP-1649 keys
 * (serverInfo / transport / capabilities) and the newer top-level
 * name / version / remotes form — because clients and directories read
 * one or the other. Both describe the same live endpoint.
 */
export function GET(): Response {
  const card = {
    $schema: 'https://static.modelcontextprotocol.io/schemas/server-card/v1.json',
    name: MCP_SERVER_NAME,
    title: MCP_SERVER_TITLE,
    version: MCP_SERVER_VERSION,
    description: MCP_SERVER_DESCRIPTION,
    websiteUrl: SITE_URL,
    protocolVersion: MCP_PROTOCOL_VERSION,
    serverInfo: {
      name: MCP_SERVER_TITLE,
      version: MCP_SERVER_VERSION,
      description: MCP_SERVER_DESCRIPTION,
      homepage: SITE_URL,
    },
    transport: {
      type: 'streamable-http',
      url: MCP_ENDPOINT_URL,
      endpoint: MCP_ENDPOINT_URL,
    },
    remotes: [{ type: 'streamable-http', url: MCP_ENDPOINT_URL }],
    capabilities: MCP_CAPABILITIES,
    authentication: { required: false, type: 'none' },
    tools: MCP_TOOLS.map((tool) => ({ name: tool.name, description: tool.description })),
  };

  return new Response(JSON.stringify(card, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
      'Access-Control-Allow-Origin': '*',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
