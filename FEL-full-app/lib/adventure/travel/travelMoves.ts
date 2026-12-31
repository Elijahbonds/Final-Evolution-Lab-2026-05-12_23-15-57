/**
 * WHEN THE BODY PLAYS THEM (lane/travel, slice 10; `travel.moves`, 0 until the owner has seen it). The movement view chooses its clip as ever;
 * this may put one of ./travelClips in its place for a moment. Looks only: nothing here reads or changes a speed, a place or a press.
 *
 *   take-off   the first moment of flight, from a jump or out of the plane
 *   flare      coming down on your own (not in a cruise), low over ground
 *   whistle    when the travel button calls your partner
 *   board      the hop as the board comes out is the ride view's (cityRideView `boardOut`): it owns the body then
 */
import type { TransformNode } from '@babylonjs/core';
import type { CharacterAnimator } from '@/lib/babylon/anim/CharacterAnimator';
import type { AdventureActor } from '@/lib/babylon/adventure/contracts';
import type { MovementTelemetry } from '@/lib/babylon/adventure/movement';
import type { MoveClip } from '@/lib/babylon/adventure/movement/look';
import { buildTravelClip, TRAVEL_CLIP_NAMES, TRAVEL_CLIPS, type TravelClip } from './travelClips';

/** assumption: first cuts. The flare opens this low (m) and falling this fast (m/s), and is kept a little past both: no flicker. [TUNE] */
export const FLARE = { openM: 3.2, keepM: 4.4, openMps: -1.5, keepMps: -0.4 } as const;
/** A one-shot is handed on a little before its end, or the body would fall to its idle for a frame. */
const EARLY_SEC = 0.08;

type Me = Pick<AdventureActor, 'state' | 'vel' | 'pos'>;
export class TravelMoves {
  private was: AdventureActor['state'] | null = null;
  private shot: { clip: TravelClip; until: number } | null = null;
  private asked = false;
  private flaring = false;
  private built: ReadonlySet<string> | null = null;

  /** `seated`: on your partner's back, whose own pose stands. */
  constructor(private readonly groundY: (x: number, z: number) => number | null, private readonly seated: () => boolean = () => false) {}

  /** The travel button called your partner. */
  whistle(): void { this.asked = true; }

  /** Build them on this body, once, as it is first drawn (a load frame, never in mid-flight). A stand-in body has none and keeps its own clips. */
  ready(animator: unknown): boolean {
    if (this.built) return this.built.size > 0;
    const rig = animator as Partial<CharacterAnimator>, done = new Set<string>();
    this.built = done;
    const node = rig.register && rig.groupFor ? (rig.groupFor.call(animator, 'idle_stand')?.targetedAnimations[0]?.target as TransformNode | undefined) : undefined;
    const scene = node?.getScene?.(), sk = scene?.skeletons.find((s) => s.bones.some((b) => b.getTransformNode() === node));
    if (scene && sk) for (const n of TRAVEL_CLIP_NAMES) { const g = buildTravelClip(scene, sk, n); if (g) { rig.register!.call(animator, g); done.add(n); } }
    return done.size > 0;
  }

  /** After the movement view has chosen: change `out`, or leave it. */
  over(a: Me, t: Pick<MovementTelemetry, 'flight'>, tSec: number, out: MoveClip): void {
    const from = this.was, fly = a.state === 'flight', call = this.asked;
    this.was = a.state; this.asked = false;
    if (!fly || this.seated()) { this.shot = null; this.flaring = false; return; }
    const cruise = t.flight.mode === 'cruise', start = (clip: TravelClip): void => { this.shot = { clip, until: tSec + TRAVEL_CLIPS[clip].sec - EARLY_SEC }; };
    if (call) start(cruise ? 'travel_whistle_cruise' : 'travel_whistle');
    else if (from !== null && from !== 'flight' && !cruise) start('travel_fly_takeoff');
    if (this.shot && (tSec >= this.shot.until || (cruise && this.shot.clip === 'travel_fly_takeoff'))) this.shot = null;   // a dash at once: the arrow, not the push
    const g = cruise ? null : this.groundY(a.pos.x, a.pos.z), high = g === null ? Infinity : a.pos.y - g, f = this.flaring;
    this.flaring = high > -0.5 && high < (f ? FLARE.keepM : FLARE.openM) && a.vel.y < (f ? FLARE.keepMps : FLARE.openMps);
    const clip = this.shot?.clip ?? (this.flaring ? 'travel_fly_flare' : null);
    if (!clip) return;
    out.clip = clip; out.loop = TRAVEL_CLIPS[clip].loop; out.fadeSec = clip === 'travel_fly_flare' ? 0.18 : 0.1; out.speedRatio = 1;
  }
}

/** The board coming out, 0 .. 1 of the hop: from beside your hip, one roll over, down under your feet. Radians and metres from its place. */
/** The clip is only ever offered to a body that built it (`boardOut`): no other body is asked for a name it does not have. */
const HOP = 'travel_board_out' as const;
export const BOARD_OUT = { clip: HOP, sec: TRAVEL_CLIPS[HOP].sec - EARLY_SEC } as const;
/** For the ride view: the hop and the board's way, or nothing (the switch off, or a body without the clips: the board is there at once). */
export const boardOut = (m: TravelMoves | null, animator: unknown): { boardOut: { clip: string; sec: number; path: typeof boardPath } } | Record<string, never> => (m?.ready(animator) ? { boardOut: { ...BOARD_OUT, path: boardPath } } : {});
export function boardPath(k: number): { x: number; y: number; roll: number; size: number } {
  const u = Math.min(1, Math.max(0, k)), e = u * u * (3 - 2 * u), q = 1 - e;
  return { x: 0.34 * q, y: 0.75 * q, roll: Math.PI * 2 * q, size: 0.55 + 0.45 * e };
}
