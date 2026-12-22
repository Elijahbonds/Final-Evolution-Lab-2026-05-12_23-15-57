// gen-library-clips — the owner's CLEANED DeepMotion takes → public/models/clips/mocap/library/<id>.json + index.json (2026-12-21).
// The cleaned captures (.bvh + manifest.json, one named move per file, 60 fps, feet on the floor) stay off this repo like the raw ones;
// only the retargeted POSE KEYS are committed. Same retarget as the opponents' clips (lib/babylon/anim/mocapRetarget.ts), with:
//   - reRoot on every one-shot, so a clip starts and ends facing the body's front and `turnDeg` says how far the root must turn;
//   - no second smoothing (the cleanup already did it);
//   - in the air the hips are keyed level and the jump rides in `root`, so a mode that owns its own rise plays the keys alone.
//
//   npx tsx scripts/mocap/gen-library-clips.mts <cleaned-dir>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readBvhStream } from './sources.mts';
import * as rtNs from '../../lib/babylon/anim/mocapRetarget.ts';
const RT = ((rtNs as unknown as { default?: typeof rtNs }).default ?? rtNs) as typeof rtNs;

interface Row { slug: string; name: string; group: string; conf: string; take: string; src: [number, number]; dur: number; loop: boolean; file: string; speed: number; turn: number; jump: number; air: [number, number][] }
const dir = process.argv[2]; if (!dir) throw new Error('usage: gen-library-clips.mts <cleaned-dir>');
const OUT = 'public/models/clips/mocap/library';
mkdirSync(OUT, { recursive: true });
const R3 = (v: number) => Math.round(v * 1000) / 1000;
const rows = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as Row[];
const index = rows.map((c) => {
  const s = readBvhStream(join(dir, c.file), 'deepmotion');
  const r = RT.retargetToPoseKeys(s, { from: 0, to: c.dur, loop: c.loop, reRoot: !c.loop, smoothSec: 0, keyFps: c.group === 'Training' ? 20 : 30, hipsYRange: [-0.6, 0.05] });
  // HIPS IN THE AIR: the retarget reads the crouch off the lowest ankle, which mid-air would sink a tucked body; hold the line from
  // the take-off to the landing instead. The heights the capture really reached go to the root track.
  for (const [a, b] of c.air) {
    const at = (t: number) => r.keys.reduce((m, k) => (Math.abs(k.t - t) < Math.abs(m.t - t) ? k : m)).hipsY ?? 0;
    const ya = at(a - 0.02), yb = at(b + 0.02);
    for (const k of r.keys) if (k.t > a && k.t < b) k.hipsY = Math.round((ya + (yb - ya) * (k.t - a) / (b - a)) * 100) / 100;
  }
  const n = s.frames.length, S = r.scale, hips0 = s.frames[0].Hips;
  const root = r.keys.map((k) => {
    const h = s.frames[Math.min(n - 1, Math.round(k.t * s.fps))].Hips;
    const inAir = c.air.some(([a, b]) => k.t > a && k.t < b);
    // captured hips height over what the keys already carry; x is mirrored (the captures are right-handed, the rig is not)
    const rise = inAir ? Math.max(0, h[1] * S - (0.96 + (k.hipsY ?? 0))) : 0;
    return [k.t, R3(-(h[0] - hips0[0]) * S), R3(rise), R3((h[2] - hips0[2]) * S)];
  });
  const json = { name: c.slug, label: c.name, source: `${c.take}.bvh`, segment: c.src, duration: r.duration, loop: c.loop, turnDeg: c.loop ? 0 : c.turn, tracks: {}, poseKeys: r.keys, root };
  writeFileSync(join(OUT, `${c.slug}.json`), JSON.stringify(json));
  return { id: c.slug, label: c.name, group: c.group, duration: r.duration, loop: c.loop, sure: c.conf === 'sure', jumpCm: c.jump, turnDeg: json.turnDeg, air: c.air, take: c.take };
});
writeFileSync(join(OUT, 'index.json'), JSON.stringify({ source: 'owner-captures.bvh', clips: index }).replace(/\},\{"id"/g, '},\n{"id"') + '\n');
console.log(`wrote ${index.length} clips → ${OUT}`);
