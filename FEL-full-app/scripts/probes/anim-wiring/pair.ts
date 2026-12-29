// ONE SWITCH, FRAME BY FRAME (lane/anim-wiring): the largest one-frame turn of any watched bone when clip B follows clip A.
//   npx tsx scripts/probes/anim-wiring/pair.ts <modeId> <A:B:fade[:secsIntoA]> …   (env INERTIAL=1 turns the inertial transition on)
import { installShims, startClock, stopClock, advance } from './shims';
async function main(): Promise<void> {
  installShims(); console.info = console.debug = () => undefined; console.warn = () => undefined;
  const { NullEngine, Scene, TargetCamera, Vector3, Tools } = await import('@babylonjs/core');
  (Tools as any).GetAbsoluteUrl = (u: string) => (/^(https?:|data:|blob:)/.test(u) ? u : `http://localhost${u.startsWith('/') ? '' : '/'}${u}`);
  const { CharacterLibrary, DEFAULT_HERO_URL } = await import('../../../lib/babylon/core/CharacterLibrary') as any;
  const { applyInertialBlend } = await import('../../../lib/babylon/anim/inertialize') as any;
  const engine = new NullEngine(); const scene = new Scene(engine); scene.metadata = { felModeId: process.argv[2] }; new TargetCamera('c', new Vector3(0, 1, -5), scene);
  const c = await CharacterLibrary.spawn(scene, DEFAULT_HERO_URL ?? '/models/fel-hero.glb', { position: Vector3.Zero(), yawRad: 0, startClip: 'idle_stand' });
  if (process.env.INERTIAL) applyInertialBlend(c.animator);
  startClock(); const DT = 1000 / 60; (engine as any).getDeltaTime = () => DT; (engine as any)._deltaTime = DT;
  const W = /(Hips|Spine|Neck|Head|Arm|ForeArm|UpLeg|Leg)(_c\d+)?$/, bones = c.skeleton.bones.filter((b: any) => W.test(b.name)).map((b: any) => ({ name: b.name, node: b.getTransformNode() ?? b, q: null as any }));
  const ang = (a: number[], b: number[]) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180 / Math.PI;
  const step = async () => { scene.render(); await advance(DT); let w = 0, wb = ''; for (const x of bones) { const q = x.node.rotationQuaternion; if (!q) continue; const n = [q.x, q.y, q.z, q.w]; if (x.q) { const d = ang(x.q, n); if (d > w) { w = d; wb = x.name; } } x.q = n; } return [w, wb] as const; };
  for (const spec of process.argv.slice(3)) {
    const [a, b, f, into = '0.5'] = spec.split(':');
    c.animator.play(a, { loop: true, fadeSec: 0, restart: true }); for (let i = 0; i < Number(into) * 60; i++) await step();
    const g = c.animator.play(b, { loop: true, fadeSec: Number(f) }); const out: string[] = []; let max = 0;
    for (let i = 0; i < Math.round(Number(f) * 60) + 8; i++) { const [w, n] = await step(); max = Math.max(max, w); out.push(`${Math.round(w)}${w > 24 ? n.replace(/_c\d+$/, '') : ''}`); }
    process.stdout.write(`${a} -> ${b} (${g?.name}) fade ${f}: max ${Math.round(max)}  [${out.join(' ')}]\n`);
  }
  stopClock(); process.exit(0);
}
void main().catch((e) => { process.stderr.write(`${e?.stack ?? e}\n`); process.exit(1); });
