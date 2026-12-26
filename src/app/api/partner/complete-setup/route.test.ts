import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mockGetRequestAuth = vi.fn();
const mockBuildServiceClient = vi.fn();
const mockGetServerEnv = vi.fn();

vi.mock('@/lib/supabase-auth', () => ({
  getRequestAuth: (...args: unknown[]) => mockGetRequestAuth(...args),
  buildServiceClient: () => mockBuildServiceClient(),
  getServerEnv: () => mockGetServerEnv(),
}));

const { POST } = await import('./route');

const validBody = {
  company_name: 'Acme Education',
  contact_person: 'Jane Smith',
  phone: '+1 555 123 4567',
  country: 'United States',
};

function request(body: unknown = validBody): NextRequest {
  return new NextRequest('http://localhost/api/partner/complete-setup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function terminal(result: { data: unknown; error: unknown }) {
  const api: Record<string, unknown> = {};
  const pass = () => api;
  for (const method of ['select', 'eq']) api[method] = pass;
  api.maybeSingle = async () => result;
  api.single = async () => result;
  return api;
}

function client() {
  const inserted: Record<string, Record<string, unknown>> = {};
  return {
    inserted,
    from(table: string) {
      return {
        select: () => terminal({ data: null, error: null }),
        insert: (row: Record<string, unknown>) => {
          inserted[table] = row;
          return terminal({
            data: {
              id: table === 'partners' ? 'partner-1' : 'member-1',
              ...row,
            },
            error: null,
          });
        },
      };
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockGetServerEnv.mockReturnValue({ serviceKey: 'test-key' });
  mockGetRequestAuth.mockResolvedValue({
    ok: true,
    user: {
      id: 'user-1',
      email: 'partner@example.test',
      user_metadata: { role: 'partner' },
    },
  });
});

describe('POST /api/partner/complete-setup', () => {
  it('creates only a pending partner and pending owner membership', async () => {
    const db = client();
    mockBuildServiceClient.mockReturnValue(db);

    const res = await POST(request());

    expect(res.status).toBe(201);
    expect(db.inserted.partners).toMatchObject({
      user_id: 'user-1',
      status: 'pending',
    });
    expect(db.inserted.partner_team_members).toMatchObject({
      partner_id: 'partner-1',
      user_id: 'user-1',
      role: 'owner',
      status: 'pending_approval',
      invited_at: null,
      joined_at: null,
    });
  });

  it('does not use editable user metadata to bypass approval', async () => {
    mockGetRequestAuth.mockResolvedValue({
      ok: true,
      user: {
        id: 'user-1',
        email: 'partner@example.test',
        user_metadata: { role: 'student' },
      },
    });
    const db = client();
    mockBuildServiceClient.mockReturnValue(db);

    const res = await POST(request());
    const body = await res.json();

    expect(res.status).toBe(201);
    expect(body.partner.status).toBe('pending');
    expect(body.teamMember.status).toBe('pending_approval');
  });

  it('still requires an authenticated session', async () => {
    mockGetRequestAuth.mockResolvedValue({ ok: false, error: 'Unauthorized', status: 401 });

    const res = await POST(request());

    expect(res.status).toBe(401);
    expect(mockBuildServiceClient).not.toHaveBeenCalled();
  });
});
