export interface ClientErrorReportPayload {
  name: string;
  message: string;
  stack?: string;
  componentStack?: string;
  route: string;
  source: 'window.onerror' | 'unhandledrejection' | 'react-error-boundary' | 'manual';
  userAgent?: string;
  timestamp: string;
  release?: string;
}

const MAX_REPORTS_PER_SESSION = 20;
const DEDUPE_WINDOW_MS = 60_000;

let sessionReportCount = 0;
let isInitialized = false;
const recentErrorTimestamps = new Map<string, number>();

/**
 * Scrubs sensitive tokens, emails, and phone numbers from client error strings
 * before transmitting to `/api/client-errors` or Sentry.
 */
export function scrubClientErrorText(input: string, maxLength = 1500): string {
  if (!input) return '';
  return input
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/AIza[0-9A-Za-z\-_]{25,45}/g, '[REDACTED_API_KEY]')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]')
    .replace(/(?:\+?84|0)(?:3|5|7|8|9)\d{8}\b/g, '[REDACTED_PHONE]')
    .slice(0, maxLength);
}

/**
 * Builds a sanitized error report object safe for structured logging.
 */
export function buildClientErrorReport(
  error: unknown,
  options: {
    source: ClientErrorReportPayload['source'];
    componentStack?: string;
    route?: string;
  }
): ClientErrorReportPayload {
  const errObj =
    error instanceof Error
      ? error
      : typeof error === 'object' && error !== null
      ? (error as { name?: string; message?: string; stack?: string })
      : { name: 'Error', message: String(error ?? 'Unknown client error') };

  const rawName = String(errObj.name || 'Error').trim() || 'Error';
  const rawMessage = String(errObj.message || error || 'Unknown client error').trim();
  const rawStack = typeof errObj.stack === 'string' ? errObj.stack : undefined;

  const currentRoute =
    options.route ??
    (typeof window !== 'undefined' && window.location
      ? `${window.location.pathname}${window.location.search ? '?[query]' : ''}`
      : '/');

  return {
    name: scrubClientErrorText(rawName, 120),
    message: scrubClientErrorText(rawMessage, 500),
    stack: rawStack ? scrubClientErrorText(rawStack, 2000) : undefined,
    componentStack: options.componentStack
      ? scrubClientErrorText(options.componentStack, 1500)
      : undefined,
    route: scrubClientErrorText(currentRoute, 240),
    source: options.source,
    userAgent:
      typeof navigator !== 'undefined' && navigator.userAgent
        ? scrubClientErrorText(navigator.userAgent, 260)
        : undefined,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Checks whether an identical error was already reported within the deduplication window.
 */
export function shouldSendClientErrorReport(
  payload: Pick<ClientErrorReportPayload, 'name' | 'message' | 'route' | 'source'>,
  now = Date.now()
): boolean {
  if (sessionReportCount >= MAX_REPORTS_PER_SESSION) {
    return false;
  }
  const signature = `${payload.source}:${payload.name}:${payload.message.slice(0, 160)}:${payload.route}`;
  const previousAt = recentErrorTimestamps.get(signature);
  if (previousAt !== undefined && now - previousAt < DEDUPE_WINDOW_MS) {
    return false;
  }
  recentErrorTimestamps.set(signature, now);
  sessionReportCount += 1;
  return true;
}

export function resetClientErrorReporterStateForTest(): void {
  sessionReportCount = 0;
  errorEndpointAvailable = true;
  recentErrorTimestamps.clear();
}

/**
 * Optional direct forwarding to Sentry Store/Envelope endpoint if VITE_SENTRY_DSN is configured.
 */
/** Turns false once the server answers 404/405, i.e. there is no error endpoint. */
let errorEndpointAvailable = true;

function forwardToSentryIfConfigured(payload: ClientErrorReportPayload): void {
  try {
    const env =
      typeof import.meta !== 'undefined' && import.meta.env
        ? (import.meta.env as Record<string, string>)
        : {};
    const dsn = (env.VITE_SENTRY_DSN || '').trim();
    // Not configured (or a placeholder): skip quietly.
    if (!/^https:\/\/[^@\s]+@[^/\s]+\/\d+$/.test(dsn)) return;

    const parsed = new URL(dsn);
    const publicKey = parsed.username;
    const projectId = parsed.pathname.replace(/^\/+/, '');
    if (!publicKey || !projectId) return;

    const sentryUrl = `${parsed.protocol}//${parsed.host}/api/${projectId}/store/?sentry_version=7&sentry_key=${encodeURIComponent(publicKey)}`;
    const body = JSON.stringify({
      event_id: Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join(''),
      timestamp: payload.timestamp,
      platform: 'javascript',
      level: 'error',
      logger: payload.source,
      transaction: payload.route,
      exception: {
        values: [
          {
            type: payload.name,
            value: payload.message,
          },
        ],
      },
      extra: {
        stack: payload.stack,
        componentStack: payload.componentStack,
      },
    });

    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      navigator.sendBeacon(sentryUrl, body);
    } else if (typeof fetch === 'function') {
      void fetch(sentryUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {
    // Never throw inside error reporter
  }
}

/**
 * Sends a sanitized browser error report to the backend `/api/client-errors` endpoint
 * (which logs structured JSON for Google Cloud Logging & Cloud Error Reporting)
 * and optionally to Sentry if `VITE_SENTRY_DSN` is set.
 */
export function reportClientError(
  error: unknown,
  options: {
    source?: ClientErrorReportPayload['source'];
    componentStack?: string;
    route?: string;
  } = {}
): boolean {
  try {
    const payload = buildClientErrorReport(error, {
      source: options.source || 'manual',
      componentStack: options.componentStack,
      route: options.route,
    });

    if (!shouldSendClientErrorReport(payload)) {
      return false;
    }

    const serialized = JSON.stringify(payload);

    if (!errorEndpointAvailable) {
      // A static host without the API (e.g. Netlify preview): don't add 404 noise.
    } else if (typeof fetch === 'function') {
      void fetch('/api/client-errors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: serialized,
        keepalive: true,
      })
        .then((res) => {
          if (res.status === 404 || res.status === 405) errorEndpointAvailable = false;
        })
        .catch(() => {});
    } else if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([serialized], { type: 'application/json' });
      navigator.sendBeacon('/api/client-errors', blob);
    }

    forwardToSentryIfConfigured(payload);
    return true;
  } catch {
    return false;
  }
}

/**
 * Registers global `error` and `unhandledrejection` listeners in the browser.
 */
export function initClientErrorReporting(): void {
  if (typeof window === 'undefined' || isInitialized) return;
  isInitialized = true;

  window.addEventListener('error', (event: ErrorEvent) => {
    const err = event.error || new Error(event.message || 'Uncaught window error');
    reportClientError(err, { source: 'window.onerror' });
  });

  window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
    const reasonText = String(
      (event.reason as { message?: string })?.message ?? event.reason ?? ''
    );
    if (reasonText.includes('WebSocket closed without opened')) {
      return;
    }
    const reason =
      event.reason instanceof Error
        ? event.reason
        : new Error(reasonText || 'Unhandled promise rejection');
    reportClientError(reason, { source: 'unhandledrejection' });
  });
}
