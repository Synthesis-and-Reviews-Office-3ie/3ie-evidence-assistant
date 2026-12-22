/**
 * Public address helpers for server-side redirects.
 *
 * Behind a hosting proxy (Railway, any container platform), `request.url` can carry the
 * container's internal address instead of the one the user typed. Redirects built from it
 * would send users to an address they cannot reach, so the public origin comes from, in order:
 *   1. the SITE_URL setting (server-only, read at runtime), when it is a valid http(s) URL;
 *   2. the proxy's X-Forwarded-Host and X-Forwarded-Proto headers;
 *   3. the request's own URL (local development).
 *
 * Kept free of Next.js imports so it can be tested with `node --test`.
 */

type HeaderReader = { get(name: string): string | null };

function originOf(value: string | undefined | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** First value of a possibly comma-separated forwarded header, trimmed. */
function firstForwarded(value: string | null): string | null {
  if (!value) return null;
  const first = value.split(",")[0]?.trim();
  return first ? first : null;
}

const HOST_PATTERN = /^[A-Za-z0-9.-]+(:\d{1,5})?$/;

export function publicOrigin(
  requestUrl: string,
  headers: HeaderReader,
  siteUrl: string | undefined = process.env.SITE_URL,
): string {
  const configured = originOf(siteUrl);
  if (configured) return configured;

  const host = firstForwarded(headers.get("x-forwarded-host"));
  if (host && HOST_PATTERN.test(host)) {
    const proto = firstForwarded(headers.get("x-forwarded-proto"));
    const scheme = proto === "http" || proto === "https" ? proto : "https";
    return `${scheme}://${host}`;
  }

  return new URL(requestUrl).origin;
}

/**
 * The path to continue to after sign-in, limited to this site.
 *
 * Accepts only a path that starts with a single "/". Anything else (an absolute URL,
 * "//host", "/\\host", "@host", control characters) falls back to the default, so the
 * redirect can never leave the site.
 */
export function safeNextPath(next: string | null, fallback = "/dashboard"): string {
  if (!next || !next.startsWith("/")) return fallback;
  if (next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return fallback;
  return next;
}
