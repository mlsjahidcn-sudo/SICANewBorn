import { render, screen, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GuidePage } from '@/components/guides/guide-page';
import { phaseOneGuides, phaseOneSlugs, REVIEWED } from '@/lib/guides/phase-one';
import { guideCards } from '@/lib/guides/hub-data';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('@/components/ConsultationCta', () => ({
  ConsultationCta: ({slug, sourcePage, variant}: {slug: string, sourcePage: string, variant?: string}) =>
    <a data-variant={variant ?? 'inline'} href={`/counselling?${new URLSearchParams({from:slug,sourcePage})}#book`}>Book a consultation</a>,
}));

afterEach(cleanup);
describe('Phase one guide pages', () => {
  it.each(phaseOneSlugs)('has a route and visible bilingual sourced guides: %s', async (slug) => {
    expect(existsSync(join(process.cwd(), 'src/app',slug,'page.tsx'))).toBe(true);
    for (const locale of ['en','zh'] as const) {
      const g = phaseOneGuides[slug][locale];
      expect(g.slug).toBe(slug);
      expect(g.updatedAt).toBe(REVIEWED);
      expect(g.faqs.length).toBeGreaterThanOrEqual(5);
      expect(g.sections.length).toBeGreaterThanOrEqual(4);
      expect(JSON.stringify(g)).not.toMatch(/\[verify/);
      expect(guideCards[locale].some(c => c.href === '/'+slug)).toBe(true);
      for (const s of g.sections) for (const b of s.blocks) {
        if (b.type==='table') {
          expect(b.rows.every(row => row.length===b.columns.length)).toBe(true);
          for (const key of Object.keys(b.cellLinks ?? {})) expect(b.rows.flat()).toContain(key);
        }
      }
      const {container,unmount} = render(await GuidePage({locale,guide:g,pathSegment:slug,urlPath:'/'+slug,showProminentConsultationCta:true}));
      expect(screen.getByRole('heading',{level:1,name:g.title})).toBeVisible();
      expect(container.querySelector('time')).toHaveAttribute('datetime',REVIEWED);
      expect(container.querySelector('[data-variant="hero"]')).toBeInTheDocument();
      expect(container.querySelector('[data-variant="mobile"]')).toHaveAttribute('href',`/counselling?from=${slug}&sourcePage=%2F${slug}#book`);
      expect([...container.querySelectorAll('a[href]')].some(a=>a.getAttribute('href')?.startsWith('https://'))).toBe(true);
      expect([...container.querySelectorAll('a[href]')].some(a=>a.getAttribute('href')?.includes('/china-admission-kit'))).toBe(false);
      unmount();
    }
  });
  it('includes the guide paths in sitemap generation',()=>{
    const source=readFileSync(join(process.cwd(),'src/lib/sitemap-entries.ts'),'utf8');
    expect(source).toContain('...phaseOneSlugs.map');
    expect(source).toContain('lastModified: REVIEWED');
  });
});
