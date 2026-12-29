// MAGIC-FX sheet (lane/magic-fx, 2026-12-28): the kit alone on a plain sunlit floor beside two stand-in bodies, for judging a shape in seconds. The page exposes
// `sheet(rows, w, h, tier)`: every row an effect, every column a moment of it, painted into one picture. The real spell and fight views run, on the real sim.
import { ArcRotateCamera, Color3, Color4, DirectionalLight, Engine, HemisphericLight, MeshBuilder, Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { createArena, makeActor } from '@/lib/babylon/adventure/combat/testArena';
import { createCombatSystem } from '@/lib/babylon/adventure/combat/index';
import { bindCombatView } from '@/lib/babylon/adventure/combat/view';
import { createMagicSystem } from '@/lib/babylon/adventure/magic/index';
import { bindMagicView } from '@/lib/babylon/adventure/magic/view';
import { MONSTERS, createMonsterActor } from '@/lib/babylon/adventure/combat/monsters/defs';
import { fxKitOf } from '@/lib/babylon/visual/magicFx/kit';
import { mountCombatFx, type HitKind } from '@/lib/babylon/combat/combatFx';
import { mountWeaponTrail } from '@/lib/babylon/combat/weaponTrail';
import { ARSENAL } from '@/lib/babylon/combat/arsenal';
import { drawChange, type LandChange } from '@/lib/babylon/visual/magicFx/worldMarks';
import type { Element } from '@/lib/babylon/adventure/contracts';

setFeelUser(true); setFeelSession(null);
const canvas = document.getElementById('c') as HTMLCanvasElement;
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true }); engine.getDeltaTime = () => 1000 / 60;
export type Row = { name: string; spell?: string; el?: Element; ev?: Record<string, unknown>; ko?: boolean; foe?: string; dist?: number; hold?: number; at: number[]; on?: boolean; fight?: HitKind; slam?: boolean; land?: LandChange; more?: 'puff' | 'debris' | 'blink'; tint?: string; blade?: 'blade' | 'staff'; move?: 'light' | 'heavy'; cam?: [number, number, number]; look?: [number, number, number] };

async function strip(r: Row, w: number, h: number, tier: string, night: boolean): Promise<{ img: HTMLCanvasElement; most: { body: number; glow: number; dropped: number } }> {
  for (const id of ['fx.magicOne', 'fx.hitsOne', 'fx.fightOne']) setFeelOverride(id, r.on === false ? 0 : 1);
  const scene = new Scene(engine); scene.metadata = { felTier: tier }; scene.clearColor = night ? new Color4(0.05, 0.06, 0.12, 1) : new Color4(0.62, 0.8, 0.92, 1);
  const hemi = new HemisphericLight('h', new Vector3(0, 1, 0), scene); hemi.intensity = night ? 0.25 : 0.75; const sun = new DirectionalLight('s', new Vector3(-0.5, -1, 0.4), scene); sun.intensity = night ? 0.15 : 0.8;
  const mat = (hex: string) => { const m = new StandardMaterial(hex, scene); m.diffuseColor = Color3.FromHexString(hex); m.specularColor = Color3.Black(); return m; };
  const floor = MeshBuilder.CreateGround('g', { width: 60, height: 60 }, scene); { const m = mat('#000000'); m.disableLighting = true; m.emissiveColor = Color3.FromHexString(night ? '#2a2c38' : '#b9b09e'); floor.material = m; }   // (the paving as the real arena draws it, measured in film.mts's pictures)
  const cam = new ArcRotateCamera('c', 0, 1, 1, Vector3.Zero(), scene); const D = r.dist ?? 6;
  const ar = createArena(), combat = createCombatSystem({ seed: 2 }), equipped = [r.spell ?? null, null, null, null];
  const magic = createMagicSystem({ loadoutOf: () => ({ known: [r.spell ?? 'bolt.fire'], equipped }) });
  const me = ar.add(makeActor('me', { x: 0, z: 0 }, { hp: 9000 })); me.stats.element = r.el ?? null; me.fusion.tier = 2; me.stats.level = 30;
  const def = { ...MONSTERS[(r.foe ?? 'brute') as 'brute'], hp: 9000, poise: 9000, aggroM: r.foe ? 30 : 0 }, foe = ar.add(createMonsterActor(def, 'foe', { x: 0, y: 0, z: D })); foe.facingYaw = Math.PI; combat.registerMonster(foe, def); if (!r.foe) foe.stunSec = 0;
  const bodies = [me, foe].map((a, i) => { const b = MeshBuilder.CreateCapsule(a.id, { radius: a.radius, height: a.height }, scene); b.material = mat(i ? '#5b6b58' : '#3b4a7a'); return b; });
  const juice = { hitStop() {}, shake() {}, tint() {} };
  const cv = bindCombatView({ scene, bus: ar.bus, combat, actors: ar.actors, localPlayerId: 'me', juice }), mv = bindMagicView({ scene, bus: ar.bus, magic, actors: ar.actors, localPlayerId: 'me', juice });
  const cfx = r.fight || r.slam || r.more ? mountCombatFx(scene, { tier: tier as 'desktop' }) : null, prop = r.blade ? ARSENAL.find((w) => w.id === r.blade)!.buildProp!(scene) : null, trail = prop ? mountWeaponTrail(scene, prop, r.blade!, r.tint ?? '#5ad1ff') : null;
  const c = r.cam ?? [4.4, 2.5, -3.6], l = r.look ?? [0.2, 1, D * 0.46]; cam.setPosition(new Vector3(c[0], c[1], c[2])); cam.setTarget(new Vector3(l[0], l[1], l[2])); cam.fov = 0.8;
  const out = document.createElement('canvas'); out.width = w * r.at.length; out.height = h; const g = out.getContext('2d')!; await Promise.race([scene.whenReadyAsync(), new Promise<void>((r) => setTimeout(() => { console.warn('never ready:', scene.meshes.filter((m) => !m.isReady(true)).map((m) => `${m.name}/${m.material?.name}`).join(' ') || '(no mesh)', scene.particleSystems.filter((p) => !p.isReady()).map((p) => p.name).join(' '), r.name); r(); }, 1500))]);
  let f = 0; const most = { body: 0, glow: 0, dropped: 0 }; me.lock = { actorId: 'foe', sinceSec: 0, hard: true };
  const o = { aiInputs: [combat.aiInputs], moveLockOf: combat.moveLockOf, takeWarp: combat.takeWarp };
  for (let col = 0; col < r.at.length; col++) {
    while (f < r.at[col]) {
      const inp = ar.input('me'); inp.magic = f === 2 && !!r.spell; inp.magicSlot = 0; inp.magicHeld = !!r.hold && f >= 2 && f < r.hold; inp.focusHeld = !!r.hold && r.spell === 'mind.slowTime' && f >= 2 && f < r.hold; me.stats.energy.cur = me.stats.energy.max; if (r.move) inp[r.move === 'light' ? 'attackLight' : 'attackHeavy'] = f === 2;
      if (f === 4 && r.ev) ar.bus.emit('damage', { tSec: 0, sourceId: 'me', targetId: 'foe', amount: 10, source: 'strike', element: null, outcome: 'hit', staminaDamage: 0, poiseDamage: 0, staggerSec: 0, launch: false, knockback: null, ...r.ev } as never);
      if (f === 4 && cfx && r.slam) cfx.slam(new Vector3(0, 0, D)); if (f === 4 && cfx && r.more) { const p = new Vector3(0.6, 0.5, D - 1.4); if (r.more === 'blink') cfx.blink(new Vector3(-1.6, 0, 1), new Vector3(1.4, 0, D - 1), '#7dd3fc'); else cfx[r.more](p, 1.4); } if (f === 4 && r.land) drawChange(scene, r.land); if (f === 4 && cfx && r.fight) cfx.hit(new Vector3(0, 1.15, D - foe.radius), new Vector3(0, 0, 0), r.fight, r.tint); cfx?.tick(1 / 60);
      if (prop) { const u = Math.min(1, Math.max(0, (f - 6) / 12)), e = u * u * (3 - 2 * u), a = 2.1 - e * 3.6; prop.position.set(Math.sin(a) * 0.75, 1.25 + Math.cos(a) * 0.35, Math.cos(a) * 0.75); prop.rotation.set(1.25, a, 0.5 - e); trail?.driveSwinging(1 / 60, f >= 7 && f <= 18); }
      if (f === 4 && r.ko) { ar.bus.emit('ko', { actorId: 'foe', byId: 'me' }); foe.pos.y = 0; bodies[1].setEnabled(false); }
      if (!r.foe) { foe.vel.x = foe.vel.z = 0; } ar.step([combat, magic], 1, o); if (r.foe) me.pos.x = me.pos.z = 0;
      [me, foe].forEach((a, i) => bodies[i].position.set(a.pos.x, a.pos.y + a.height / 2, a.pos.z)); cv.sync(); mv.sync(); scene.render(); f++; const k = fxKitOf(scene)?.pen.counts; if (k) { most.body = Math.max(most.body, k.body); most.glow = Math.max(most.glow, k.glow); most.dropped = Math.max(most.dropped, k.dropped); }
    }
    g.drawImage(canvas, col * w, 0, w, h);
  }
  g.fillStyle = '#000a'; g.fillRect(0, 0, 9 * r.name.length + 12, 20); g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText(r.name, 6, 15);
  trail?.dispose(); cfx?.dispose(); cv.dispose(); mv.dispose(); scene.dispose(); return { img: out, most };
}
(window as unknown as { sheet: unknown }).sheet = async (rows: Row[], w: number, h: number, tier = 'desktop', night = false) => {
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px'; engine.setSize(w, h); const parts: HTMLCanvasElement[] = [], log: Record<string, unknown> = {};
  for (const r of rows) { const s = await strip(r, w, h, tier, night); parts.push(s.img); log[r.name] = s.most; }
  const all = document.createElement('canvas'); all.width = Math.max(...parts.map((p) => p.width)); all.height = h * parts.length; const g = all.getContext('2d')!; parts.forEach((p, i) => g.drawImage(p, 0, i * h)); return { url: all.toDataURL('image/jpeg', 0.88), log };
};
