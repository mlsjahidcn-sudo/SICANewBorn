const inFlight = new Map<string, number>();

export async function timeCatalogLookup<T extends { status: number; error: { code?: string } | null }>(
  operation: 'program-by-slug' | 'university-by-slug',
  query: PromiseLike<T>,
): Promise<T> {
  // Timed on every production host. This used to return early unless
  // RAILWAY_SERVICE_ID was set, which left Hostinger with no slow-query
  // signal at all — the exact host where the app was dying silently.
  const started = performance.now();
  const pendingAtStart = (inFlight.get(operation) ?? 0) + 1;
  inFlight.set(operation, pendingAtStart);
  let status: number | undefined;
  let errorCode: string | undefined;
  try {
    const result = await query;
    status = result.status;
    errorCode = result.error ? result.error.code || 'unknown' : undefined;
    return result;
  } catch (error) {
    errorCode = 'query_threw';
    throw error;
  } finally {
    const pendingAtCompletion = (inFlight.get(operation) ?? 1) - 1;
    inFlight.set(operation, pendingAtCompletion);
    const durationMs = Math.round(performance.now() - started);
    if (errorCode || durationMs >= 500) {
      console.warn('[catalog-query] ' + JSON.stringify({
        operation, durationMs, pendingAtStart, pendingAtCompletion, status, errorCode,
      }));
    }
  }
}
