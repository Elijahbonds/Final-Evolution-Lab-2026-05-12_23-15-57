/**
 * The trainer, drawn (lane/open-fire; the rules are trainer.ts): one of the finished players (docs/CAST-ONE.md), in a trainer's own colours,
 * and a ring on the floor where the lesson is. No name and no line: who they are is the owner's to say. They turn to you when you are near,
 * keep their eyes on you, and throw an open hand once when you learn something, the way a spell is thrown. The body is asked for when you come near the plaza and put away
 * (not thrown away) when you are far. If the file will not load the ring stays and the lesson still works.
 */
import { Mesh, Quaternion, Vector3, type Scene, type TransformNode } from '@babylonjs/core';
import { defaultFace, SKIN_TONES } from '@/lib/closet/wearable-catalog';
import { boneNode } from '../../anim/boneLookup';
import { CharacterLibrary, type SpawnedCharacter } from '../../core/CharacterLibrary';
import { dressHeroOne } from '../../core/heroOneDress';
import { ownMaterials } from '../../core/mirrorLook';
import { HERO_WOMAN_MOBILE_URL } from '../../core/playerBody';
import type { PlayerIdentity } from '../../core/playerIdentity';
import type { Vec3 } from '../contracts';
import { keepTodaysSkin } from '../../core/skinTrue';
import { Gear, gearMaterial, lin } from '../host/gearGeo';
import { TRAINER_AT, TRAINER_REACH_M } from './trainer';

/** The trainer's look. `assumption:` navy, black and gold, until the owner says who this is. */
export const TRAINER_LOOK: PlayerIdentity = {
  proportions: null, face: { ...defaultFace(), skinTone: SKIN_TONES[5] ?? SKIN_TONES[4] }, palette: { jersey: '#1F3557', shorts: '#14181F', shoes: '#ECE7DC', accent: '#E0A63A' }, jersey: null, wardrobe: {}, custom: true, body: 'kit-female',
};
/** Metres: the body comes at `near` and is put away at `far`; `turn` is how near you are when they turn to you; `show` the seconds the throw is given; `back` the seconds the arms take to come down. [TUNE] new */
export const TRAINER_BODY = { near: 40, far: 60, turn: 8, show: 0.8, back: 0.4 } as const;
/** The clips this body ever plays: only these are built. */
const CLIPS = new Set(['idle_stand', 'karate_mc_cross']);

const STANCE = ['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'];

export interface TrainerView {
  sync(player: Readonly<Vec3>, dt?: number): void;
  /** A lesson was taken: they show the throw. */
  taught(): void;
  /** Resolves when the body stands there, or could not be had (null). */
  body(): Promise<SpawnedCharacter | null> | null;
  dispose(): void;
}

export function mountTrainerView(scene: Scene): TrainerView {
  const gold = lin('#FFD166'), n = 48, r = TRAINER_REACH_M;
  // a flat painted ring: a lathe whose section is a low hump
  const ring: Mesh = new Gear().turn([{ y: 0.012, x: r - 0.05, c: gold }, { y: 0.03, x: r - 0.02, c: gold }, { y: 0.03, x: r + 0.02, c: gold }, { y: 0.012, x: r + 0.05, c: gold }], { seg: n }).mesh('story_hub_trainer_ring', scene);
  const mat = gearMaterial('story_hub_trainer_mat', scene, 0.7);
  ring.material = mat; ring.position.set(TRAINER_AT.x, TRAINER_AT.y, TRAINER_AT.z); ring.freezeWorldMatrix();
  const phone = (scene.metadata as { felTier?: string } | null)?.felTier === 'mobile', eye = new Vector3();
  let char: SpawnedCharacter | null = null, asked: Promise<SpawnedCharacter | null> | null = null, gone = false, hands = 0, back = 0, close = false;
  /** Hips and legs as they stood. The throw is trunk and arms only: its own footwork pinches the ankles, and the standing clip moves no leg
   *  back afterwards. Written after the clips, while the throw and its fade last. */
  let stance: { n: TransformNode; q: Quaternion; p: Vector3 }[] = [];
  const hold = scene.onAfterAnimationsObservable.add(() => { if (hands > 0 || back > 0) for (const l of stance) { l.n.rotationQuaternion?.copyFrom(l.q); l.n.position.copyFrom(l.p); } });
  let yaw = Math.atan2(-TRAINER_AT.x, -8 - TRAINER_AT.z);   // toward the home dais
  // the phone's file on every device: the computer's brings about 227 MB of pictures (measured), too much for somebody who stands on the plaza
  const ask = (): Promise<SpawnedCharacter | null> => CharacterLibrary.spawn(scene, HERO_WOMAN_MOBILE_URL, {
    position: new Vector3(TRAINER_AT.x, TRAINER_AT.y, TRAINER_AT.z), yawRad: yaw, role: 'opponent', identity: false, startClip: 'idle_stand', modeId: 'adventure', name: 'trainer', clipFilter: (c) => CLIPS.has(c),
  }).then((c) => {
    if (gone) { c.dispose(); return null; }
    ownMaterials(c.root, c.meshes);   // the player may wear the same file: nothing here may reach their body
    keepTodaysSkin(c.root);   // lane/skin-true: a story person, not the player
    try { dressHeroOne(c, TRAINER_LOOK, scene, 'mobile'); } catch (e) { console.warn('[ADV] trainer look', (e as Error)?.message ?? e); }
    if (!phone) scene.getMeshByName(`${c.root.name}_contact`)?.setEnabled(false);   // the plaza has the sun's real shadow; the soft disc under it read as a second one
    c.secondary?.setLookTarget(() => (close ? eye : null));
    char = c; return c;
  }).catch((e) => { console.warn('[ADV] trainer body', (e as Error)?.message ?? e); return null; });
  return {
    sync(p, dt = 1 / 60) {
      const dx = p.x - TRAINER_AT.x, dz = p.z - TRAINER_AT.z, d = Math.hypot(dx, dz);
      if (!asked && d < TRAINER_BODY.near) asked = ask();
      if (!char) return;
      if (char.root.isEnabled() ? d > TRAINER_BODY.far : d < TRAINER_BODY.near) char.root.setEnabled(d < TRAINER_BODY.near);
      if (hands > 0 && (hands -= dt) <= 0) { char.animator.play('idle_stand', { loop: true, fadeSec: 0.25 }); back = TRAINER_BODY.back; }
      else if (back > 0) back -= dt;
      close = d < TRAINER_BODY.turn; eye.set(p.x, p.y + 1.6, p.z);
      if (!close || d < 0.3) return;
      let e = Math.atan2(dx, dz) - yaw;
      while (e > Math.PI) e -= Math.PI * 2; while (e < -Math.PI) e += Math.PI * 2;
      yaw += e * (1 - Math.exp(-6 * Math.min(0.1, dt)));
      char.root.rotation.y = yaw;
    },
    taught() {
      if (!char) return;
      if (hands <= 0 && back <= 0) stance = STANCE.flatMap((b) => { const n = boneNode(char!.skeleton, b); return n?.rotationQuaternion ? [{ n, q: n.rotationQuaternion.clone(), p: n.position.clone() }] : []; });
      hands = TRAINER_BODY.show; char.animator.play('karate_mc_cross', { loop: false, fadeSec: 0.12 });
    },
    body: () => asked,
    dispose() { gone = true; scene.onAfterAnimationsObservable.remove(hold); char?.dispose(); char = null; ring.dispose(); mat.dispose(); },
  };
}
