'use client';

import { SelectionSummary } from '@/components/public-detail/selection-summary';
import { selectionQuery, type CatalogSelection } from '@/lib/catalog-selection';

import { useState, useEffect, useRef, useCallback, type FormEvent, type ChangeEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Spinner } from '@/components/ui/spinner';
import { getCurrentUtm } from '@/lib/utm';
import { track } from '@/lib/analytics';
import { useI18n } from '@/lib/i18n';
import {
  CheckCircle,
  Mail,
  GraduationCap,
  Upload,
  AlertCircle,
  FileCheck,
  X,
  ArrowRight,
  ArrowLeft,
  User,
  FileText,
  Check,
} from 'lucide-react';

/** Maximum file size: 10 MB */
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];
const ALLOWED_EXTENSIONS = '.pdf, .png, .jpg, .jpeg';

// Step metadata. The wizard always advances forward and lets the
// user jump back to fix earlier answers; it never loses data
// because the underlying form is uncontrolled.
const getSteps = (t: (key: string, params?: Record<string, string | number>) => string) => [
  { key: 'personal', label: t('assessment.step.personal'), icon: User, desc: t('assessment.step.personalDesc') },
  { key: 'education', label: t('assessment.step.education'), icon: GraduationCap, desc: t('assessment.step.educationDesc') },
  { key: 'documents', label: t('assessment.step.documents'), icon: Upload, desc: t('assessment.step.documentsDesc') },
  { key: 'notes', label: t('assessment.step.submit'), icon: FileText, desc: t('assessment.step.submitDesc') },
] as const;

export function AssessmentForm({ selection = null, selectionError = false }: { selection?: CatalogSelection | null; selectionError?: boolean }) {
  const router = useRouter();
  const { t, locale } = useI18n();
  const STEPS = getSteps(t);
  const successMessages = {
    title: t('assessment.success.title'),
    body1: t('assessment.success.body1'),
    body2: t('assessment.success.body2'),
    sendAnother: t('assessment.success.sendAnother'),
  };
  // If the user arrived on /assessment from a university
  // detail page's "Apply" CTA (Phase 24 wired ?interest=<slug>
  // into the redirect chain), pass it through to the
  // thank-you page so the "you were looking at this" card
  // lights up.
  const searchParams = useSearchParams();
  const interestParam = searchParams.get('interest');
  // Phase 1: ?interestName is the human-readable university name
  // (e.g. "Tsinghua University") piped through the apply CTA
  // chain from the university detail page. We forward it to
  // /thank-you so the "you were looking at this" personalization
  // card shows the real name, not the raw slug.
  const interestNameParam = searchParams.get('interestName');

  // Phase 29: fire the assessment_start event once on mount.
  // The event fires AFTER first render so the event helpers
  // have access to the locale + the URL params from the
  // search-params hook. We capture `referrer` so the funnel
  // can attribute the lead to the surface that sent them
  // here (home CTA / university Apply CTA / nav link /
  // direct visit).
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const ref = document.referrer;
    let source: 'home' | 'university' | 'nav' | 'direct' | 'other' = 'other';
    if (!ref) {
      source = 'direct';
    } else if (ref.includes('/universities/')) {
      source = 'university';
    } else if (ref.endsWith('/') || ref.endsWith(window.location.host)) {
      source = 'home';
    } else {
      try {
        const refPath = new URL(ref).pathname;
        if (refPath === '/' || refPath === '') source = 'home';
        else if (refPath.startsWith('/universities/')) source = 'university';
      } catch {
        // malformed referrer — leave as 'other'
      }
    }
    track('assessment_start', {
      source,
      locale,
      interest: interestParam || undefined,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // fire once on mount; locale is stable per session
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [currentStep, setCurrentStep] = useState(0);

  // File upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadStatus, setUploadStatus] = useState<'idle' | 'uploading' | 'done' | 'failed'>('idle');
  const [uploadProgress, setUploadProgress] = useState('');
  const [storagePath, setStoragePath] = useState<string | null>(null);

  // Pre-submit summary values. Read from form on input events
  // (post-render) and displayed in step 4. Avoids the React
  // anti-pattern of reading ref.current during render.
  const [summary, setSummary] = useState({
    name: '—',
    email: '—',
    country: '—',
    currentEducation: '—',
    intendedMajor: '—',
  });

  // Refs support per-step validation. Values are mirrored into formValues
  // because completed steps are unmounted before final submission.
  const firstNameRef = useRef<HTMLInputElement>(null);
  const lastNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const whatsappRef = useRef<HTMLInputElement>(null);
  const countryRef = useRef<HTMLInputElement>(null);
  const dateOfBirthRef = useRef<HTMLInputElement>(null);
  const currentEducationRef = useRef<HTMLSelectElement>(null);
  const intendedMajorRef = useRef<HTMLInputElement>(null);
  const targetUniversitiesRef = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  // State disables the button after render; this ref also closes the small
  // same-tick window in which two submit events could otherwise both post.
  const submissionLockRef = useRef(false);

  // Phase 83: the wizard renders each step conditionally. When
  // the user reaches step 3, the inputs from steps 0-2 are
  // unmounted from the DOM. Reading values via `new FormData(form)`
  // or individual refs at submit time returns empty strings.
  //
  // The fix: mirror the live form values into a single React
  // state object via a delegated `input` listener. The values
  // persist in React state across step unmounts because they
  // live outside the DOM. We then read from state at submit
  // time (and for the summary card).
  //
  // Note: `new FormData(form)` doesn't see unmounted inputs but
  // it DOES still fire for currently-mounted inputs (i.e. step
  // 3's `notes` field). So as long as we capture every input
  // event into state, we have everything we need.
  const [formValues, setFormValues] = useState<Record<string, string>>({
    firstName: '',
    lastName: '',
    email: '',
    whatsapp: '',
    country: '',
    dateOfBirth: '',
    currentEducation: '',
    intendedMajor: selection?.programName || searchParams.get('major') || '',
    targetUniversities: selection?.universityName || '',
    notes: '',
  });
  const updateFormValue = useCallback((name: string, value: string) => {
    setFormValues((prev) => (prev[name] === value ? prev : { ...prev, [name]: value }));
  }, []);

  // Keep the pre-submit summary in sync with the live form values.
  // Mirrors `formValues` into a friendlier shape for the summary card.
  useEffect(() => {
    setSummary({
      name:
        [formValues.firstName, formValues.lastName]
          .filter(Boolean)
          .join(' ')
          .trim() || '—',
      email: formValues.email || '—',
      country: formValues.country || '—',
      currentEducation: formValues.currentEducation || '—',
      intendedMajor: formValues.intendedMajor || '—',
    });
  }, [formValues]);

  // Wire the delegated input listener once on mount. Captures
  // every input event from every step into React state. Listener
  // stays attached as steps mount/unmount because the form ref
  // itself never unmounts.
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const handler = (e: Event) => {
      const target = e.target as
        | HTMLInputElement
        | HTMLSelectElement
        | HTMLTextAreaElement
        | null;
      if (!target || !target.name) return;
      updateFormValue(target.name, target.value);
    };
    form.addEventListener('input', handler);
    form.addEventListener('change', handler);
    return () => {
      form.removeEventListener('input', handler);
      form.removeEventListener('change', handler);
    };
  }, [updateFormValue]);

  // Per-step validation. Returns null if step is valid; otherwise
  // returns the name of the first invalid field (which we focus).
  // Required-field check uses simple trimmed-string comparison —
  // mirrors what `required` would do, but lets us advance one
  // step at a time without re-rendering the whole form.
  const validateStep = (step: number): string | null => {
    const get = (ref: React.RefObject<HTMLInputElement | HTMLSelectElement | null>) => {
      return ref.current?.value?.trim() ?? '';
    };
    if (step === 0) {
      if (!get(firstNameRef)) return 'firstName';
      if (!get(lastNameRef)) return 'lastName';
      if (!get(emailRef)) return 'email';
      else if (!/^\S+@\S+\.\S+$/.test(get(emailRef))) return 'email';
      if (!get(whatsappRef)) return 'whatsapp';
      if (!get(countryRef)) return 'country';
      if (!get(dateOfBirthRef)) return 'dateOfBirth';
      return null;
    }
    if (step === 1) {
      if (!get(currentEducationRef)) return 'currentEducation';
      if (!get(intendedMajorRef)) return 'intendedMajor';
      return null;
    }
    // Steps 2 and 3 are always valid (transcript + notes are
    // optional, and the submit happens in step 3).
    return null;
  };

  const focusField = (name: string) => {
    if (!formRef.current) return;
    const el = formRef.current.querySelector<HTMLElement>(`[name="${name}"]`);
    if (el) {
      el.focus();
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleNext = () => {
    if (currentStep === 2 && uploadStatus === 'uploading') {
      setStatus('error');
      setErrorMsg(t('assessment.error.uploadInProgress'));
      return;
    }
    const invalid = validateStep(currentStep);
    if (invalid) {
      focusField(invalid);
      return;
    }
    if (status === 'error') {
      setStatus('idle');
      setErrorMsg('');
    }
    // Phase 29: fire step_complete on every successful
    // forward-advance. The step number is the one the user
    // just finished (1-indexed). We don't fire on the
    // initial mount — only on actual advancement — so
    // the funnel shows "step 1 reached" via assessment_start.
    track('assessment_step_complete', {
      step: (currentStep + 1) as 1 | 2 | 3 | 4,
      locale,
    });
    setCurrentStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const handleBack = () => {
    setCurrentStep((s) => Math.max(s - 1, 0));
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    if (!file) {
      setSelectedFile(null);
      setUploadStatus('idle');
      setUploadProgress('');
      setStoragePath(null);
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setSelectedFile(null);
      setStoragePath(null);
      setErrorMsg(t('assessment.error.fileTooLarge'));
      setUploadStatus('failed');
      return;
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      setSelectedFile(null);
      setStoragePath(null);
      setErrorMsg(t('assessment.error.invalidFileType'));
      setUploadStatus('failed');
      return;
    }

    setSelectedFile(file);
    setStoragePath(null);
    setErrorMsg('');
    setUploadStatus('uploading');
    setUploadProgress(t('assessment.transcript.preparing'));

    try {
      // Step 1: Get signed upload URL from the server. We do NOT create an
      // assessment record here — that only happens once on final submit.
      // The server generates a one-time folder id for the storage path.
      const urlRes = await fetch('/api/upload/transcript', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          fileType: file.type,
          size: file.size,
        }),
      });
      if (!urlRes.ok) {
        const body = await urlRes.json().catch(() => ({}));
        throw new Error((body as { error?: string }).error || t('assessment.error.prepareUpload'));
      }
      const { uploadUrl, storagePath: path } = (await urlRes.json()) as {
        uploadUrl: string;
        storagePath: string;
      };

      // Step 2: Upload directly to Supabase Storage
      setUploadProgress(t('assessment.transcript.uploading'));
      const uploadRes = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!uploadRes.ok) {
        throw new Error(`Upload failed (${uploadRes.status})`);
      }

      setStoragePath(path);
      setUploadStatus('done');
      setUploadProgress(t('assessment.transcript.uploaded', { fileName: file.name }));
    } catch (err) {
      setStoragePath(null);
      setUploadStatus('failed');
      setErrorMsg(err instanceof Error ? err.message : t('assessment.error.uploadFailed'));
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submissionLockRef.current) return;
    if (selectionError) {
      setStatus('error');
      setErrorMsg(t('detail.selectionError'));
      return;
    }
    if (uploadStatus === 'uploading') {
      setStatus('error');
      setErrorMsg(t('assessment.error.uploadInProgress'));
      return;
    }
    submissionLockRef.current = true;
    setStatus('submitting');
    setErrorMsg('');
    const hasUploadedTranscript = uploadStatus === 'done' && storagePath !== null;

    // Phase 83 fix: read values from React state (formValues),
    // not from the DOM. The wizard renders each step
    // conditionally so previous-step inputs are unmounted by
    // the time the user reaches submit — reading from refs or
    // FormData both return empty strings. formValues is
    // mirrored from input events (see useEffect above) and
    // persists across step unmounts.
    const honeypotEl = e.currentTarget.querySelector<HTMLInputElement>('[name="website"]');

    // Phase 26: spread UTM + click-id attribution into the
    // payload. Mirrors the contact-form pattern — helper
    // reads sessionStorage (cross-page survival) and falls
    // back to the current URL.
    const utm = getCurrentUtm();
    const payload = {
      firstName: formValues.firstName.trim(),
      lastName: formValues.lastName.trim(),
      email: formValues.email.trim(),
      whatsapp: formValues.whatsapp.trim(),
      country: formValues.country.trim(),
      dateOfBirth: formValues.dateOfBirth.trim(),
      currentEducation: formValues.currentEducation.trim(),
      intendedMajor: formValues.intendedMajor.trim(),
      targetUniversities: formValues.targetUniversities.trim(),
      notes: formValues.notes.trim(),
      // Track 1.1: honeypot — hidden `website` input only bots fill.
      // Read directly from the still-mounted honeypot input
      // (it's outside the conditional step blocks, so it survives).
      website: honeypotEl?.value?.trim() ?? '',
      university: selection?.universitySlug,
      program: selection?.programSlug,
      sourcePage: selection?.sourcePath || '/assessment',
      ...utm,
    };

    try {
      const res = await fetch('/api/assessments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          transcript: hasUploadedTranscript && selectedFile
            ? { name: selectedFile.name, size: selectedFile.size, type: selectedFile.type }
            : null,
          transcriptStoragePath: hasUploadedTranscript ? storagePath : null,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        if (res.status === 429) throw new Error(t('assessment.error.rateLimit'));
        throw new Error((body as { error?: string }).error || `Submission failed (${res.status})`);
      }
      const accepted = await res.json() as { selection?: CatalogSelection | null };
      if (accepted.selection) track('catalog_handoff_complete', { surface: 'assessment', university: accepted.selection.universitySlug, program: accepted.selection.programSlug, locale });
      setStatus('success');
      setSelectedFile(null);
      setUploadStatus('idle');
      setStoragePath(null);
      // Phase 29: assessment_submit on successful submission.
      // We fire it before the form.reset() so the event captures
      // the full state. `has_transcript` reflects whether the
      // upload completed (storagePath is set on successful
      // signed-URL upload).
      track('assessment_submit', {
        locale,
        has_transcript: hasUploadedTranscript,
        interest: interestParam || undefined,
      });
      // Reset React form state too (formValues). The DOM reset is
      // not enough since the inputs are now backed by state.
      setFormValues({
        firstName: '',
        lastName: '',
        email: '',
        whatsapp: '',
        country: '',
        dateOfBirth: '',
        currentEducation: '',
        intendedMajor: '',
        targetUniversities: '',
        notes: '',
      });
      // Phase 27: redirect to the thank-you page. Pass through
      // the ?interest=<slug> + ?interestName=<name> params if
      // the user came from a university detail page's Apply CTA
      // (Phase 24 wired this on the redirect chain) so the
      // thank-you page can show a "you were looking at this"
      // personalized card with the real name (not the raw slug).
      // Same 250ms delay as the contact form — short enough to
      // feel instant, long enough to flush the network state
      // and show the inline success state to anyone watching
      // devtools.
      const confirmation = new URLSearchParams({ source: 'assessment' });
      if (accepted.selection) {
        for (const [key, value] of selectionQuery(accepted.selection)) confirmation.set(key, value);
      }
      const thankYouUrl = `/thank-you?${confirmation}`;
      setTimeout(() => {
        router.push(thankYouUrl);
      }, 250);
    } catch (err) {
      submissionLockRef.current = false;
      setErrorMsg(err instanceof Error ? err.message : t('assessment.error.submitFailed'));
      setStatus('error');
    }
  };

  // ── Success state ─────────────────────────────────────────────
  if (status === 'success') {
    return (
      <div className="bg-white border border-gray-200 p-6 sm:p-8 text-center" role="status" aria-live="polite">
        <div className="h-16 w-16 bg-[#9B1B30]/10 flex items-center justify-center mx-auto mb-4">
          <CheckCircle className="h-8 w-8 text-[#9B1B30]" />
        </div>
        <h3 className="text-lg font-semibold text-[#1F2937] mb-2">
          {successMessages.title}
        </h3>
        <p className="text-[#4B5563] mb-2">{successMessages.body1}</p>
        <p className="text-[#4B5563] mb-6">{successMessages.body2}</p>
        <button
          onClick={() => {
            submissionLockRef.current = false;
            setStatus('idle');
            setCurrentStep(0);
          }}
          className="px-6 py-2 bg-[#9B1B30] text-white font-semibold text-sm uppercase tracking-wider hover:bg-[#7A1526] transition-colors duration-150"
        >
          {successMessages.sendAnother}
        </button>
      </div>
    );
  }

  // ── Wizard ────────────────────────────────────────────────────
  return (
    <div className="scroll-mt-24 bg-white border border-gray-200 p-6 sm:p-8" id="assessment-form">
      <h2 className="text-xl font-bold text-[#1F2937] mb-6">{t('assessment.form.title')}</h2>

      <SelectionSummary selection={selection} error={selectionError} clearHref="/assessment#assessment-form" />

      {/* Progress indicator */}
      <ol className="flex items-center gap-2 mb-6" aria-label={t('assessment.progress', { current: currentStep + 1, total: STEPS.length, label: STEPS[currentStep].label })}>
        {STEPS.map((s, i) => {
          const isDone = i < currentStep;
          const isCurrent = i === currentStep;
          return (
            <li key={s.key} className="flex-1 flex items-center gap-2 min-w-0">
              <div
                className={[
                  'shrink-0 h-8 w-8 flex items-center justify-center text-xs font-bold border-2',
                  isDone
                    ? 'bg-[#9B1B30] border-[#9B1B30] text-white'
                    : isCurrent
                      ? 'bg-white border-[#9B1B30] text-[#9B1B30]'
                      : 'bg-white border-gray-200 text-gray-400',
                ].join(' ')}
                aria-current={isCurrent ? 'step' : undefined}
              >
                {isDone ? <Check className="h-4 w-4" /> : i + 1}
              </div>
              <div className="min-w-0 flex-1 hidden sm:block">
                <p
                  className={[
                    'text-xs font-semibold truncate',
                    isCurrent ? 'text-[#9B1B30]' : isDone ? 'text-[#1B2A4A]' : 'text-gray-400',
                  ].join(' ')}
                >
                  {s.label}
                </p>
                <p className="text-[10px] text-gray-500 truncate">{s.desc}</p>
              </div>
              {i < STEPS.length - 1 && (
                <div
                  className={[
                    'hidden md:block flex-1 h-px',
                    isDone ? 'bg-[#9B1B30]' : 'bg-gray-200',
                  ].join(' ')}
                />
              )}
            </li>
          );
        })}
      </ol>

      {/* Visual progress bar */}
      <div className="h-1 w-full bg-gray-100 mb-6 overflow-hidden">
        <div
          className="h-full bg-[#9B1B30] transition-all duration-300"
          style={{ width: `${((currentStep + 1) / STEPS.length) * 100}%` }}
        />
      </div>

      <form
        ref={formRef}
        onSubmit={handleSubmit}
        noValidate
        className="space-y-5"
      >
        {/* Track 1.1: honeypot — visually hidden, off the tab order.
            Humans never fill it; bots that auto-complete every input
            give themselves away. Server fakes success and skips the
            DB row + email + drip + WhatsApp. */}
        <div aria-hidden="true" className="absolute -left-[9999px] top-0 h-0 w-0 overflow-hidden">
          <label htmlFor="assessment-website">Website</label>
          <input
            id="assessment-website"
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
          />
        </div>
        {status === 'error' && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 text-sm flex items-start gap-2" role="alert">
            <AlertCircle size={16} className="mt-0.5 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* ── Step 1: Personal info ─────────────────────────── */}
        {currentStep === 0 && (
          <div>
            <h3 className="text-base font-semibold text-[#1F2937] mb-4 flex items-center gap-2">
              <User className="h-4 w-4 text-[#1B2A4A]" />
              {t('assessment.personalInfo.title')}
            </h3>
            <div className="grid sm:grid-cols-2 gap-5">
              <div>
                <label htmlFor="assessment-firstName" className="block text-sm font-medium text-[#1F2937] mb-1">{t('assessment.firstName')} *</label>
                <input
                  ref={firstNameRef}
                  type="text"
                  name="firstName"
                  id="assessment-firstName"
                  defaultValue={formValues.firstName}
                  required
                  className="w-full border border-gray-300 px-4 py-2.5 text-sm text-[#1F2937] bg-white rounded-none focus:border-[#9B1B30] focus:outline-none focus:ring-1 focus:ring-[#9B1B30]"
                  placeholder="John"
                />
              </div>
              <div>
                <label htmlFor="assessment-lastName" className="block text-sm font-medium text-[#1F2937] mb-1">{t('assessment.lastName')} *</label>
                <input
                  ref={lastNameRef}
                  type="text"
                  name="lastName"
                  id="assessment-lastName"
                  defaultValue={formValues.lastName}
                  required
                  className="w-full border border-gray-300 px-4 py-2.5 text-sm text-[#1F2937] bg-white rounded-none focus:border-[#9B1B30] focus:outline-none focus:ring-1 focus:ring-[#9B1B30]"
                  placeholder="Smith"
                />
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-5 mt-5">
              <div>
                <label htmlFor="assessment-email" className="block text-sm font-medium text-[#1F2937] mb-1">{t('assessment.email')} *</label>
                <input
                  ref={emailRef}
                  type="email"
                  name="email"
                  id="assessment-email"
                  defaultValue={formValues.email}
                  required
                  className="w-full border border-gray-300 px-4 py-2.5 text-sm text-[#1F2937] bg-white rounded-none focus:border-[#9B1B30] focus:outline-none focus:ring-1 focus:ring-[#9B1B30]"
                  placeholder="john@example.com"
                />
              </div>
              <div>
                <label htmlFor="assessment-whatsapp" className="block text-sm font-medium text-[#1F2937] mb-1">{t('assessment.whatsapp')} *</label>
                <input
                  ref={whatsappRef}
                  type="tel"
                  name="whatsapp"
                  id="assessment-whatsapp"
                  defaultValue={formValues.whatsapp}
                  required
                  className="w-full border border-gray-300 px-4 py-2.5 text-sm text-[#1F2937] bg-white rounded-none focus:border-[#9B1B30] focus:outline-none focus:ring-1 focus:ring-[#9B1B30]"
                  placeholder="+1 234 567 890"
                />
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-5 mt-5">
              <div>
                <label htmlFor="assessment-country" className="block text-sm font-medium text-[#1F2937] mb-1">{t('assessment.country')} *</label>
                <input
                  ref={countryRef}
                  type="text"
                  name="country"
                  id="assessment-country"
                  defaultValue={formValues.country}
                  required
                  className="w-full border border-gray-300 px-4 py-2.5 text-sm text-[#1F2937] bg-white rounded-none focus:border-[#9B1B30] focus:outline-none focus:ring-1 focus:ring-[#9B1B30]"
                  placeholder="Your Country"
                />
              </div>
              <div>
                <label htmlFor="assessment-dateOfBirth" className="block text-sm font-medium text-[#1F2937] mb-1">{t('assessment.dateOfBirth')} *</label>
                <input
                  ref={dateOfBirthRef}
                  type="date"
                  name="dateOfBirth"
                  id="assessment-dateOfBirth"
                  defaultValue={formValues.dateOfBirth}
                  required
                  className="w-full border border-gray-300 px-4 py-2.5 text-sm text-[#1F2937] bg-white rounded-none focus:border-[#9B1B30] focus:outline-none focus:ring-1 focus:ring-[#9B1B30]"
                />
              </div>
            </div>
          </div>
        )}

        {/* ── Step 2: Education ─────────────────────────────── */}
        {currentStep === 1 && (
          <div>
            <h3 className="text-base font-semibold text-[#1F2937] mb-4 flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-[#1B2A4A]" />
              {t('assessment.education.title')}
            </h3>
            <div className="grid sm:grid-cols-2 gap-5">
              <div>
                <label htmlFor="assessment-currentEducation" className="block text-sm font-medium text-[#1F2937] mb-1">{t('assessment.currentEducation')} *</label>
                <select
                  ref={currentEducationRef}
                  name="currentEducation"
                  id="assessment-currentEducation"
                  defaultValue={formValues.currentEducation}
                  required
                  className="w-full border border-gray-300 px-4 py-2.5 text-sm text-[#1F2937] bg-white rounded-none focus:border-[#9B1B30] focus:outline-none focus:ring-1 focus:ring-[#9B1B30]"
                >
                  <option value="">{t('assessment.education.select')}</option>
                  <option value="High School">{t('assessment.education.highSchool')}</option>
                  <option value="Bachelor">{t('assessment.education.bachelor')}</option>
                  <option value="Master">{t('assessment.education.master')}</option>
                  <option value="Other">{t('assessment.education.other')}</option>
                </select>
              </div>
              <div>
                <label htmlFor="assessment-intendedMajor" className="block text-sm font-medium text-[#1F2937] mb-1">{t('assessment.intendedMajor')} *</label>
                <input
                  ref={intendedMajorRef}
                  type="text"
                  name="intendedMajor"
                  id="assessment-intendedMajor"
                  defaultValue={formValues.intendedMajor}
                  required
                  className="w-full border border-gray-300 px-4 py-2.5 text-sm text-[#1F2937] bg-white rounded-none focus:border-[#9B1B30] focus:outline-none focus:ring-1 focus:ring-[#9B1B30]"
                  placeholder="Computer Science, Business, etc."
                />
              </div>
            </div>
            <div className="mt-5">
              <label htmlFor="assessment-targetUniversities" className="block text-sm font-medium text-[#1F2937] mb-1">
                {t('assessment.targetUniversities')}
              </label>
              <input
                ref={targetUniversitiesRef}
                type="text"
                name="targetUniversities"
                  id="assessment-targetUniversities"
                  defaultValue={formValues.targetUniversities}
                className="w-full border border-gray-300 px-4 py-2.5 text-sm text-[#1F2937] bg-white rounded-none focus:border-[#9B1B30] focus:outline-none focus:ring-1 focus:ring-[#9B1B30]"
                placeholder="Tsinghua, Peking, Fudan, etc."
              />
            </div>
            <p className="mt-4 text-xs text-gray-500 flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5" />
              {t('assessment.step1Complete')}
            </p>
          </div>
        )}

        {/* ── Step 3: Documents (transcript upload) ─────────── */}
        {currentStep === 2 && (
          <div>
            <h3 className="text-base font-semibold text-[#1F2937] mb-1 flex items-center gap-2">
              <Upload className="h-4 w-4 text-[#1B2A4A]" />
              {t('assessment.transcript.title')}
              <span className="text-xs font-normal text-gray-500 ml-1">{t('assessment.transcript.optional')}</span>
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              {t('assessment.transcript.description')}
            </p>
            <div className="border-2 border-dashed border-gray-300 p-6 text-center">
              {uploadStatus === 'idle' && (
                <>
                  <Upload className="h-8 w-8 text-gray-400 mx-auto mb-2" />
                  <p className="text-sm text-gray-600 mb-2">{t('assessment.transcript.selectFile')}</p>
                  <p className="text-xs text-gray-500 mb-3">{t('assessment.transcript.maxSize')}</p>
                  <input
                    type="file"
                    accept={ALLOWED_EXTENSIONS}
                    onChange={handleFileChange}
                    className="text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-none file:border-0 file:text-sm file:font-semibold file:bg-[#9B1B30] file:text-white hover:file:bg-[#7A1526]"
                  />
                </>
              )}
              {uploadStatus === 'uploading' && (
                <div role="status" aria-live="polite">
                  <Spinner size="lg" className="text-[#9B1B30] mx-auto mb-2" />
                  <p className="text-sm text-gray-600">{uploadProgress}</p>
                </div>
              )}
              {uploadStatus === 'done' && selectedFile && (
                <div>
                  <FileCheck className="h-8 w-8 text-green-600 mx-auto mb-2" />
                  <p className="text-sm font-medium text-[#1B2A4A]">{selectedFile.name}</p>
                  <p className="text-xs text-gray-500 mb-3">
                    {(selectedFile.size / 1024).toFixed(1)} KB — {uploadProgress}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      setUploadStatus('idle');
                      setUploadProgress('');
                      setStoragePath(null);
                    }}
                    className="text-xs text-red-600 hover:underline flex items-center gap-1 mx-auto"
                  >
                    <X className="h-3 w-3" /> {t('assessment.transcript.remove')}
                  </button>
                </div>
              )}
              {uploadStatus === 'failed' && (
                <div>
                  <AlertCircle className="h-8 w-8 text-red-500 mx-auto mb-2" />
                  <p className="text-sm text-red-600 mb-3">{errorMsg}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      setUploadStatus('idle');
                      setUploadProgress('');
                      setStoragePath(null);
                      setErrorMsg('');
                    }}
                    className="text-sm text-[#9B1B30] underline"
                  >
                    {t('assessment.transcript.tryAgain')}
                  </button>
                </div>
              )}
            </div>
            {uploadStatus === 'failed' && (
              <p className="mt-3 text-xs text-red-600">
                {t('assessment.transcript.uploadFailed')}
              </p>
            )}
          </div>
        )}

        {/* ── Step 4: Notes & Submit ────────────────────────── */}
        {currentStep === 3 && (
          <div>
            <h3 className="text-base font-semibold text-[#1F2937] mb-1 flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#1B2A4A]" />
              {t('assessment.notes.title')}
              <span className="text-xs font-normal text-gray-500 ml-1">{t('assessment.notes.optional')}</span>
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              {t('assessment.notes.description')}
            </p>
            <div>
              <textarea
                ref={notesRef}
                name="notes"
                  id="assessment-notes"
                  defaultValue={formValues.notes}
                rows={6}
                className="w-full border border-gray-300 px-4 py-2.5 text-sm text-[#1F2937] bg-white rounded-none focus:border-[#9B1B30] focus:outline-none focus:ring-1 focus:ring-[#9B1B30] resize-vertical"
                placeholder={t('assessment.notes.placeholder')}
              />
            </div>

            {/* Summary card — pre-submit review. Values are read
                from the form on mount and via input events (see
                useEffect below) so we don't have to touch refs
                during render. */}
            <div className="mt-6 bg-[#FAFAF8] border border-gray-200 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#1B2A4A] mb-3">
                {t('assessment.review.title')}
              </p>
              <dl className="space-y-1.5 text-sm">
                <SummaryRow label={t('assessment.summary.name')} value={summary.name} />
                <SummaryRow label={t('assessment.summary.email')} value={summary.email} />
                <SummaryRow label={t('assessment.summary.country')} value={summary.country} />
                <SummaryRow label={t('assessment.summary.education')} value={summary.currentEducation} />
                <SummaryRow label={t('assessment.summary.intendedMajor')} value={summary.intendedMajor} />
                {selectedFile && uploadStatus === 'done' && storagePath && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-gray-500">{t('assessment.summary.transcript')}</dt>
                    <dd className="font-medium text-[#1B2A4A] text-right">
                      {selectedFile.name}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </div>
        )}

        {/* ── Navigation ──────────────────────────────────── */}
        <div className="pt-2 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-gray-100">
          <button
            type="button"
            onClick={handleBack}
            disabled={currentStep === 0 || status === 'submitting'}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-[#1B2A4A] border border-gray-300 hover:bg-gray-50 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <ArrowLeft className="h-4 w-4" />
            {t('assessment.back')}
          </button>

          {currentStep < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-[#9B1B30] text-white font-semibold text-sm uppercase tracking-wider hover:bg-[#7A1526] transition-colors"
            >
              {currentStep === 0
                ? t('assessment.continueToEducation')
                : currentStep === 1
                  ? t('assessment.continueToDocuments')
                  : t('assessment.continueToReview')}
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={status === 'submitting' || selectionError || uploadStatus === 'uploading'}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-[#9B1B30] text-white font-semibold text-sm uppercase tracking-wider hover:bg-[#7A1526] transition-colors disabled:opacity-50"
            >
              {status === 'submitting' ? (
                <>
                  <Spinner size="sm" />
                  {t('assessment.submitting')}
                </>
              ) : (
                t('assessment.submit')
              )}
            </button>
          )}
        </div>

        <p className="text-xs text-gray-400 text-center sm:text-left">
          {t('assessment.progress', { current: currentStep + 1, total: STEPS.length, label: STEPS[currentStep].label })}
        </p>
      </form>
    </div>
  );
}

// Tiny presentational helper for the pre-submit summary list. Reads
// from the `summary` state (which is updated by a delegated input
// listener — see useEffect above). This is the lint-safe
// alternative to reading formRef.current during render.
function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-gray-500">{label}</dt>
      <dd className="font-medium text-[#1B2A4A] text-right max-w-[60%] truncate">
        {value || '—'}
      </dd>
    </div>
  );
}
