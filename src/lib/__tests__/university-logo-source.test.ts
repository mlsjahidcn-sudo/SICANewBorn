import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { resolveUniversityLogo, UNIVERSITY_LOGO_STORAGE_BASE } from '@/lib/university-logo-source';
import { universities } from '@/lib/data';

describe('university logo availability', () => {
  it.each([["south-china-university-of-technology","south-china-university-of-technology"],["uestc-university","university-of-electronic-science-and-technology-of-china"],["hitsz-university","harbin-institute-of-technology-shenzhen"],["sichuan-university","sichuan-university"],["nuaa-university","nanjing-university-of-aeronautics-and-astronautics"]])('maps retired %s to verified SICA storage', (old, slug) => {
    const input = 'https://cdn.urongda.com//images/normal/medium/' + old + '-logo-1024px.png';
    expect(resolveUniversityLogo(input)).toEqual({ src: UNIVERSITY_LOGO_STORAGE_BASE + slug + '/logo.webp', unoptimized: true });
    expect(universities.find(u => u.slug === old)?.logo).toBe(UNIVERSITY_LOGO_STORAGE_BASE + slug + '/logo.webp');
  });
  it('does not proxy a compressed SICA logo or local logo', () => {
    const src = UNIVERSITY_LOGO_STORAGE_BASE + 'test/logo.webp';
    expect(resolveUniversityLogo(src)).toEqual({ src, unoptimized: true });
    expect(resolveUniversityLogo('/university-logos/tsinghua.avif')).toEqual({ src: '/university-logos/tsinghua.avif', unoptimized: true });
  });
  it('rejects stale optimizer URLs at the image-host allowlist', () => {
    const config = readFileSync(resolve(process.cwd(), 'next.config.ts'), 'utf8');
    expect(config).not.toMatch(/hostname:\s*['"]cdn\.urongda\.com['"]/);
  });
  it('keeps optimization for other allowlisted public images', () => {
    expect(resolveUniversityLogo('https://static-data.gaokao.cn/upload/logo/146.png')?.unoptimized).toBe(false);
  });
  it.each(['', '//evil.test/logo.png', 'http://static-data.gaokao.cn/logo.png', 'https://cdn.urongda.com/unknown.png', 'https://cdn.urongda.com.evil.test/logo.png', 'https://user@static-data.gaokao.cn/logo.png', 'https://evil.test/logo.png', 'javascript:alert(1)'])('rejects invalid or retired source %s', (src) => {
    expect(resolveUniversityLogo(src)).toBeNull();
  });
});
