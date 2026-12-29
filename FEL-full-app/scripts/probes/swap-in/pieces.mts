// lane/rivals-one: an opponent spawned by the game's own library with what he is known by, posed in clips, every mesh written out as triangles: does a piece cut into
// the skin or the shirt? OUTF=<file.json> npx tsx scripts/probes/swap-in/pieces.mts <key> <desktop|mobile> <clip@share,...|list>
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as F0 from '../../../lib/feel-panel/feel.ts'; import * as R0 from '../../../lib/babylon/core/athleteRoster.ts'; import * as L0 from '../../../lib/babylon/core/CharacterLibrary.ts';
const un = (m: any): any => m.default ?? m; const need = createRequire(import.meta.url), BJ = need('@babylonjs/core');   // (the copy the game's own code gets)
need('@babylonjs/loaders/glTF');
// (the loader brings a second copy of the material class here: without this the dressing takes no material for one, and the finished body is turned away)
Object.defineProperty(BJ.PBRMaterial, Symbol.hasInstance, { value: (x: any) => x?.getClassName?.() === 'PBRMaterial' });
const FE = un(F0), RO = un(R0), LI = un(L0);
globalThis.fetch = (async () => ({ ok: false, json: async () => null })) as any;
const real = BJ.SceneLoader.LoadAssetContainerAsync.bind(BJ.SceneLoader);
BJ.SceneLoader.LoadAssetContainerAsync = ((r: string, f: string, s: any) => real('', `data:model/gltf-binary;base64,${readFileSync(`public${r}${f}`).toString('base64')}`, s, undefined, '.glb'));
FE.setFeelUser(true); FE.setFeelSession(null); FE.setFeelOverride('art.rivalsOne', 1); const [who, tier] = process.argv.slice(2);
// WEARS=headband,armsleeve: these pieces instead of his own
if (process.env.WEARS) (need('../../../lib/babylon/core/rivalsOne.ts').RIVAL_LOOKS[who].wears as any).items = process.env.WEARS.split(',');
(RO.MODE_CAST as any).onevone = [who]; const scene = new BJ.Scene(new BJ.NullEngine()); new BJ.FreeCamera('c', new BJ.Vector3(0, 1, 3), scene); scene.metadata = { felTier: tier, felModeId: 'onevone' };
const log = console.info; console.info = () => {}; const s = await LI.CharacterLibrary.spawn(scene, RO.DEFAULT_HERO_URL, { role: 'opponent', tint: '#ff2d78' }); console.info = log;
const ms = s.root.getChildMeshes().filter((m: any) => m.skeleton && m.isEnabled() && m.isVisible && m.getTotalVertices()); console.log(s.root.metadata.felBodyFile, ms.map((m: any) => `${m.name}:${m.getTotalVertices()}`).join(' '));
const groups = scene.animationGroups.filter((g: any) => g.targetedAnimations.length); console.log(groups.length, 'clips');
if (process.argv[4] === 'list') { console.log(groups.map((g: any) => g.name).join(' ')); process.exit(0); }
const want = (process.argv[4] ?? '').split(',').filter(Boolean), out: any[] = [];
const bind = s.skeleton.bones.map((b: any) => b.getTransformNode()).filter(Boolean).map((n: any) => ({ n, q: n.rotationQuaternion.clone() }));
const snap = (name: string) => { for (const { n } of bind) n.computeWorldMatrix(true); for (const m of ms) m.skeleton.prepare(true); out.push({ name, parts: ms.map((m: any) => ({ name: m.name, P: Array.from(m.getPositionData(true, true)).map((x: any) => +x.toFixed(5)), M: Array.from(m.computeWorldMatrix(true).m), I: out.length ? undefined : Array.from(m.getIndices()) })) }); };
for (const g of groups) g.stop(); snap('rest');
for (const w of want) { const [n, t] = w.split('@'), g = groups.find((g: any) => g.name === n || g.name.endsWith(n)); if (!g) { console.log('no', n); continue; }
  for (const { n, q } of bind) n.rotationQuaternion.copyFrom(q); const at = g.from + (g.to - g.from) * +t; for (const ta of g.targetedAnimations) if (ta.animation.targetProperty === 'rotationQuaternion') ta.target.rotationQuaternion.copyFrom(ta.animation.evaluate(at)); snap(w); }
writeFileSync(`${process.env.OUTF}`, JSON.stringify(out)); process.exit(0);
