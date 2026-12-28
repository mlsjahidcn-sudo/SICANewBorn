import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { UniversityLogoImage } from '@/components/university-logo-image';
import { UNIVERSITY_LOGO_STORAGE_BASE } from '@/lib/university-logo-source';

vi.mock('next/image', () => ({
  default: ({ unoptimized, sizes, alt, ...props }: React.ImgHTMLAttributes<HTMLImageElement> & { unoptimized?: boolean }) =>
    // eslint-disable-next-line @next/next/no-img-element
    <img {...props} alt={alt ?? ''} sizes={sizes} data-unoptimized={String(unoptimized)} />,
}));

describe('UniversityLogoImage', () => {
  it('uses storage directly and renders an icon if the source fails', () => {
    const { container, rerender } = render(<UniversityLogoImage src={UNIVERSITY_LOGO_STORAGE_BASE + 'a/logo.webp'} alt="School" size={48} />);
    const img = screen.getByRole('img', { name: 'School' });
    expect(img).toHaveAttribute('data-unoptimized', 'true');
    fireEvent.error(img);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(container.querySelector('svg')).not.toBeNull();
    rerender(<UniversityLogoImage src={UNIVERSITY_LOGO_STORAGE_BASE + 'b/logo.webp'} alt="School" size={48} />);
    expect(screen.getByRole('img')).toHaveAttribute('src', UNIVERSITY_LOGO_STORAGE_BASE + 'b/logo.webp');
  });
  it('renders local logo assets and safely falls back for unknown legacy URLs', () => {
    const { rerender, container } = render(<UniversityLogoImage src="/university-logos/peking.avif" alt="School" size={48} />);
    expect(screen.getByRole('img')).toHaveAttribute('data-unoptimized', 'true');
    rerender(<UniversityLogoImage src="https://cdn.urongda.com/unknown.png" alt="School" size={48} />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(container.querySelector('svg')).not.toBeNull();
  });
});
