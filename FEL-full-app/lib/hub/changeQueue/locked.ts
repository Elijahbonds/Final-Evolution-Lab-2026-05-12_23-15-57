/**
 * HUB CHANGE QUEUE L2: the splitter's locked-file rules and job validation. Reads directory entries only; runs nothing.
 *
 * Rejects the dunk, every Karate file, contest modes, the standing locked list, restricted repository areas,
 * broad parent folders, and any folder that contains a protected file or a symbolic link.
 */
import { existsSync, lstatSync, readdirSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { scrubText, containsSecret } from './scrub';
import type { ProposedJob, RejectedJob } from './types';

export const MAX_JOBS = 5;
export const MAX_REJECTED_JOBS = 5;
export const MAX_SCOPE_ENTRIES = 20;
const MAX_INPUT_JOBS = 20;
const MAX_FOLDER_ENTRIES = 3000;

/** One pinned list of protected game areas and files. */
export const LOCKED_RULES: ReadonlyArray<{ name: string; re: RegExp }> = Object.freeze([
  { name: 'dunk', re: /dunk/i },
  { name: 'contest modes', re: /contest/i },
  { name: 'Karate', re: /karate/i },
  { name: 'RimPlay.ts', re: /rim[\s_-]*play/i },
  { name: 'HoopJuice.ts', re: /hoop[\s_-]*juice/i },
  { name: 'AI Studio', re: /ai[\s_-]*studio|aistudio/i },
  { name: 'locked rim/court file', re: /rim[\s_-]*physics|net[\s_-]*exit|court[\s_-]*physical|court[\s_-]*dims|court[\s_-]*locations|contact[\s_-]*shadow|scuff[\s_-]*fx/i },
  { name: 'locked Venice file', re: /venice[\s_-]*boardwalk|venice[\s_-]*surround[\s_-]*visibility/i },
  { name: 'locked audio', re: /lib\/babylon\/audio\/samples|(^|\/)public\/audio(\/|$)/i },
]);

export const RESTRICTED_RULES: ReadonlyArray<{ name: string; re: RegExp }> = Object.freeze([
  { name: 'repository configuration', re: /(^|\/)(\.github|\.git|\.claude|\.husky|node_modules|_archive)(\/|$)|(^|\/)\.env[^/]*|(^|\/)(next|vitest|tailwind|postcss)\.config\.[^/]*|(^|\/)(package(-lock)?\.json|yarn\.lock|pnpm-lock\.yaml|tsconfig[^/]*\.json|eslint\.config\.[^/]*|firebase\.json|apphosting\.yaml)$/i },
  { name: 'database', re: /(^|\/)prisma(\/|$)|(^|\/)migrations?(\/|$)|(^|\/)drizzle(\/|$)|\.sql$/i },
  { name: 'authentication or access control', re: /(^|\/)[^/]*(auth|access|permission|requireAdmin)[^/]*(\/|$)|(^|\/)(admin|owner|security|miniControl)(\/|$)|(^|\/)(middleware|proxy|instrumentation)\.[^/]+$/i },
  { name: 'existing tests', re: /(^|\/)(__tests__|tests?|e2e)(\/|$)|[.\-_](test|tests|spec)\.[a-z0-9]+$/i },
  { name: 'change queue', re: /change[-_]?queue/i },
  { name: 'credentials', re: /(^|\/)[^/]*(secret|credential)[^/]*|\.(pem|key|p12|pfx)$/i },
]);

const BROAD_FOLDERS = new Set([
  'app', 'app/play', 'app/api', 'lib', 'lib/babylon', 'lib/babylon/modes', 'components', 'components/games',
  'public', 'scripts', 'docs', 'assets', 'src', 'fel-full-app',
]);

function decodeRepeated(text: string): string | null {
  let cur = text.normalize('NFKC');
  for (let i = 0; i < 5; i += 1) {
    if (!/%[0-9a-f]{2}/i.test(cur)) return cur;
    try {
      cur = decodeURIComponent(cur).normalize('NFKC');
    } catch {
      return null;
    }
  }
  return /%[0-9a-f]{2}/i.test(cur) ? null : cur;
}

function nameForms(text: string): string[] {
  const d = decodeRepeated(text);
  const base = d ?? text.normalize('NFKC');
  const clean = base.replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '');
  const slash = clean.replace(/\\/g, '/');
  return [text, base, clean, slash, slash.replace(/(^|\/)(\.\/)+/g, '$1').replace(/\/{2,}/g, '/')];
}

/** The locked rule a piece of text touches, or null. */
export function lockedRuleFor(text: string): string | null {
  const forms = nameForms(text);
  for (const rule of LOCKED_RULES) {
    if (forms.some((f) => rule.re.test(f))) return rule.name;
  }
  return null;
}

function canonical(entry: unknown): { value: string | null; reason: string | null } {
  const bad = (reason: string) => ({ value: null, reason });
  if (typeof entry !== 'string') return bad('scope entry is not text');
  if (entry.length > 240) return bad('scope entry is too long');
  const decoded = decodeRepeated(entry);
  if (decoded === null) return bad('scope entry has invalid encoding');
  if (/[\u0000-\u001f\u007f]/.test(decoded)) return bad('scope entry has control characters');
  const s = decoded.trim();
  if (!s) return bad('empty scope entry');
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return bad('scope entry is a URL or scheme');
  if (s.startsWith('/') || s.startsWith('\\')) return bad('scope entry is an absolute path');
  if (s.startsWith('~')) return bad('scope entry points at a home directory');
  const parts = s.replace(/\\/g, '/').split('/');
  if (parts.some((p) => p.trim() === '..')) return bad('scope entry climbs out with ..');
  const kept = parts.filter((p) => p !== '' && p !== '.');
  if (kept.length === 0) return bad('scope entry names the whole app');
  if (kept[0].toLowerCase() === 'fel-full-app') kept.shift();
  if (kept.length === 0) return bad('scope entry names the whole app');
  if (kept.some((p) => !/^[A-Za-z0-9_.+@-]+$/.test(p))) return bad('scope entry has characters that are not allowed in a path');
  return { value: kept.join('/'), reason: null };
}

/** Why a scope entry is unsafe, or null. */
export function unsafeScopeReason(entry: unknown): string | null {
  return canonical(entry).reason;
}

export function normalizeScope(entry: unknown): string | null {
  return canonical(entry).value;
}

export function appRoot(cwd: string = process.cwd()): string {
  if (path.basename(cwd) !== 'FEL-full-app' && existsSync(path.join(cwd, 'FEL-full-app'))) {
    return path.join(cwd, 'FEL-full-app');
  }
  return cwd;
}

function inside(root: string, p: string): boolean {
  const rel = path.relative(root, p);
  return rel === '' || (!(rel === '..' || rel.startsWith('..' + path.sep)) && !path.isAbsolute(rel));
}

/** Checks symlinks along the path and expands folders. New files are allowed when their parents are safe. */
function treeReason(scope: string, root: string): string | null {
  try {
    const realRoot = realpathSync(root);
    const parts = scope.split('/');
    let cur = root;
    let exists = true;
    let isDir = false;
    for (let i = 0; i < parts.length; i += 1) {
      cur = path.join(cur, parts[i]);
      try {
        const st = lstatSync(cur);
        if (st.isSymbolicLink()) return 'scope entry passes through a symbolic link';
        isDir = st.isDirectory();
        if (!isDir && !st.isFile()) return 'scope entry is not a regular file or folder';
        if (!isDir && i < parts.length - 1) return 'scope entry passes through a file';
      } catch (e) {
        if ((e as { code?: string }).code === 'ENOENT') { exists = false; break; }
        return 'scope entry could not be checked';
      }
    }
    if (!exists) {
      return /\.[A-Za-z0-9]+$/.test(parts[parts.length - 1]) ? null : 'scope folder does not exist';
    }
    if (!inside(realRoot, realpathSync(cur))) return 'scope entry resolves outside the app';
    if (!isDir) return null;

    const stack = [scope];
    let seen = 0;
    while (stack.length) {
      const dir = stack.pop()!;
      for (const e of readdirSync(path.join(root, dir), { withFileTypes: true })) {
        seen += 1;
        if (seen > MAX_FOLDER_ENTRIES) return 'scope folder is too broad';
        const rel = dir + '/' + e.name;
        if (e.isSymbolicLink()) return 'scope folder contains a symbolic link';
        const locked = lockedRuleFor(rel);
        if (locked) return 'scope folder contains a locked area (' + locked + ')';
        // Existing tests beside source files are refused when named directly; other restricted areas block the folder.
        const restricted = RESTRICTED_RULES.find((r) => r.name !== 'existing tests' && r.re.test(rel));
        if (restricted) return 'scope folder contains a restricted area (' + restricted.name + ')';
        if (e.isDirectory()) stack.push(rel);
        else if (!e.isFile()) return 'scope folder contains a file that is not regular';
      }
    }
    return null;
  } catch {
    return 'scope entry could not be checked';
  }
}

/** The reason a scope is not allowed, or null. Accepts the original or the normalized scope. */
export function scopeRejection(entry: unknown, root: string = appRoot()): string | null {
  const c = canonical(entry);
  if (c.value === null) return c.reason;
  const p = c.value;
  const locked = lockedRuleFor(p);
  if (locked) return 'touches a locked area (' + locked + ')';
  const restricted = RESTRICTED_RULES.find((r) => r.re.test(p));
  if (restricted) return 'touches a restricted area (' + restricted.name + ')';
  if (BROAD_FOLDERS.has(p.toLowerCase()) || !p.includes('/')) {
    return 'scope entry is a broad parent folder or top-level path';
  }
  if (containsSecret(p) || containsSecret(String(entry))) return 'scope entry contains a secret';
  return treeReason(p, root);
}

export interface ValidatedSplit {
  jobs: ProposedJob[];
  rejected: RejectedJob[];
  droppedOverLimit: number;
  droppedRejected?: number;
}

export class SplitSchemaError extends Error {
  constructor() { super('the model reply did not match the required job format'); }
}

function isObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function exactKeys(o: Record<string, unknown>, keys: string[]): boolean {
  const actual = Object.keys(o);
  return actual.length === keys.length && keys.every((k) => Object.prototype.hasOwnProperty.call(o, k));
}

/** Strict schema: {"jobs":[{"title":"...","detail":"...","scope":["..."]}]}. Oversized fields fail the whole reply. */
export function validateSplit(parsed: unknown, root: string = appRoot()): ValidatedSplit {
  if (!isObject(parsed) || !exactKeys(parsed, ['jobs']) || !Array.isArray(parsed.jobs)) throw new SplitSchemaError();
  if (parsed.jobs.length > MAX_INPUT_JOBS) throw new SplitSchemaError();
  const input: Array<{ title: string; detail: string; scope: string[] }> = [];
  for (const raw of parsed.jobs) {
    if (!isObject(raw) || !exactKeys(raw, ['title', 'detail', 'scope'])) throw new SplitSchemaError();
    const { title, detail, scope } = raw;
    if (typeof title !== 'string' || !title.trim() || title.length > 160) throw new SplitSchemaError();
    if (typeof detail !== 'string' || detail.length > 600) throw new SplitSchemaError();
    if (!Array.isArray(scope) || scope.length > MAX_SCOPE_ENTRIES) throw new SplitSchemaError();
    if (!scope.every((s) => typeof s === 'string' && s.length <= 240)) throw new SplitSchemaError();
    if ([title, detail, ...(scope as string[])].some((s) => /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(s))) throw new SplitSchemaError();
    input.push({ title, detail, scope: scope as string[] });
  }

  const jobs: ProposedJob[] = [];
  const rejected: RejectedJob[] = [];
  let droppedOverLimit = 0;
  let droppedRejected = 0;

  for (const j of input) {
    const title = scrubText(j.title);
    const detail = scrubText(j.detail);
    if (title.length > 160 || detail.length > 600) throw new SplitSchemaError();
    let reason: string | null = j.scope.length === 0 ? 'no file scope given' : null;
    for (const s of j.scope) {
      if (reason) break;
      const why = scopeRejection(s, root);
      if (why) reason = why + ': ' + scrubText(s);
    }
    if (!reason) {
      for (const s of [j.title, j.detail]) {
        const locked = lockedRuleFor(s);
        if (locked) { reason = 'touches a locked area (' + locked + ')'; break; }
      }
    }
    if (reason) {
      if (rejected.length >= MAX_REJECTED_JOBS) { droppedRejected += 1; continue; }
      rejected.push({ title, scope: j.scope.map(scrubText), reason: scrubText(reason) });
      continue;
    }
    if (jobs.length >= MAX_JOBS) { droppedOverLimit += 1; continue; }
    jobs.push({
      n: jobs.length + 1,
      title, detail,
      scope: [...new Set(j.scope.map((s) => canonical(s).value as string))],
    });
  }
  return droppedRejected > 0 ? { jobs, rejected, droppedOverLimit, droppedRejected } : { jobs, rejected, droppedOverLimit };
}

/** Revalidates a stored proposal, for Keep and for future consumers. */
export function storedJobsStillSafe(jobs: unknown, root: string = appRoot()): boolean {
  try {
    if (!Array.isArray(jobs) || jobs.length === 0 || jobs.length > MAX_JOBS) return false;
    const plain = jobs.map((j) => {
      const o = j as Record<string, unknown>;
      return { title: o.title, detail: o.detail, scope: o.scope };
    });
    const v = validateSplit({ jobs: plain }, root);
    if (v.rejected.length || v.jobs.length !== jobs.length) return false;
    return v.jobs.every((j, i) => JSON.stringify(j.scope) === JSON.stringify(plain[i].scope));
  } catch {
    return false;
  }
}

/** Parses plain JSON or one fenced JSON block. Never evaluates it. */

export function parseModelJson(reply: string): unknown {
  const text = reply.trim();
  try { return JSON.parse(text); } catch { /* try a fenced block */ }
  if (text.startsWith(FENCE)) {
    const nl = text.indexOf('\n');
    const head = nl < 0 ? '' : text.slice(0, nl).trim();
    if ((head === FENCE || head.toLowerCase() === FENCE + 'json') && text.endsWith(FENCE) && text.length >= nl + 1 + FENCE.length) {
      try { return JSON.parse(text.slice(nl + 1, text.length - FENCE.length)); } catch { /* fixed error below */ }
    }
  }
  throw new Error('the model reply was not JSON');
}

const FENCE = String.fromCharCode(96, 96, 96);
