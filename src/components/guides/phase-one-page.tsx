import type { Metadata } from 'next';
import { GuidePage } from '@/components/guides/guide-page';
import { phaseOneGuides, type PhaseOneSlug } from '@/lib/guides/phase-one';
import { getServerLocale } from '@/lib/server-t';
import { buildLanguageAlternates } from '@/lib/alternates';
import { SITE_URL } from '@/lib/site-url';

export async function phaseOneMetadata(slug: PhaseOneSlug): Promise<Metadata> {
  const guide = phaseOneGuides[slug][await getServerLocale()];
  const path = `/${slug}`;
  const title = guide.seoTitle ?? guide.title;
  const description = guide.seoDescription ?? guide.description;
  return {
    title: { absolute: title }, description,
    alternates: await buildLanguageAlternates(path),
    openGraph: { title, description, type: 'article', url: `${SITE_URL}${path}`, modifiedTime: guide.updatedAt },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export async function PhaseOnePage({ slug }: { slug: PhaseOneSlug }) {
  const locale = await getServerLocale();
  const guide = phaseOneGuides[slug][locale];
  return <GuidePage locale={locale} guide={guide} pathSegment={slug} urlPath={`/${slug}`}
    breadcrumbLabel={guide.title} howToTitle={locale === 'zh' ? '申请行动清单' : 'Your application checklist'}
    showProminentConsultationCta />;
}
