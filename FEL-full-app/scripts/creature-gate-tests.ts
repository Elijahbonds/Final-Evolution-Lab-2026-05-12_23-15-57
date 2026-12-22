#!/usr/bin/env -S npx tsx
/**
 * scripts/creature-gate-tests.ts — THE CREATURE GATE 0 (lane/models-k, models pass phase 9; docs/MODELS-PASS-AUDIT.md §5 phase 9).
 *
 * The art agent's creature files reach a mode only through lib/babylon/creatures/creatureLoader.ts, which gates each one first
 * (lib/babylon/creatures/creatureGate.ts): one bone prefix, at most 70 bones, a partner's eight clips (idle walk run eat sleep happy pet
 * notice) and five faces (blink happy eat sad surprised). This suite holds the gate to its rules headlessly, on a small fixture made in
 * code (lib/babylon/creatures/fixtures/creatureFixture.ts) and on the shipped ride dragon's three files (65 `DR_` bones, eight clips,
 * five morphs: the precedent the art follows). The loader itself, in Babylon, is lib/babylon/creatures/creatureLoader.test.ts.
 *
 * Run:  npx tsx scripts/creature-gate-tests.ts                    (the suite)
 *       npx tsx scripts/creature-gate-tests.ts <file.glb> [prefix] (gate one file from the art inbox as a partner; prints the result)
 */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PARTNER_CLIPS, PARTNER_MORPHS, clipKey, factsFromGltf, gateCreature, glbJson, partnerRules, prefixOf } from '../lib/babylon/creatures/creatureGate';
import { DRAGON_RULES } from '../lib/babylon/creatures/creatureLoader';
import { creatureFixtureGlb, type FixtureOpts } from '../lib/babylon/creatures/fixtures/creatureFixture';

const APP = path.join(__dirname, '..');

if (process.argv[2]) {
  const facts = factsFromGltf(glbJson(new Uint8Array(readFileSync(path.resolve(process.argv[2])))));
  const g = gateCreature(facts, partnerRules(process.argv[3] ?? null));
  console.log(JSON.stringify({ file: process.argv[2], ...g, triangles: facts.triangles, materials: facts.materials }, null, 1));
  process.exit(g.ok ? 0 : 1);
}

let pass = 0;
const ok = (n: string, fn: () => void) => { fn(); pass++; console.log(`  ✓ ${n}`); };
const facts = (o: FixtureOpts) => factsFromGltf(glbJson(creatureFixtureGlb(o)));
const GOOD: FixtureOpts = { prefix: 'cinderpup', bones: 24, clips: PARTNER_CLIPS.map((c) => `cinderpup_${c}`), morphs: [...PARTNER_MORPHS] };

console.log('creature gate');
ok('names: a bone prefix, a clip key', () => {
  assert.equal(prefixOf('DR_WingUpper_L'), 'DR');
  assert.equal(prefixOf('Hips'), null);
  assert.equal(clipKey('DR_Idle_Coil', 'DR'), 'idle_coil');
  assert.equal(clipKey('cinderpup_Walk', 'cinderpup'), 'walk');
  assert.equal(clipKey('Walk', 'cinderpup'), 'walk');
});
ok('a good fixture passes (its own prefix, 24 bones, the eight clips, the five faces)', () => {
  const g = gateCreature(facts(GOOD), partnerRules('cinderpup'));
  assert.deepEqual([g.ok, g.prefix, g.bones, g.errors], [true, 'cinderpup', 24, []]);
  assert.deepEqual(Object.keys(g.clipKeys).sort(), [...PARTNER_CLIPS].sort());
});
ok('70 bones pass, 71 fail', () => {
  assert.equal(gateCreature(facts({ ...GOOD, bones: 70 }), partnerRules()).ok, true);
  assert.deepEqual(gateCreature(facts({ ...GOOD, bones: 71 }), partnerRules()).errors, ['71 bones, at most 70']);
});
ok('a bad prefix fails: the wrong id, a bone with none, two prefixes', () => {
  assert.deepEqual(gateCreature(facts(GOOD), partnerRules('gardenite')).errors, ['bone prefix cinderpup_, wanted gardenite_']);
  assert.match(gateCreature(facts({ ...GOOD, rename: { index: 5, name: 'Spine' } }), partnerRules()).errors[0], /without a prefix: Spine/);
  assert.match(gateCreature(facts({ ...GOOD, rename: { index: 5, name: 'mixamorig_Spine' } }), partnerRules()).errors[0], /more than one bone prefix/);
});
ok('a missing clip fails, and so does a missing face', () => {
  assert.deepEqual(gateCreature(facts({ ...GOOD, clips: GOOD.clips!.filter((c) => !c.endsWith('notice')) }), partnerRules()).errors, ['missing clips: notice']);
  assert.deepEqual(gateCreature(facts({ ...GOOD, morphs: PARTNER_MORPHS.filter((m) => m !== 'sad') }), partnerRules()).errors, ['missing morphs: sad']);
});
ok('clips given as separate files count (the art brief: one animation-only file a clip)', () => {
  const f = factsFromGltf(glbJson(creatureFixtureGlb({ ...GOOD, clips: [] })), PARTNER_CLIPS);
  assert.equal(gateCreature(f, partnerRules('cinderpup')).ok, true);
});
ok('no skin fails (a creature has its own skeleton)', () => {
  assert.match(gateCreature(facts({ ...GOOD, animationOnly: true }), partnerRules()).errors[0], /no skinned bones/);
});
ok('budgets are notes, not failures: materials and LOD2 triangles', () => {
  const g = gateCreature({ ...facts(GOOD), materials: 4, triangles: 2400 }, partnerRules(null, { lod2: true }));
  assert.equal(g.ok, true);
  assert.deepEqual(g.notes, ['4 materials (the brief asks at most 3)', '2400 triangles (the brief asks at most 2000 at this LOD)']);
});
ok('the shipped dragon (LOD0, LOD1, LOD2): 65 DR_ bones, eight clips, five morphs pass its own rules; as a partner it names what is missing', () => {
  for (const f of ['fel-dragon-p4s5-lod0.glb', 'fel-dragon-p4s5-lod1.glb', 'fel-dragon-p4s5-lod2.glb']) {
    const d = factsFromGltf(glbJson(new Uint8Array(readFileSync(path.join(APP, 'public/models/dragon', f)))));
    const g = gateCreature(d, DRAGON_RULES);
    assert.deepEqual([g.ok, g.prefix, g.bones, Object.keys(g.clipKeys).length, d.morphs.length], [true, 'DR', 65, 8, 5], f);
    const p = gateCreature(d, partnerRules('DR'));
    assert.equal(p.ok, false, f);
    assert.deepEqual(p.errors, [`missing clips: ${PARTNER_CLIPS.join(', ')}`, `missing morphs: ${PARTNER_MORPHS.join(', ')}`], f);
  }
});
console.log(`creature-gate-tests: ${pass} passed`);
