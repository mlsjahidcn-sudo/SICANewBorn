/**
 * Tiny in-memory rate limiter (sliding window).
 *
 * Caveat: the in-memory limiter is **per process**. It resets on
 * deploy/restart and does not coordinate across instances. A
 * determined attacker hitting multiple replicas (or reloading the
 * page from a CDN that strips our cookie set) would slip through.
 * This is a deliberate trade-off — the realistic abuse vector is
 * an already-authenticated owner (e.g. spamming the team invite
 * endpoint to burn Resend quota), not a distributed botnet. If
 * that ever changes, swap the Map for a Redis/Upstash adapter
 * behind the same `check()` signature.
 *
 * Keyed by a caller-supplied identifier (typically the owner's
 * auth.uid() + the action name, or the platform client IP for
 * anonymous endpoints) so each owner/IP has its own bucket.
 *
 * If you need cross-process limiting later, swap the Map for a
 * Redis/Upstash adapter behind the same `check()` signature.
 */

interface Bucket {
  /** Timestamps of recent hits within the window, oldest first. */
  hits: number[];
  /** The window this bucket was created with, so the sweeper knows when it is idle. */
  windowMs: number;
  /** Newest hit (or creation) timestamp — drives idle eviction. */
  lastSeen: number;
}

const buckets = new Map<string, Bucket>();

/**
 * Buckets used to be created on first hit and never deleted, so every
 * distinct `action:key` pair — one per client IP per action — lived for
 * the lifetime of the process. On a long-running single-process server
 * that is unbounded growth under rotating-IP traffic.
 *
 * The sweeper drops any bucket that has been idle for longer than its
 * own window (it can no longer block anything, so deleting it cannot
 * change a verdict), at most once a minute and whenever the map grows
 * past `MAX_BUCKETS`.
 */
const MAX_BUCKETS = 10_000;
const SWEEP_INTERVAL_MS = 60_000;
let lastSweepAt = 0;

function sweepIdleBuckets(now: number): void {
  for (const [key, bucket] of buckets) {
    if (now - bucket.lastSeen > bucket.windowMs) buckets.delete(key);
  }
  lastSweepAt = now;
}

interface RateLimitOptions {
  /** Action key — combine with the caller id to form the bucket key. */
  action: string;
  /** Caller identifier (auth.uid, IP, etc). */
  key: string;
  /** Max hits allowed within `windowMs`. */
  max: number;
  /** Sliding window length in milliseconds. */
  windowMs: number;
}

export interface RateLimitResult {
  ok: boolean;
  /** Hits remaining in the current window (0 when blocked). */
  remaining: number;
  /** Seconds until the bucket can accept another hit. */
  retryAfterSec: number;
}

export function checkRateLimit({
  action,
  key,
  max,
  windowMs,
}: RateLimitOptions): RateLimitResult {
  const bucketKey = `${action}:${key}`;
  const now = Date.now();
  const cutoff = now - windowMs;

  let bucket = buckets.get(bucketKey);
  if (!bucket) {
    bucket = { hits: [], windowMs, lastSeen: now };
    buckets.set(bucketKey, bucket);
  }
  bucket.lastSeen = now;

  if (now - lastSweepAt > SWEEP_INTERVAL_MS || buckets.size > MAX_BUCKETS) {
    sweepIdleBuckets(now);
  }

  // Drop hits that fell out of the window.
  while (bucket.hits.length > 0 && bucket.hits[0] <= cutoff) {
    bucket.hits.shift();
  }

  if (bucket.hits.length >= max) {
    const oldest = bucket.hits[0];
    const retryAfterMs = oldest + windowMs - now;
    return {
      ok: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil(retryAfterMs / 1000)),
    };
  }

  bucket.hits.push(now);
  return { ok: true, remaining: max - bucket.hits.length, retryAfterSec: 0 };
}

/**
 * Test-only: clear all buckets. Used by integration tests that
 * exercise rate-limited paths in sequence.
 */
export function _resetRateLimits(): void {
  buckets.clear();
}

// ---------------------------------------------------------------------------
// Public write-endpoint guards (Track 1.1)
// ---------------------------------------------------------------------------
//
// The public intake endpoints (/api/leads, /api/assessments,
// /api/leads/chat, /api/upload/transcript, /api/chat/session) take
// anonymous POSTs and several of them spend real money per call
// (Resend email, drip scheduling). Two buckets per
// request:
//
//   per-IP  — the standard abuse guard (platform client IP — see below)
//   global  — one shared bucket per action, blunts rotating-IP
//             floods that would otherwise sail past per-IP limits
//
// The global cap is intentionally generous (real users share NAT
// exits); it exists to cap worst-case quota spend, not to shape
// legit traffic.

/**
 * How many proxies WE control sit in front of the app and APPEND to
 * `x-forwarded-for`.
 *
 * Each proxy appends the address it received the request from, so the
 * chain reads left→right as "whatever the client claimed, …, the hop
 * closest to us". Anything a client sends itself therefore lands to the
 * LEFT of our own hops, and the only client address we can trust is
 * `hops[hops.length - TRUSTED_PROXY_HOPS]`.
 *
 * Verified against the Hostinger hcdn edge with CDN bypass on
 * (2026-12-13): exactly one appending hop, so the default of 1 is
 * correct today. If you put another proxy in front (re-enabling CDN
 * caching, a WAF, an extra load balancer) bump `TRUSTED_PROXY_HOPS` —
 * otherwise the key silently becomes that proxy's own IP and every
 * visitor shares a single bucket.
 */
function trustedProxyHops(): number {
  const raw = process.env.TRUSTED_PROXY_HOPS;
  if (!raw) return 1;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

/**
 * Header names our platform OVERWRITES (rather than appends to), so
 * the value cannot be forged by the client. Opt-in via
 * `TRUSTED_IP_HEADER` (comma-separated), e.g. `cf-connecting-ip` when
 * sitting behind Cloudflare.
 *
 * Empty by default on purpose: on Hostinger nothing sets these
 * headers, so a client-supplied `cf-connecting-ip` would otherwise win
 * over the real chain and mint a fresh bucket per request. Only name a
 * header here when a platform you actually run sets it.
 */
function trustedIpHeaders(): string[] {
  const raw = process.env.TRUSTED_IP_HEADER;
  if (!raw) return [];
  return raw
    .split(',')
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean);
}

/** Loopback / RFC1918 / link-local / CGNAT / IPv6 ULA — "our own
 *  infrastructure", never a real internet client. */
const PRIVATE_OR_RESERVED_IP =
  /^(?:0\.0\.0\.0$|10\.|127\.|169\.254\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1$|f[cd][0-9a-f]{2}:|fe80:)/i;

function isPrivateOrReserved(ip: string): boolean {
  const normalized = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  return PRIVATE_OR_RESERVED_IP.test(normalized);
}

/**
 * Resolve the client IP, or `null` when we cannot prove one.
 *
 * Order:
 *   1. A platform header we were told to trust (`TRUSTED_IP_HEADER`) —
 *      overwrite semantics, so the client cannot forge it.
 *   2. `x-forwarded-for`, counting `TRUSTED_PROXY_HOPS` hops in from
 *      the right. The leftmost entries are whatever the client sent,
 *      so they are never used as a key.
 *
 * Returns `null` — NOT a shared `'unknown'` bucket — when the chain is
 * shorter than the proxies we trust, or when the hop we landed on is a
 * private/reserved address (meaning we picked our own infrastructure
 * rather than a client). Callers must treat `null` as "do not apply a
 * per-client limit": collapsing every visitor behind one proxy into a
 * single bucket is how a rate limiter takes a whole site down.
 *
 * `x-real-ip` is deliberately not used. A proxy that sets it usually
 * overwrites, but on a direct connection the client sets it freely, and
 * we cannot tell the two apart from here.
 */
export function extractClientIp(request: Request): string | null {
  for (const name of trustedIpHeaders()) {
    const value = request.headers.get(name);
    if (!value) continue;
    const first = value.split(',')[0]?.trim();
    if (first && !isPrivateOrReserved(first)) return first;
  }

  const xff = request.headers.get('x-forwarded-for');
  if (xff) {
    const hops = xff
      .split(',')
      .map((hop) => hop.trim())
      .filter(Boolean);
    const index = hops.length - trustedProxyHops();
    if (index >= 0) {
      const candidate = hops[index];
      if (candidate && !isPrivateOrReserved(candidate)) return candidate;
    }
  }

  return null;
}

export interface PublicRateLimitResult {
  blocked: boolean;
  remaining: number;
  retryAfterSec: number;
}

/**
 * Per-IP + global sliding-window check for anonymous write
 * endpoints. Call BEFORE parsing the body so even malformed
 * requests count (a bot looping on a 400 path still burns quota).
 *
 * When `extractClientIp` cannot prove a client IP, the per-IP bucket
 * is skipped and only the shared cap applies.
 */
export function checkPublicRateLimit({
  action,
  request,
  maxPerIp,
  maxGlobal,
  windowMs,
}: {
  /** Action key, e.g. 'public-leads'. */
  action: string;
  request: Request;
  maxPerIp: number;
  /** Shared bucket across all IPs. Pass a generous cap. */
  maxGlobal: number;
  windowMs: number;
}): PublicRateLimitResult {
  const ip = extractClientIp(request);
  const shared = () =>
    checkRateLimit({ action, key: '__global__', max: maxGlobal, windowMs });

  if (ip) {
    const perIp = checkRateLimit({ action, key: ip, max: maxPerIp, windowMs });
    if (!perIp.ok) {
      return { blocked: true, remaining: 0, retryAfterSec: perIp.retryAfterSec };
    }
    const global = shared();
    if (!global.ok) {
      return { blocked: true, remaining: 0, retryAfterSec: global.retryAfterSec };
    }
    return { blocked: false, remaining: perIp.remaining, retryAfterSec: 0 };
  }

  // Client IP not provable: skip the per-IP bucket rather than put every
  // visitor behind the same proxy in one bucket — that is how a limiter
  // takes a whole site down. The shared cap still bounds quota spend.
  const global = shared();
  if (!global.ok) {
    return { blocked: true, remaining: 0, retryAfterSec: global.retryAfterSec };
  }
  return { blocked: false, remaining: maxPerIp, retryAfterSec: 0 };
}

/**
 * Honeypot check for public forms. The form renders a visually
 * hidden `website` input that humans never fill; bots that
 * auto-complete every field give themselves away. Caller should
 * respond with a FAKE success (200) rather than an error — an
 * obvious rejection just teaches the bot which field to drop.
 */
export function isHoneypotFilled(body: Record<string, unknown>): boolean {
  const value = body.website;
  return typeof value === 'string' && value.trim().length > 0;
}
