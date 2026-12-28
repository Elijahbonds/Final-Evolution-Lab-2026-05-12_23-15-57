// CLIPS AS STICK FIGURES (lane/anim-wiring): every bone's place at 9 moments of each clip, on the shipped body. sticks.py draws them.
//   npx tsx scripts/probes/anim-wiring/sticks.ts <modeId> <out.json> <clip> …
import { writeFileSync } from 'node:fs';
import { installShims } from './shims';
async function main(): Promise<void> {
  installShims(); console.info = console.debug = () => undefined; console.warn = () => undefined;
  const { NullEngine, Scene, TargetCamera, Vector3, Tools } = await import('@babylonjs/core');
  (Tools as any).GetAbsoluteUrl = (u: string) => (/^(https?:|data:|blob:)/.test(u) ? u : `http://localhost${u.startsWith('/') ? '' : '/'}${u}`);
  const { CharacterLibrary, DEFAULT_HERO_URL } = await import('../../../lib/babylon/core/CharacterLibrary') as any;
  const scene = new Scene(new NullEngine()); scene.metadata = { felModeId: process.argv[2] }; new TargetCamera('c', new Vector3(0, 1, -5), scene);
  const c = await CharacterLibrary.spawn(scene, DEFAULT_HERO_URL ?? '/models/fel-hero.glb', { position: Vector3.Zero(), yawRad: 0, startClip: 'idle_stand' });
  const nodes = c.skeleton.bones.map((b: any) => b.getTransformNode()).filter(Boolean), out: any[] = [];
  const top = (n: any): any => (n.parent ? top(n.parent) : n);
  for (const name of process.argv.slice(4)) {
    c.animator.stopAll?.(); const g = c.animator.play(name, { loop: true, fadeSec: 0, restart: true }); if (!g) { console.error('NOT BUILT', name); continue; }
    const fps = g.targetedAnimations[0].animation.framePerSecond, frames: number[][][] = [];
    for (let k = 0; k <= 8; k++) {
      for (const ta of g.targetedAnimations) (ta.target as any)[ta.animation.targetProperty] = (ta.animation.evaluate(g.from + (k / 8) * (g.to - g.from)) as any).clone();
      const r = top(nodes[0]); r.computeWorldMatrix(true); for (const d of r.getDescendants(false)) (d as any).computeWorldMatrix?.(true);
      frames.push(nodes.map((n: any) => { const p = n.getAbsolutePosition(); return [p.x, p.y, p.z].map((v) => +v.toFixed(3)); }));
    }
    out.push({ name, got: g.name, sec: (g.to - g.from) / fps, names: nodes.map((n: any) => n.name.replace(/_c\d+$/, '')), par: nodes.map((n: any) => nodes.indexOf(n.parent)), frames });
  }
  writeFileSync(process.argv[3], JSON.stringify(out)); process.exit(0);
}
void main().catch((e) => { process.stderr.write(`${e?.stack ?? e}\n`); process.exit(1); });
