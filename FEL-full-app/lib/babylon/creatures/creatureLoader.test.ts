// lane/models-k (models pass phase 9, art.partnersV2): the creature loader on the shipped ride dragon and on a small fixture made in
// code. The gate passes a good file and fails a bad prefix, a missing clip and 71 bones; the dragon loads through it at each LOD with its
// eight clips; separate clip files retarget onto the skeleton; the acts play clips; the people counter does not count a creature; and
// with the knob at 0, no files, or a file that fails, the caller's procedural body is built instead.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { NullEngine, Scene } from '@babylonjs/core';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { countSkinnedBodies } from '@/lib/babylon/core/skinnedBodies';
import { boneNode } from '@/lib/babylon/anim/boneLookup';
import { CLIP_FRAMES, DRAGON_GLB_FILES, MORPH_NAMES } from '@/lib/babylon/dragon/dragonRideConsts';
import {
  ACT_CLIP, ART_PARTNERS_V2, CreatureGateError, DRAGON_FILES, DRAGON_RULES, clipForAct, creatureOrProcedural, loadCreature, type CreatureFiles,
} from './creatureLoader';
import { PARTNER_CLIPS, PARTNER_MORPHS, factsFromGltf, gateCreature, glbJson, partnerRules } from './creatureGate';
import { fixtureDataUrl, creatureFixtureGlb, type FixtureOpts } from './fixtures/creatureFixture';

const withKnob = async <T,>(v: number, f: () => Promise<T>): Promise<T> => {
  setFeelUser(true); setFeelSession(null); setFeelOverride('art.partnersV2', v);
  try { return await f(); } finally { resetFeelOverride('art.partnersV2'); setFeelUser(false); }
};
const GOOD: FixtureOpts = { prefix: 'pup', bones: 12, clips: PARTNER_CLIPS.map((c) => `pup_${c[0].toUpperCase()}${c.slice(1)}`), morphs: [...PARTNER_MORPHS] };
const dragonUrl = (i: number) => `data:model/gltf-binary;base64,${readFileSync(path.resolve(__dirname, '../../../public/models/dragon', DRAGON_GLB_FILES[i])).toString('base64')}`;
const DRAGON_DATA: CreatureFiles = { id: 'dragon', lods: [0, 1, 2].map(dragonUrl) };

describe('the creature gate', () => {
  it('a good fixture passes; a bad prefix, a missing clip, a missing face and 71 bones fail', () => {
    const facts = (o: FixtureOpts) => factsFromGltf(glbJson(creatureFixtureGlb(o)));
    expect(gateCreature(facts(GOOD), partnerRules('pup'))).toMatchObject({ ok: true, prefix: 'pup', bones: 12, errors: [] });
    expect(gateCreature(facts(GOOD), partnerRules(null)).ok).toBe(true);
    expect(gateCreature(facts(GOOD), partnerRules('cinderpup')).errors).toEqual(['bone prefix pup_, wanted cinderpup_']);
    expect(gateCreature(facts({ ...GOOD, rename: { index: 3, name: 'Bone3' } }), partnerRules()).errors[0]).toMatch(/without a prefix/);
    expect(gateCreature(facts({ ...GOOD, rename: { index: 3, name: 'mixamorig_Spine' } }), partnerRules()).errors[0]).toMatch(/more than one bone prefix/);
    expect(gateCreature(facts({ ...GOOD, clips: GOOD.clips!.filter((c) => !/Sleep/.test(c)) }), partnerRules()).errors).toEqual(['missing clips: sleep']);
    expect(gateCreature(facts({ ...GOOD, morphs: ['blink', 'happy'] }), partnerRules()).errors).toEqual(['missing morphs: eat, sad, surprised']);
    expect(gateCreature(facts({ ...GOOD, bones: 71 }), partnerRules()).errors).toEqual(['71 bones, at most 70']);
    expect(gateCreature(facts({ ...GOOD, bones: 70 }), partnerRules()).ok).toBe(true);
  });

  it('the shipped dragon files: 65 DR_ bones, their own eight clips and five morphs pass the ride s rules; a partner s gate names what is missing', () => {
    for (const f of DRAGON_GLB_FILES) {
      const facts = factsFromGltf(glbJson(new Uint8Array(readFileSync(path.resolve(__dirname, '../../../public/models/dragon', f)))));
      const g = gateCreature(facts, DRAGON_RULES);
      expect(g, f).toMatchObject({ ok: true, prefix: 'DR', bones: 65 });
      expect(Object.values(g.clipKeys).sort()).toEqual(Object.keys(CLIP_FRAMES).sort());
      expect(g.notes).toEqual(['6 materials (the brief asks at most 3)']);   // a note for the owner, not a failure
      const p = gateCreature(facts, partnerRules('DR'));
      expect(p.ok).toBe(false);
      expect(p.errors).toEqual([`missing clips: ${PARTNER_CLIPS.join(', ')}`, `missing morphs: ${PARTNER_MORPHS.join(', ')}`]);
    }
  });
});

describe('the creature loader (art.partnersV2)', () => {
  it('ships 0', () => { expect(ART_PARTNERS_V2).toBe(0); });

  it('the dragon through the loader: one LOD per load (LOD0 on desktop, LOD2 on a phone), its eight clips playable, its morphs, tagged a creature', async () => {
    const scene = new Scene(new NullEngine());
    try {
      for (const [o, want] of [[{ tier: 'desktop' as const }, 0], [{ tier: 'mobile' as const }, 2], [{ lod: 1 }, 1]] as const) {
        const d = await loadCreature(scene, DRAGON_DATA, { ...o, rules: DRAGON_RULES });
        expect(d.lod).toBe(want);
        expect(d.skeleton?.bones.length).toBe(65);
        expect([...d.clips.keys()].sort()).toEqual([...DRAGON_RULES.clips].sort());
        const mtm = d.meshes.map((m) => m.morphTargetManager).find((m) => !!m)!;
        expect(Array.from({ length: mtm.numTargets }, (_, i) => mtm.getTarget(i).name)).toEqual([...MORPH_NAMES]);
        d.play('glide_loop');
        expect(d.playing).toBe('glide_loop');
        expect(d.clips.get('glide_loop')!.isPlaying).toBe(true);
        expect(countSkinnedBodies(scene)).toBe(0);   // a creature is not a person
        // the people's ink outline skips it (AnimeInk's felNoInk); every mesh carries the creature tag
        for (const m of d.meshes) expect(m.metadata, m.name).toMatchObject({ felCreature: d.id, felNoInk: true });
        d.dispose();
      }
      expect(scene.meshes.length).toBe(0);
      expect(scene.skeletons.length).toBe(0);
    } finally { scene.dispose(); }
  });

  it('the fixture: clips in the file or as separate files on the same skeleton; the acts play its clips', async () => {
    const scene = new Scene(new NullEngine());
    try {
      const inFile = await loadCreature(scene, { id: 'pup', lods: [fixtureDataUrl(GOOD)] }, { rules: partnerRules('pup') });
      expect([...inFile.clips.keys()].sort()).toEqual([...PARTNER_CLIPS].sort());
      inFile.playAct('wander', 1); expect(inFile.playing).toBe('walk');
      inFile.playAct('follow', 4); expect(inFile.playing).toBe('run');
      inFile.playAct('sit'); expect(inFile.playing).toBe('idle');
      inFile.playAct('eat'); expect(inFile.playing).toBe('eat');
      inFile.dispose();
      // the art brief's shape: a body file with no clips, and each clip its own animation-only file
      const clipFiles = Object.fromEntries(PARTNER_CLIPS.map((c) => [c, fixtureDataUrl({ prefix: 'pup', bones: 12, clips: [`pup_${c}`], animationOnly: true })]));
      const split = await loadCreature(scene, { id: 'pup2', lods: [fixtureDataUrl({ ...GOOD, clips: [] })], clips: clipFiles }, { rules: partnerRules('pup') });
      expect([...split.clips.keys()].sort()).toEqual([...PARTNER_CLIPS].sort());
      const g = split.clips.get('happy')!;
      const bone1 = boneNode(split.skeleton!, 'pup_Bone1');   // the repo's bone lookup (scripts/gate0-rig-tests.ts E1)
      expect(bone1).toBeTruthy();
      expect(g.targetedAnimations.every((ta) => ta.target === bone1)).toBe(true);   // retargeted onto this skeleton
      split.playAct('happy'); expect(split.playing).toBe('happy');
      split.dispose();
      expect(scene.meshes.length).toBe(0);
      expect(scene.animationGroups.length).toBe(0);
    } finally { scene.dispose(); }
  });

  it('a file that fails the gate throws (and leaves nothing behind); the hook builds the procedural body instead, as it does with the knob at 0 or no files', async () => {
    const scene = new Scene(new NullEngine());
    try {
      const bad: CreatureFiles = { id: 'bad', lods: [fixtureDataUrl({ ...GOOD, bones: 71 })] };
      await expect(loadCreature(scene, bad)).rejects.toBeInstanceOf(CreatureGateError);
      expect(scene.meshes.length).toBe(0);
      let built = 0;
      const proc = () => ({ procedural: ++built });
      expect(await creatureOrProcedural(scene, { id: 'pup', lods: [fixtureDataUrl(GOOD)] }, {}, proc)).toMatchObject({ kind: 'procedural', reason: 'art.partnersV2 is 0' });
      await withKnob(1, async () => {
        expect(await creatureOrProcedural(scene, null, {}, proc)).toMatchObject({ kind: 'procedural', reason: 'no files' });
        const r1 = await creatureOrProcedural(scene, bad, {}, proc);
        expect(r1.kind).toBe('procedural');
        const r2 = await creatureOrProcedural(scene, { id: 'gone', lods: ['data:model/gltf-binary;base64,AAAA'] }, {}, proc);
        expect(r2.kind).toBe('procedural');
        const r3 = await creatureOrProcedural(scene, { id: 'pup', lods: [fixtureDataUrl(GOOD)] }, {}, proc);
        expect(r3.kind).toBe('file');
        if (r3.kind === 'file') r3.creature.dispose();
      });
      expect(built).toBe(4);
      expect(scene.meshes.length).toBe(0);
    } finally { scene.dispose(); }
  });

  it('every act maps to one of the partner s eight clips', () => {
    for (const c of Object.values(ACT_CLIP)) expect(PARTNER_CLIPS).toContain(c);
    expect(clipForAct('wander', 3)).toBe('run');
    expect(clipForAct('sleep', 3)).toBe('sleep');
    expect(DRAGON_FILES.lods.length).toBe(3);
  });
});
