// shotPlan — WHICH FRAMES THE REGRESSION CAPTURE TAKES, AND HOW TWO SETS ARE COMPARED (quality pass 8, plan #56).
//
// The plan of a capture (modes x viewports x camera angles), the file names, the manifest a capture writes beside its
// frames, the camera's orbit, and the verdict of a set against the last approved one. scripts/qa/capture-shots.mts and
// scripts/qa/diff-shots.mts do the browser and the files; everything they decide is decided here.
//
// Pure: no file, no browser.

export interface Viewport { id: string; width: number; height: number; deviceScaleFactor: number; phone: boolean }

/** Plan #56's two sizes. assumption: device scale 1 on both, so a frame is exactly 1280x800 / 390x844 pixels (a phone's
 *  real DPR 3 would triple the files and the diff time; the look bars are judged at the plan's stated sizes). The phone
 *  viewport is touch + mobile, so the harness picks the mobile tier the way a phone does. */
export const VIEWPORTS: readonly Viewport[] = [
  { id: 'desktop', width: 1280, height: 800, deviceScaleFactor: 1, phone: false },
  { id: 'phone', width: 390, height: 844, deviceScaleFactor: 1, phone: true },
];

/** assumption: the camera angles. 0 is the FIXED shot (the mode's own camera, untouched); the others ROTATE the camera
 *  about the point it looks at, by this many degrees round the vertical axis. Four quarter turns see every side. */
export const DEFAULT_ANGLES: readonly number[] = [0, 90, 180, 270];

export interface ShotSpec { mode: string; viewport: string; angle: number; file: string }

const safe = (s: string) => s.replace(/[^a-z0-9_-]/gi, '-');

/** Pure: a frame's file name. Stable: the diff pairs frames by it. */
export function shotFile(mode: string, viewport: string, angle: number): string {
  const a = ((Math.round(angle) % 360) + 360) % 360;
  return `${safe(mode)}__${safe(viewport)}__a${String(a).padStart(3, '0')}.png`;
}

/** Pure: every frame of a capture, modes outermost (one page load serves a mode's angles). */
export function planShots(modes: readonly string[], viewports: readonly Viewport[] = VIEWPORTS, angles: readonly number[] = DEFAULT_ANGLES): ShotSpec[] {
  const out: ShotSpec[] = [];
  const seen = new Set<string>();
  for (const mode of modes) for (const v of viewports) for (const angle of angles) {
    const file = shotFile(mode, v.id, angle);
    if (seen.has(file)) throw new Error(`shotPlan: two frames would be written to ${file}`);
    seen.add(file);
    out.push({ mode, viewport: v.id, angle, file });
  }
  return out;
}

/** Pure: the route of a mode's page. `{mode}` in the template is replaced; the base URL's trailing slash is dropped. */
export function shotUrl(baseUrl: string, routeTemplate: string, mode: string): string {
  if (!/^https?:\/\//.test(baseUrl)) throw new Error(`shotPlan: the base URL must start with http:// or https:// (got "${baseUrl}")`);
  if (!routeTemplate.includes('{mode}')) throw new Error('shotPlan: the route template needs {mode}');
  return baseUrl.replace(/\/+$/, '') + '/' + routeTemplate.replace(/^\/+/, '').replace('{mode}', encodeURIComponent(mode));
}

/** Pure: a dated folder name, `2026-12-22` or `2026-12-22-<tag>`. The date is passed in (a script reads the clock once). */
export function datedFolder(date: Date, tag = ''): string {
  const d = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return tag ? `${d}-${safe(tag)}` : d;
}

export interface Vec3 { x: number; y: number; z: number }

/** Pure: the camera's position after turning `deg` round the vertical axis through `target` (height and distance kept). */
export function orbit(position: Vec3, target: Vec3, deg: number): Vec3 {
  const r = (deg * Math.PI) / 180;
  const dx = position.x - target.x, dz = position.z - target.z;
  const c = Math.cos(r), s = Math.sin(r);
  return { x: target.x + dx * c - dz * s, y: position.y, z: target.z + dx * s + dz * c };
}

// ── the manifest ───────────────────────────────────────────────────────────────────────────────────────────────────────────
export type ShotStatus =
  | 'ok'
  /** The page never reached play, or threw: no frame. */
  | 'failed'
  /** The page gave the capture no scene to turn the camera in (no agent bridge): only the fixed shot exists. */
  | 'no-rotate';

export interface ShotEntry extends ShotSpec { status: ShotStatus; sha256?: string; width?: number; height?: number; note?: string }

export interface ShotManifest {
  version: 1;
  createdAt: string;
  baseUrl: string;
  route: string;
  seed: number;
  /** What the capture was of: a commit, a phase, anything the person running it typed. Never read by the diff. */
  label: string;
  shots: ShotEntry[];
}

export function isShotManifest(x: unknown): x is ShotManifest {
  const m = x as ShotManifest | null;
  return !!m && m.version === 1 && Array.isArray(m.shots) && m.shots.every((s) => typeof s.file === 'string' && typeof s.status === 'string');
}

export type PairState =
  /** In both sets, both frames taken: diff them. */
  | 'compare'
  /** Approved has it, the new set does not (not planned, or it failed): a regression until explained. */
  | 'missing'
  /** The new set has a frame the approved set never had: nothing to compare with; a human approves it. */
  | 'unapproved';

export interface ShotPair { file: string; state: PairState; note?: string }

/** Pure: how the new set lines up with the approved one, by file name. */
export function pairShots(approved: ShotManifest, current: ShotManifest): ShotPair[] {
  const okA = new Map(approved.shots.filter((s) => s.status === 'ok').map((s) => [s.file, s]));
  const cur = new Map(current.shots.map((s) => [s.file, s]));
  const out: ShotPair[] = [];
  for (const file of okA.keys()) {
    const c = cur.get(file);
    if (!c) out.push({ file, state: 'missing', note: 'not in the new set' });
    else if (c.status !== 'ok') out.push({ file, state: 'missing', note: `new set: ${c.status}${c.note ? ` (${c.note})` : ''}` });
    else out.push({ file, state: 'compare' });
  }
  for (const s of current.shots) if (s.status === 'ok' && !okA.has(s.file)) out.push({ file: s.file, state: 'unapproved' });
  return out.sort((p, q) => p.file.localeCompare(q.file));
}

export interface FrameOutcome { file: string; state: PairState; pass: boolean | null; changedShare?: number; note?: string }

export interface SetVerdict {
  /** 'pass': every approved frame was retaken and is inside the threshold, and nothing new is waiting.
   *  'review': nothing failed, but frames with no approved twin wait for a human. 'fail': a frame changed or went missing. */
  verdict: 'pass' | 'review' | 'fail';
  compared: number;
  changed: string[];
  missing: string[];
  unapproved: string[];
}

/** Pure: the set's verdict from each frame's outcome. An empty comparison is never a pass. */
export function setVerdict(outcomes: readonly FrameOutcome[]): SetVerdict {
  const compared = outcomes.filter((o) => o.state === 'compare');
  const changed = compared.filter((o) => o.pass !== true).map((o) => o.file);
  const missing = outcomes.filter((o) => o.state === 'missing').map((o) => o.file);
  const unapproved = outcomes.filter((o) => o.state === 'unapproved').map((o) => o.file);
  const verdict = changed.length || missing.length ? 'fail' : unapproved.length || compared.length === 0 ? 'review' : 'pass';
  return { verdict, compared: compared.length, changed, missing, unapproved };
}
