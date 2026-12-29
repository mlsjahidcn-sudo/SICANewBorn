import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebMcpTools } from '@/components/webmcp-tools';

interface RegisteredTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (input: Record<string, unknown>) => Promise<{ content: Array<{ type: string; text: string }> }>;
}

function setModelContext(value: unknown): void {
  Object.defineProperty(navigator, 'modelContext', { configurable: true, writable: true, value });
}

afterEach(() => {
  setModelContext(undefined);
  Object.defineProperty(document, 'modelContext', { configurable: true, writable: true, value: undefined });
  vi.unstubAllGlobals();
});

describe('WebMcpTools', () => {
  it('registers every tool on navigator.modelContext when the page loads', () => {
    const registered: RegisteredTool[] = [];
    setModelContext({
      registerTool: (tool: RegisteredTool) => {
        registered.push(tool);
        return () => undefined;
      },
    });

    render(<WebMcpTools />);

    expect(registered.map((tool) => tool.name)).toEqual([
      'search_programs',
      'search_universities',
      'search_scholarships',
      'get_page_markdown',
    ]);
    for (const tool of registered) {
      expect(tool.description.length).toBeGreaterThan(20);
      expect(tool.inputSchema).toMatchObject({ type: 'object' });
      expect(typeof tool.execute).toBe('function');
    }
  });

  it('prefers the modern document context and waits for async registrations', async () => {
    const legacy = vi.fn();
    const unregister = vi.fn();
    const modern = vi.fn(async () => ({ unregister }));
    const waitForToolsUntil = vi.fn((_promise: Promise<unknown>) => undefined);
    setModelContext({ registerTool: legacy });
    Object.defineProperty(document, 'modelContext', { configurable: true, writable: true, value: { registerTool: modern, waitForToolsUntil } });
    const view = render(<WebMcpTools />);
    expect(modern).toHaveBeenCalledTimes(4);
    expect(legacy).not.toHaveBeenCalled();
    expect(waitForToolsUntil).toHaveBeenCalledTimes(1);
    await waitForToolsUntil.mock.calls[0][0];
    view.unmount();
    expect(unregister).toHaveBeenCalledTimes(4);
  });

  it('does nothing at all when the browser has no WebMCP', () => {
    setModelContext(undefined);
    expect(() => render(<WebMcpTools />)).not.toThrow();
  });

  it('survives a runtime that rejects registration', () => {
    setModelContext({
      registerTool: () => {
        throw new Error('rejected');
      },
    });
    expect(() => render(<WebMcpTools />)).not.toThrow();
  });

  it('executes search_programs against the public API and returns an MCP content envelope', async () => {
    const registered: RegisteredTool[] = [];
    setModelContext({
      registerTool: (tool: RegisteredTool) => {
        registered.push(tool);
        return () => undefined;
      },
    });

    const fetchMock = vi.fn(async (url: string) => ({
      ok: true,
      url,
      json: async () => ({
        total: 1,
        programs: [{ slug: 'cs-tsinghua', name: 'Computer Science', degree: 'Bachelor', tuition: '¥30,000' }],
      }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    render(<WebMcpTools />);
    const tool = registered.find((entry) => entry.name === 'search_programs');
    expect(tool).toBeDefined();

    const result = await tool!.execute({ query: 'computer', scholarshipOnly: true, limit: 5 });

    const calledUrl = String(fetchMock.mock.calls[0][0]);
    expect(calledUrl).toContain('/api/programs?');
    expect(calledUrl).toContain('search=computer');
    expect(calledUrl).toContain('scholarship=1');
    expect(calledUrl).toContain('limit=5');

    expect(result.content[0].type).toBe('text');
    const payload = JSON.parse(result.content[0].text) as { total: number; programs: Array<Record<string, unknown>> };
    expect(payload.total).toBe(1);
    expect(payload.programs[0].name).toBe('Computer Science');
    expect(String(payload.programs[0].url)).toContain('/programs/cs-tsinghua');
  });
});
