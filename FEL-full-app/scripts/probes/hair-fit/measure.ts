// hair-fit: how much of the skull comes through the hair, on every body and hairstyle a player or a rival can wear, at rest and posed.
// ./lib.ts says what is measured. No browser, no gate hold: a NullEngine and the real spawn path.
//   npx tsx scripts/probes/hair-fit/measure.ts --out <dir> [--knob 0|1] [--only <regex>] [--tier desktop|mobile] [--pics <regex>]
// Prints one line a pair (cm2: poking through at rest, then poking / bare / over per pose) and writes <out>/measure-<tier>-<knob>.json. The checks run first: a pair that is
// known good must read 0, and the same pair with its hair pushed 12 mm forward must not; if either fails the table is not printed.
import { mkdirSync, writeFileSync } from 'node:fs';
import { quiet, newScene, partsOf, measure, windingOf, WIND, picture, slid, hairOf, bone, say, Quaternion, Vector3, type Body, type Parts } from './lib';

const arg = (n: string, d: string): string => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const OUT = arg('out', '/tmp/hair-fit'), KNOB = arg('knob', ''), ONLY = new RegExp(arg('only', '.')), TIER = arg('tier', 'desktop'), PICS = new RegExp(arg('pics', '^$'));
const KIT = { male: '/models/candidates/fel-kit-male.glb', female: '/models/candidates/fel-kit-female.glb' } as const;
const COACH = '/models/coach/fel-elijah-coach.prep2.glb';
const BAKED = ['cap', 'afro', 'buzz', 'bun', 'ponytail', 'braids'];

// THE POSES. Angles are added to the idle stance on the bones a clip turns: a look over the shoulder, a run with the chest down, a look up
// at the rim. `dunk` is a frame of the captured two-hand dunk with the eyes on the rim (assumption: 0.35 rad up, what the look layer adds).
type Pose = { name: string; turn?: Record<string, [number, number, number]>; clip?: [string, number] };
const POSES: Pose[] = [
  { name: 'rest' },
  { name: 'turned', turn: { Neck: [0.3, 0, 0], Head: [0.75, 0, 0] } },
  { name: 'bent', turn: { Spine1: [0, 0.35, 0], Spine2: [0, 0.3, 0], Neck: [0, 0.25, 0], Head: [0, 0.35, 0] } },
  { name: 'up', turn: { Neck: [0, -0.2, 0], Head: [0, -0.45, 0] } },
  { name: 'dunk', clip: ['dunk_mc_two_hand', 0.55], turn: { Head: [0, -0.35, 0] } },
];
export interface Line { pair: string; hair: string; poses: Record<string, { poke: number; cover: number; share: number; mean: number; max: number; bare: number; over: number; where: Record<string, number> }> }

async function main(): Promise<void> {
  quiet(); mkdirSync(OUT, { recursive: true });
  const feel = await import('../../../lib/feel-panel/feel'); feel.setFeelUser(true); feel.setFeelSession(null);
  if (KNOB !== '') feel.setFeelOverride('art.hairFollow', Number(KNOB));
  const { CharacterLibrary } = await import('../../../lib/babylon/core/CharacterLibrary');
  const { applyIdentity, identityFrom } = await import('../../../lib/babylon/core/playerIdentity');
  const { applyHairStyle, HAIR_KEY_TO_STYLE } = await import('../../../lib/babylon/core/hairStyles');
  const { HAIR_STYLES, defaultFace } = await import('../../../lib/closet/wearable-catalog');
  const { ATHLETE_ROSTER } = await import('../../../lib/babylon/core/athleteRoster');
  const { sanitizeCreatorDoc } = await import('../../../lib/creator/look/sanitize');
  const { bodyUrlForTier } = await import('../../../lib/babylon/core/heroBody');

  const spawn = async (url: string, role: 'player' | 'opponent', extra: object = {}) => {
    const s = newScene(TIER, 'dunk'); s.useConstantAnimationDeltaTime = true;
    const b = await CharacterLibrary.spawn(s, url, { role, identity: false, startClip: 'idle_stand', ...extra } as never) as unknown as Body;
    return { s, b };
  };
  // every pose starts from the same idle stance: the bones' own rotations are kept once and put back, never added to
  const base = new WeakMap<object, { n: import('@babylonjs/core').TransformNode; q: Quaternion; p: Vector3 }[]>();
  const set = (s: ReturnType<typeof newScene>, b: Body, p: Pose): void => {
    const stop = (): void => { for (const x of s.animationGroups) if (x.isStarted) x.stop(); };
    if (!base.has(b)) { for (let i = 0; i < 40; i++) s.render(); stop(); base.set(b, b.skeleton.bones.map((x) => x.getTransformNode()).filter((n) => !!n).map((n) => ({ n: n!, q: (n!.rotationQuaternion ?? Quaternion.FromEulerVector(n!.rotation)).clone(), p: n!.position.clone() }))); }
    stop(); for (const o of base.get(b)!) { o.n.rotationQuaternion = o.q.clone(); o.n.position.copyFrom(o.p); }
    if (p.clip) { const g = s.animationGroups.find((x) => x.name === p.clip![0]); if (!g) throw new Error(`no clip ${p.clip[0]} on this body`);
      g.start(true); g.goToFrame(g.from + (g.to - g.from) * p.clip[1]); g.pause(); for (const t of g.targetedAnimations) { const v = t.animation.evaluate(g.from + (g.to - g.from) * p.clip[1]); if (t.animation.targetProperty === 'rotationQuaternion') (t.target as { rotationQuaternion: Quaternion }).rotationQuaternion = (v as Quaternion).clone(); } g.stop(); }
    for (const [n, [y, x, z]] of Object.entries(p.turn ?? {})) { const t = bone(b, n)!; t.rotationQuaternion = t.rotationQuaternion!.multiply(Quaternion.RotationYawPitchRoll(y, x, z)); }
    if (hairOf(b).some((m) => /Sway/.test(m.name))) for (let i = 0; i < 60; i++) s.render();   // the hanging hair comes to rest
  };
  const read = async (b: Body, file: string): Promise<{ P: Parts; r: ReturnType<typeof measure> }> => { const P = await partsOf(b, file); WIND.s = windingOf(P); return { P, r: measure(P) }; };

  const lines: Line[] = [];
  const pair = async (s: ReturnType<typeof newScene>, b: Body, file: string, name: string): Promise<void> => {
    if (!ONLY.test(name)) return; const L: Line = { pair: name, hair: hairOf(b).map((m) => m.name.replace(/_c\d+$|___root.*$/, '')).join('+') || 'none', poses: {} }; let rest: ReturnType<typeof measure> | null = null;
    for (const p of POSES) {
      set(s, b, p);
      const { P, r } = await read(b, file); rest ??= r; const d = slid(rest, r);
      L.poses[p.name] = { poke: +r.poking.toFixed(1), cover: +r.covered.toFixed(1), share: +(r.share * 100).toFixed(2), mean: +r.mean.toFixed(1), max: +r.max.toFixed(1), bare: +d.bare.toFixed(1), over: +d.over.toFixed(1), where: Object.fromEntries(Object.entries(r.where).map(([k, v]) => [k, +v.toFixed(1)])) };
      if (PICS.test(name)) await picture(P, r, [{ yaw: 0 }, { yaw: Math.PI / 2 }, { yaw: Math.PI }], 380, `${OUT}/${name.replace(/[^a-z0-9]+/gi, '-')}-${p.name}-${TIER}-${KNOB || 'x'}.jpg`, rest);
    }
    lines.push(L); say(`${name.padEnd(30)} ${L.hair.slice(0, 28).padEnd(28)} ${POSES.map((p) => { const q = L.poses[p.name]; return `${p.name} ${q.poke.toFixed(1).padStart(5)}${p.name === 'rest' ? '' : ` / ${q.bare.toFixed(1).padStart(5)} / ${q.over.toFixed(1).padStart(5)}`}`; }).join('  | ')}`);
  };

  // ── the checks ──
  { const url = '/models/rivals/dash.glb', { s, b } = await spawn(url, 'opponent'); set(s, b, POSES[0]);
    const good = (await read(b, url)).r; const h = hairOf(b)[0]; const pos = h.getVerticesData('position')!.slice(); const P0 = await partsOf(b, url);
    // the known-bad: the same hair pushed forward, in the world
    for (const T of P0.hair) for (let i = 0; i < T.p.length; i += 3) { T.p[i] += P0.fwd.x * 0.012; T.p[i + 1] += P0.fwd.y * 0.012; T.p[i + 2] += P0.fwd.z * 0.012; } WIND.s = windingOf(P0); const bad = measure(P0);
    const none = measure({ ...P0, hair: [] }); void pos;
    say(`check: dash as built ${good.poking.toFixed(1)} cm2 of ${good.covered.toFixed(0)}; pushed 12 mm forward ${bad.poking.toFixed(1)} cm2 (back ${(bad.where.back ?? 0).toFixed(1)}); no hair ${none.poking} / ${none.covered}`);
    if (!(good.share < 0.005 && good.covered > 300 && bad.poking > 40 && (bad.where.back ?? 0) > 15 && none.covered === 0)) { say('the checks failed: no table'); process.exit(2); }
    s.dispose(); }

  for (const sex of ['male', 'female'] as const) {
    const url = KIT[sex], file = bodyUrlForTier(url, TIER, false);
    // code-built: what CharacterPipeline.spawnPlayer puts on a guest and on everyone with a saved look
    const names = [...HAIR_STYLES.map((h) => [h, null] as const), ['Bald', 'full'], ['Bald', 'long']] as [string, string | null][];
    if (names.some(([n, bd]) => ONLY.test(`kit-${sex} ${bd ? `beard ${bd}` : n}`))) { const { s, b } = await spawn(url, 'player');
      for (const [style, beard] of names) { if (style === 'Bald' && !beard) continue; const name = `kit-${sex} ${beard ? `beard ${beard}` : style}`; if (!ONLY.test(name)) continue;
        const id = identityFrom(null, { body: `kit-${sex}` } as never, null); id.face = { ...defaultFace(), hairStyle: style }; if (beard) (id as { creator: unknown }).creator = sanitizeCreatorDoc({ v: 1, hair: { beard } });
        applyIdentity(b as never, id, 'body'); await pair(s, b, file, name); }
      s.dispose(); }
    // baked: the kit's own cards (a guest in the modes that spawn through CharacterLibrary wears `buzz`)
    if (BAKED.some((k) => ONLY.test(`kit-${sex} card:${k}`))) { const { s, b } = await spawn(url, 'player');
      for (const k of BAKED) { applyHairStyle(b.meshes, (HAIR_KEY_TO_STYLE as Record<string, string>)[k]); await pair(s, b, file, `kit-${sex} card:${k}`); }
      s.dispose(); }
  }
  for (const a of ATHLETE_ROSTER) { const name = `rival ${a.key}`; if (!ONLY.test(name)) continue; const { s, b } = await spawn(a.url, 'opponent'); await pair(s, b, a.url, name); s.dispose(); }
  if (ONLY.test('coach')) { const { s, b } = await spawn(COACH, 'player'); await pair(s, b, bodyUrlForTier(COACH, TIER, false), 'coach'); s.dispose(); }
  writeFileSync(`${OUT}/measure-${TIER}-${KNOB || 'x'}.json`, JSON.stringify(lines, null, 1));
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
