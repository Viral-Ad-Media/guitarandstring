/** Shared rules for the redirect manager (used by the admin screen and the proxy). */
export const REDIRECT_CODES = [301, 302, 307, 308, 410] as const;

/** Normalise a source path: leading slash, no trailing slash, no domain, lowercase. */
export function normalizeSource(input: string) {
  let s = input.trim();
  try {
    if (/^https?:\/\//i.test(s)) s = new URL(s).pathname;
  } catch {}
  s = s.split(/[?#]/)[0] ?? "";
  if (!s.startsWith("/")) s = `/${s}`;
  s = s.replace(/\/{2,}/g, "/");
  if (s.length > 1) s = s.replace(/\/+$/, "");
  return s.toLowerCase();
}

/** Destinations are a path on this site or an absolute https URL. */
export function validDestination(d: string) {
  return /^\/[^/\\]/.test(d) || d === "/" || /^https:\/\/[^\s]+$/i.test(d);
}
