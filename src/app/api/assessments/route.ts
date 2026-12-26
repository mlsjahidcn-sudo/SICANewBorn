import { NextRequest, NextResponse } from 'next/server';
import { resolveCatalogSelection, CatalogSelectionError } from '@/lib/catalog-selection-server';
import { selectionNotes, type CatalogSelection } from '@/lib/catalog-selection';
import { cookies, headers } from 'next/headers';
import { isSupabaseServerConfigured, getSupabaseServer } from '@/lib/supabase-server';
import { sendAssessmentNotification } from '@/lib/email';
import { scheduleDripSequence } from '@/lib/email/drip/scheduler';
import { checkPublicRateLimit, isHoneypotFilled } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const ONE_HOUR_MS = 60 * 60 * 1000;
const MAX_TRANSCRIPT_BYTES = 10 * 1024 * 1024;
const TRANSCRIPT_PATH_RE = /^assessments\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/\d+-[a-z0-9]+\.(?:pdf|png|jpe?g|docx?)$/;

/** Return null for an absent/empty value and undefined for malformed input. */
function optionalString(value: unknown, maxLength: number): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (trimmed.length > maxLength) return undefined;
  return trimmed || null;
}

function requiredString(value: unknown, maxLength: number): string | null {
  return optionalString(value, maxLength) || null;
}

function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Public student-assessment intake (from /assessment form). Persists to
 * student_assessments table so admins can review and respond.
 *
 * If the form included a file upload, transcriptStoragePath is passed
 * after the client uploads directly to Supabase Storage.
 */
export async function POST(request: NextRequest) {
  // Track 1.1: per-IP + global rate limit BEFORE any work — each
  // accepted submission spends Resend (notification + 4-step drip)
  // and WhatsApp quota.
  const rl = checkPublicRateLimit({
    action: 'public-assessments',
    request,
    maxPerIp: 5,
    maxGlobal: 200,
    windowMs: ONE_HOUR_MS,
  });
  if (rl.blocked) {
    return NextResponse.json(
      { error: 'Too many submissions. Please try again later.', retryAfterSec: rl.retryAfterSec },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    );
  }

  if (!isSupabaseServerConfigured()) {
    return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return NextResponse.json({ error: 'JSON body must be an object' }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  // Honeypot: hidden `website` field only bots fill. Fake success —
  // no DB row, no email, no drip, no WhatsApp.
  if (isHoneypotFilled(body)) {
    return NextResponse.json({ success: true });
  }

  const supabase = getSupabaseServer();
  if (!supabase) {
    return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
  }

  // Keep the public API in step with the wizard. String shape and size are
  // checked before any value reaches Postgres or an email template.
  const firstName = requiredString(body.firstName, 100);
  const lastName = requiredString(body.lastName, 100);
  const email = requiredString(body.email, 254)?.toLowerCase();
  const whatsapp = requiredString(body.whatsapp, 100);
  const country = requiredString(body.country, 100);
  const dateOfBirth = requiredString(body.dateOfBirth, 10);
  const currentEducation = requiredString(body.currentEducation, 100);
  const intendedMajor = requiredString(body.intendedMajor, 500);
  if (!firstName || !lastName || !email || !whatsapp || !country || !dateOfBirth || !currentEducation || !intendedMajor) {
    return NextResponse.json(
      { error: 'firstName, lastName, email, whatsapp, country, dateOfBirth, currentEducation, and intendedMajor are required strings' },
      { status: 400 },
    );
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Invalid email' }, { status: 400 });
  }
  if (!isValidDateOnly(dateOfBirth)) {
    return NextResponse.json({ error: 'dateOfBirth must be a real date in YYYY-MM-DD format' }, { status: 400 });
  }

  const targetUniversities = optionalString(body.targetUniversities, 1000);
  const notes = optionalString(body.notes, 5000);
  const requestedSourcePage = optionalString(body.sourcePage, 500);
  const utmSource = optionalString(body.utmSource, 255);
  const utmMedium = optionalString(body.utmMedium, 255);
  const utmCampaign = optionalString(body.utmCampaign, 255);
  const gclid = optionalString(body.gclid, 255);
  const fbclid = optionalString(body.fbclid, 255);
  if ([targetUniversities, notes, requestedSourcePage, utmSource, utmMedium, utmCampaign, gclid, fbclid].some((value) => value === undefined)) {
    return NextResponse.json({ error: 'Invalid optional assessment or attribution fields' }, { status: 400 });
  }

  const transcriptStoragePath = optionalString(body.transcriptStoragePath, 500);
  if (transcriptStoragePath === undefined || (transcriptStoragePath && !TRANSCRIPT_PATH_RE.test(transcriptStoragePath))) {
    return NextResponse.json({ error: 'Invalid transcript storage path' }, { status: 400 });
  }
  const rawTranscript = body.transcript;
  if (rawTranscript !== undefined && rawTranscript !== null && (typeof rawTranscript !== 'object' || Array.isArray(rawTranscript))) {
    return NextResponse.json({ error: 'Invalid transcript metadata' }, { status: 400 });
  }
  const transcript = (rawTranscript || {}) as Record<string, unknown>;
  const transcriptName = optionalString(transcript.name, 255);
  const transcriptType = optionalString(transcript.type, 100);
  const transcriptSize = transcript.size;
  if (transcriptName === undefined || transcriptType === undefined ||
      (transcriptSize !== undefined && transcriptSize !== null &&
       (typeof transcriptSize !== 'number' || !Number.isInteger(transcriptSize) || transcriptSize <= 0 || transcriptSize > MAX_TRANSCRIPT_BYTES))) {
    return NextResponse.json({ error: 'Invalid transcript metadata' }, { status: 400 });
  }
  // A file counts as attached only when a completed upload supplied its
  // storage path. Older clients may still send metadata after a failed upload;
  // accept the assessment but do not create a false downloadable-file flag.
  const hasTranscript = transcriptStoragePath !== null;

  const userAgent = request.headers.get('user-agent') ?? null;
  let selection: CatalogSelection | null;
  try { selection = await resolveCatalogSelection(body); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to confirm catalog selection' }, { status: error instanceof CatalogSelectionError ? error.status : 503 }); }
  const sourcePage = selection?.sourcePath || requestedSourcePage || '/assessment';

  try {
    const insertPayload: Record<string, unknown> = {
      first_name: firstName,
      last_name: lastName,
      email,
      whatsapp,
      country,
      date_of_birth: dateOfBirth,
      current_education: currentEducation,
      intended_major: intendedMajor,
      target_universities: targetUniversities,
      transcript_file_name: hasTranscript ? transcriptName : null,
      transcript_file_size: hasTranscript ? transcriptSize ?? null : null,
      transcript_file_type: hasTranscript ? transcriptType : null,
      has_transcript: hasTranscript,
      notes: selectionNotes(selection, notes ?? null),
      source_page: sourcePage,
      user_agent: userAgent,
      // Phase 26: marketing attribution
      utm_source: utmSource,
      utm_medium: utmMedium,
      utm_campaign: utmCampaign,
      gclid,
      fbclid,
    };
    if (transcriptStoragePath) {
      insertPayload.transcript_storage_path = transcriptStoragePath;
    }
    const { data, error } = await supabase
      .from('student_assessments')
      .insert(insertPayload)
      .select('id, created_at')
      .single();

    if (error) {
      console.error('[POST /api/assessments] insert failed:', error);
      return NextResponse.json({ error: 'Failed to submit' }, { status: 500 });
    }
    // Send admin email notification (fire-and-forget, non-blocking)
    sendAssessmentNotification({
      firstName,
      lastName,
      email,
      whatsapp,
      country,
      currentEducation,
      intendedMajor,
      targetUniversities: targetUniversities ?? null,
      hasTranscript,
      transcriptFileName: hasTranscript ? transcriptName : null,
      sourcePage,
      submittedAt: data.created_at,
    }).catch((err) =>
      console.error('[POST /api/assessments] email notification failed:', err),
    );
    // Schedule the 4-step drip sequence (welcome now, day 1/3/7
    // in the future). Fire-and-forget so it doesn't block the
    // response. Idempotent — re-submitting the form won't
    // double-schedule.
    const cookieStore = await cookies();
    const headerStore = await headers();
    scheduleDripSequence({
      sourceKind: 'assessment',
      sourceId: data.id,
      email,
      firstName,
      country,
      intendedMajor,
      cookieLocale: cookieStore.get('sica-locale')?.value ?? null,
      acceptLanguage: headerStore.get('accept-language'),
    }).catch((err) =>
      console.error('[POST /api/assessments] drip schedule failed:', err),
    );
    return NextResponse.json({ success: true, id: data.id, selection });
  } catch (err) {
    console.error('[POST /api/assessments] unexpected error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
