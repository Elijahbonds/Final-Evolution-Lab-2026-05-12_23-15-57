// models-q: the zone page's own entry (the REAL mode through runMode, scripts/probes/coast-islands/zone-entry.ts) with every
// CharacterLibrary.spawn recorded, so ./lod-ab.mts can spawn the same body again from another file on a frozen frame (build-site.mjs).
import { CharacterLibrary, type SpawnedCharacter, type SpawnOpts } from '@/lib/babylon/core/CharacterLibrary';
import { applyIdentity, resolveIdentity } from '@/lib/babylon/core/playerIdentity';
import { registerCrowdBody } from '@/lib/babylon/visual/CrowdLod';
import { hasLodSet, lodSets } from '@/lib/babylon/core/autoLod';
import { lodUrl } from '@/lib/babylon/core/lodSpec';
import { bodyFitPending } from '@/lib/babylon/core/bodyMask';
import type { Scene } from '@babylonjs/core';

interface Rec { url: string; opts: SpawnOpts; body: SpawnedCharacter }
const recs: Rec[] = [];
const spawn = CharacterLibrary.spawn;
let probing = false;
CharacterLibrary.spawn = async function (scene: Scene, url: string, opts: SpawnOpts = {}) {
  const mine = probing; const o = { ...opts, position: opts.position?.clone() };
  const body = await spawn.call(CharacterLibrary, scene, url, opts);
  if (!mine) recs.push({ url, opts: o, body });
  return body;
};
/** The same spawn again (the same person, look and options), its file chosen by `file(url, role)` (null: the file today's rule picks). */
async function twin(scene: Scene, r: Rec, file: ((url: string, role: string) => string | null) | null): Promise<SpawnedCharacter> {
  const f = (r.body as unknown as { __fel: { roster: string | null; role: 'player' | 'opponent'; key: string } }).__fel;
  const W = globalThis as unknown as { __FEL_FILE?: unknown };
  probing = true; W.__FEL_FILE = file ?? undefined;
  try {
    const t = await CharacterLibrary.spawn(scene, r.url, { ...r.opts, position: r.opts.position?.clone(), role: f.role, __roster: f.roster, __key: f.key, __probe: true } as SpawnOpts);
    if (f.role === 'player' && r.opts.identity === false) applyIdentity(t, await resolveIdentity());   // CharacterPipeline.spawnPlayer's own second step
    if ((scene.metadata as { felCrowdLod?: { bodies: Array<{ root: unknown }> } } | null)?.felCrowdLod?.bodies.some((b) => b.root === r.body.root)) registerCrowdBody(scene, t.root);
    return t;
  } finally { probing = false; W.__FEL_FILE = undefined; }
}
(window as unknown as Record<string, unknown>).__LODAB = { recs, twin, hasLodSet, lodSets, lodUrl, bodyFitPending };

import '../coast-islands/zone-entry';
