// THE OUTFIT VALIDATOR: what an outfit must be before it may sit on a shelf, and what it may cost. Pure, so the unit tests, the CI
// suite (scripts/outfit-tests.ts) and the intake command (`npx tsx scripts/outfit-validate.ts <file.glb>`, docs/OUTFITS.md §5) all
// apply the same rules. A FAILED CHECK IS A FINDING about the outfit, never a reason to raise a ceiling here.
import { CLOTH_KINDS, MAX_CLOTHES, MAX_CLOTHES_PER_KIND, PART_BONES, PART_SHAPES, isSwingShape, kindOfStyle } from '../creator/look/doc';
import { LAYERED_TRIS, OUTFIT_CEILING } from './registry';
import { OUTFIT_CHANNELS, OUTFIT_FAMILIES, type OutfitBudget, type OutfitDef, type OutfitFit } from './types';

const HEX6 = /^#[0-9a-fA-F]{6}$/;
/** Hung pieces an outfit may add (the player's own budget is 64 parts; an outfit must leave most of it). NEW 2026-12-26. */
export const MAX_OUTFIT_PARTS = 8;
/** Swinging pieces an outfit may add: each is its own small chain, simulated every frame. NEW 2026-12-26. */
export const MAX_OUTFIT_SWING = 3;
export const PLACEHOLDER = '[PLACEHOLDER]';

/** What the rig measured for one outfit on one body and tier (scripts/probes/outfits/jobs/sheet.ts → lib/outfits/measured.json):
 *  the cost ON TOP OF the bare body, the same way the budget is written. */
export interface OutfitMeasure { tris: number; draws: number; textureMB: number; skinShown?: number }
export type MeasuredOutfits = Record<string, Partial<Record<'male' | 'female', Partial<Record<'desktop' | 'mobile', OutfitMeasure>>>>>;

function fitIssues(o: OutfitDef, body: string, fit: OutfitFit): string[] {
  const out: string[] = [];
  const say = (m: string): void => { out.push(`${o.id} (${body}): ${m}`); };
  if (fit.kind === 'built') {
    if (!fit.pieces.length) say('a built set needs at least one piece');
    if (fit.pieces.length > MAX_CLOTHES) say(`${fit.pieces.length} pieces, the builder takes ${MAX_CLOTHES}`);
    for (const k of CLOTH_KINDS) { const n = fit.pieces.filter((p) => p.kind === k).length; if (n > MAX_CLOTHES_PER_KIND[k]) say(`${n} ${k} pieces, the builder takes ${MAX_CLOTHES_PER_KIND[k]}`); }
    for (const p of fit.pieces) {
      if (kindOfStyle(p.style) !== p.kind) say(`style ${p.style} is not a ${p.kind}`);
      for (const c of [p.colour, p.colour2]) if (c && !(OUTFIT_CHANNELS as readonly string[]).includes(c)) say(`colour ${c} is not a channel`);
      if (p.fit !== undefined && !(p.fit >= 0 && p.fit <= 1)) say(`fit ${p.fit} is outside 0..1`);
    }
    const hung = [...(fit.parts ?? []), ...(fit.swing ?? [])];
    const cost = hung.reduce((s, p) => s + (p.mirror ? 2 : 1), 0);
    if (cost > MAX_OUTFIT_PARTS) say(`${cost} hung pieces, an outfit may add ${MAX_OUTFIT_PARTS}`);
    for (const p of hung) {
      if (!(PART_SHAPES as readonly string[]).includes(p.shape)) say(`part shape ${p.shape} does not exist`);
      if (!(PART_BONES as readonly string[]).includes(p.bone)) say(`part bone ${p.bone} is not one of the 22`);
      if (!(OUTFIT_CHANNELS as readonly string[]).includes(p.colour)) say(`part colour ${p.colour} is not a channel`);
    }
    const sw = (fit.swing ?? []).reduce((s, p) => s + (p.mirror ? 2 : 1), 0);
    if (sw > MAX_OUTFIT_SWING) say(`${sw} swinging pieces, an outfit may add ${MAX_OUTFIT_SWING}`);
    for (const p of fit.swing ?? []) { if (!isSwingShape(p.shape)) say(`${p.shape} cannot swing (capeStrip, strand, tailSeg can)`); if (!(p.swing! > 0)) say('a swinging piece needs swing > 0'); }
    for (const p of fit.parts ?? []) if (p.swing) say('a piece that swings belongs in `swing`, which ships behind closet.outfitSwing');
    if (fit.art) for (const u of [fit.art.url, fit.art.mobileUrl]) if (!new RegExp(`^/models/outfits/${o.id}/${o.id}-${body}(\\.mobile)?\\.glb$`).test(u)) say(`tailored file ${u} is not /models/outfits/${o.id}/${o.id}-${body}[.mobile].glb`);
  } else if (fit.kind === 'finished') {
    for (const u of [fit.url, fit.mobileUrl]) if (!/^\/models\/players\/[a-z0-9-]+\/[a-z0-9.-]+\.glb$/.test(u)) say(`file ${u} is not under /models/players/<id>/`);
    if (!fit.modes.length || !fit.knob) say('a finished set names the modes it may be worn in and its knob');
  } else if (!Object.keys(fit.equipped).length) say('a kit set names at least one item');
  return out;
}

const within = (b: OutfitBudget, cap: OutfitBudget): string[] => (['tris', 'draws', 'textureMB'] as const).filter((k) => b[k] > cap[k]).map((k) => `${k} ${b[k]} > ${cap[k]}`);

/** Every rule that needs no file and no browser. Empty = the definition is sound. */
export function validateOutfit(o: OutfitDef): string[] {
  const out: string[] = [];
  const say = (m: string): void => { out.push(`${o.id}: ${m}`); };
  if (!/^[a-z][a-z0-9_]{2,31}$/.test(o.id)) say('id must be lower case letters, digits and _ (3 to 32)');
  if (!/^[a-z0-9]{2}$/.test(o.code)) say('code must be two characters [a-z0-9]');
  if (!(OUTFIT_FAMILIES as readonly string[]).includes(o.family)) say(`family ${o.family} does not exist`);
  if (!o.name.trim()) say('no name');
  for (const c of OUTFIT_CHANNELS) if (!HEX6.test(o.colours[c] ?? '')) say(`colour ${c} is not #RRGGBB`);
  if (!o.trims.length) say('needs at least one trim option');
  if (new Set(o.trims.map((t) => t.id)).size !== o.trims.length) say('trim ids repeat');
  if (o.trims.length > 36) say('more than 36 trims (the trim is one character of a piece id)');
  out.push(...fitIssues(o, 'male', o.fits.male));
  if (o.fits.female) out.push(...fitIssues(o, 'female', o.fits.female));
  if (o.fits.female && o.fits.female.kind !== o.fits.male.kind) say('the female fit is made another way than the male one');
  // the outfit's own budget against the art brief's ceilings
  const layered = o.fits.male.kind === 'built' && o.fits.male.pieces.length > 3;
  for (const tier of ['desktop', 'mobile'] as const) {
    const cap = { ...OUTFIT_CEILING[tier] } as OutfitBudget;
    if (layered && tier === 'desktop') cap.tris = LAYERED_TRIS;
    if (o.fits.male.kind === 'kit') cap.draws = 5;   // today's kit is five draws (top, shorts, shoe, sock, sole); it is the control, not a target
    for (const m of within(o.budget[tier], cap)) say(`${tier} budget over the art brief's ceiling: ${m}`);
  }
  if (o.budget.mobile.tris > o.budget.desktop.tris) say('the phone budget is above the desktop one');
  return out;
}

/** The registry as a whole: unique ids and codes, every family has a shelf, and each outfit's own rules. */
export function validateRegistry(outfits: readonly OutfitDef[]): string[] {
  const out = outfits.flatMap(validateOutfit);
  for (const key of ['id', 'code'] as const) { const seen = new Set<string>(); for (const o of outfits) { if (seen.has(o[key])) out.push(`${o.id}: ${key} ${o[key]} is used twice`); seen.add(o[key]); } }
  for (const f of OUTFIT_FAMILIES) if (!outfits.some((o) => o.family === f && o.offered)) out.push(`family ${f} has no outfit on its shelf`);
  return out;
}

/** The measured cost against the outfit's budget. `skinShown` (the clipping probe: skin pixels drawn where a covering piece is,
 *  as a share of the picture) is reported by the suite, with its ceiling there. */
export function overBudget(o: OutfitDef, m: MeasuredOutfits): string[] {
  const out: string[] = [];
  for (const body of ['male', 'female'] as const) for (const tier of ['desktop', 'mobile'] as const) {
    const got = m[o.id]?.[body]?.[tier];
    if (!got) continue;
    for (const k of ['tris', 'draws', 'textureMB'] as const) if (got[k] > o.budget[tier][k]) out.push(`${o.id} (${body}, ${tier}): measured ${k} ${got[k]} > budget ${o.budget[tier][k]}`);
  }
  return out;
}

/** The names the owner has not approved yet. */
export const placeholderNames = (outfits: readonly OutfitDef[]): string[] => outfits.filter((o) => o.name.startsWith(PLACEHOLDER)).map((o) => `${o.id}: ${o.name}`);
