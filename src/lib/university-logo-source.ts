// Keep legacy URLs from older cached catalog records off the retired CDN.
// Storage logos are already WebP-compressed and do not need server resizing.
export const UNIVERSITY_LOGO_STORAGE_BASE = 'https://wbzdwwvtbaftjxecgdxk.supabase.co/storage/v1/object/public/university-media/universities/';
const LEGACY_LOGO_SLUGS: Record<string, string> = {
  "south-china-university-of-technology": "south-china-university-of-technology",
  "uestc-university": "university-of-electronic-science-and-technology-of-china",
  "hitsz-university": "harbin-institute-of-technology-shenzhen",
  "sichuan-university": "sichuan-university",
  "nuaa-university": "nanjing-university-of-aeronautics-and-astronautics"
};
const ALLOWED_IMAGE_HOSTS = new Set([
  'wbzdwwvtbaftjxecgdxk.supabase.co',
  'static-data.gaokao.cn',
  'images.unsplash.com',
  'studyinchina.csc.edu.cn',
  'i.imgur.com',
]);

export function resolveUniversityLogo(source: string | null | undefined): { src: string; unoptimized: boolean } | null {
  const value = source?.trim();
  if (!value) return null;
  if (/^\/(?!\/)[a-zA-Z0-9/_-]+\.(?:avif|webp|png|jpe?g|svg)$/i.test(value)) {
    return { src: value, unoptimized: true };
  }
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    if (url.hostname === 'cdn.urongda.com') {
      const match = url.pathname.match(/^\/+images\/normal\/medium\/([a-z0-9-]+)-logo-1024px\.png$/);
      const slug = match && Object.hasOwn(LEGACY_LOGO_SLUGS, match[1]) ? LEGACY_LOGO_SLUGS[match[1]] : undefined;
      return slug ? { src: UNIVERSITY_LOGO_STORAGE_BASE + slug + '/logo.webp', unoptimized: true } : null;
    }
    if (!ALLOWED_IMAGE_HOSTS.has(url.hostname)) return null;
    // Only the existing compressed public logo objects bypass Next's optimizer.
    const precompressed = url.href.startsWith(UNIVERSITY_LOGO_STORAGE_BASE) &&
      /^[a-z0-9-]+\/logo\.webp$/.test(url.href.slice(UNIVERSITY_LOGO_STORAGE_BASE.length));
    return { src: url.href, unoptimized: precompressed };
  } catch {
    return null;
  }
}
