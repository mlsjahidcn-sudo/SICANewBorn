import { execFileSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Truthful <lastmod> resolution for static routes.
 *
 * The sitemap must never stamp a page with a date it cannot justify:
 * hundreds of URLs sharing one build timestamp tells a crawler the
 * freshness signal is worthless, and Google discounts lastmod for the
 * whole sitemap when it is inaccurate.
 *
 * So a static route's lastmod comes from the last commit that touched
 * that route's source files. When git is unavailable (no .git on the
 * host, no git binary) it falls back to the file's mtime, and when
 * neither can be read it returns null and the URL simply carries no
 * lastmod.
 */

const APP_DIR = 'src/app';
const GIT_COMMIT_LIMIT = 1000;
const ROOT_FILES = [`${APP_DIR}/page.tsx`, `${APP_DIR}/page.ts`, `${APP_DIR}/layout.tsx`];

type GitDates = Map<string, string> | null;

let gitDates: GitDates | undefined;

/**
 * One `git log` per process, not per URL: the newest commit date for
 * every file under src/app, resolved from a single walk of history.
 */
function loadGitDates(): GitDates {
  if (gitDates !== undefined) return gitDates;
  try {
    const output = execFileSync(
      'git',
      ['log', '--format=%cI', '--name-only', '-n', String(GIT_COMMIT_LIMIT), '--', APP_DIR],
      {
        cwd: process.cwd(),
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
        timeout: 15_000,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
      },
    );

    const map = new Map<string, string>();
    let current = '';
    for (const rawLine of output.split('\n')) {
      const line = rawLine.trim();
      if (!line) continue;
      // git log prints newest first, so the first commit that mentions
      // a file is the most recent one that touched it.
      if (/^\d{4}-\d{2}-\d{2}T/.test(line)) {
        current = line;
        continue;
      }
      if (current && !map.has(line)) map.set(line, current);
    }
    gitDates = map.size > 0 ? map : null;
  } catch {
    gitDates = null;
  }
  return gitDates;
}

function normalizeRoute(routePath: string): string {
  if (routePath === '/') return '';
  return routePath.replace(/^\/+|\/+$/g, '');
}

/**
 * Last modification date for an app-router route path such as `/`,
 * `/about` or `/scholarships-for/[country]`, or null when nothing
 * trustworthy can be determined.
 */
export function resolveRouteLastmod(routePath: string): Date | null {
  const route = normalizeRoute(routePath);
  const dates = loadGitDates();

  if (dates) {
    let newest: number | null = null;
    if (!route) {
      for (const file of ROOT_FILES) {
        const iso = dates.get(file);
        const parsed = iso ? Date.parse(iso) : Number.NaN;
        if (Number.isFinite(parsed) && (newest === null || parsed > newest)) newest = parsed;
      }
    } else {
      const prefix = `${APP_DIR}/${route}/`;
      for (const [file, iso] of dates) {
        if (!file.startsWith(prefix)) continue;
        const parsed = Date.parse(iso);
        if (Number.isFinite(parsed) && (newest === null || parsed > newest)) newest = parsed;
      }
    }
    if (newest !== null) return new Date(newest);
  }

  const candidates = route
    ? [`${APP_DIR}/${route}/page.tsx`, `${APP_DIR}/${route}/page.ts`]
    : [`${APP_DIR}/page.tsx`, `${APP_DIR}/page.ts`];
  for (const candidate of candidates) {
    try {
      return statSync(join(process.cwd(), candidate)).mtime;
    } catch {
      // Route has no entry file at that path — try the next form.
    }
  }
  return null;
}
