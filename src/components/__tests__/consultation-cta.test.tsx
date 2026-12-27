import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ConsultationCta } from '../ConsultationCta';

const tMock = vi.fn((key: string) => {
  const map: Record<string, string> = {
    'consultationCta.freeEyebrow': 'Free consultation',
    'consultationCta.freeTitle': 'Find your study options',
    'consultationCta.freeBody': 'Talk with SICA about your next steps.',
    'consultationCta.heroConsult': 'Book a free consultation',
  };
  return map[key] ?? key;
});

const trackMock = vi.fn();

vi.mock('@/lib/i18n', async () => {
  const React = await import('react');
  return {
    useI18n: () => ({ t: tMock, locale: 'en', setLocale: vi.fn() }),
    I18nProvider: ({ children }: { children: React.ReactNode }) => children,
  };
});

vi.mock('@/lib/analytics', () => ({
  track: (...args: unknown[]) => trackMock(...args),
}));

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    onClick,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
    onClick?: () => void;
  }) => (
    <a href={href} onClick={onClick} {...rest}>
      {children}
    </a>
  ),
}));

beforeEach(() => {
  tMock.mockClear();
  trackMock.mockClear();
});


describe('ConsultationCta — consultation only', () => {
  it('has one contextual booking CTA and tracks attribution', () => {
    render(<ConsultationCta slug="tsinghua-university" sourcePage="/universities/tsinghua-university" />);
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveTextContent('Book a free consultation');
    expect(links[0]).toHaveAttribute('href', '/counselling?from=tsinghua-university&sourcePage=%2Funiversities%2Ftsinghua-university#book');
    links[0].click();
    expect(trackMock).toHaveBeenCalledWith('apply_click', expect.objectContaining({location: 'consult_tsinghua-university'}));
  });

  it('books a general consultation without a slug', () => {
    render(<ConsultationCta />);
    expect(screen.getByRole('link')).toHaveAttribute('href', '/counselling?from=generic#book');
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('renders only a booking CTA in the homepage hero', () => {
    render(<ConsultationCta variant="hero" slug="home_hero" />);
    expect(screen.getByRole('link', { name: /Book a free consultation/i })).toHaveAttribute('href', '/counselling?from=home_hero#book');
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.queryByText(/Get the kit/i)).not.toBeInTheDocument();
  });

  it('preserves contextual attribution in the mobile CTA', () => {
    render(<ConsultationCta variant="mobile" slug="march-2027-intake-china" sourcePage="/march-2027-intake-china" />);
    const link = screen.getByRole('link', { name: /Book a free consultation/i });
    expect(link).toHaveAttribute('href', '/counselling?from=march-2027-intake-china&sourcePage=%2Fmarch-2027-intake-china#book');
    link.click();
    expect(trackMock).toHaveBeenCalledWith('apply_click', expect.objectContaining({location: 'consult_march-2027-intake-china'}));
  });

  it('renders guide-specific consultation copy', () => {
    render(<ConsultationCta title="Find affordable language options" body="Bring your budget." />);
    expect(screen.getByRole('heading', {name:'Find affordable language options'})).toBeVisible();
    expect(screen.getByText('Bring your budget.')).toBeVisible();
  });
});
