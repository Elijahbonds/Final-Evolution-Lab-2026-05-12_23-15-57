// lane/models-c (models pass phase 2, §4 item 5): a creature can never brick a mode. With art.creatureBodyV1 on and the bake failing,
// the modes' hooks hand back today's A2 capsule, and nothing of the failed body is left in the scene.
import { describe, expect, it, vi } from 'vitest';
import { NullEngine, Scene } from '@babylonjs/core';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import type { AdventureActor, PartnerDef } from '../contracts';

vi.mock('@/lib/sanctuary/bodyBake', () => ({ bakeGardenBody: () => { throw new Error('bake failed (test)'); } }));

describe('art.creatureBodyV1: a failing body falls back to the capsule', () => {
  it('the partner and a Coast creature come back as the capsule, and the half-built body is gone', async () => {
    const { partnerCreatureBody, zoneCreatureBody } = await import('./creatureBody');
    const { buildCreatureBody } = await import('./view');
    setFeelUser(true); setFeelSession(null); setFeelOverride('art.creatureBodyV1', 1);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const sc = new Scene(new NullEngine());
      const a = { id: 'q', radius: 0.4, height: 1.8 } as unknown as AdventureActor;
      const def = { kind: 'creature', element: 'fire', creature: { speciesId: 'cinderpup', stage: 2 } } as unknown as PartnerDef;
      const want = buildCreatureBody(sc, a, 'fire', 2);
      const names = want.meshes.map((m) => m.name.replace(/^q_/, ''));
      want.dispose();
      const before = sc.meshes.length;
      const b = partnerCreatureBody(sc, a, def, 2, null);
      expect(b.meshes.map((m) => m.name.replace(/^q_/, ''))).toEqual(names);
      expect(sc.meshes.length - before).toBe(names.length);   // only the capsule's parts: the failed garden body left nothing
      const z = zoneCreatureBody(sc, a, 'reefstone', 'earth', 0);
      expect(z.meshes.length).toBe(2);
      expect(warn).toHaveBeenCalled();
    } finally { warn.mockRestore(); resetFeelOverride('art.creatureBodyV1'); setFeelUser(false); }
  });
});
