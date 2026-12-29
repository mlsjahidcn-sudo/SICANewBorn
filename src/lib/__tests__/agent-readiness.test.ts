import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET as robots } from '@/app/robots.txt/route';
import { GET as serverCard } from '@/app/api/mcp/server-card/route';
import { GET as markdown } from '@/app/api/agent/markdown/route';
import { getOrganizationSchema } from '@/lib/structured-data';
import { SITE_URL } from '@/lib/site-url';

afterEach(() => vi.unstubAllGlobals());

describe('agent-ready public surfaces', () => {
  it('declares content signals for every crawler group while preserving private path exclusions', async () => {
    const body = await robots().text();
    const groups = body.split(/\n\n/).filter((group) => group.startsWith('User-agent:'));
    expect(groups.length).toBeGreaterThan(1);
    for (const group of groups) {
      expect(group).toContain('Content-Signal: search=yes, ai-train=no, ai-input=yes');
      expect(group).toContain('Disallow: /student/');
      expect(group).toContain('Disallow: /admin/');
      expect(group).toContain('Disallow: /partner/');
    }
  });
  it('advertises the real public MCP endpoint and read-only catalog tools', async () => {
    const card = await serverCard().json();
    expect(card.transport.url).toBe(`${SITE_URL}/api/mcp`);
    expect(card.name).toBe('studyinchina.academy');
    expect(card.capabilities.tools).toBeDefined();
    expect(card.tools.map((t: { name: string }) => t.name)).toEqual(['search_programs','search_universities','search_scholarships']);
  });
  it('publishes SICA telephone and verified YouTube identity', () => {
    const organization = getOrganizationSchema();
    expect(organization.telephone).toBe('+86-173-2576-4171');
    expect(organization.sameAs).toContain('https://www.youtube.com/channel/UCKQkK6pVMQNzeXLz9Z9-N4Q');
  });
  it('returns markdown without forwarding private visitor cookies or following redirects', async () => {
    const fake = vi.fn(async (_url: string, _options: RequestInit) => new Response('<html><head><title>SICA</title></head><body><main><h1>Study in China</h1><p>Public content.</p></main></body></html>'));
    vi.stubGlobal('fetch', fake);
    const result = await markdown(new Request(`${SITE_URL}/api/agent/markdown?path=%2F`, { headers: { cookie: 'private-session=test; sica-locale=zh', 'x-forwarded-host': 'localhost:8888', 'x-forwarded-proto': 'http' } }));
    expect(result.status).toBe(200);
    expect(result.headers.get('content-type')).toContain('text/markdown');
    expect(result.headers.get('vary')).toBe('Accept');
    expect(fake.mock.calls[0][0]).toBe(`${SITE_URL}/`);
    expect(fake.mock.calls[0][1].headers).toMatchObject({ cookie: 'sica-locale=zh' });
    expect(fake.mock.calls[0][1].redirect).toBe('error');
    expect(await result.text()).toContain('Public content.');
  });
  it('never fetches authenticated or external paths', async () => {
    const fake = vi.fn(); vi.stubGlobal('fetch', fake);
    for (const path of ['/student/documents','/admin','//example.com']) {
      const result = await markdown(new Request(`${SITE_URL}/api/agent/markdown?path=${encodeURIComponent(path)}`));
      expect(result.status).toBe(400);
    }
    expect(fake).not.toHaveBeenCalled();
  });
});
