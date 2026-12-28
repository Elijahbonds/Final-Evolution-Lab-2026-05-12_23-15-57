// exportClip — THE FILE. A captured clip is the rig's pose keys (lib/babylon/anim/poseClip.ts PoseKey, the format
// lib/babylon/anim/mocapClip.ts builds from) with what a capture must carry beside them: the credit, the consent note,
// the readings it passed, and a switch that is OFF.
//
// It will not build a file without a consent note that names who is in the video, says they agreed and when, that they
// are an adult, and that the video is the owner's own or was filmed for this. It will not build one for a clip the gate
// refused. An exported clip is wired into nothing: no mode and no exercise reads data/captured-clips until the owner
// picks a clip and someone wires it, in a change of its own.
//
// NUMBERS AND SHORT TEXT ONLY: never a picture, never a landmark, never the video's name or path.
import type { PoseKey } from '@/lib/babylon/anim/poseClip';
import type { Fidelity } from './fidelity';
import type { GateResult } from './gate';
import type { GuideFacts } from './guide';
import type { DraftClip, RootKey } from './toClip';

export const CAPTURED_CLIP_VERSION = 1 as const;
/** Where exported clips land, from FEL-full-app/. Nothing imports this folder. */
export const CAPTURED_CLIP_DIR = 'data/captured-clips';
/** The licence label, one of lib/credits/credits.ts FIRST_PARTY_LICENCES (the test holds it there). */
export const CAPTURE_LICENCE = "Owner's own capture";

export interface ConsentNote {
  /** Who is in the video (a name or a role the owner will recognise: "the owner", "Coach A"). */
  who: string;
  /** They agreed to their movement being used in the game. */
  agreed: boolean;
  /** They are 18 or over. */
  adult: boolean;
  /** The video is the owner's own, or was filmed for this with the person's agreement. Never someone else's video. */
  ownFootage: boolean;
  /** The day they agreed, YYYY-MM-DD. */
  date: string;
}
export interface CapturedClipFile {
  v: typeof CAPTURED_CLIP_VERSION;
  name: string; move: string; kind: DraftClip['kind']; duration: number; mirrored: boolean;
  /** Off until the owner picks the clip. Nothing reads this file while it is false, and nothing reads the folder at all yet. */
  enabled: false;
  credit: { licence: typeof CAPTURE_LICENCE; by: string };
  consent: ConsentNote;
  source: { view: 'single'; fps: number; standingPx: number; seconds: number; window: [number, number] };
  quality: { fidelityMean: number; fidelityP95: number; bodiesRead: string[] };
  poseKeys: PoseKey[];
  root: RootKey[];
  weak: [number, number][];
  createdAt: string;
}

export function consentErrors(c: Partial<ConsentNote> | undefined): string[] {
  const out: string[] = [];
  if (!c) return ['A consent note is needed: who is in the video, that they agreed, that they are an adult, and the date.'];
  if (!c.who || !c.who.trim()) out.push('Say who is in the video.');
  if (c.agreed !== true) out.push('The person in the video has to have agreed to their movement being used.');
  if (c.adult !== true) out.push('Only adults. A video of anyone under 18 is not used.');
  if (c.ownFootage !== true) out.push("Only the owner's own video, or one filmed for this. Never someone else's video.");
  if (!c.date || !/^\d{4}-\d{2}-\d{2}$/.test(c.date) || Number.isNaN(Date.parse(c.date))) out.push('Give the day they agreed as YYYY-MM-DD.');
  return out;
}
export const slug = (s: string): string => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48);

export interface ExportInput {
  move: string; clip: DraftClip; gate: GateResult; fidelity: Fidelity; facts: GuideFacts; bodiesRead: string[];
  consent?: Partial<ConsentNote>; by?: string; now?: Date;
}
export type ExportResult = { ok: true; path: string; file: CapturedClipFile } | { ok: false; reasons: string[] };

/** The file, or every reason there is none. */
export function buildCapturedClip(i: ExportInput): ExportResult {
  const reasons = [...i.gate.reasons, ...consentErrors(i.consent)];
  const name = slug(i.move);
  if (!name) reasons.push('Give the move a name.');
  if (!i.gate.ok && !i.gate.reasons.length) reasons.push('The clip did not pass its checks.');
  if (reasons.length) return { ok: false, reasons };
  const c = i.consent as ConsentNote;
  const file: CapturedClipFile = {
    v: CAPTURED_CLIP_VERSION, name: `cap_${name}${i.clip.mirrored ? '_mirror' : ''}`, move: i.move.trim(), kind: i.clip.kind, duration: i.clip.duration, mirrored: i.clip.mirrored,
    enabled: false,
    credit: { licence: CAPTURE_LICENCE, by: (i.by ?? 'Recorded by the owner').trim() },
    consent: { who: c.who.trim(), agreed: true, adult: true, ownFootage: true, date: c.date },
    source: { view: 'single', fps: i.facts.uniqueFps, standingPx: i.facts.standingPx, seconds: i.facts.seconds, window: i.clip.window },
    quality: { fidelityMean: i.fidelity.mean, fidelityP95: i.fidelity.p95, bodiesRead: i.bodiesRead },
    poseKeys: i.clip.keys, root: i.clip.root, weak: i.clip.weak,
    createdAt: (i.now ?? new Date()).toISOString().slice(0, 10),
  };
  return { ok: true, path: `${CAPTURED_CLIP_DIR}/${file.name}.json`, file };
}
