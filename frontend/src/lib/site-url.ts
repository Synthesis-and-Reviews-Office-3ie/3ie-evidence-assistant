/**
 * Public address helpers for server-side redirects.
 *
 * Behind a hosting proxy (Railway, any container platform), `request.url` can carry the
 * container's internal address instead of the one the user typed. Redirects built from it
 * would send users to an address they cannot reach, so the public origin comes from the
 * SITE_URL setting (server-only, read at runtime) when it is a valid http(s) URL, and from
 * the request's own URL otherwise (local development).
 *
 * X-Forwarded-Host is deliberately not used: a client can send it, and an edge that passes
 * it through would let a caller choose the host the sign-in redirect goes to.
 *
 * Kept free of Next.js imports so it can be tested with `node --test`.
 */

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

export function publicOrigin(
  requestUrl: string,
  siteUrl: string | undefined = process.env.SITE_URL,
): string {
  return originOf(siteUrl) ?? new URL(requestUrl).origin;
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
