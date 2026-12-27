// THE LOOK THAT IS NOT ALLOWED TO LEAVE THE DEVICE (2026-10-01).
//
// Under 18, and an adult who has not opted in to saving numbers, the editor still has to show what they
// built. That copy lives in localStorage under one key. The server copy is whatever lookPrivacy allowed
// through. On load, the local copy wins for the fields the server was not allowed to keep.
//
// The storage helpers no-op when there is no window, so a test can run the merge without a browser.

import { defaultFace, sanitizeJersey, type FaceConfig, type JerseyConfig } from '../closet/wearable-catalog';
import { APPEARANCE } from './schema/appearance';
import type { RowValue } from './editor/rowState';
import { emptyCreatorDoc, type CreatorDoc } from './look/doc';
import { pickHair } from './look/hair';
import { readSlots } from './look/slots';

export const LOCAL_LOOK_KEY = 'fel.myplayer.look.v1';
export const LOCAL_CONSENT_KEY = 'fel.myplayer.consent.v1';

export interface StoredLook {
  face?: FaceConfig;
  heightScale?: number;
  buildScale?: number;
  /** Closet item ids. Purchase inventory is not stored here. */
  equipped?: Record<string, string | null>;
  jersey?: JerseyConfig;
  animations?: Record<string, string | null>;
  /** Creator display values for the worn slots, so the editor can refill without reversing ids. */
  gear?: Record<string, RowValue>;
  accessories?: Record<string, RowValue>;
  appearance?: Record<string, string | number>;
  plate?: string;
}

const WORN_GEAR = ['headwear', 'tops', 'shorts', 'shoes'] as const;

export interface StoredConsent {
  saveLookNumbers: boolean;
  modelTraining: boolean;
}

export const CONSENT_OFF: StoredConsent = { saveLookNumbers: false, modelTraining: false };

/** Appearance rows from a face, so a device-only look can refill the editor. Percents, matching the rows. */
export function appearanceFromFace(face: FaceConfig): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  const src = face as unknown as Record<string, unknown>;
  for (const row of APPEARANCE.rows) {
    if (row.kind === 'rated') {
      const w = face.sliders?.[row.id];
      if (typeof w === 'number' && Number.isFinite(w)) out[row.id] = Math.round(w * 100);
      continue;
    }
    const v = src[row.id];
    if (typeof v === 'string') out[row.id] = v;
  }
  return out;
}

/** Local face and frame win wherever the server was not allowed to keep them. */
export function mergeLocalLook(
  serverFace: FaceConfig,
  serverFrame: { heightScale?: number; buildScale?: number },
  local: StoredLook | null,
  hold: { uploadFace: boolean; uploadNumbers: boolean },
): { face: FaceConfig; heightScale?: number; buildScale?: number } {
  const face: FaceConfig = { ...serverFace };
  let heightScale = serverFrame.heightScale;
  let buildScale = serverFrame.buildScale;
  if (!local) return { face, heightScale, buildScale };
  if (!hold.uploadFace && local.face) {
    return {
      face: { ...local.face },
      heightScale: local.heightScale ?? heightScale,
      buildScale: local.buildScale ?? buildScale,
    };
  }
  if (!hold.uploadNumbers) {
    if (local.face?.sliders) face.sliders = { ...local.face.sliders };
    if (typeof local.heightScale === 'number') heightScale = local.heightScale;
    if (typeof local.buildScale === 'number') buildScale = local.buildScale;
  }
  return { face, heightScale, buildScale };
}

/** What the creator writes beside the server save, including the parts a minor is not allowed to upload. */
export function creatorDeviceLook(
  values: Record<string, Record<string, RowValue> | undefined>,
  plate: string,
  prev: StoredLook | null,
  face?: FaceConfig,
): StoredLook {
  const gear: Record<string, RowValue> = {};
  for (const id of WORN_GEAR) {
    const v = values.gear?.[id];
    if (v !== undefined) gear[id] = v;
  }
  const animations: Record<string, string | null> = {};
  for (const [k, v] of Object.entries(values.animations ?? {})) {
    animations[k] = v === null || typeof v === 'string' ? v : null;
  }
  const height = values.vitals?.heightScale;
  const build = values.vitals?.buildScale;
  const number = values.vitals?.jerseyNumber;
  return {
    ...(prev ?? {}),
    ...(face ? { face } : {}),
    appearance: values.appearance
      ? Object.fromEntries(Object.entries(values.appearance).filter(([, v]) => typeof v === 'string' || typeof v === 'number')) as Record<string, string | number>
      : prev?.appearance,
    heightScale: typeof height === 'number' ? height : prev?.heightScale,
    buildScale: typeof build === 'number' ? build : prev?.buildScale,
    gear: { ...(prev?.gear ?? {}), ...gear },
    accessories: { ...(prev?.accessories ?? {}), ...(values.accessories ?? {}) },
    animations: { ...(prev?.animations ?? {}), ...animations },
    jersey: sanitizeJersey({ number: typeof number === 'number' ? number : prev?.jersey?.number ?? 0, name: plate || prev?.jersey?.name || '' }),
    plate,
  };
}

type Values = Record<string, Record<string, RowValue> | undefined>;

/** The Athlete Creator's screen at one moment. `face` is the whole face its Appearance rows make (previewBinding.bindFace); `picked`: the player chose the
 *  hair style, which the style every account is born with cannot tell by itself (look/hair.ts pickHair). */
export interface CreatorScreen { values: Values; plate: string; face: FaceConfig; picked?: boolean }

type Raw = Record<string, unknown>;
const isRaw = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
/** The rows of a section that differ between two moments. */
const changed = (was: Record<string, RowValue> | undefined, now: Record<string, RowValue> | undefined): Record<string, RowValue> =>
  Object.fromEntries(Object.entries(now ?? {}).filter(([k, v]) => v !== undefined && !same(v, was?.[k])));

/**
 * What the Athlete Creator may change in the look this device keeps: the rows the player changed between `was` and `now`,
 * and nothing else (lane/look-keep, 2026-12-25). For anyone who is not a verified adult this copy is the only one, and it
 * holds far more than this page shows: several characters, clothes, parts, paint, tattoos, sculpted shapes. The page used
 * to write the plain face it rebuilds from its own rows over all of that, as soon as it had opened.
 *
 * A face row goes to the character being played, in both places it is kept (the face's top level and its slot).
 * Returns `prev` itself when nothing changed, so a caller can tell there is nothing to write.
 */
export function editDeviceLook(prev: StoredLook | null, was: CreatorScreen, now: CreatorScreen): StoredLook {
  const first = now.picked ? markFace(now.face as unknown as Raw, now.face.hairStyle) as unknown as FaceConfig : now.face;
  if (!prev) return creatorDeviceLook(now.values, now.plate, null, first);
  const next: StoredLook = { ...prev };
  const a = was.face as unknown as Raw, b = now.face as unknown as Raw;
  const rows: Raw = {};
  for (const k of Object.keys(b)) if (k !== 'sliders' && !same(a[k], b[k])) rows[k] = b[k];
  const from = was.face.sliders ?? {}, to = now.face.sliders ?? {};
  const slid = [...new Set([...Object.keys(from), ...Object.keys(to)])].filter((k) => from[k] !== to[k]);
  const style = 'hairStyle' in rows || !!now.picked !== !!was.picked ? now.face.hairStyle : null;
  if (Object.keys(rows).length || slid.length || style) {
    next.face = prev.face ? editFace(prev.face as unknown as Raw, rows, slid, to, style) : first;
    const shown = changed(was.values.appearance, now.values.appearance);
    if (Object.keys(shown).length) next.appearance = { ...(prev.appearance ?? {}), ...shown } as Record<string, string | number>;
  }
  for (const key of ['gear', 'accessories', 'animations'] as const) {
    const d = changed(was.values[key], now.values[key]);
    if (key === 'gear') for (const k of Object.keys(d)) if (!(WORN_GEAR as readonly string[]).includes(k)) delete d[k];
    if (key === 'animations') for (const k of Object.keys(d)) if (typeof d[k] !== 'string') d[k] = null;
    if (Object.keys(d).length) (next as Raw)[key] = { ...(prev[key] ?? {}), ...d };
  }
  const v = changed(was.values.vitals, now.values.vitals);
  if (typeof v.heightScale === 'number') next.heightScale = v.heightScale;
  if (typeof v.buildScale === 'number') next.buildScale = v.buildScale;
  const plated = now.plate !== was.plate;
  if (plated) next.plate = now.plate;
  if (plated || typeof v.jerseyNumber === 'number') {
    next.jersey = sanitizeJersey({
      number: typeof v.jerseyNumber === 'number' ? v.jerseyNumber : prev.jersey?.number ?? 0,
      name: (plated && now.plate) || prev.jersey?.name || '',
    });
  }
  return same(next, prev) ? prev : next;
}

/** A chosen hair style's mark on a Creator doc; the doc as it was when there is nothing to mark. */
const markDoc = (doc: unknown, style: string): unknown => { const d = (isRaw(doc) ? doc : emptyCreatorDoc()) as CreatorDoc, m = pickHair(d, style); return m === d ? doc : m; };
const markFace = (face: Raw, style: string): Raw => { const creator = markDoc(face.creator, style); return creator === face.creator ? face : { ...face, creator }; };

/** The changed rows put into a stored face: its top level, and the slot it names as the one being played. */
function editFace(face: Raw, rows: Raw, slid: readonly string[], to: Partial<Record<string, number>>, style: string | null): FaceConfig {
  const slide = (o: Raw): Raw => {
    if (!slid.length) return o;
    const s: Raw = { ...(isRaw(o.sliders) ? o.sliders : {}) };
    for (const k of slid) if (to[k] === undefined) delete s[k]; else s[k] = to[k];
    const { sliders: _old, ...rest } = o; void _old;
    return Object.keys(s).length ? { ...rest, sliders: s } : rest;
  };
  const mark = (o: Raw): Raw => (style ? markFace(o, style) : o);
  const out = mark(slide({ ...face, ...rows }));
  if (Array.isArray(face.creatorSlots)) {
    // a character saved before slots were whole takes what it lacks from the face beside it: it is filled in first, or this edit would show on it too
    const slots = (face.creatorSlots.every((s) => isRaw(s) && isRaw(s.base)) ? face.creatorSlots : readSlots(face)) as Raw[];
    out.creatorSlots = slots.map((s) => (s.id === face.activeSlot ? slide({ ...s, base: { ...(isRaw(s.base) ? s.base : {}), ...rows }, ...(style ? { doc: markDoc(s.doc, style) } : {}) }) : s));
  }
  return out as unknown as FaceConfig;
}

/**
 * Refill the editor from the device for everything the server was not allowed to keep.
 * A minor's face, worn items, plate, animations, and height/build all come from here.
 */
export function overlayDeviceLook(
  values: Values,
  plate: string,
  local: StoredLook | null,
  hold: { uploadLook: boolean; uploadFace: boolean; uploadNumbers: boolean },
): { values: Values; plate: string } {
  if (!local) return { values, plate };
  const next: Values = { ...values };
  if (!hold.uploadLook) {
    // the face is what the player wears; `appearance` is only this page's own copy of it, and the Closet does not keep that one up to date
    if (local.face) next.appearance = appearanceFromFace(local.face);
    else if (local.appearance) next.appearance = { ...local.appearance };
    if (local.animations) next.animations = { ...(next.animations ?? {}), ...local.animations };
    if (local.gear) next.gear = { ...(next.gear ?? {}), ...local.gear };
    if (local.accessories) next.accessories = { ...(next.accessories ?? {}), ...local.accessories };
    next.vitals = { ...(next.vitals ?? {}) };
    if (typeof local.heightScale === 'number') next.vitals.heightScale = local.heightScale;
    if (typeof local.buildScale === 'number') next.vitals.buildScale = local.buildScale;
    if (local.jersey) next.vitals.jerseyNumber = local.jersey.number;
    return { values: next, plate: local.plate ?? local.jersey?.name ?? plate };
  }
  if (!hold.uploadFace && local.face) next.appearance = appearanceFromFace(local.face);
  if (!hold.uploadNumbers) {
    if (local.face?.sliders) {
      // the numbers only: hair, skin and the rest are the server's, and the device may still hold another character's
      const numbers = Object.entries(appearanceFromFace(local.face)).filter(([, v]) => typeof v === 'number');
      next.appearance = { ...(next.appearance ?? {}), ...Object.fromEntries(numbers) };
    }
    next.vitals = { ...(next.vitals ?? {}) };
    if (typeof local.heightScale === 'number') next.vitals.heightScale = local.heightScale;
    if (typeof local.buildScale === 'number') next.vitals.buildScale = local.buildScale;
  }
  return { values: next, plate };
}

export function readLocalLook(): StoredLook | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_LOOK_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as StoredLook;
    return v && typeof v === 'object' ? v : null;
  } catch { return null; }
}

export function writeLocalLook(look: StoredLook): void {
  if (typeof window === 'undefined') return;
  try { window.localStorage.setItem(LOCAL_LOOK_KEY, JSON.stringify(look)); } catch { /* private mode */ }
}

/** The face a new account starts with, untouched: no other value, no slider, nothing added in the Studio. */
function startingFace(face: Record<string, unknown> | undefined | null): boolean {
  if (!face) return true;
  const d = face.creator as Record<string, unknown> | undefined, empty = emptyCreatorDoc() as unknown as Record<string, unknown>;
  return Object.entries(defaultFace()).every(([k, v]) => face[k] === undefined || face[k] === v)
    && Object.keys((face.sliders as object) ?? {}).length === 0
    && Object.entries(d ?? {}).every(([k, v]) => JSON.stringify(v) === JSON.stringify(empty[k]));
}
/** The account never saved a character (a row holds the catalog's face until a verified adult's first save, and a save always stores the character slots)
 *  while this device keeps one the player made: the Closet asks which to open. It never sends the device's by itself and never writes over it unasked. */
export function askForDeviceLook(account: unknown, local: StoredLook | null): boolean {
  const a = account as Record<string, unknown> | undefined | null, l = local?.face as unknown as Record<string, unknown> | undefined;
  if (!l || (a && a.creatorSlots !== undefined) || !startingFace(a)) return false;
  const slots = Array.isArray(l.creatorSlots) ? l.creatorSlots as Record<string, unknown>[] : [];
  return !startingFace(l) || slots.length > 1 || slots.some((s) => !startingFace({ ...((s?.base as object) ?? {}), sliders: s?.sliders, creator: s?.doc }) || !!s?.frame);
}

export function readConsent(): StoredConsent {
  if (typeof window === 'undefined') return { ...CONSENT_OFF };
  try {
    const raw = window.localStorage.getItem(LOCAL_CONSENT_KEY);
    if (!raw) return { ...CONSENT_OFF };
    const v = JSON.parse(raw) as Partial<StoredConsent>;
    const saveLookNumbers = v?.saveLookNumbers === true;
    return { saveLookNumbers, modelTraining: saveLookNumbers && v?.modelTraining === true };
  } catch { return { ...CONSENT_OFF }; }
}

export function writeConsent(c: StoredConsent): void {
  if (typeof window === 'undefined') return;
  const saveLookNumbers = c.saveLookNumbers === true;
  const next = { saveLookNumbers, modelTraining: saveLookNumbers && c.modelTraining === true };
  try { window.localStorage.setItem(LOCAL_CONSENT_KEY, JSON.stringify(next)); } catch { /* private mode */ }
}
