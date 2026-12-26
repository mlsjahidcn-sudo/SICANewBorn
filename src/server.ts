import { createServer } from 'http';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { Session } from 'node:inspector/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import next from 'next';

/**
 * Crash visibility.
 *
 * What this does NOT do: keep the process alive. Next.js 16 already
 * installs its own `unhandledRejection` / `uncaughtException`
 * handlers that log and deliberately do NOT exit
 * (`next/dist/server/node-environment-extensions/process-error-handlers.js`
 * — "we definitely shouldn't crash the entire process"). Verified in
 * this app: after boot the process carries three `uncaughtException`
 * listeners, one of them Next's.
 *
 * What it DOES do: make a crash legible. Before this, an exception
 * produced a bare `⨯ unhandledRejection: …` line with no memory or
 * uptime context, which is indistinguishable from an OOM kill. Every
 * event now lands as a greppable `[fatal]` block with stack + RSS +
 * heap + uptime, so the next incident can be classified:
 *
 *   - `[fatal]` present          → an exception (read the stack)
 *   - no `[fatal]`, a silent gap between two `[runtime]` lines
 *                               → the container was OOM-killed
 *   - `[server] port already in use — exiting`
 *                               → the explicit exit path below
 *   - nothing in the app log, platform reports a restart
 *                               → health-check restart (see /api/health)
 */
function logFatal(kind: string, error: unknown): void {
  const detail =
    error instanceof Error ? (error.stack ?? `${error.name}: ${error.message}`) : String(error);
  const { rss, heapUsed } = process.memoryUsage();
  const mib = 1024 * 1024;
  console.error(
    `[fatal] ${kind}\n${detail}\n` +
      `[fatal] context pid=${process.pid} uptimeSeconds=${Math.round(process.uptime())} ` +
      `rssMiB=${Math.round(rss / mib)} heapUsedMiB=${Math.round(heapUsed / mib)}`,
  );
}

let crashHandlers: {
  onRejection: (reason: unknown) => void;
  onException: (error: unknown) => void;
} | null = null;

/**
 * Install (or re-install) the crash handlers.
 *
 * Called twice on purpose: once at module load, so a failure while
 * `app.prepare()` runs is logged, and again after prepare resolves —
 * because Next's `installProcessErrorHandlers()` calls
 * `process.removeAllListeners('uncaughtException' | 'unhandledRejection')`
 * when its experimental flag is on, which would silently strip ours.
 */
function installCrashHandlers(): void {
  if (crashHandlers) {
    process.off('unhandledRejection', crashHandlers.onRejection);
    process.off('uncaughtException', crashHandlers.onException);
  }
  const onRejection = (reason: unknown): void => {
    logFatal('unhandledRejection', reason);
  };
  const onException = (error: unknown): void => {
    logFatal('uncaughtException', error);
  };
  process.on('unhandledRejection', onRejection);
  process.on('uncaughtException', onException);
  crashHandlers = { onRejection, onException };
}

installCrashHandlers();

async function captureCpuProfile(): Promise<string> {
  const session = new Session();
  session.connect();
  try {
    await session.post('Profiler.enable');
    await session.post('Profiler.start');
    await sleep(30_000, undefined, { ref: false });
    const { profile } = await session.post('Profiler.stop');
    const directory = await mkdtemp(join(tmpdir(), 'sica-profile-'));
    const path = join(directory, 'runtime.cpuprofile');
    await writeFile(path, JSON.stringify(profile), { mode: 0o600 });
    return path;
  } finally {
    session.disconnect();
  }
}

function startRuntimeDiagnostics(): void {
  let profiling = false;
  let automaticProfileStarted = false;
  function startProfile(): void {
    if (profiling) return;
    profiling = true;
    console.info('[runtime] CPU profile started');
    void captureCpuProfile()
      .then((path) => console.info('[runtime] CPU profile saved', path))
      .catch((error: unknown) => console.error('[runtime] CPU profile failed', error))
      .finally(() => { profiling = false; });
  }
  process.on('SIGUSR2', startProfile);

  const intervalMs = 30_000;
  const delay = monitorEventLoopDelay({ resolution: 20 });
  delay.enable();
  let previousSample = performance.now();
  let previousUtilization = performance.eventLoopUtilization();

  setInterval(() => {
    const now = performance.now();
    const utilization = performance.eventLoopUtilization();
    const { utilization: busy } = performance.eventLoopUtilization(utilization, previousUtilization);
    const { rss, heapUsed, external } = process.memoryUsage();
    const mib = 1024 * 1024;
    const timerDelayMs = Math.max(0, Math.round(now - previousSample - intervalMs));
    const eventLoopMaxMs = Math.round(delay.max / 1_000_000);
    if (!automaticProfileStarted && (timerDelayMs >= 1_000 || eventLoopMaxMs >= 1_000)) {
      automaticProfileStarted = true;
      startProfile();
    }
    console.info('[runtime] ' + JSON.stringify({
      pid: process.pid,
      uptimeSeconds: Math.round(process.uptime()),
      timerDelayMs,
      eventLoopP99Ms: Math.round(delay.percentile(99) / 1_000_000),
      eventLoopMaxMs,
      eventLoopBusyPercent: Math.round(busy * 100),
      rssMiB: Math.round(rss / mib),
      heapUsedMiB: Math.round(heapUsed / mib),
      externalMiB: Math.round(external / mib),
    }));
    previousSample = now;
    previousUtilization = utilization;
    delay.reset();
  }, intervalMs).unref();
}

/**
 * Custom server entry. Wraps Next.js so we can deploy as a single
 * `node dist/server.js` process on any container host.
 *
 * Why the dev-mode detection matters: the original Coze-era code
 * checked `COZE_PROJECT_ENV !== 'PROD'`, which is fine on the Coze
 * platform (where the env var is always set) but DEFAULTS TO DEV
 * MODE on Railway, Render, Fly, Docker, etc. — because those hosts
 * don't set `COZE_PROJECT_ENV`. Running Next.js in dev mode in
 * production tries to acquire `.next/dev/lock`, which is exactly the
 * failure mode we hit on Railway.
 *
 * Detection logic — read in order, first match wins:
 *   1. `COZE_PROJECT_ENV=DEV`         → dev (Coze dev)
 *   2. `COZE_PROJECT_ENV=PROD`        → production (Coze prod)
 *   3. `NODE_ENV=production`          → production (Railway, Docker, npm start)
 *   4. anything else                  → dev (default; covers `pnpm dev` locally)
 *
 * This way:
 *   - Local `npm run dev`           → dev mode (no env vars set)
 *   - Local `NODE_ENV=production node dist/server.js` → production
 *   - Hostinger (the only deploy target since Phase 91) → production
 *     (NODE_ENV=production; the in-process drip scheduler
 *     below only run on this Node server, which is exactly why the
 *     deploy target matters)
 *   - Coze dev                      → dev (COZE_PROJECT_ENV=DEV)
 *   - Coze prod                     → production (COZE_PROJECT_ENV=PROD)
 *
 * Phase 68: removed Sentry captureException block. Sentry's Node SDK
 * was incompatible with Cloudflare Workers (`node:diagnostics_channel`
 * not available in the V8 isolate runtime), and the @sentry/nextjs
 * package transitively pulled Node-only modules into the build. The
 * runtime SDK is no longer wired here. See AGENTS.md for how to
 * re-enable (requires switching to @sentry/cloudflare or
 * @sentry/edge for the Worker runtime).
 */
function resolveDevMode(): boolean {
  if (process.env.COZE_PROJECT_ENV === 'DEV') return true;
  if (process.env.COZE_PROJECT_ENV === 'PROD') return false;
  if (process.env.NODE_ENV === 'production') return false;
  return true; // default to dev (matches local `pnpm dev` behavior)
}
const dev = resolveDevMode();

const hostname = process.env.HOSTNAME || '0.0.0.0';
const port = parseInt(process.env.PORT || '3000', 10);

// Keep custom-server development on the same bundler as `npm run build:app`.
// This also avoids Turbopack's pooled `node` launcher failing on Windows hosts
// where Node is exposed through a shell shim rather than a native executable.
const app = next({ dev, hostname, port, webpack: dev });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  // Re-install after Next has booted: its process-error-handler
  // installation can strip listeners registered earlier.
  installCrashHandlers();

  const server = createServer(async (req, res) => {
    // A client that vanishes mid-response (mobile network drop, crawler
    // timeout, closed tab) emits 'error' on the request/response
    // objects. With no listener Node turns that into an uncaught
    // exception and the whole process dies. The request is already
    // gone, so log it and move on.
    req.on('error', (err) => {
      console.warn('[server] request error', req.url, err.message);
    });
    res.on('error', (err) => {
      console.warn('[server] response error', req.url, err.message);
    });

    try {
      // Let Next parse the URL itself — it handles pathname, query
      // string, basePath, locales, and trailing slashes correctly.
      // Passing a partial parsed object (as the old `url.parse` code
      // did) was a TypeScript-unsafe workaround.
      await handle(req, res);
    } catch (err) {
      console.error('[server] error handling', req.url, err);
      // Only write a 500 when nothing has gone out yet. Once headers
      // are sent or the stream has ended, `res.end()` throws
      // ERR_STREAM_WRITE_AFTER_END / ERR_HTTP_HEADERS_SENT — which,
      // with no 'error' listener, is an uncaught exception that kills
      // the process. Streaming routes (the SSE chat, RSC streaming,
      // image optimization) are exactly where this fires.
      if (res.headersSent || res.writableEnded) {
        res.destroy();
        return;
      }
      res.statusCode = 500;
      res.end('Internal server error');
    }
  });
  server.on('error', (err) => {
    // EADDRINUSE is the only fatal one — we cannot serve on this port.
    // Everything else (a reset socket, a transient accept error) is
    // logged and survived. This used to be `once` + exit(1): it killed
    // the process on the FIRST server error, and after that the
    // listener was gone, so a second error became an unhandled
    // 'error' event → throw.
    if ((err as NodeJS.ErrnoException).code === 'EADDRINUSE') {
      console.error('[server] port already in use — exiting', err);
      process.exit(1);
    }
    console.error('[server] server error (continuing)', err);
  });

  // Graceful shutdown on the signals container hosts send. Without it
  // the platform kills the process mid-response and in-flight requests
  // die with it.
  const shutdown = (signal: string): void => {
    console.info(`[server] ${signal} received — closing`);
    server.close(() => process.exit(0));
    // Don't hang forever on keep-alive connections.
    setTimeout(() => process.exit(0), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  server.listen(port, () => {
    console.log(
      `[server] listening on http://${hostname}:${port} (mode=${dev ? 'development' : 'production'})`,
    );
    // Make this visible in `docker logs` / `railway logs` / `fly logs`
    // so deployment-success is obvious in the platform's log viewer.
    // Start the background email-drip scheduler (5-minute tick).
    // Idempotent — only starts once per process. Auto-skips if
    // Supabase or Resend env vars are not set.
    if (!dev) {
      // Runtime diagnostics on EVERY production host, not just Railway.
      // They used to be gated on RAILWAY_SERVICE_ID, which meant
      // Hostinger ran with no RSS/heap/event-loop log and no CPU
      // profile — so an OOM kill and an uncaught exception looked
      // identical from the outside. The 30-second `[runtime]` line is
      // what tells the two apart after the fact: a `[fatal]` line means
      // code, a silent gap between two `[runtime]` lines means memory.
      startRuntimeDiagnostics();
      import('./lib/email/drip/scheduler').then((m) => m.startDripScheduler()).catch((err) =>
        console.error('[server] failed to start drip scheduler', err),
      );
      // Phase 123: counselling session reminders (5-minute tick).
      // 24h + 2h reminders for Confirmed bookings, stamped per booking
      // so each fires exactly once. Same in-process pattern as the
      // drip worker; auto-skips if Supabase or Resend isn't configured.
      import('./lib/counselling/reminders')
        .then((m) => m.startCounsellingReminderScheduler())
        .catch((err) => console.error('[server] failed to start counselling reminder scheduler', err));
    } else {
      console.log('[server] dev mode — drip scheduler disabled (set NODE_ENV=production to enable)');
    }
  });
}).catch((err) => {
  // A failed prepare (missing .next build, unreadable config) used to
  // reject with no handler attached → unhandled rejection → silent
  // exit. Log the reason so a failed boot is obvious in the platform
  // log, then exit: there is nothing to serve.
  logFatal('app.prepare failed', err);
  process.exit(1);
});
