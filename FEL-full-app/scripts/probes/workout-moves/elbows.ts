// workout-moves lane: how straight the arms are through a loop: the right elbow's angle (180 = straight) and the wrist from the shoulder, at eight moments.
//   npx tsx scripts/probes/workout-moves/elbows.ts <male|female> [--keep=hands,…] <clips…>
import { Quaternion, Vector3 } from '@babylonjs/core';
import { loadRig, type Body } from '../library-audit/rig';
import { boneNode } from '../../../lib/babylon/anim/boneLookup';
import { bindFrame } from '../../../lib/babylon/anim/bindFrame';
import { KEEP } from '../../../lib/babylon/anim/authored/exerciseKeep';
(async () => {
  const all = process.argv.slice(2), keep = all.find((x) => x.startsWith('--keep='))?.slice(7).split(',').filter(Boolean), [body, ...clips] = all.filter((x) => !x.startsWith('--')), { scene, sk, build } = await loadRig(body as Body), bf = bindFrame(sk);
  for (const c of clips) {
    if (keep) (KEEP as Record<string, readonly string[]>)[c] = keep;
    const g = build(c); if (!g) continue; const out: string[] = [];
    for (let i = 0; i < 8; i++) {
      for (const [n, b] of bf.bind) { n.position.copyFrom(b.p); n.rotationQuaternion = b.q.clone(); }
      for (const ta of g.targetedAnimations) { const v = ta.animation.evaluate(g.from + ((g.to - g.from) * i) / 8) as Quaternion | Vector3; if (ta.animation.targetProperty === 'rotationQuaternion') ta.target.rotationQuaternion = (v as Quaternion).clone(); else ta.target.position = (v as Vector3).clone(); }
      scene.render(); const [s, e, w] = ['RightArm', 'RightForeArm', 'RightHand'].map((n) => { const b = boneNode(sk, n)!; b.computeWorldMatrix(true); return b.getAbsolutePosition().clone(); });
      const a = s.subtract(e), b = w.subtract(e), r = w.subtract(s);
      out.push(`${Math.round((Math.acos(Vector3.Dot(a, b) / a.length() / b.length()) * 180) / Math.PI)}(${r.asArray().map((x) => x.toFixed(2)).join(',')})`);
      if (!i) out.unshift(`arm ${(a.length() + b.length()).toFixed(3)}`);
    }
    console.log(c, out.join(' '));
  }
  process.exit(0);
})();
