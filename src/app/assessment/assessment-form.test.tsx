import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ fetch: vi.fn(), push: vi.fn(), track: vi.fn() }));
vi.stubGlobal('fetch', mocks.fetch);
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/lib/i18n', () => ({
  useI18n: () => ({ locale: 'en', t: (key: string) => key }),
}));
vi.mock('@/lib/utm', () => ({ getCurrentUtm: () => ({}) }));
vi.mock('@/lib/analytics', () => ({ track: mocks.track }));

import { AssessmentForm } from '@/app/assessment/assessment-form';

function response(body: Record<string, unknown>, ok = true, status = 200): Response {
  return { ok, status, json: async () => body } as Response;
}

function fillThroughEducation(): void {
  const values = [
    [/assessment.firstName/, 'Test'],
    [/assessment.lastName/, 'Student'],
    [/assessment.email/, 'student@example.test'],
    [/assessment.whatsapp/, '+123456789'],
    [/assessment.country/, 'Example'],
    [/assessment.dateOfBirth/, '2000-01-02'],
  ] as const;
  for (const [label, value] of values) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(screen.getByRole('button', { name: 'assessment.continueToEducation' }));
  fireEvent.change(screen.getByLabelText(/assessment.currentEducation/), { target: { value: 'High School' } });
  fireEvent.change(screen.getByLabelText(/assessment.intendedMajor/), { target: { value: 'Computer Science' } });
  fireEvent.change(screen.getByLabelText(/assessment.targetUniversities/), { target: { value: 'Example University' } });
  fireEvent.click(screen.getByRole('button', { name: 'assessment.continueToDocuments' }));
}

function chooseTranscript(container: HTMLElement, name = 'transcript.pdf'): void {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]');
  expect(input).not.toBeNull();
  fireEvent.change(input!, { target: { files: [new File(['test'], name, { type: 'application/pdf' })] } });
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('assessment wizard submission safeguards', () => {
  it('does not advance or submit while a transcript upload is active', async () => {
    mocks.fetch.mockReturnValue(new Promise(() => {}));
    const { container } = render(<AssessmentForm />);
    fillThroughEducation();
    chooseTranscript(container);
    expect(await screen.findByText('assessment.transcript.preparing')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'assessment.continueToReview' }));
    expect(screen.getByRole('alert')).toHaveTextContent('assessment.error.uploadInProgress');
    expect(screen.queryByText('assessment.review.title')).not.toBeInTheDocument();

    fireEvent.submit(container.querySelector('form')!);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.fetch).toHaveBeenCalledWith('/api/upload/transcript', expect.anything());
  });

  it('allows a failed upload to submit without transcript metadata or a false review attachment', async () => {
    mocks.fetch.mockResolvedValueOnce(response({ error: 'Upload broke' }, false, 500));
    const { container } = render(<AssessmentForm />);
    fillThroughEducation();
    chooseTranscript(container, 'failed.pdf');
    expect(await screen.findByText('Upload broke')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'assessment.continueToReview' }));
    expect(screen.getByText('assessment.review.title')).toBeInTheDocument();
    expect(screen.queryByText('failed.pdf')).not.toBeInTheDocument();

    mocks.fetch.mockResolvedValueOnce(response({ success: true, selection: null }));
    fireEvent.click(screen.getByRole('button', { name: 'assessment.submit' }));
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(2));
    const payload = JSON.parse(mocks.fetch.mock.calls[1][1].body);
    expect(payload).toMatchObject({ transcript: null, transcriptStoragePath: null });
  });

  it('creates only one request for rapid duplicate submit events', async () => {
    let resolveSubmission!: (value: Response) => void;
    mocks.fetch.mockReturnValue(new Promise<Response>((resolve) => { resolveSubmission = resolve; }));
    const { container } = render(<AssessmentForm />);
    fillThroughEducation();
    fireEvent.click(screen.getByRole('button', { name: 'assessment.continueToReview' }));

    const form = container.querySelector('form')!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.fetch).toHaveBeenCalledWith('/api/assessments', expect.objectContaining({ method: 'POST' }));

    vi.useFakeTimers();
    await act(async () => {
      resolveSubmission(response({ success: true, selection: null }));
      await Promise.resolve();
    });
    expect(screen.getByRole('status')).toHaveTextContent('assessment.success.title');
    act(() => { vi.runAllTimers(); });
    expect(mocks.push).toHaveBeenCalledWith('/thank-you?source=assessment');
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });
});
