import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  extractClientIp,
  checkPublicRateLimit,
  _resetRateLimits,
} from '@/lib/rate-limit';

/**
 * Client-IP extraction contract.
 *
 * The rule we enforce: a bucket key may only ever be an address our own
 * proxy appended, or a header a platform we actually run overwrites.
 * Anything a client sends itself (the leftmost `x-forwarded-for` entry,
 * `x-real-ip`, an unconfigured `cf-connecting-ip`) must never become a
 * key — and when we cannot prove a client, we return `null` so callers
 * skip the per-client bucket instead of collapsing every visitor behind
 * one proxy into a single bucket.
 */

function req(headers: Record<string, string>): Request {
  return new Request('http://localhost/api/test', { method: 'POST', headers });
}

const ENV_KEYS = ['TRUSTED_PROXY_HOPS', 'TRUSTED_IP_HEADER'] as const;
const originalEnv = new Map(ENV_KEYS.map((k) => [k, process.env[k]]));

describe('extractClientIp', () => {
  beforeEach(() => {
    _resetRateLimits();
    for (const key of ENV_KEYS) delete process.env[key];
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      const value = originalEnv.get(key);
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('keys on the hop our own proxy appended, ignoring the client-claimed first hop', () => {
    // Production shape with CDN bypass: the edge appends the real
    // client after anything the client sent.
    expect(
      extractClientIp(req({ 'x-forwarded-for': '203.0.113.77, 52.78.22.175' })),
    ).toBe('52.78.22.175');
  });

  it('returns the only hop when the chain has one entry', () => {
    expect(extractClientIp(req({ 'x-forwarded-for': '9.9.9.9' }))).toBe('9.9.9.9');
  });

  it('returns null when the trusted hop is our own private infrastructure', () => {
    expect(extractClientIp(req({ 'x-forwarded-for': '1.2.3.4, 10.0.0.1' }))).toBeNull();
  });

  it('returns null when the chain is shorter than the proxies we trust', () => {
    process.env.TRUSTED_PROXY_HOPS = '2';
    expect(extractClientIp(req({ 'x-forwarded-for': '9.9.9.9' }))).toBeNull();
  });

  it('counts TRUSTED_PROXY_HOPS in from the right', () => {
    process.env.TRUSTED_PROXY_HOPS = '2';
    expect(
      extractClientIp(req({ 'x-forwarded-for': '203.0.113.9, 198.51.100.2' })),
    ).toBe('203.0.113.9');
  });

  it('ignores x-real-ip (a client can send it freely)', () => {
    expect(extractClientIp(req({ 'x-real-ip': '5.6.7.8' }))).toBeNull();
  });

  it('returns null with no headers', () => {
    expect(extractClientIp(req({}))).toBeNull();
  });

  it('ignores a forged platform header unless TRUSTED_IP_HEADER names it', () => {
    const headers = {
      'cf-connecting-ip': '203.0.113.5',
      'x-forwarded-for': '52.78.22.175',
    };
    // Nothing on Hostinger sets cf-connecting-ip, so a client-supplied
    // one must not win over the real chain.
    expect(extractClientIp(req(headers))).toBe('52.78.22.175');

    process.env.TRUSTED_IP_HEADER = 'cf-connecting-ip';
    expect(extractClientIp(req(headers))).toBe('203.0.113.5');
  });
});

describe('checkPublicRateLimit — key stability', () => {
  beforeEach(() => {
    _resetRateLimits();
    for (const key of ENV_KEYS) delete process.env[key];
  });

  it('keeps the same bucket when the client rotates its claimed first hop', () => {
    const opts = { action: 'pub', maxPerIp: 1, maxGlobal: 100, windowMs: 60_000 };

    const r1 = checkPublicRateLimit({
      ...opts,
      request: req({ 'x-forwarded-for': '1.1.1.1, 52.78.22.175' }),
    });
    expect(r1.blocked).toBe(false);

    // Same real client (rightmost hop), different claimed first hop.
    const r2 = checkPublicRateLimit({
      ...opts,
      request: req({ 'x-forwarded-for': '9.9.9.9, 52.78.22.175' }),
    });
    expect(r2.blocked).toBe(true);
  });

  it('skips the per-IP bucket when no client IP can be proven, but keeps the shared cap', () => {
    const opts = { action: 'pub-null', maxPerIp: 1, maxGlobal: 3, windowMs: 60_000 };
    const anonymous = req({});

    expect(checkPublicRateLimit({ ...opts, request: anonymous }).blocked).toBe(false);
    expect(checkPublicRateLimit({ ...opts, request: anonymous }).blocked).toBe(false);
    expect(checkPublicRateLimit({ ...opts, request: anonymous }).blocked).toBe(false);
    // maxPerIp is 1 — a per-IP bucket would have blocked hit 2. The
    // shared cap (3) is what stops it, on hit 4.
    expect(checkPublicRateLimit({ ...opts, request: anonymous }).blocked).toBe(true);
  });
});
