/**
 * THE PARTNER IN THE AIR, DRAWN (lane/travel, slice 4): your own creature partner's body (the Adventure's save on this device, read only), or the
 * loaned default as on the coast, at a stage that has wings. Built at the first whistle and disposed when it has gone, so a frame without it
 * is exactly the frame before. On its back you wear the seated pose.
 */
import type { Scene, TransformNode } from '@babylonjs/core';
import type { AdventureActor, PartnerDef } from '@/lib/babylon/adventure/contracts';
import { loadAdventureSave } from '@/lib/babylon/adventure/save/deviceStore';
import { partnerCreatureBody } from '@/lib/babylon/adventure/world/creatureBody';
import type { PlaceholderBody } from '@/lib/babylon/adventure/world/view';
import { zonePartner } from '@/lib/adventure/coast/zonePartner';
import type { Rider } from '@/lib/adventure/city/cityRideView';
import type { Wing } from './wing';

/** assumption: in the open zones it comes grown enough to carry you, whatever its stage in the story (nothing is written back). */
const WINGED_STAGE = 2;
const SEATED = 'prop_bike_rider';

/** The save's creature, or the loaned one (a built character never carries: the Adventure's rule). */
export function wingPartner(): PartnerDef | null {
  let def: PartnerDef | null = null;
  try { def = loadAdventureSave({ now: Date.now() }).save.partner; } catch { /* the loaned one */ }
  return def?.kind === 'creature' ? def : zonePartner({ partner: null } as Parameters<typeof zonePartner>[0]).partner;
}

export interface WingView { frame(dt: number, speed: number): void; stats(): { mode: string; meshes: number }; dispose(): void }

export function mountWingView(scene: Scene, parent: TransformNode, wing: Wing, rider: Rider | null): WingView {
  let body: PlaceholderBody | null = null, t = 0, played: unknown = null;
  const drop = (): void => { body?.dispose(); body = null; };
  const letGo = (): void => { if (played !== null && rider) rider.animator.play(rider.clip() ?? 'idle_stand', { loop: true, fadeSec: 0.2 }); played = null; };
  return {
    frame(dt, speed) {
      if (!wing.here) { if (body) drop(); if (played !== null) letGo(); return; }
      if (!body) {
        const def = wingPartner();
        if (!def) { wing.mode = 'away'; return; }
        body = partnerCreatureBody(scene, { id: 'travel_wing' } as AdventureActor, def, Math.max(WINGED_STAGE, def.creature?.stage ?? 0));
        body.root.parent = parent;
        for (const m of body.meshes) m.metadata = { ...(m.metadata as object | null), felNoFade: true };
      }
      t += dt;
      body.root.position.set(wing.pos.x, wing.pos.y, wing.pos.z);
      body.root.rotation.y = wing.yaw;
      const lean = Math.atan2(wing.vel.y, Math.max(4, Math.hypot(wing.vel.x, wing.vel.z)));
      body.pose.rotation.x = -lean * 0.7;
      body.pose.position.y = wing.under >= 1 ? 0 : Math.sin(t * 3.2) * 0.08;
      if (rider && wing.under > 0.6) {
        if (played === null || rider.animator.currentGroup !== played) played = rider.animator.play(SEATED, { loop: true, fadeSec: 0.2 }) ?? null;
        // seated upright: the flight's own lean belongs to a body that flies itself
        const pose = rider.model.parent as TransformNode | null;
        if (pose && speed >= 0) { pose.rotation.x = -lean * 0.7; pose.rotation.z = 0; }
      } else if (played !== null) letGo();
    },
    stats: () => ({ mode: wing.mode, meshes: body?.meshes.length ?? 0 }),
    dispose() { if (played !== null) letGo(); drop(); },
  };
}
