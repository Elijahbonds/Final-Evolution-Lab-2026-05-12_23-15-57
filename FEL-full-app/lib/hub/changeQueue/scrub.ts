/**
 * HUB CHANGE QUEUE: secret redaction, modelled on the Local Crew scrubber. Applied before every queue write and
 * before prompts are built. Detected values are never logged. Any error stops the write.
 */
const R = '[REDACTED]';

const RULES: ReadonlyArray<{ re: RegExp; to: string }> = [
  { re: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/g, to: R },
  { re: /\b(?:gh[pousr]_[A-Za-z0-9]{20,255}|github_pat_[A-Za-z0-9_]{20,255})\b/g, to: R },
  { re: /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{8,}\b|\bwhsec_[A-Za-z0-9]{8,}\b/g, to: R },
  { re: /\b(?:sb_secret_[A-Za-z0-9_-]{16,}|sbp_[A-Za-z0-9]{20,})\b/g, to: R },
  { re: /\bsk-[A-Za-z0-9_-]{20,}/g, to: R },
  { re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b|\bAIza[0-9A-Za-z_-]{35}\b|\bxox[abprs]-[A-Za-z0-9-]{10,}/g, to: R },
  { re: /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/g, to: R },
  { re: /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, to: '$1 ' + R },
  { re: /\b((?:Authorization|Proxy-Authorization|Cookie|Set-Cookie)\s*[:=]\s*)[^\r\n]+/gi, to: '$1' + R },
  { re: /\b([a-z][a-z0-9+.-]{0,31}:\/\/)[^\s/@]+(?::[^\s/@]*)?@/gi, to: '$1' + R + '@' },
  { re: /(["']?[A-Za-z0-9_.-]{0,64}(?:api[_-]?key|secret|token|passw(?:or)?d|passwd|private[_-]?key|credential|access[_-]?key|database[_-]?url)[A-Za-z0-9_.-]{0,64}["']?\s*[:=]\s*)(?:"[^"\r\n]*"|'[^'\r\n]*'|[^\s,;&]+)/gi, to: '$1' + R },
];

export function scrubText(input: string): string {
  if (typeof input !== 'string') throw new Error('could not check the text for secrets');
  let text = input;
  for (const rule of RULES) {
    rule.re.lastIndex = 0;
    text = text.replace(rule.re, rule.to);
    rule.re.lastIndex = 0;
  }
  return text;
}

export function scrubValue<T>(value: T): T {
  if (typeof value === 'string') return scrubText(value) as unknown as T;
  if (Array.isArray(value)) return value.map((v) => scrubValue(v)) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = scrubValue(v);
    return out as T;
  }
  return value;
}

export function containsSecret(input: string): boolean {
  return scrubText(input) !== input || input.includes(R);
}
