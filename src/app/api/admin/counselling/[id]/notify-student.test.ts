/**
 * Recording a consultation outcome without emailing the student.
 *
 * PATCH /api/admin/counselling/[id] with { status: 'Completed' | 'No-show',
 * notifyStudent: false } must update the booking but send nothing — the
 * team follows up with students by hand. Without the flag the existing
 * behaviour (automatic outcome email) is unchanged, and the flag never
 * silences a cancellation, which the student has to know about.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockRequireAdmin = vi.fn();
const mockBuildServiceClient = vi.fn();
vi.mock('@/lib/supabase-auth', () => ({
  requireAdmin: (...args: unknown[]) => mockRequireAdmin(...args),
  buildServiceClient: (...args: unknown[]) => mockBuildServiceClient(...args),
  getServerEnv: () => ({ serviceKey: 'service-key' }),
}));

const sent = { ok: true, id: 'msg-1', subject: 's', text: 't' };
const mockCompleted = vi.fn().mockResolvedValue(sent);
const mockNoShow = vi.fn().mockResolvedValue(sent);
const mockCancelled = vi.fn().mockResolvedValue(sent);
vi.mock('@/lib/email', () => ({
  sendCounsellingCompleted: (...a: unknown[]) => mockCompleted(...a),
  sendCounsellingNoShow: (...a: unknown[]) => mockNoShow(...a),
  sendCounsellingCancelled: (...a: unknown[]) => mockCancelled(...a),
  sendCounsellingConfirmed: vi.fn().mockResolvedValue(sent),
  sendCounsellingMeetingLinkUpdated: vi.fn().mockResolvedValue(sent),
  sendCounsellingProposed: vi.fn().mockResolvedValue(sent),
  sendCounsellingRescheduled: vi.fn().mockResolvedValue(sent),
}));

const { PATCH } = await import('./route');

const ID = '11111111-1111-4111-8111-111111111111';
const params = Promise.resolve({ id: ID });

const baseRow = {
  id: ID,
  reference: 'CS-20261120-ABCD',
  name: 'Test Student',
  email: 'student@example.com',
  slot_start: '2026-11-20T02:00:00.000Z',
  meeting_link: null,
  locale: 'en',
  proposed_slot_start: null,
  proposal_token: null,
  proposal_expires_at: null,
  created_at: '2026-11-19T00:00:00.000Z',
  updated_at: '2026-11-19T00:00:00.000Z',
};

/**
 * Minimal chainable Supabase stand-in: reads (select → … → maybeSingle)
 * return the booking as it was; the update (update → … → single) returns
 * it with the new status; inserts (email_log) succeed.
 */
function makeService(previousStatus: string) {
  return {
    from: () => {
      let pendingUpdate: Record<string, unknown> | null = null;
      const builder: Record<string, unknown> = {};
      const chain = () => builder;
      builder.select = chain;
      builder.eq = chain;
      builder.in = chain;
      builder.neq = chain;
      builder.update = (u: Record<string, unknown>) => {
        pendingUpdate = u;
        return builder;
      };
      builder.maybeSingle = async () => ({
        data: pendingUpdate ? null : { ...baseRow, status: previousStatus },
        error: null,
      });
      builder.single = async () => ({
        data: { ...baseRow, status: previousStatus, ...pendingUpdate },
        error: null,
      });
      builder.insert = async () => ({ error: null });
      return builder;
    },
  };
}

function patch(body: unknown) {
  return PATCH(
    new NextRequest(`http://localhost/api/admin/counselling/${ID}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
    { params },
  );
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('PATCH /api/admin/counselling/[id] — notifyStudent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAdmin.mockResolvedValue({ ok: true, user: { id: 'admin-1' } });
  });

  it('records Completed without emailing when notifyStudent is false', async () => {
    mockBuildServiceClient.mockReturnValue(makeService('Pending'));
    const res = await patch({ status: 'Completed', notifyStudent: false });
    await flush();
    expect(res.status).toBe(200);
    expect((await res.json()).booking.status).toBe('Completed');
    expect(mockCompleted).not.toHaveBeenCalled();
  });

  it('records No-show without emailing when notifyStudent is false', async () => {
    mockBuildServiceClient.mockReturnValue(makeService('Confirmed'));
    const res = await patch({ status: 'No-show', notifyStudent: false });
    await flush();
    expect(res.status).toBe(200);
    expect(mockNoShow).not.toHaveBeenCalled();
  });

  it('still emails on Completed when the flag is left out', async () => {
    mockBuildServiceClient.mockReturnValue(makeService('Confirmed'));
    const res = await patch({ status: 'Completed' });
    await flush();
    expect(res.status).toBe(200);
    expect(mockCompleted).toHaveBeenCalledTimes(1);
  });

  it('emails on Completed when notifyStudent is true', async () => {
    mockBuildServiceClient.mockReturnValue(makeService('Confirmed'));
    await patch({ status: 'Completed', notifyStudent: true });
    await flush();
    expect(mockCompleted).toHaveBeenCalledTimes(1);
  });

  it('never silences a cancellation', async () => {
    mockBuildServiceClient.mockReturnValue(makeService('Confirmed'));
    await patch({ status: 'Cancelled', notifyStudent: false });
    await flush();
    expect(mockCancelled).toHaveBeenCalledTimes(1);
  });

  it('rejects a non-boolean notifyStudent', async () => {
    mockBuildServiceClient.mockReturnValue(makeService('Confirmed'));
    const res = await patch({ status: 'Completed', notifyStudent: 'no' });
    expect(res.status).toBe(400);
    expect(mockCompleted).not.toHaveBeenCalled();
  });
});
