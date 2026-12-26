'use client';

import Link from 'next/link';
import { CalendarCheck } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { track } from '@/lib/analytics';

/**
 * Sitewide conversion block. Both variants lead directly to the free
 * 10-minute consultation.
 *
 * Variants:
 *  - `inline` (default): bordered navy card used inside GuidePage
 *    above the FAQ — renders on every guide / csca / listicle page.
 *  - `hero`: compact button for the homepage hero band.
 *
 * The `slug` prop lands in the /counselling?from=<slug> param
 * and in the GA event so funnel attribution survives.
 */
export function ConsultationCta({
  slug,
  variant = 'inline',
  sourcePage,
  title,
  body,
}: {
  slug?: string;
  sourcePage?: string;
  title?: string;
  body?: string;
  variant?: 'inline' | 'hero' | 'mobile';
}) {
  return <ConsultationCtaInner slug={slug} variant={variant} sourcePage={sourcePage} title={title} body={body} />;
}

function ConsultationCtaInner({
  slug,
  variant,
  sourcePage,
  title,
  body,
}: {
  slug?: string;
  sourcePage?: string;
  variant: 'inline' | 'hero' | 'mobile';
  title?: string;
  body?: string;
}) {
  const { t, locale } = useI18n();
  const from = slug ?? 'generic';
  const params = new URLSearchParams({ from });
  if (sourcePage) params.set('sourcePage', sourcePage);
  const consultHref = `/counselling?${params}#book`;
  const onConsultClick = () => track('apply_click', { location: `consult_${from}`, slug: slug ?? 'none', locale });

  if (variant === 'mobile') {
    return (
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white px-3 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))] shadow-sm lg:hidden">
        <Link href={consultHref} onClick={onConsultClick} className="flex min-h-11 items-center justify-center gap-2 bg-[#9B1B30] px-4 py-2 text-sm font-semibold text-white hover:bg-[#7A1526] focus-visible:ring-2 focus-visible:ring-[#1B2A4A]">
          <CalendarCheck className="h-4 w-4" aria-hidden />{t('consultationCta.heroConsult')}
        </Link>
      </div>
    );
  }

  if (variant === 'hero') {
    // One conversion path: the free consultation.
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Link
            href={consultHref}
            onClick={onConsultClick}
            className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 whitespace-nowrap bg-[#9B1B30] px-6 py-3 text-sm font-semibold uppercase tracking-wider text-white transition-colors hover:bg-[#7A1526] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#1B2A4A]"
          >
            <CalendarCheck className="h-4 w-4" aria-hidden />
            {t('consultationCta.heroConsult')}
          </Link>

        </div>
        {/* Hidden on phones, where the hero already stacks the search box
            and booking button; the button label says enough. */}
        <p className="hidden max-w-md text-sm leading-snug text-white/70 sm:block">
          {body ?? t('consultationCta.freeBody')}
        </p>
      </div>
    );
  }

  return (
    <section className="bg-[#1B2A4A] p-6 text-white sm:p-8">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="flex-1">
          <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[#D4A853]">
            {t('consultationCta.freeEyebrow')}
          </div>
          <h2 className="mb-2 text-xl font-bold sm:text-2xl">
            {title ?? t('consultationCta.freeTitle')}
          </h2>
          <p className="text-sm leading-relaxed text-gray-300">
            {body ?? t('consultationCta.freeBody')}
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-2">
          <Link href={consultHref} onClick={onConsultClick} className="inline-flex min-h-11 items-center justify-center gap-2 bg-[#9B1B30] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#7A1526] focus-visible:ring-2 focus-visible:ring-white">
            <CalendarCheck className="h-4 w-4" aria-hidden />{t('consultationCta.heroConsult')}
          </Link>

        </div>
      </div>
    </section>
  );
}
