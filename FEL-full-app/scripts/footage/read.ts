// scripts/footage/read.ts — a draft clip ON THE REAL BODIES: built by lib/babylon/anim/poseClip.ts on each kit body in
// the clip-quality rig (scripts/probes/library-audit/rig.ts, the harness the library's own guard uses), every frame
// read by lib/babylon/anim/authored/clipQuality.ts, and the solved joints laid back over the tracking (lib/footage/fidelity.ts).
import { buildPoseClip } from '../../lib/babylon/anim/poseClip';
import { DOES_NOT_BUILD, readLoop, type QFrame, type Reading } from '../../lib/babylon/anim/authored/clipQuality';
import { BODY_LIST, loadRig, type Body } from '../probes/library-audit/rig';
import type { Cleaned } from '../../lib/footage/cleanup';
import { JOINT_POINT, fidelity, trackedAbout, type Fidelity, type V3 } from '../../lib/footage/fidelity';
import type { DraftClip } from '../../lib/footage/toClip';

export interface RigRead { readings: { body: Body; reading: Reading }[]; fidelity: Fidelity | null; frames: Partial<Record<Body, QFrame[]>> }

const SWAP = (j: string) => (j.startsWith('Left') ? 'Right' + j.slice(4) : j.startsWith('Right') ? 'Left' + j.slice(5) : j);

/** Read `clip` on both kit bodies. The fidelity is the first body's solved joints against the tracking. */
export async function readOnRigs(clip: DraftClip, c: Cleaned, name = 'cap_draft'): Promise<RigRead> {
  const out: RigRead = { readings: [], fidelity: null, frames: {} };
  for (const body of BODY_LIST) {
    const rig = await loadRig(body);
    try {
      const g = buildPoseClip(rig.scene, rig.sk, name, clip.duration, clip.keys);
      if (!g) { out.readings.push({ body, reading: DOES_NOT_BUILD }); continue; }
      const frames = rig.frames(g);
      out.frames[body] = frames;
      out.readings.push({ body, reading: readLoop(frames, rig.stand) });
      if (!out.fidelity && frames.length > 1) {
        const times = frames.map((_, i) => clip.window[0] + (i / (frames.length - 1)) * clip.duration);
        const joints = Object.keys(JOINT_POINT);
        const model = frames.map((f) => Object.fromEntries(joints.map((j) => [j, [f[j].x - f.Hips.x, f[j].y - f.Hips.y, f[j].z - f.Hips.z] as V3])));
        const tracked = trackedAbout(c, times, joints).map((r) => (clip.mirrored ? Object.fromEntries(joints.map((j) => [j, r[SWAP(j)]])) : r));
        out.fidelity = fidelity(model, tracked, c.sizePx);
      }
    } finally { rig.dispose(); }
  }
  return out;
}
