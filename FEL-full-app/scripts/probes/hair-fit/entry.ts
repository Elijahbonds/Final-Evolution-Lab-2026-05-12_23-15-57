// hair-fit: the static zone page's entry (the REAL mode through runMode, ../coast-islands/zone-entry.ts) with the player's body kept, so
// ./shots.mts can put another hairstyle, or the other value of art.hairFollow, on the same body on the same frozen frame.
//   ?body=kit-female (the body a guest never gets to pick)   ?hair=<HAIR_STYLES name>
import { CharacterPipeline } from '@/lib/babylon/core/characterPipeline';
import { identityFrom, primeIdentity } from '@/lib/babylon/core/playerIdentity';
import type { SpawnedCharacter } from '@/lib/babylon/core/CharacterLibrary';
import { hairMeshesOf, syncHair } from '@/lib/babylon/creator/hair/renderHair';
import { resolveHair } from '@/lib/creator/look/hair';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

const q = new URLSearchParams(window.location.search);
const id = identityFrom(null, { body: (q.get('body') ?? 'kit-male') } as never, null);
if (q.get('hair')) id.face = { ...id.face, hairStyle: q.get('hair')! };
if (q.get('body') || q.get('hair')) primeIdentity(id);   // neither: the guest exactly as the game reads one
const W = window as unknown as Record<string, unknown>;
const spawn = CharacterPipeline.spawnPlayer;
CharacterPipeline.spawnPlayer = async function (...a: Parameters<typeof spawn>) { const b = await spawn.apply(CharacterPipeline, a); W.__me = b; return b; };
W.__hair = (style: string, follow: number) => {
  setFeelUser(true); setFeelSession(null); setFeelOverride('art.hairFollow', follow);
  const me = W.__me as SpawnedCharacter;
  const r = syncHair(me, resolveHair({ ...id.face, hairStyle: style }, null, {}), { cover: 'none' });
  return { style: r?.style, verts: r?.verts, tris: r?.tris, draws: r?.draws, rebuilt: r?.rebuilt };
};
W.__hairMeshes = () => hairMeshesOf((W.__me as SpawnedCharacter).root).length;

import '../coast-islands/zone-entry';
