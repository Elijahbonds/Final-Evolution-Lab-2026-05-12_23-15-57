/**
 * HUB CHANGE QUEUE L2: the splitter's locked-file rules and job validation. Pure; runs nothing.
 *
 * A proposed job is HARD-REJECTED when any file in its scope (or its title or detail) touches:
 *   - the dunk: DunkMode.ts, DunkContact.ts, app/play/dunk/**, dunkduel, dunk contest modes
 *   - KarateEndlessMode
 *   - RimPlay.ts
 *   - HoopJuice.ts
 *   - AI Studio
 * The rest of the standing locked list is rejected too (RimPhysics, NetExit, court files, Venice files, dunk
 * screens, contact shadow, scuff, audio samples), so a job can never be proposed against a locked file.
 * A scope that is not a plain relative path inside the app (absolute, "..", "~", a URL, a shell character) is
 * rejected as well. Rejection is per job; the other jobs are still shown.
 */
import type { ProposedJob, RejectedJob } from './types';

export const MAX_JOBS = 5;
const MAX_SCOPE_ENTRIES = 20;

export const LOCKED_RULES: ReadonlyArray<{ name: string; re: RegExp }> = Object.freeze([
  { name: 'dunk', re: /dunk/i },
  { name: 'contest modes', re: /contest/i },
  { name: 'KarateEndlessMode', re: /karate[\s_-]*endless/i },
  { name: 'RimPlay.ts', re: /rim[\s_-]*play/i },
  { name: 'HoopJuice.ts', re: /hoop[\s_-]*juice/i },
  { name: 'AI Studio', re: /ai[\s_-]*studio|aistudio/i },
  { name: 'locked rim/court file', re: /rim[\s_-]*physics|net[\s_-]*exit|court[\s_-]*physical|court[\s_-]*dims|court[\s_-]*locations|contact[\s_-]*shadow|scuff[\s_-]*fx/i },
  { name: 'locked Venice file', re: /venice[\s_-]*boardwalk|venice[\s_-]*surround[\s_-]*visibility/i },
  { name: 'locked audio', re: /lib\/babylon\/audio\/samples|(^|\/)public\/audio\//i },
]);

/** Why a scope entry is unsafe, or null. */
export function unsafeScopeReason(entry: unknown): string | null {
  if (typeof entry !== 'string') return 'scope entry is not text';
  const s = entry.trim();
  if (!s) return 'empty scope entry';
  if (s.length > 240) return 'scope entry is too long';
  if (/[\u0000-\u001f\u007f]/.test(s)) return 'scope entry has control characters';
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return 'scope entry is a URL or scheme';
  if (s.startsWith('/') || s.startsWith('\\') || /^[a-z]:[\\/]/i.test(s)) return 'scope entry is an absolute path';
  if (s.startsWith('~')) return 'scope entry points at a home directory';
  const parts = s.replace(/\\/g, '/').split('/');
  if (parts.some((p) => p === '..')) return 'scope entry climbs out with ..';
  if (/[;&|$`<>(){}\n\r"'*?!]/.test(s)) return 'scope entry has characters that are not allowed in a path';
  return null;
}

/** The locked rule a piece of text touches, or null. Checks the raw text and a decoded, slash-normalised form. */
export function lockedRuleFor(text: string): string | null {
  let decoded = text;
  try { decoded = decodeURIComponent(text); } catch { /* keep raw */ }
  const forms = [text, decoded, decoded.replace(/\\/g, '/')];
  for (const rule of LOCKED_RULES) {
    if (forms.some((f) => rule.re.test(f))) return rule.name;
  }
  return null;
}

function str(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

export interface ValidatedSplit { jobs: ProposedJob[]; rejected: RejectedJob[]; droppedOverLimit: number }

/**
 * Turns the code model's parsed answer into at most MAX_JOBS safe jobs plus the rejected ones.
 * Model output is only ever read as data here.
 */
export function validateSplit(parsed: unknown): ValidatedSplit {
  const rawJobs: unknown[] = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { jobs?: unknown }).jobs)
      ? ((parsed as { jobs: unknown[] }).jobs)
      : [];
  const jobs: ProposedJob[] = [];
  const rejected: RejectedJob[] = [];
  let droppedOverLimit = 0;

  for (const raw of rawJobs) {
    const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const title = str(o.title, 160) || 'Untitled job';
    const detail = str(o.detail ?? o.description, 600);
    const scopeRaw = Array.isArray(o.scope) ? o.scope : typeof o.scope === 'string' ? [o.scope] : Array.isArray(o.files) ? o.files : [];
    const scope = scopeRaw.slice(0, MAX_SCOPE_ENTRIES).map((s) => (typeof s === 'string' ? s.trim() : String(s)));

    let reason: string | null = null;
    if (scope.length === 0) reason = 'no file scope given';
    if (!reason && scopeRaw.length > MAX_SCOPE_ENTRIES) reason = 'too many files in scope';
    if (!reason) {
      for (const s of scopeRaw) {
        const unsafe = unsafeScopeReason(s);
        if (unsafe) { reason = unsafe + ': ' + str(s, 120); break; }
      }
    }
    if (!reason) {
      for (const s of [...scope, title, detail]) {
        const locked = lockedRuleFor(s);
        if (locked) { reason = 'touches a locked area (' + locked + ')'; break; }
      }
    }
    if (reason) {
      rejected.push({ title, scope: scope.map((s) => s.slice(0, 240)), reason });
      continue;
    }
    if (jobs.length >= MAX_JOBS) { droppedOverLimit += 1; continue; }
    jobs.push({ n: jobs.length + 1, title, detail, scope });
  }
  return { jobs, rejected, droppedOverLimit };
}

/** Pulls the JSON object out of a model reply (plain JSON or a fenced block). Never evaluates it. */
export function parseModelJson(reply: string): unknown {
  const text = reply.trim();
  const candidates = [text];
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  if (fence) candidates.push(fence[1].trim());
  const first = text.indexOf('{');
  const last = text.lastIndexOf('}');
  if (first >= 0 && last > first) candidates.push(text.slice(first, last + 1));
  for (const c of candidates) {
    try { return JSON.parse(c); } catch { /* next */ }
  }
  throw new Error('the model reply was not JSON');
}
