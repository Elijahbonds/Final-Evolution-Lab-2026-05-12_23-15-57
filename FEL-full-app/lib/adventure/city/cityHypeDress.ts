/**
 * WAVE 8 (docs/PASS-LEDGER.md, a loose end of pass 15) — HYPE DRESSING: the poster, the countdown and the banners at a venue
 * with a big game coming. Pass 15 made `hypeFlags()` (lib/hype) "for dressing to read" and nothing read it. This draws it with
 * kit pieces through cityKitProps.ts (the shared two prop meshes: vertex colour, no texture).
 *
 * THE SWITCHES. Drawn only when ALL of these hold:
 *   rep.hype AND rep.reputation   (lib/hype `hypeOn`: cityRepLink.ts calls `mountHypeDress` only then), and
 *   a dressing switch that mounts the kit (city.dressCrossroads, city.dressAll, or city.districtDressed with city.dressKit):
 *                                 this RIDES the kit (cityKitHost.ts). No kit mounted = nothing built, nothing polled, and
 *   the venue's own door is on    (the courts: the hoops doors; the Ring Hall and the stadium: the sports doors).
 * With `rep.hype` 0 (as shipped) nothing here runs: no rider is left, no flag is read, no mesh exists.
 *
 * WHAT YOU SEE AT A FLAGGED VENUE, beside its walk-up ring (never in it):
 *   poster      one sign board on a post. It has NO WORDS and no date (the kit has no text): a board and a colour band.
 *   countdown   one short lit lamp for each day to go (1 to 10), in rows of five out to one side of the ring, along the venue's front.
 *               Fewer each day; none on the day. This stands in for a number.
 *   banners     a pennant pole each side of the ring from "the city is buzzing"; two more on the day (not on a phone);
 *               in a quieter pair of colours for the week after (the thank-you banner).
 * By stage: posted = poster; building = poster + lamps; high = poster + lamps + banners; today = poster + banners; after =
 * banners in the after colours.
 *
 * STAND-INS, NOT FINAL ART, and nobody has seen them. A sign is edge-on from the side (kit boards do not turn; the board is
 * laid across the way you walk up). The kit's `string` piece is NOT used: it needs a wall on both sides and a venue's
 * forecourt has none. assumption: every size, offset and colour.
 * Pure apart from `mountHypeDress`. This file imports neither lib/hype nor lib/reputation (cityRepLink.ts hands the flags in).
 */
import type { Observer, Scene } from '@babylonjs/core';
import { CITY_RING_R } from './cityLayout';
import { cityDoorById, doorOn, type DoorsOn } from './cityDoors';
import { citySportsDoors } from './citySports';
import type { DressPiece, Pt } from './cityDressKit';
import { rideKitHost } from './cityKitHost';
import { acquireKitProps, type PropLayer, type PropRule } from './cityKitProps';

/** One venue's flags, as lib/hype `hypeFlags()` gives them (a structural copy: this file does not import lib/hype). */
export interface HypeDressFlag { place: string; stage: string; poster: boolean; countdown: number | null; banner: boolean }

export const HYPE_DRESS_PALETTE: Readonly<Record<string, string>> = {
  post: '#3A3F4A', board: '#1F2A44', band: '#FFC83D', lamp: '#FFD98A',
  bannerA: '#FFC83D', bannerB: '#E0453A', afterA: '#9CC7E8', afterB: '#E8E2CF',
};
// assumption: each of these (unseen).
/** The most countdown lamps (the hype lead-up is ten days). */
export const HYPE_LAMPS_MAX = 10;
/** The lamps: how many to a row, and the gap between lamps and between rows (m). */
export const HYPE_LAMPS_ROW = 5;
export const HYPE_LAMP_GAP_M = 0.7;
/** The first lamp row stands this far on the venue's side of the ring's middle (a ring can sit at a street's edge). */
export const HYPE_LAMP_BACK_M = 0.6;
/** On the day: how far outside the first pair the second pair of banner poles stands (m). */
export const HYPE_BANNER_GAP_M = 2.4;
/** How far beside the ring's edge the sign and the lamp row stand, and the banner poles (m). */
export const HYPE_SIDE_M = 1.6;
export const HYPE_BANNER_SIDE_M = 3.2;
/** How often the flags are read again (s; they change with the day or after a game), and how often the player's place is (s). */
export const HYPE_READ_EVERY_S = 30;
export const HYPE_SYNC_EVERY_S = 1;

const o = (dx: number, dz: number): Pt => ({ x: ['mid', dx], z: ['mid', dz] });

/** Where a venue's dressing hangs: its walk-up ring, and the unit direction AWAY from the venue (toward where you come from).
 *  Null when the venue's door is not on in this city (no ring to stand beside). */
export function venueAnchor(place: string, doors: DoorsOn): { ring: readonly [number, number]; out: readonly [number, number] } | null {
  const hoop = cityDoorById(place);
  const d = hoop ? (doorOn(hoop, doors) ? hoop : null) : citySportsDoors(doors).find((s) => s.id === place) ?? null;
  if (!d) return null;
  const dx = d.back[0] - d.ring[0], dz = d.back[1] - d.ring[1], L = Math.hypot(dx, dz);
  return L > 0.01 ? { ring: d.ring, out: [dx / L, dz / L] } : null;
}

/** The rules for one venue's flags (the most important first: the poster, then the countdown, then the banners). */
export function hypeVenueRules(f: HypeDressFlag, doors: DoorsOn): PropRule[] {
  const a = venueAnchor(f.place, doors);
  if (!a) return [];
  const [rx, rz] = a.ring, [ux, uz] = a.out, px = -uz, pz = ux;   // p: across the way you walk up (the sign one side, the lamps the other)
  const alongX = Math.abs(ux) > Math.abs(uz);   // you walk up along x: boards and flags are laid across it (along z)
  const side = CITY_RING_R + HYPE_SIDE_M, out: PropRule[] = [];
  if (f.poster) {
    const x = rx + px * side - ux * 0.6, z = rz + pz * side - uz * 0.6;
    const boardPiece: DressPiece = { kind: 'sign', spots: { at: o(0, 0) }, post: { t: 0.16, h: 3 }, board: alongX ? { w: 0.1, t: 1.5, y0: 1.7, y1: 2.9 } : { w: 1.5, t: 0.1, y0: 1.7, y1: 2.9 }, band: { h: 0.18 }, cols: { post: 'post', board: 'board', band: 'band' } };
    out.push({ at: [x, z], piece: boardPiece });
  }
  const n = f.countdown === null || !Number.isFinite(f.countdown) ? 0 : Math.max(0, Math.min(HYPE_LAMPS_MAX, Math.floor(f.countdown)));
  // rows of HYPE_LAMPS_ROW, the first beside the ring, the next one step nearer the venue: one group, so the count is never drawn short
  for (let row = 0, left = n; left > 0; row++, left -= HYPE_LAMPS_ROW) {
    const k = Math.min(left, HYPE_LAMPS_ROW), len = (k - 1) * HYPE_LAMP_GAP_M;
    const back = HYPE_LAMP_BACK_M + row * HYPE_LAMP_GAP_M, x = rx - px * side - ux * back, z = rz - pz * side - uz * back;
    out.push({ at: [x, z], group: `lamps:${f.place}`, piece: { kind: 'lantern', spots: { row: { from: o(0, 0), to: o(-px * len, -pz * len), n: k, spread: 'ends' } }, pole: { t: 0.1, h: 1.05 }, lamp: { s: 0.3, h: 0.34 }, cols: { pole: 'post', lamp: 'lamp', cap: 'post' } } });
  }
  if (f.banner) {
    const after = f.stage === 'after', cols = (after ? ['afterA', 'afterB'] : ['bannerA', 'bannerB']) as readonly [string, string];
    const banner = alongX ? { dx: 0, w: 0.06, d: 0.95, y0: 2.9, y1: 4.5, cols } : { dx: 0.56, w: 0.95, d: 0.06, y0: 2.9, y1: 4.5, cols };
    const bs = CITY_RING_R + HYPE_BANNER_SIDE_M;
    const poleAt = (s: number, back: number, lite?: false): PropRule => {
      return { at: [rx + px * s * bs - ux * back, rz + pz * s * bs - uz * back], piece: { kind: 'pole', spots: { at: o(0, 0) }, t: 0.16, h: 4.7, col: 'post', banner }, ...(lite === false ? { lite } : {}) };
    };
    out.push(poleAt(1, 1.4), poleAt(-1, 1.4));
    if (f.stage === 'today') out.push(poleAt(1 + HYPE_BANNER_GAP_M / bs, 1.4, false), poleAt(-1 - HYPE_BANNER_GAP_M / bs, 1.4, false));
  }
  return out;
}

/** Every flagged venue's rules, in the flags' own order (lib/hype lists the liveliest first). */
export const hypeDressRules = (flags: readonly HypeDressFlag[], doors: DoorsOn): PropRule[] => flags.flatMap((f) => hypeVenueRules(f, doors));
export const hypeDressLayer = (flags: readonly HypeDressFlag[], doors: DoorsOn): PropLayer => ({ palette: HYPE_DRESS_PALETTE, rules: hypeDressRules(flags, doors) });
/** A short name for what the flags show (the layer is rebuilt only when it changes). Null = nothing up anywhere. */
export function hypeDressKey(flags: readonly HypeDressFlag[]): string | null {
  const live = flags.filter((f) => f.poster || f.banner || (f.countdown ?? 0) > 0);
  return live.length ? live.map((f) => `${f.place}:${f.stage}:${+f.poster}:${f.countdown ?? '-'}:${+f.banner}`).join('|') : null;
}

let mounted = 0;
/** For the tests: how many kits the hype dressing is riding now. */
export const hypeDressMounted = (): number => mounted;

/**
 * Ride the dressing kit with the hype dressing. `read` hands the flags (cityRepLink: lib/hype `hypeFlags`). Returns the call
 * that lets go. Call it ONLY with hype on (the caller's check): with no kit mounted it builds nothing and reads nothing.
 * `clock` is for the tests (seconds since the last frame; the scene's own by default).
 */
export function mountHypeDress(read: () => readonly HypeDressFlag[], clock?: (scene: Scene) => number): () => void {
  return rideKitHost((h) => {
    if (!h.at) return;   // nobody says where the player is: nothing can be "near"
    const at = h.at, props = acquireKitProps(h.scene, h.parent, { tier: h.tier, doors: h.doors });
    const dt = clock ?? ((s: Scene) => s.getEngine().getDeltaTime() / 1000);
    let readIn = 0, syncIn = 0;
    mounted++;
    const obs: Observer<Scene> | null = h.scene.onBeforeRenderObservable.add(() => {
      const d = dt(h.scene), step = Number.isFinite(d) ? Math.max(0, Math.min(1, d)) : 0;
      readIn -= step; syncIn -= step;
      if (readIn <= 0) {
        readIn = HYPE_READ_EVERY_S;
        let flags: readonly HypeDressFlag[] = [];
        try { flags = read(); } catch { flags = []; }
        props.set('hype', hypeDressKey(flags), () => hypeDressLayer(flags, h.doors));
        syncIn = 0;
      }
      if (syncIn <= 0) { syncIn = HYPE_SYNC_EVERY_S; const p = at(); props.sync(p.x, p.z); }
    });
    return () => {
      mounted--;
      if (obs) h.scene.onBeforeRenderObservable.remove(obs);
      props.set('hype', null);
      const p = at(); props.sync(p.x, p.z);
      props.release();
    };
  });
}
