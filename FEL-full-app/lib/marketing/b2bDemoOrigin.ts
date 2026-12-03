// lib/marketing/b2bDemoOrigin.ts — PASSION-6-HARDEN B2: the request's Origin must EXACTLY equal the origin of NEXTAUTH_URL.
// Fails closed: NEXTAUTH_URL unset or unreadable, an Origin that is missing, "null", unparseable, not http(s), carries a path,
// a trailing slash, credentials, or any other scheme, host or port, is refused. The allowed origin comes from the server's own
// configuration (lib/stripe/site-origin.ts reads NEXTAUTH_URL the same way), never from the request's Host or Origin.
export type OriginVerdict = 'ok' | 'no_site_url' | 'missing' | 'unparseable' | 'mismatch';

/** The origin (scheme + host + port) of a URL string, or null when it is not an http(s) URL. */
export function originOf(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return u.origin;
  } catch {
    return null;
  }
}

export function checkExactOrigin(originHeader: string | null, env: Record<string, string | undefined> = process.env): OriginVerdict {
  const site = originOf((env.NEXTAUTH_URL ?? '').trim());
  if (!site) return 'no_site_url';
  const raw = (originHeader ?? '').trim();
  if (!raw) return 'missing';
  const got = originOf(raw);
  if (!got || got !== raw) return 'unparseable'; // "null", a path, a trailing slash, credentials, odd casing: not an exact origin
  return got === site ? 'ok' : 'mismatch';
}
