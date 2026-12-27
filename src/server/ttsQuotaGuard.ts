// Shared rate-limit / daily-quota circuit breaker for Gemini TTS services.
// Prevents repeated upstream 429 errors and log spam once Free Tier quota is exhausted.

let rateLimitedUntilMs = 0;
let lastLoggedUntilMs = 0;

function parseRetryDurationMs(message: string): number {
  // Matches formats like "Please retry in 17h43m27s", "retry in 12m30s", "retry in 45s"
  const match = message.match(
    /retry\s+in\s+(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+(?:\.\d+)?)s)?/i
  );
  if (match && (match[1] || match[2] || match[3])) {
    const hours = Number(match[1] ?? 0);
    const mins = Number(match[2] ?? 0);
    const secs = Number(match[3] ?? 0);
    const totalMs = (hours * 3600 + mins * 60 + secs) * 1000;
    if (Number.isFinite(totalMs) && totalMs > 0) {
      return Math.min(24 * 60 * 60 * 1000, Math.max(60 * 1000, totalMs));
    }
  }
  // Default 60-minute backoff if no explicit duration was provided
  return 60 * 60 * 1000;
}

export function isRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as {
    status?: unknown;
    code?: unknown;
    name?: unknown;
    message?: unknown;
    cause?: unknown;
  };
  if (e.status === 429 || e.code === 429) return true;
  if (e.name === 'RateLimitError') return true;
  const msg = typeof e.message === 'string' ? e.message : '';
  if (/429|rate\s*limit|quota|resource_exhausted/i.test(msg)) return true;
  if (e.cause && e.cause !== err) {
    return isRateLimitError(e.cause);
  }
  return false;
}

export function isTtsRateLimited(): boolean {
  return Date.now() < rateLimitedUntilMs;
}

export function getTtsRetryAfterSec(): number {
  const remainingMs = rateLimitedUntilMs - Date.now();
  return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
}

export function markTtsRateLimited(err: unknown, source: string): number {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const retryMs = parseRetryDurationMs(msg);
  const nextUntil = Date.now() + retryMs;
  if (nextUntil > rateLimitedUntilMs) {
    rateLimitedUntilMs = nextUntil;
  }
  if (lastLoggedUntilMs !== rateLimitedUntilMs) {
    lastLoggedUntilMs = rateLimitedUntilMs;
    const mins = Math.ceil((rateLimitedUntilMs - Date.now()) / 60_000);
    console.info(
      `[${source}] Gemini TTS quota reached; using browser Hindi speech fallback for ~${mins} min.`
    );
  }
  return getTtsRetryAfterSec();
}
