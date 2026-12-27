import { getServerLocale } from '@/lib/server-t';
import type { Locale } from '@/lib/i18n-translations';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  Info,
  Compass,
  ClipboardList,
  Stamp,
  Award,
  Wallet,
  BedDouble,
  Trophy,
  Briefcase,
  Settings2,
  MapPin,
  Tag,
  Activity,
  Building2,
  Landmark,
  CalendarClock,
  GraduationCap,
  Scale,
  FileCheck,
  HeartPulse,
  CreditCard,
  Clock,
  type LucideIcon,
} from 'lucide-react';
import type { Guide, GuideBlock } from '@/lib/guides/types';
import { SITE_URL } from '@/lib/site-url';
import { ConsultationCta } from '@/components/ConsultationCta';
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';

const BREADCRUMB_ACRONYMS = new Set([
  'csca',
  'csc',
  'mbbs',
  'ielts',
  'toefl',
  'gmat',
  'gre',
  'mba',
  'phd',
  'x1',
  'x2',
  'cscaprep',
]);

/**
 * Phase 145: humanize a URL path segment for the visible breadcrumb.
 * "csca-exam-fees" → "CSCA Exam Fees"; "mbbs-in-china" → "MBBS in China".
 * Recognised acronyms stay upper-case. Unknown words get title case.
 */
function humanizeBreadcrumbSegment(seg: string): string {
  return seg
    .split('-')
    .map((w) => {
      const lw = w.toLowerCase();
      if (BREADCRUMB_ACRONYMS.has(lw)) return lw.toUpperCase();
      // Preserve a small set of common short prepositions in lowercase
      // so "in china" / "of china" reads naturally instead of "In China".
      if (lw === 'in' || lw === 'of' || lw === 'and' || lw === 'or' || lw === 'to' || lw === 'for' || lw === 'vs') {
        return lw;
      }
      return lw.charAt(0).toUpperCase() + lw.slice(1);
    })
    .join(' ');
}

/**
 * Phase 145: build the path-segments for the visible + JSON-LD
 * breadcrumb from the canonical `urlPath`. Strips leading/trailing
 * slashes, splits, drops empty segments.
 */
function breadcrumbSegments(urlPath: string): { label: string; href: string }[] {
  const cleaned = urlPath.replace(/^\/+|\/+$/g, '');
  if (!cleaned) return [];
  const parts = cleaned.split('/');
  return parts.map((seg, i) => ({
    label: humanizeBreadcrumbSegment(seg),
    href: '/' + parts.slice(0, i + 1).join('/'),
  }));
}

/**
 * Render a single guide block. Pure presentation — the page passes
 * in the data, this component just decides how to format it.
 */
function GuideBlockRenderer({ block }: { block: GuideBlock }) {
  switch (block.type) {
    case 'p':
      return (
        <p className="text-[#374151] leading-relaxed text-base">{block.text}</p>
      );
    case 'h3':
      return (
        <div className="mt-6">
          <h3 className="text-xl font-bold text-[#1B2A4A] mb-2">{block.text}</h3>
          <p className="text-[#374151] leading-relaxed text-base">{block.body}</p>
        </div>
      );
    case 'ul':
      return (
        <ul className="space-y-2 my-4">
          {block.items.map((item, i) => (
            <li key={i} className="flex items-start gap-3 text-[#374151] leading-relaxed">
              <CheckCircle2 className="w-5 h-5 text-[#9B1B30] shrink-0 mt-0.5" />
              <span dangerouslySetInnerHTML={{ __html: inlineMd(item) }} />
            </li>
          ))}
        </ul>
      );
    case 'ol':
      return (
        <ol className="space-y-2 my-4 list-decimal pl-6 marker:text-[#9B1B30] marker:font-semibold">
          {block.items.map((item, i) => (
            <li
              key={i}
              className="text-[#374151] leading-relaxed pl-2"
              dangerouslySetInnerHTML={{ __html: inlineMd(item) }}
            />
          ))}
        </ol>
      );
    case 'table':
      return (
        <div className="my-6 overflow-x-auto border-2 border-gray-200">
          <table className="w-full text-sm">
            <caption className="text-left p-3 bg-[#1B2A4A] text-white text-sm font-semibold">
              {block.caption}
            </caption>
            <thead className="bg-[#FAFAF8] border-b-2 border-gray-200">
              <tr>
                {block.columns.map((c, i) => (
                  <th
                    key={i}
                    className="text-left p-3 font-bold text-[#1B2A4A] text-xs uppercase tracking-wider"
                  >
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, ri) => (
                <tr
                  key={ri}
                  className={ri % 2 === 0 ? 'bg-white' : 'bg-[#FAFAF8]/50'}
                >
                  {row.map((cell, ci) => (
                    <td
                      key={ci}
                      className={`p-3 text-[#374151] ${ci === 0 ? 'font-semibold text-[#1B2A4A]' : ''}`}
                    >
                      {block.cellLinks?.[cell] ? <Link href={block.cellLinks[cell]} className="text-[#9B1B30] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B2A4A]">{cell}</Link> : cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'links':
      return <ul className="my-4 space-y-2">{block.items.map((item) => <li key={item.href}><Link href={item.href} className="text-sm text-[#9B1B30] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B2A4A]">{item.label}</Link></li>)}</ul>;
    case 'callout':
      return <Callout tone={block.tone} text={block.text} />;
  }
}

function Callout({ tone, text }: { tone: 'info' | 'success' | 'warning'; text: string }) {
  const styles = {
    info: { bg: 'bg-[#1B2A4A]/5', border: 'border-[#1B2A4A]', icon: Info, color: 'text-[#1B2A4A]' },
    success: { bg: 'bg-[#9B1B30]/5', border: 'border-[#9B1B30]', icon: CheckCircle2, color: 'text-[#9B1B30]' },
    warning: { bg: 'bg-amber-50', border: 'border-amber-500', icon: AlertTriangle, color: 'text-amber-700' },
  };
  const s = styles[tone];
  const Icon = s.icon;
  return (
    <div className={`${s.bg} ${s.border} border-l-4 p-4 my-6 flex gap-3`}>
      <Icon className={`w-5 h-5 ${s.color} shrink-0 mt-0.5`} />
      <p className={`text-sm leading-relaxed ${s.color}`}>{text}</p>
    </div>
  );
}

/**
 * Convert `**bold**` markdown inline syntax to <strong> tags.
 * Kept intentionally simple — we only render this in trusted
 * (authored-in-repo) strings, never user input.
 */
function inlineMd(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\*\*([^*]+)\*\*/g, '<strong class="font-semibold text-[#1B2A4A]">$1</strong>');
}

export interface GuidePageProps {
  locale?: Locale;
  guide: Guide;
  /** Path segment used for the canonical URL and JSON-LD id. */
  pathSegment: string;
  /**
   * Optional URL path override for pages that live outside the
   * /guides/ tree (e.g. /mbbs-in-china, /cheapest-universities-china).
   * Defaults to `/guides/${pathSegment}` when omitted.
   */
  urlPath?: string;
  /**
   * Phase 145: optional override for the "How to …" heading at the
   * top of the step-by-step section. If omitted, the H2 is hidden
   * (it used to be derived by lowercasing the page title, which
   * produced broken headings like "How to csca exam …").
   */
  howToTitle?: string;
  /**
   * Phase 145: optional override for the breadcrumb page label. By
   * default we humanize the last URL path segment; pass a string
   * here if the auto-humanization reads awkwardly.
   */
  breadcrumbLabel?: string;
  /**
   * Phase 146 (Task 4): render a "Practise free on CSCA Prep" box
   * (linking cscaprep.academy/signup) above the FAQ. Defaults to
   * true for any /csca-* urlPath (auto-derived); pass explicitly to
   * override in either direction.
   */
  showCscaPrepCallout?: boolean;
  /**
   * Phase 147: when true, render a `<ConsultationCta>` block just
   * above the FAQ section (the component is created in Phase 147;
   * for now this prop is reserved and the slot renders nothing).
   */
  showConsultationCta?: boolean;
  /** Add a tracked hero CTA and sticky mobile booking action on high-intent guides. */
  showProminentConsultationCta?: boolean;
}

/**
 * Shared layout used by all three long-form guide pages. Renders:
 *   1. Hero with H1 + stats
 *   2. Quick answer (TL;DR — AEO/GEO extraction target)
 *   3. Key takeaways
 *   4. Table of contents
 *   5. Sections (rendered as H2 + intro + blocks)
 *   6. FAQ with FAQPage JSON-LD
 *   7. How-to with HowTo JSON-LD
 *   8. Related guides
 *   9. Bottom CTA
 *
 * JSON-LD is injected inline via a <script type="application/ld+json">
 * so search engines, ChatGPT, Perplexity, and Gemini can extract the
 * FAQ answers, step lists, and metadata in a single hop.
 */
export async function GuidePage({
  locale: requestedLocale,
  guide,
  pathSegment,
  urlPath,
  howToTitle,
  breadcrumbLabel,
  showCscaPrepCallout,
  showConsultationCta,
  showProminentConsultationCta = false,
}: GuidePageProps) {
  const locale = requestedLocale ?? await getServerLocale();
  const zh = locale === 'zh';
  const url = `${SITE_URL}${urlPath ?? `/guides/${pathSegment}`}`;
  const resolvedUrlPath = urlPath ?? `/guides/${pathSegment}`;

  // Phase 146: breadcrumb segments. Always end with the current page.
  const crumbs = breadcrumbSegments(resolvedUrlPath);
  const lastCrumbLabel =
    breadcrumbLabel ?? crumbs[crumbs.length - 1]?.label ?? guide.title;

  // Phase 146 (Task 4): the CSCA Prep cross-link box shows on every
  // /csca-* page by default (SICA = admissions decisions; cscaprep
  // .academy = exam content & practice). The explicit prop overrides
  // the path-derived default in either direction.
  const showCscaPrep = showCscaPrepCallout ?? resolvedUrlPath.startsWith('/csca-');

  // Phase 147 (Task 7): the free-10-minute-consultation CTA renders
  // on every GuidePage by default (the site's single conversion
  // goal). The explicit prop can turn it off for a specific page.
  const showConsult = showConsultationCta ?? true;
  const prominentConsult = showConsult && showProminentConsultationCta;

  // Article schema for E-E-A-T signals
  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: guide.title,
    description: guide.description,
    author: {
      '@type': 'Organization',
      name: 'SICA Editorial Team',
      url: SITE_URL,
    },
    publisher: {
      '@type': 'Organization',
      name: 'SICA',
      url: SITE_URL,
      logo: { '@type': 'ImageObject', url: `${SITE_URL}/logo.png` },
    },
    // Dates are emitted ONLY when a guide carries a real one. See the
    // `publishedAt` / `updatedAt` docs on the Guide interface for why
    // these are optional rather than defaulted: the previous hardcoded
    // '2026-01-01' made every article on the site claim the same
    // publication day, and `new Date()` made every guide claim it was
    // edited on every build. datePublished is recommended, not required,
    // by Google's Article spec — so omitting it costs a soft signal,
    // while inventing it is a false claim.
    ...(guide.publishedAt ? { datePublished: guide.publishedAt } : {}),
    ...(guide.updatedAt ? { dateModified: guide.updatedAt } : {}),
    inLanguage: 'en',
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
  };

  // FAQPage schema — the strongest GEO/AEO signal we can ship
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: guide.faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };

  // HowTo schema — extracted by Google and surfaced as step-by-step
  // rich results
  const howToSchema = {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: guide.title,
    description: guide.description,
    totalTime: 'PT30M',
    step: guide.howToSteps.map((s, i) => ({
      '@type': 'HowToStep',
      position: i + 1,
      name: s.name,
      text: s.text,
    })),
  };

  // Phase 145: BreadcrumbList JSON-LD. Mirrors the visible breadcrumb
  // (Home + intermediate segments + current page). Every page on the
  // site benefits from this — improves GEO extraction and SERP UX.
  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: SITE_URL,
      },
      ...crumbs.map((c, i) => ({
        '@type': 'ListItem',
        position: i + 2,
        name: i === crumbs.length - 1 ? lastCrumbLabel : c.label,
        item: `${SITE_URL}${c.href}`,
      })),
    ],
  };

  return (
    <div className={`min-h-screen bg-[#FAFAF8]${prominentConsult ? ' pb-20 lg:pb-0' : ''}`}>
      {/* JSON-LD: Article + FAQPage + HowTo + BreadcrumbList. Inlined
          so crawlers pick them up in the initial HTML response, no
          JS required. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(howToSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />

      {/* Phase 145: visible breadcrumb above the hero. Same path the
          JSON-LD uses; built from the canonical urlPath so editorial
          pages and pillar guides land in the right place automatically. */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-6">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link href="/">{zh ? '首页' : 'Home'}</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            {crumbs.slice(0, -1).map((c) => (
              <span key={`crumb-sep-${c.href}`} className="contents">
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbLink asChild>
                    <Link href={c.href}>{c.label}</Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
              </span>
            ))}
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{lastCrumbLabel}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      {/* Hero — same bg-image + left-to-right navy gradient overlay
          as /about and /guides, so the visual treatment is
          consistent across the public surface. */}
      <section className="relative overflow-hidden text-white">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: 'url(/hero-bg.avif)' }}
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#1B2A4A] via-[#1B2A4A]/80 to-transparent" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/10 border border-white/20 mb-6">
              <BookOpen className="w-4 h-4" />
              <span className="text-xs font-semibold uppercase tracking-wider">
                {guide.eyebrow}
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight">
              {guide.title}
            </h1>
            <p className="mt-4 text-lg text-gray-300 leading-relaxed">
              {guide.subtitle}
            </p>
            {/* Last-updated timestamp. Visible to both users and LLM
                crawlers (dateModified is already in the Article JSON-LD;
                a visible date reinforces freshness for human readers
                and gives GEO/AEO engines a clear signal). */}
            {(guide.updatedAt || guide.publishedAt) && <p className="mt-3 text-xs text-gray-400">
              {zh ? '最近核查：' : 'Last updated: '}<time dateTime={guide.updatedAt ?? guide.publishedAt}>{guide.updatedAt ?? guide.publishedAt}</time>
            </p>}
          </div>

          {prominentConsult && <div className="mt-6"><ConsultationCta variant="hero" slug={pathSegment} sourcePage={resolvedUrlPath} /></div>}

          {/* Hero stats — at-a-glance numbers near the top, also useful
              for AI engines summarizing the page. */}
          <dl className="mt-10 grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-3xl">
            {guide.stats.map((s, i) => (
              <div key={i} className="border-l-2 border-[#D4A853] pl-3 py-1">
                <dt className="text-xs text-gray-400 uppercase tracking-wider">
                  {s.label}
                </dt>
                <dd className="text-lg sm:text-xl font-bold text-white mt-0.5">
                  {s.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-3 gap-8 lg:gap-12">
        {/* Main content column */}
        <article className="lg:col-span-2 space-y-12">
          {/* Quick answer (TL;DR) — AEO/GEO extraction target */}
          <section className="bg-white border-2 border-[#1B2A4A] p-6">
            <div className="flex items-center gap-2 mb-3">
              <div className="text-xs font-bold uppercase tracking-wider text-[#9B1B30]">
                {zh ? '简要回答' : 'Quick answer'}
              </div>
            </div>
            <p className="text-[#1B2A4A] leading-relaxed text-base font-medium">
              {guide.quickAnswer}
            </p>
          </section>

          {/* Key takeaways */}
          <section className="bg-[#1B2A4A]/5 border-l-4 border-[#9B1B30] p-6">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#9B1B30] mb-3">
              {zh ? '要点' : 'Key takeaways'}
            </h2>
            <ul className="space-y-2">
              {guide.keyTakeaways.map((k, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2 text-[#1B2A4A] text-sm leading-relaxed"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#9B1B30] shrink-0 mt-0.5" />
                  <span>{k}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Sections */}
          {guide.sections.map((section) => (
            <section key={section.id} id={section.id} className="scroll-mt-24">
              <h2 className="text-2xl sm:text-3xl font-bold text-[#1B2A4A] mb-3">
                {section.h2}
              </h2>
              <p className="text-[#4B5563] leading-relaxed mb-6 text-lg">
                {section.intro}
              </p>
              <div className="space-y-2">
                {section.blocks.map((block, i) => (
                  <GuideBlockRenderer key={i} block={block} />
                ))}
              </div>
            </section>
          ))}

          {/* How-to steps */}
          <section className="bg-[#1B2A4A] text-white p-6 sm:p-8">
            <div className="text-xs font-bold uppercase tracking-wider text-[#D4A853] mb-2">
              {zh ? '申请步骤' : 'Step-by-step'}
            </div>
            {/* Phase 145: replace the broken "How to {title.toLowerCase()}"
                template (which rendered "How to csca exam (china scholastic
                competency assessment) — complete guide …"). Pages now
                pass an explicit `howToTitle` prop; if omitted the H2
                is hidden to avoid the broken fallback. */}
            {howToTitle && (
              <h2 className="text-2xl sm:text-3xl font-bold mb-6">
                {zh ? '申请步骤' : howToTitle}
              </h2>
            )}
            <ol className="space-y-4">
              {guide.howToSteps.map((step, i) => (
                <li key={i} className="flex gap-4">
                  <div className="shrink-0 w-9 h-9 bg-[#9B1B30] text-white font-bold text-base flex items-center justify-center">
                    {i + 1}
                  </div>
                  <div>
                    <h3 className="font-bold text-white mb-1">{step.name}</h3>
                    <p className="text-sm text-gray-200 leading-relaxed">
                      {step.text}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {/* Phase 146 (Task 4): CSCA Prep cross-link box on SICA's
              /csca-* pages (auto-derived from urlPath; see the
              showCscaPrep derivation above). */}
          {showCscaPrep && (
            <section className="border-2 border-[#1B2A4A] bg-white p-6 flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="flex-1">
                <div className="text-xs font-bold uppercase tracking-wider text-[#9B1B30] mb-1">
                  Free CSCA practice
                </div>
                <p className="text-[#1B2A4A] text-sm leading-relaxed">
                  Practice tests, mocks, and study plans for every CSCA sitting — on CSCA Prep, SICA&apos;s dedicated exam-prep site.
                </p>
              </div>
              <a
                href="https://cscaprep.academy/signup?utm_source=sica&utm_medium=csca_page"
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 inline-flex items-center gap-2 px-5 py-2.5 bg-[#9B1B30] text-white text-sm font-semibold uppercase tracking-wider hover:bg-[#7A1526] transition-colors"
              >
                Practise free on CSCA Prep <ArrowRight className="w-4 h-4" />
              </a>
            </section>
          )}

          {/* Phase 147 (Task 7): the free-consultation conversion
              block — renders on every GuidePage by default. */}
          {showConsult && <ConsultationCta slug={pathSegment} sourcePage={resolvedUrlPath} title={prominentConsult ? guide.ctaTitle : undefined} body={prominentConsult ? guide.ctaSubtitle : undefined} />}

          {/* FAQ */}
          <section id="faq" className="scroll-mt-24">
            <div className="text-xs font-bold uppercase tracking-wider text-[#9B1B30] mb-2">
              FAQ
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#1B2A4A] mb-6">
              {zh ? '常见问题' : 'Frequently asked questions'}
            </h2>
            <div className="space-y-3">
              {guide.faqs.map((f, i) => (
                <details
                  key={i}
                  className="group bg-white border-2 border-gray-200 hover:border-[#1B2A4A] transition-colors"
                >
                  <summary className="cursor-pointer p-4 sm:p-5 font-semibold text-[#1B2A4A] flex items-start gap-3 list-none">
                    <span className="shrink-0 w-7 h-7 bg-[#1B2A4A] text-white text-xs font-bold flex items-center justify-center">
                      Q
                    </span>
                    <span className="flex-1">{f.q}</span>
                    <span className="text-[#9B1B30] text-xl group-open:rotate-45 transition-transform shrink-0">
                      +
                    </span>
                  </summary>
                  <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-2 pl-12 sm:pl-14 text-[#374151] leading-relaxed text-sm">
                    {f.a}
                  </div>
                </details>
              ))}
            </div>
          </section>
        </article>

        {/* Sidebar — sticky on desktop */}
        <aside className="lg:col-span-1">
          <div className="lg:sticky lg:top-24 space-y-6">
            {/* Table of contents */}
            <nav className="bg-white border-2 border-gray-200 p-5">
              <div className="text-xs font-bold uppercase tracking-wider text-[#9B1B30] mb-3">
                {zh ? '本页目录' : 'On this page'}
              </div>
              <ul className="space-y-1.5 text-sm">
                {guide.sections.map((s) => (
                  <li key={s.id}>
                    <a
                      href={`#${s.id}`}
                      className="text-[#1B2A4A] hover:text-[#9B1B30] hover:underline leading-snug"
                    >
                      {s.h2}
                    </a>
                  </li>
                ))}
                <li>
                  <a
                    href="#faq"
                    className="text-[#1B2A4A] hover:text-[#9B1B30] hover:underline leading-snug"
                  >
                    {zh ? '常见问题' : 'Frequently asked questions'}
                  </a>
                </li>
              </ul>
            </nav>

            {/* Quick consultation CTA */}
            <div className="bg-[#9B1B30] text-white p-5">
              <h3 className="font-bold mb-2">{zh ? '准备开始申请？' : 'Ready to start?'}</h3>
              <p className="text-sm text-white/90 mb-4 leading-relaxed">
                {zh ? '与顾问讨论你的学术背景、入学季、奖学金和申请步骤。' : 'Discuss your academic background, intake, scholarship options and next application steps.'}
              </p>
              <Link
                href={`/counselling?${new URLSearchParams({ from: pathSegment, sourcePage: resolvedUrlPath })}#book`}
                className="block text-center px-4 py-2.5 bg-white text-[#9B1B30] text-sm font-semibold uppercase tracking-wider hover:bg-[#FAFAF8] transition-colors"
              >
                {zh ? '预约免费咨询' : 'Book a free consultation'}
              </Link>
            </div>
          </div>
        </aside>
      </div>

      {/* Related guides */}
      <section className="bg-white border-t-2 border-gray-200">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
          <div className="text-xs font-bold uppercase tracking-wider text-[#9B1B30] mb-2">
            {zh ? '相关指南' : 'Related guides'}
          </div>
          <h2 className="text-2xl font-bold text-[#1B2A4A] mb-6">
            {zh ? '继续阅读' : 'Keep reading'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {guide.related.map((r) => (
              <Link
                key={r.href}
                href={r.href}
                className="group block bg-[#FAFAF8] border-2 border-gray-200 hover:border-[#9B1B30] p-5 transition-colors"
              >
                <h3 className="font-bold text-[#1B2A4A] group-hover:text-[#9B1B30] transition-colors mb-1">
                  {r.label}
                </h3>
                <p className="text-sm text-[#4B5563] leading-relaxed mb-3">
                  {r.description}
                </p>
                <div className="text-sm font-medium text-[#9B1B30] flex items-center gap-1 group-hover:gap-2 transition-all">
                  Read guide <ArrowRight className="w-4 h-4" />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
      {prominentConsult && <ConsultationCta variant="mobile" slug={pathSegment} sourcePage={resolvedUrlPath} />}
    </div>
  );
}

/**
 * Re-export the icon map so the hub page can pick the right
 * icon for each card without re-declaring the lucide imports.
 *
 * Icon set covers both the 6 process guides (compass / clipboard-list /
 * passport / award / wallet / bed) and the 13 Phase 39-41 listicle
 * guide cards (trophy / briefcase / cog / map-pin / tag / activity /
 * building-2 / landmark / calendar-clock / graduation-cap / scale /
 * file-check).
 */
export const GuideIcons: Record<string, LucideIcon> = {
  compass: Compass,
  'clipboard-list': ClipboardList,
  passport: Stamp,
  award: Award,
  wallet: Wallet,
  bed: BedDouble,
  trophy: Trophy,
  briefcase: Briefcase,
  cog: Settings2,
  'map-pin': MapPin,
  tag: Tag,
  activity: Activity,
  'building-2': Building2,
  landmark: Landmark,
  'calendar-clock': CalendarClock,
  'graduation-cap': GraduationCap,
  scale: Scale,
  'file-check': FileCheck,
  'heart-pulse': HeartPulse,
  'credit-card': CreditCard,
  clock: Clock,
  'book-open': BookOpen,
};
