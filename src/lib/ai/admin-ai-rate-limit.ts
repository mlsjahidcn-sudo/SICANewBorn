import { NextResponse } from 'next/server';
import { checkRateLimit, extractClientIp } from '@/lib/rate-limit';

/**
 * Per-admin AI rate limiter (Phase 36).
 *
 * The four admin AI endpoints share the same provider quota
 * (Doubao + DeepSeek free tiers) and there's no admin gate
 * between them — an admin could loop "Suggest 5 universities"
 * 200x in a row and burn the entire monthly token allowance.
 *
 * Each admin AI action gets a per-admin bucket keyed by their
 * Supabase auth.uid(). Limits are tuned to "sensible admin
 * power use" (not paranoid-paranoid):
 *
 *   - generate-university  10 / 15 min  (single-row AI; ~2-4K tokens per call)
 *   - bulk-suggest-names    5 / 15 min  (~1.5K tokens each — 5x the cheaper step)
 *   - generate-blog         3 / 15 min  (long output; ~3-6K tokens)
 *   - run-automation        5 / 15 min  (kicks off a Phase 41 news run)
 *
 * The `checkRateLimit` primitive from Phase 14 is shared with
 * the partner team-invite limiter. It uses an in-memory Map +
 * 15-minute sliding window; resets on deploy/restart. Good
 * enough for "abuse-from-inside" — a coordinated multi-replica
 * DDoS isn't the threat we're protecting against here.
 *
 * Returns either `{ blocked: false, remaining }` for the caller
 * to continue, or `{ blocked: true, response }` — a NextResponse
 * with status 429 and `Retry-After` header that the caller should
 * return immediately.
 */

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

// Centralized limit table. Bumping these is a one-liner; bumping
// the window is also a single place.
const ADMIN_AI_LIMITS = {
  'generate-university': 10,
  'bulk-suggest-names': 5,
  'generate-blog': 3,
  'run-automation': 5,
  // Phase 121: FAQ drafts from the chatbot's unanswered-question
  // queue. Each item is a ~1K-token call; 5/15min matches run-automation.
  'run-faq-automation': 5,
  // Phase 89: OCR for passport + transcript. Each OCR call is ~1-4K
  // tokens (one image/PDF in, JSON out). 15/15min covers ~5 students
  // × 2 documents + retries without blocking admin work.
  'student-ocr': 15,
  // Phase 127: free-text → program rows for the bulk import page.
  // Output can be large (up to 120 rows × 12 fields ≈ 6-8K tokens),
  // so keep it in generate-university territory: 10/15min.
  'parse-programs': 10,
  // Phase 128+: AI refine of university scholarship_info +
  // scholarship_info_cn. Short in, short out (two paragraphs × 2
  // languages ≈ 800-1500 tokens). 10/15min matches the
  // generate-university budget.
  'refine-scholarship-info': 10,
  // Phase 136: AI email composer for the admin send-email dialog.
  // Short output (~300-500 tokens). 20/15min — it's a per-lead
  // action, so a busy outreach hour stays well under it.
  'compose-email': 20,
  // Phase 175b: AI-ranked shortlist suggestions. Input is a full
  // candidate list (up to 200 programs ≈ 6-10K tokens) and the output
  // is a ranked subset with a reason per pick (~1-3K tokens), so this
  // is the most expensive admin AI action per call.
  // 5 / 15 min matches parse-programs-adjacent usage: an advisor
  // iterating on one student's list, not bulk use.
  'recommend-shortlist': 5,
} as const;

export type AdminAIAction = keyof typeof ADMIN_AI_LIMITS;

export type AdminAIRateLimitResult =
  | { blocked: false; remaining: number }
  | { blocked: true; response: NextResponse };

/**
 * Returns a discriminated result — the caller checks `.blocked`.
 * When `true`, `.response` is a fully-formed NextResponse with
 * 429 status + `Retry-After` header.
 */
export function checkAdminAIRateLimit(
  userId: string,
  action: AdminAIAction,
): AdminAIRateLimitResult {
  const max = ADMIN_AI_LIMITS[action];
  const rl = checkRateLimit({
    action: `admin-ai-${action}`,
    key: userId,
    max,
    windowMs: FIFTEEN_MINUTES_MS,
  });
  if (rl.ok) {
    return { blocked: false, remaining: rl.remaining };
  }
  return {
    blocked: true,
    response: NextResponse.json(
      {
        error: `Too many AI requests. Try again in ${rl.retryAfterSec}s.`,
        code: 'AI_RATE_LIMITED',
        retryAfterSec: rl.retryAfterSec,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rl.retryAfterSec) },
      },
    ),
  };
}

// ---------------------------------------------------------------------------
// Public chatbot (per-IP)
// ---------------------------------------------------------------------------
//
// The SICA chatbot is the only public-facing AI surface — no login,
// no admin token, just an open SSE stream. Per-IP limiting prevents
// a single user (or a bot net of one) from draining the provider quota
// through the chatbot endpoint specifically.
//
// Limit matches the admin rate for the cheap per-message case: 10
// messages per 15 minutes per IP. The client IP comes from the trusted
// hop of the `x-forwarded-for` chain (see extractClientIp).

const CHATBOT_LIMIT = 10;
/** Shared cap used when the client IP cannot be proven — an
 *  unidentifiable caller must not be able to drain the provider quota
 *  without bound, and must not be able to 429 everyone else either. */
export const CHATBOT_GLOBAL_LIMIT = 300;
const CHATBOT_WINDOW_MS = FIFTEEN_MINUTES_MS;

export type ChatbotRateLimitResult =
  | { blocked: false; remaining: number }
  | { blocked: true; response: NextResponse };

/**
 * The caller passes the request; `extractClientIp` resolves the client
 * from the trusted hop of the `x-forwarded-for` chain. When it returns
 * `null` (chain shorter than the proxies we trust, or the trusted hop
 * is our own infrastructure) we fall back to a shared cap rather than
 * a shared per-IP bucket, so one proxy address can never block every
 * visitor at once.
 */
export function checkChatbotRateLimit(
  request: Request,
): ChatbotRateLimitResult {
  const ip = extractClientIp(request);
  const rl = ip
    ? checkRateLimit({
        action: 'public-chatbot',
        key: ip,
        max: CHATBOT_LIMIT,
        windowMs: CHATBOT_WINDOW_MS,
      })
    : checkRateLimit({
        action: 'public-chatbot',
        key: '__global__',
        max: CHATBOT_GLOBAL_LIMIT,
        windowMs: CHATBOT_WINDOW_MS,
      });
  if (rl.ok) {
    return { blocked: false, remaining: rl.remaining };
  }
  return {
    blocked: true,
    response: NextResponse.json(
      {
        error: `You're sending messages too quickly. Please wait ${rl.retryAfterSec}s before trying again.`,
        code: 'CHATBOT_RATE_LIMITED',
        retryAfterSec: rl.retryAfterSec,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rl.retryAfterSec) },
      },
    ),
  };
}

/**
 * IP extraction moved to `extractClientIp` in @/lib/rate-limit
 * (Track 1.1) — shared with the public write-endpoint guards.
 */
