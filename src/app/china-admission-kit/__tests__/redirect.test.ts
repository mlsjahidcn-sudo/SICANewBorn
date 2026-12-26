import { describe, it, expect, vi } from 'vitest';
import { redirect } from 'next/navigation';
import ChinaAdmissionKitPage from '../page';

vi.mock('next/navigation', () => ({ redirect: vi.fn() }));

describe('retired admission kit', () => {
  it('redirects to consultation with safe catalog context', async () => {
    await ChinaAdmissionKitPage({ searchParams: Promise.resolve({ university: 'tsinghua-university', program: 'software-engineering' }) });
    expect(redirect).toHaveBeenLastCalledWith('/counselling?from=retired_admission_kit&university=tsinghua-university&program=software-engineering#book');
  });
  it('discards unsafe or unrelated legacy parameters', async () => {
    await ChinaAdmissionKitPage({ searchParams: Promise.resolve({ university: 'https://example.org', program: ['a', 'b'], from: 'test' }) });
    expect(redirect).toHaveBeenLastCalledWith('/counselling?from=retired_admission_kit#book');
  });
});
