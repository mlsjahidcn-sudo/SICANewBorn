import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  insert: vi.fn(),
  select: vi.fn(),
  single: vi.fn(),
  resolve: vi.fn(),
  mail: vi.fn(),
  drip: vi.fn(),
}));

vi.mock('@/lib/supabase-server', () => ({
  isSupabaseServerConfigured: () => true,
  getSupabaseServer: () => ({ from: () => ({ insert: mocks.insert }) }),
}));
vi.mock('@/lib/rate-limit', () => ({
  checkPublicRateLimit: () => ({ blocked: false }),
  isHoneypotFilled: () => false,
}));
vi.mock('@/lib/catalog-selection-server', () => ({
  resolveCatalogSelection: mocks.resolve,
  CatalogSelectionError: class extends Error {
    constructor(message: string, public status: number = 400) { super(message); }
  },
}));
vi.mock('@/lib/email', () => ({ sendAssessmentNotification: mocks.mail }));
vi.mock('@/lib/email/drip/scheduler', () => ({ scheduleDripSequence: mocks.drip }));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => ({ get: () => null }),
}));

import { POST } from '@/app/api/assessments/route';

const validPayload: Record<string, unknown> = {
  firstName: 'Test',
  lastName: 'Student',
  email: 'Student@Example.Test',
  whatsapp: '+123456789',
  country: 'Example',
  dateOfBirth: '2000-01-02',
  currentEducation: 'High School',
  intendedMajor: 'Computer Science',
  targetUniversities: 'Example University',
  notes: 'Please review my scholarship options.',
  sourcePage: '/assessment',
  utmSource: 'search',
  utmMedium: 'organic',
  utmCampaign: 'intake',
};

function request(body: unknown): NextRequest {
  return new NextRequest('https://sica.test/api/assessments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.resolve.mockResolvedValue(null);
  mocks.insert.mockReturnValue({ select: mocks.select });
  mocks.select.mockReturnValue({ single: mocks.single });
  mocks.single.mockResolvedValue({ data: { id: 'assessment-1', created_at: '2026-12-19T00:00:00Z' }, error: null });
  mocks.mail.mockResolvedValue(true);
  mocks.drip.mockResolvedValue({ scheduled: 0, skipped: 0, templates: 0 });
});

describe('assessment intake validation and transcript consistency', () => {
  it.each(['firstName', 'lastName', 'email', 'whatsapp', 'country', 'dateOfBirth', 'currentEducation', 'intendedMajor'])(
    'rejects a missing wizard-required field: %s',
    async (field) => {
      const payload = { ...validPayload };
      delete payload[field];
      const response = await POST(request(payload));
      expect(response.status).toBe(400);
      expect(mocks.insert).not.toHaveBeenCalled();
      expect(mocks.mail).not.toHaveBeenCalled();
      expect(mocks.drip).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['non-string required field', { firstName: { value: 'Test' } }],
    ['non-string optional field', { notes: ['not', 'text'] }],
    ['non-string attribution field', { utmSource: 42 }],
    ['invalid transcript metadata', { transcript: 'failed-upload' }],
    ['invalid transcript path type', { transcriptStoragePath: 42 }],
    ['untrusted transcript path', { transcriptStoragePath: 'other-bucket/private.pdf' }],
    ['impossible birth date', { dateOfBirth: '2000-02-31' }],
  ])('returns a controlled 400 for %s', async (_label, override) => {
    const response = await POST(request({ ...validPayload, ...override }));
    expect(response.status).toBe(400);
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.mail).not.toHaveBeenCalled();
    expect(mocks.drip).not.toHaveBeenCalled();
  });

  it('accepts failed-upload metadata without falsely marking a transcript as attached', async () => {
    const response = await POST(request({
      ...validPayload,
      transcript: { name: 'failed.pdf', size: 1200, type: 'application/pdf' },
      transcriptStoragePath: null,
    }));
    expect(response.status).toBe(200);
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({
      transcript_file_name: null,
      transcript_file_size: null,
      transcript_file_type: null,
      has_transcript: false,
    }));
    expect(mocks.insert.mock.calls[0][0]).not.toHaveProperty('transcript_storage_path');
    expect(mocks.mail).toHaveBeenCalledWith(expect.objectContaining({
      hasTranscript: false,
      transcriptFileName: null,
    }));
  });

  it('preserves all wizard values, normalizes email, and attaches a completed upload', async () => {
    const transcriptStoragePath = 'assessments/123e4567-e89b-42d3-a456-426614174000/1760000000000-abc123.pdf';
    const response = await POST(request({
      ...validPayload,
      gclid: 'google-click',
      fbclid: 'facebook-click',
      transcript: { name: 'transcript.pdf', size: 1200, type: 'application/pdf' },
      transcriptStoragePath,
    }));
    expect(response.status).toBe(200);
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({
      first_name: 'Test',
      last_name: 'Student',
      email: 'student@example.test',
      whatsapp: '+123456789',
      country: 'Example',
      date_of_birth: '2000-01-02',
      current_education: 'High School',
      intended_major: 'Computer Science',
      target_universities: 'Example University',
      notes: 'Please review my scholarship options.',
      source_page: '/assessment',
      utm_source: 'search',
      utm_medium: 'organic',
      utm_campaign: 'intake',
      gclid: 'google-click',
      fbclid: 'facebook-click',
      transcript_file_name: 'transcript.pdf',
      transcript_file_size: 1200,
      transcript_file_type: 'application/pdf',
      transcript_storage_path: transcriptStoragePath,
      has_transcript: true,
    }));
    expect(mocks.mail).toHaveBeenCalledWith(expect.objectContaining({
      email: 'student@example.test',
      currentEducation: 'High School',
      intendedMajor: 'Computer Science',
      targetUniversities: 'Example University',
      hasTranscript: true,
      transcriptFileName: 'transcript.pdf',
    }));
    expect(mocks.drip).toHaveBeenCalledWith(expect.objectContaining({
      sourceKind: 'assessment',
      sourceId: 'assessment-1',
      email: 'student@example.test',
      intendedMajor: 'Computer Science',
    }));
  });
});
