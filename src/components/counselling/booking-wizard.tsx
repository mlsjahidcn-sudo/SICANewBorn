'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Globe2,
  Loader2,
  MessageCircle,
  RefreshCw,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { getCurrentUtm } from '@/lib/utm';
import { track, type BookingSurface } from '@/lib/analytics';
import { COUNSELLING_EDUCATION_LEVELS } from '@/lib/counselling-slots';
import { WHATSAPP_PHONE } from '@/lib/contact';
import { SelectionSummary } from '@/components/public-detail/selection-summary';
import type { CatalogSelection } from '@/lib/catalog-selection';

interface SlotOption {
  start: string;
  label: string;
  available: boolean;
}

interface BookedInfo {
  selection?: CatalogSelection | null;
  reference: string;
  slotStart: string;
  slotLabel: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[+()\-\s\d]{5,25}$/;

/**
 * Client island for the free 10-minute counselling booking (Phase 114).
 * Two steps — pick a date+slot, then contact details — talking to
 * /api/counselling/slots (GET) and /api/counselling/bookings (POST).
 * All copy comes from the `counselling.*` i18n namespace so the
 * language toggle works mid-flow.
 *
 * Rendered in two places:
 *  - `/counselling` (variant `full`) — the dedicated booking page.
 *  - the right sidebar of the university / program detail pages
 *    (variant `compact`) — the booking happens in place, with the
 *    page's own university (and program) attached to it.
 *
 * The slot-fetch, validation and submit logic is identical in both
 * variants; `compact` only changes the layout density. Keeping ONE
 * implementation is the point — a second, smaller form would drift.
 */
export type { BookingSurface };

export function BookingWizard({
  selection = null,
  selectionError = false,
  variant = 'full',
  surface = 'counselling',
  sourcePage = '/counselling',
}: {
  selection?: CatalogSelection | null;
  selectionError?: boolean;
  /** Public informational route from which the student opened the booking page. */
  sourcePage?: string;
  /** `full` is the /counselling page layout; `compact` fits the 320px detail sidebar. */
  variant?: 'full' | 'compact';
  /** Which surface rendered the wizard — tagged on the GA funnel events. */
  surface?: BookingSurface;
}) {
  const { t, locale } = useI18n();
  const localeTag = locale === 'zh' ? 'zh-CN' : 'en-US';
  /**
   * The detail-page sidebar is a 320px column. Tailwind's `sm:` breakpoint
   * keys off the VIEWPORT, not the container, so on a desktop viewport a
   * `sm:grid-cols-2` field row would squeeze two inputs into ~140px each
   * inside that column. Every multi-column layout below therefore switches
   * to a single column in compact mode rather than relying on a breakpoint.
   */
  const compact = variant === 'compact';
  /** Two-column rows: side by side on the wide page, stacked in the sidebar. */
  const fieldRow = compact ? 'grid gap-5' : 'grid sm:grid-cols-2 gap-5';

  const [dates, setDates] = useState<string[]>([]);
  const [datesLoading, setDatesLoading] = useState(true);
  const [datesError, setDatesError] = useState(false);
  const [datesReloadKey, setDatesReloadKey] = useState(0);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [slots, setSlots] = useState<SlotOption[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState(false);
  /**
   * True once a slot fetch for the selected date has RESOLVED.
   *
   * Needed because "we have not asked the server yet" and "we asked and
   * there is nothing" are different states, and the old code collapsed
   * them: `slotsLoading` started `false` and `slots` started `[]`, so
   * the first render hit the `slots.length === 0` branch and told the
   * visitor "No open slots on this day — please try another date"
   * BEFORE any request had been made. That text was in the
   * server-rendered HTML of /counselling — the primary conversion page
   * — so it was the first thing a student (and every crawler) saw.
   */
  const [slotsFetched, setSlotsFetched] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<SlotOption | null>(null);

  const [step, setStep] = useState<'datetime' | 'details' | 'success'>('datetime');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [country, setCountry] = useState('');
  const [educationLevel, setEducationLevel] = useState('');
  const [topic, setTopic] = useState('');
  const [website, setWebsite] = useState(''); // honeypot
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [booked, setBooked] = useState<BookedInfo | null>(null);

  /** Raw fetch, no state mutation — reused by the availability probe. */
  const fetchSlots = useCallback(async (date: string): Promise<SlotOption[]> => {
    const res = await fetch(`/api/counselling/slots?date=${encodeURIComponent(date)}`, { cache: 'no-store' });
    const data = (await res.json().catch(() => ({}))) as { slots?: SlotOption[] };
    // An API failure is not an empty day. Keep those states separate so a
    // transient database/network problem never tells a student "no slots".
    if (!res.ok || !Array.isArray(data.slots)) throw new Error('Unable to load counselling slots');
    return data.slots;
  }, []);

  /** Cache so the probe and the selection effect don't double-fetch. */
  const slotsCache = useRef<Map<string, SlotOption[]>>(new Map());
  /** Only the newest request may update the visible grid. */
  const slotsRequest = useRef(0);

  const loadSlots = useCallback(
    async (date: string, force = false) => {
      const requestId = ++slotsRequest.current;
      setSlotsLoading(true);
      setSlotsFetched(false);
      setSlotsError(false);
      if (force) slotsCache.current.delete(date);
      try {
        const cached = force ? undefined : slotsCache.current.get(date);
        const result = cached ?? (await fetchSlots(date));
        slotsCache.current.set(date, result);
        if (requestId !== slotsRequest.current) return;
        setSlots(result);
      } catch {
        if (requestId !== slotsRequest.current) return;
        setSlots([]);
        setSlotsError(true);
      } finally {
        if (requestId === slotsRequest.current) {
          setSlotsLoading(false);
          setSlotsFetched(true);
        }
      }
    },
    [fetchSlots],
  );

  useEffect(() => {
    let cancelled = false;
    setDatesLoading(true);
    setDatesError(false);
    (async () => {
      try {
        const res = await fetch('/api/counselling/slots', { cache: 'no-store' });
        const data = (await res.json().catch(() => ({}))) as { dates?: string[] };
        if (!res.ok || !Array.isArray(data.dates)) throw new Error('Unable to load counselling dates');
        if (cancelled) return;
        const list = data.dates;
        setDates(list);
        if (list.length === 0) return;

        // Auto-select the first date that actually has an open slot.
        //
        // `list[0]` is simply the first working day, which may be fully
        // booked — in which case the default view was an empty state
        // telling the visitor to try another date, on the page whose
        // entire job is to get them to pick a time.
        //
        // Probe a bounded number of dates so a fully-booked morning
        // does not leave the default view empty. The probe result is
        // cached, so the selection effect reuses it instead of
        // re-fetching.
        const PROBE_LIMIT = 5;
        let chosen: string | null = null;
        for (const date of list.slice(0, PROBE_LIMIT)) {
          if (cancelled) return;
          try {
            const probe = await fetchSlots(date);
            slotsCache.current.set(date, probe);
            if (probe.some((s) => s.available)) {
              chosen = date;
              break;
            }
          } catch {
            // Network hiccup on one date — fall through to the next.
          }
        }
        if (cancelled) return;
        setSelectedDate(chosen ?? list[0]);
      } catch {
        if (!cancelled) {
          setDates([]);
          setDatesError(true);
        }
      } finally {
        if (!cancelled) setDatesLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchSlots, datesReloadKey]);

  useEffect(() => {
    if (!selectedDate) return;
    setSelectedSlot(null);
    void loadSlots(selectedDate);
  }, [selectedDate, loadSlots]);

  // Phase 123 funnel instrumentation: wizard rendered.
  useEffect(() => {
    track('counselling_wizard_start', { locale, surface });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // fire once on mount; locale is stable per session

  const formatDateChip = (dateStr: string): string => {
    // post-mount fetch data only — no SSR mismatch risk.
    const d = new Date(`${dateStr}T00:00:00+08:00`);
    return new Intl.DateTimeFormat(localeTag, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      timeZone: 'Asia/Shanghai',
    }).format(d);
  };

  const formatBookedWhen = (iso: string): string => {
    const d = new Date(iso);
    const day = new Intl.DateTimeFormat(localeTag, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: 'Asia/Shanghai',
    }).format(d);
    return `${day} · ${booked?.slotLabel ?? ''}`;
  };

  const clearFieldError = (field: 'name' | 'email' | 'phone'): void => {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const validateDetails = (): boolean => {
    const errors: Record<string, string> = {};
    if (name.trim().length < 2) errors.name = t('counselling.errorName');
    if (!EMAIL_RE.test(email.trim())) errors.email = t('counselling.errorEmail');
    if (!PHONE_RE.test(phone.trim())) errors.phone = t('counselling.errorPhone');
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async () => {
    if (!selectedSlot || submitting || selectionError) return;
    setFormError(null);
    if (!validateDetails()) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/counselling/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          country: country.trim() || null,
          educationLevel: educationLevel || null,
          topic: topic.trim() || null,
          slotStart: selectedSlot.start,
          locale,
          website,
          university: selection?.universitySlug,
          program: selection?.programSlug,
          sourcePage: selection?.sourcePath || sourcePage,
          ...getCurrentUtm(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        booking?: BookedInfo;
        error?: string;
      };
      if (!res.ok || !data.booking) {
        if (res.status === 409) {
          setFormError(t('counselling.errorSlotTaken'));
          setStep('datetime');
          setSelectedSlot(null);
          // The cached grid is precisely what became stale when this booking
          // lost the race. Bypass it so the taken time is shown as booked.
          if (selectedDate) void loadSlots(selectedDate, true);
          return;
        }
        if (res.status === 429) throw new Error(t('counselling.errorRateLimit'));
        throw new Error(data.error || t('counselling.errorGeneric'));
      }
      setBooked(data.booking);
      if (data.booking.selection) track('catalog_handoff_complete', { surface: 'counselling', university: data.booking.selection.universitySlug, program: data.booking.selection.programSlug, locale });
      setStep('success');
      track('counselling_booking_submit', { locale, reference: data.booking.reference, surface });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('counselling.errorGeneric'));
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full rounded-none border border-gray-300 px-4 py-2.5 text-sm text-[#1F2937] bg-white focus:border-[#9B1B30] focus:outline-none focus:ring-1 focus:ring-[#9B1B30]';

  if (step === 'success' && booked) {
    return (
      // `id="book"` is kept on the success state too: the detail-page CTAs
      // scroll to this anchor, and without it the target would vanish the
      // moment the booking went through.
      <div
        id="book"
        role="status"
        aria-live="polite"
        className={compact ? 'scroll-mt-24 text-center' : 'scroll-mt-24 bg-white border border-gray-200 p-8 text-center'}
      >
        <div className="h-16 w-16 bg-[#9B1B30]/10 flex items-center justify-center mx-auto mb-4">
          <CheckCircle2 className="h-9 w-9 text-[#9B1B30]" />
        </div>
        <h3 className="text-xl font-bold text-[#1B2A4A] mb-2">{t('counselling.successTitle')}</h3>
        <SelectionSummary selection={booked.selection ?? selection} />
        <p className="text-[#4B5563] text-sm max-w-md mx-auto">{t('counselling.successBody')}</p>
        <div className={`mt-6 grid gap-4 max-w-lg mx-auto text-left ${compact ? '' : 'sm:grid-cols-2'}`}>
          <div className="border border-gray-200 p-4">
            <div className="text-xs uppercase tracking-wider text-gray-500 mb-1 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[#1B2A4A]" />
              {t('counselling.successWhen')}
            </div>
            <div className="text-sm font-semibold text-[#1F2937]">{formatBookedWhen(booked.slotStart)}</div>
          </div>
          <div className="border border-gray-200 p-4">
            <div className="text-xs uppercase tracking-wider text-gray-500 mb-1 flex items-center gap-1.5">
              <CalendarCheck className="h-3.5 w-3.5 text-[#1B2A4A]" />
              {t('counselling.successReference')}
            </div>
            <div className="text-sm font-semibold text-[#1F2937] font-mono">{booked.reference}</div>
          </div>
        </div>
        <p className="mt-6 text-sm text-[#4B5563] max-w-md mx-auto text-left">
          <span className="font-semibold text-[#1F2937]">{t('counselling.successNext')}</span>
          <br />
          {t('counselling.successNextBody')}
        </p>
        {/* WhatsApp remains the quick way to add context; the status page
            gives the student a durable self-service next step. */}
        <div className={`mt-4 flex flex-col items-center justify-center gap-3 ${compact ? '' : 'sm:flex-row sm:flex-wrap'}`}>
          <a
            href={`https://wa.me/${WHATSAPP_PHONE}?text=${encodeURIComponent(
              `${t('counselling.successWhatsappMessage')} ${booked.reference}`,
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track('whatsapp_click', { location: 'counselling_success', locale })}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 border-2 border-[#25D366] text-[#128C4B] font-semibold uppercase tracking-wider text-sm hover:bg-[#25D366]/10 transition-colors"
          >
            <MessageCircle className="h-4 w-4" />
            {t('counselling.successWhatsappCta')}
          </a>
          <Link
            href="/counselling/lookup"
            className="inline-flex items-center justify-center px-6 py-3 border-2 border-[#1B2A4A] text-[#1B2A4A] font-semibold uppercase tracking-wider text-sm hover:bg-[#1B2A4A] hover:text-white transition-colors"
          >
            {t('counselling.checkStatus')}
          </Link>
          {/* In the detail sidebar the visitor is already on the page they
              came from — a "back home" button would throw them out of it. */}
          {!compact && (
            <Link
              href="/"
              className="inline-flex items-center justify-center px-8 py-3 bg-[#9B1B30] text-white font-semibold uppercase tracking-wider text-sm hover:bg-[#7A1526] transition-colors"
            >
              {t('counselling.backHome')}
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={compact ? 'scroll-mt-24' : 'scroll-mt-24 bg-white border border-gray-200 p-6 sm:p-8'}
      id="book"
      tabIndex={-1}
    >
      {/* In the detail sidebar the card already provides a heading — two
          stacked headings in a 320px column just push the form down. */}
      {!compact && (
        <h3 className="text-xl font-bold text-[#1B2A4A] mb-1">{t('counselling.wizardTitle')}</h3>
      )}
      <p className="text-sm text-[#4B5563] mb-6 flex items-center gap-1.5">
        <Globe2 className="h-4 w-4 text-[#1B2A4A]" />
        {t('counselling.timezoneNote')}
      </p>

      {/* The "clear selection" link points at /counselling, which is the
          page the selection was carried FROM. On a detail page there is no
          selection to clear — the page itself IS the selection — so the link
          is suppressed rather than throwing the visitor off the page. */}
      <SelectionSummary selection={selection} error={selectionError} clearHref={compact ? undefined : '/counselling#book'} />

      {/* Step indicator */}
      <div className="flex items-center gap-2 mb-6 text-xs font-semibold uppercase tracking-wider">
        <span className={step === 'datetime' ? 'text-[#9B1B30]' : 'text-[#1B2A4A]'}>
          {t('counselling.stepTime')}
        </span>
        <span className="text-gray-300">→</span>
        <span className={step === 'details' ? 'text-[#9B1B30]' : 'text-gray-400'}>
          {t('counselling.stepDetails')}
        </span>
      </div>

      {formError && (
        <div role="alert" className="mb-5 bg-red-50 border border-red-200 text-red-700 px-4 py-3 text-sm flex items-start gap-2">
          <AlertCircle size={16} className="mt-0.5 flex-shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      {step === 'datetime' && (
        <div>
          <div className="mb-2 text-sm font-medium text-[#1F2937]">{t('counselling.pickDate')}</div>
          {datesLoading ? (
            <div className="flex items-center gap-2 text-sm text-gray-500 py-3">
              <Loader2 className="h-4 w-4 animate-spin" />
              {t('counselling.loadingDates')}
            </div>
          ) : datesError ? (
            <div role="alert" className="border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <p>{t('counselling.errorDates')}</p>
              <button
                type="button"
                onClick={() => setDatesReloadKey((value) => value + 1)}
                className="mt-2 inline-flex min-h-11 items-center gap-1.5 font-semibold underline"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {t('counselling.retry')}
              </button>
            </div>
          ) : dates.length === 0 ? (
            <div className="text-sm text-gray-500 py-3">{t('counselling.noSlots')}</div>
          ) : (
            <div className="flex gap-2 overflow-x-auto pb-2">
              {dates.map((date) => (
                <button
                  key={date}
                  type="button"
                  aria-pressed={selectedDate === date}
                  onClick={() => setSelectedDate(date)}
                  className={`flex-shrink-0 rounded-none border px-4 py-2.5 text-sm font-medium transition-colors ${
                    selectedDate === date
                      ? 'border-[#9B1B30] bg-[#9B1B30] text-white'
                      : 'border-gray-300 bg-white text-[#1F2937] hover:border-[#9B1B30] hover:text-[#9B1B30]'
                  }`}
                >
                  {formatDateChip(date)}
                </button>
              ))}
            </div>
          )}

          <div className="mt-6 mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-medium text-[#1F2937]">{t('counselling.pickSlot')}</div>
            {slots.length > 0 && (
              <div className="flex items-center gap-3 text-xs text-gray-500">
                <span>
                  {t('counselling.slotsFreeSummary', {
                    free: slots.filter((s) => s.available).length,
                    total: slots.length,
                  })}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block w-3 h-3 border border-gray-300 bg-white" />
                  {t('counselling.slotFree')}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block w-3 h-3 border border-gray-200 bg-gray-100" />
                  {t('counselling.slotBooked')}
                </span>
              </div>
            )}
            {selectedDate && !slotsLoading && !slotsError ? (
              <button
                type="button"
                onClick={() => void loadSlots(selectedDate, true)}
                className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-[#1B2A4A] hover:text-[#9B1B30]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {t('counselling.refreshSlots')}
              </button>
            ) : null}
          </div>
          {slotsLoading ? (
            <div className="flex items-center gap-2 text-sm text-gray-500 py-3">
              <Loader2 className="h-4 w-4 animate-spin" />
              {t('counselling.loadingSlots')}
            </div>
          ) : slotsError && selectedDate ? (
            <div role="alert" className="border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <p>{t('counselling.errorSlots')}</p>
              <button
                type="button"
                onClick={() => void loadSlots(selectedDate, true)}
                className="mt-2 inline-flex min-h-11 items-center gap-1.5 font-semibold underline"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {t('counselling.retry')}
              </button>
            </div>
          ) : slots.length > 0 ? (
            <div className={`grid gap-2 ${compact ? 'grid-cols-3' : 'grid-cols-3 sm:grid-cols-5'}`}>
              {slots.map((slot) => (
                <button
                  key={slot.start}
                  type="button"
                  disabled={!slot.available}
                  aria-pressed={selectedSlot?.start === slot.start}
                  title={slot.available ? undefined : t('counselling.slotBooked')}
                  onClick={() => {
                    setSelectedSlot(slot);
                    setFormError(null);
                    // Phase 123 funnel instrumentation.
                    const daysAhead = Math.max(
                      0,
                      Math.floor(
                        (new Date(slot.start).getTime() - Date.now()) / (24 * 60 * 60 * 1000),
                      ),
                    );
                    track('counselling_slot_selected', { daysAhead, locale });
                  }}
                  className={`rounded-none border px-2 py-2 text-sm font-medium transition-colors ${
                    selectedSlot?.start === slot.start
                      ? 'border-[#9B1B30] bg-[#9B1B30] text-white'
                      : slot.available
                        ? 'border-gray-300 bg-white text-[#1F2937] hover:border-[#9B1B30] hover:text-[#9B1B30]'
                        : 'border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed'
                  }`}
                >
                  <span className={slot.available || selectedSlot?.start === slot.start ? '' : 'line-through'}>
                    {slot.label}
                  </span>
                  <span
                    className={`block text-[10px] font-normal mt-0.5 ${
                      selectedSlot?.start === slot.start
                        ? 'text-white/80'
                        : slot.available
                          ? 'text-emerald-700'
                          : 'text-[#9B1B30]'
                    }`}
                  >
                    {slot.available ? t('counselling.slotFree') : t('counselling.slotBooked')}
                  </span>
                </button>
              ))}
            </div>
          ) : slotsFetched && selectedDate ? (
            <div className="text-sm text-gray-500 py-3">{t('counselling.noSlots')}</div>
          ) : null}

          <button
            type="button"
            disabled={!selectedSlot}
            onClick={() => {
              setFormError(null);
              track('counselling_step_details', { locale });
              setStep('details');
            }}
            className="mt-8 w-full sm:w-auto px-8 py-3 bg-[#9B1B30] text-white font-semibold uppercase tracking-wider text-sm hover:bg-[#7A1526] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {t('counselling.nextDetails')}
          </button>
        </div>
      )}

      {step === 'details' && selectedSlot && (
        <form
          aria-label={t('counselling.stepDetails')}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void handleSubmit();
          }}
        >
          <button
            type="button"
            onClick={() => setStep('datetime')}
            className="mb-5 inline-flex items-center gap-1.5 text-sm text-[#4B5563] hover:text-[#9B1B30] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            {t('counselling.backToTime')}
          </button>
          <div className="mb-6 border-l-4 border-[#9B1B30] bg-[#FAFAF8] px-4 py-3 text-sm">
            <span className="text-gray-500">{t('counselling.selectedSlot')}</span>{' '}
            <span className="font-semibold text-[#1F2937]">
              {formatDateChip(selectedDate ?? '')} · {selectedSlot.label} (GMT+8)
            </span>
          </div>

          {/* Honeypot — visually hidden, off tab order, bots only. */}
          <div aria-hidden="true" className="absolute -left-[9999px] top-0 h-0 w-0 overflow-hidden">
            <label htmlFor="counselling-website">Website</label>
            <input
              id="counselling-website"
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>

          <div className={fieldRow}>
            <div>
              <label htmlFor="counselling-name" className="block text-sm font-medium text-[#1F2937] mb-1">
                {t('counselling.fieldName')} *
              </label>
              <input
                id="counselling-name"
                type="text"
                name="name"
                autoComplete="name"
                required
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? 'counselling-name-error' : undefined}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  clearFieldError('name');
                }}
                className={inputClass}
                placeholder="John Smith"
              />
              {fieldErrors.name && <p id="counselling-name-error" role="alert" className="mt-1 text-xs text-red-600">{fieldErrors.name}</p>}
            </div>
            <div>
              <label htmlFor="counselling-email" className="block text-sm font-medium text-[#1F2937] mb-1">
                {t('counselling.fieldEmail')} *
              </label>
              <input
                id="counselling-email"
                type="email"
                name="email"
                autoComplete="email"
                inputMode="email"
                required
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? 'counselling-email-error' : undefined}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearFieldError('email');
                }}
                className={inputClass}
                placeholder="john@example.com"
              />
              {fieldErrors.email && <p id="counselling-email-error" role="alert" className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>}
            </div>
          </div>

          <div className={`${fieldRow} mt-5`}>
            <div>
              <label htmlFor="counselling-phone" className="block text-sm font-medium text-[#1F2937] mb-1">
                {t('counselling.fieldPhone')} *
              </label>
              <input
                id="counselling-phone"
                type="tel"
                name="phone"
                autoComplete="tel"
                inputMode="tel"
                required
                aria-invalid={Boolean(fieldErrors.phone)}
                aria-describedby={fieldErrors.phone ? 'counselling-phone-hint counselling-phone-error' : 'counselling-phone-hint'}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  clearFieldError('phone');
                }}
                className={inputClass}
                placeholder="+92 300 1234567"
              />
              <p id="counselling-phone-hint" className="mt-1 text-xs text-gray-500">{t('counselling.fieldPhoneHint')}</p>
              {fieldErrors.phone && <p id="counselling-phone-error" role="alert" className="mt-1 text-xs text-red-600">{fieldErrors.phone}</p>}
            </div>
            <div>
              <label htmlFor="counselling-country" className="block text-sm font-medium text-[#1F2937] mb-1">
                {t('counselling.fieldCountry')}
              </label>
              <input
                id="counselling-country"
                type="text"
                name="country"
                autoComplete="country-name"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className={inputClass}
                placeholder={t('counselling.fieldCountryPlaceholder')}
              />
            </div>
          </div>

          <div className="mt-5">
            <label htmlFor="counselling-education" className="block text-sm font-medium text-[#1F2937] mb-1">
              {t('counselling.fieldEducation')}
            </label>
            <select
              id="counselling-education"
              name="educationLevel"
              autoComplete="off"
              value={educationLevel}
              onChange={(e) => setEducationLevel(e.target.value)}
              className={inputClass}
            >
              <option value="">—</option>
              {COUNSELLING_EDUCATION_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {t(`counselling.edu_${level}` as 'counselling.edu_high_school')}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-5">
            <label htmlFor="counselling-topic" className="block text-sm font-medium text-[#1F2937] mb-1">
              {t('counselling.fieldTopic')}
            </label>
            <textarea
              id="counselling-topic"
              name="topic"
              autoComplete="off"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              rows={3}
              maxLength={500}
              className={`${inputClass} resize-vertical`}
              placeholder={t('counselling.fieldTopicPlaceholder')}
            />
          </div>

          <button
            type="submit"
            disabled={submitting || selectionError}
            className="mt-8 w-full sm:w-auto px-8 py-3 bg-[#9B1B30] text-white font-semibold uppercase tracking-wider text-sm hover:bg-[#7A1526] transition-colors flex items-center gap-2 disabled:opacity-50"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? t('counselling.submitting') : t('counselling.submit')}
          </button>
        </form>
      )}
    </div>
  );
}
