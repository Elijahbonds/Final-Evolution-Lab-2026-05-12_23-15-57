// hero-closet: the screens that show a player themself (the profile, the Closet, the Creator, the workouts), each alone on a page, for
// ./screens.mts. The components are the app's own; the two answers they read are served by the probe.
//   screens.html?screen=closet|creator|profile|workouts|muscles&art.heroOne=3
import '../art-on/knobs';
import { createElement as h, useState } from 'react';
import { createRoot } from 'react-dom/client';
import AvatarPreview from '@/components/closet/avatar-preview';
import CreatorPreview from '@/components/creator/editor/creator-preview';
import Athlete3D from '@/components/profile-v2/athlete-3d';
import ExerciseStage from '@/components/library/exercise-stage';
import { bindPreview } from '@/lib/creator/editor/previewBinding';
import { identityFrom } from '@/lib/babylon/core/playerIdentity';
import { CharacterLibrary } from '@/lib/babylon/core/CharacterLibrary';

const W = window as unknown as Record<string, any>;
const q = new URLSearchParams(location.search), screen = q.get('screen') ?? 'closet';
// what the page spawned, newest last
const bodies: any[] = (W.__bodies = []); const spawn = CharacterLibrary.spawn;
CharacterLibrary.spawn = async (...a: Parameters<typeof spawn>) => { const s = await spawn(...a); bodies.push({ s, scene: a[0], t: performance.now() }); return s; };
const live = () => bodies.filter((b) => !b.s.root.isDisposed());
W.__report = () => live().map(({ s }) => ({ finished: s.root.metadata?.felFinishedBody === true, scale: s.root.scaling.asArray().map((v: number) => +v.toFixed(3)),
  tris: Math.round(s.root.getChildMeshes(false).filter((m: any) => m.isVisible && m.isEnabled() && !m.name.startsWith('__')).reduce((n: number, m: any) => n + m.getTotalIndices() / 3, 0)), mats: [...new Set(s.root.getChildMeshes(false).filter((m: any) => m.isVisible && m.isEnabled()).map((m: any) => m.material?.name))].slice(0, 12) }));
W.__spawns = () => bodies.length;

function Closet() {
  const id = identityFrom(W.__ANSWERS.closet, W.__ANSWERS.body, null);
  const [p, set] = useState<any>({ face: id.face, palette: id.palette, jersey: id.jersey ?? { number: 0, name: '' }, wardrobe: id.wardrobe, accessories: id.accessories ?? [], creator: id.creator ?? null, wornParts: id.wornParts ?? [], frame: null, presentation: null, body: id.body });
  W.__edit = (e: any) => set((v: any) => ({ ...v, ...e, face: { ...v.face, ...(e.face ?? {}) }, wardrobe: { ...v.wardrobe, ...(e.wardrobe ?? {}) }, palette: { ...v.palette, ...(e.palette ?? {}) } }));
  // ?tab=face: the Studio's tools too; __edit({ tab: 'paint' }) opens one, and a tap says what it hit
  const none = () => undefined, events: any = { onTapBody: (t: any) => { W.__tap = t.finest; }, onTapPart: none, onTapEmpty: () => { W.__tap = 'empty'; }, onMovePart: none, onTransformPart: none, onMoveSticker: none, onPadAction: none };
  const tab = p.tab ?? q.get('tab');
  return h(AvatarPreview, tab ? { ...p, studio: { tab, focus: null, selectedPart: null, sticker: null, region: null, knobs: true, events } } : p);
}
function Creator() {
  const [v, set] = useState<any>({}); W.__edit = (e: any) => set((o: any) => { const n = { ...o }; for (const k of Object.keys(e)) n[k] = { ...(o[k] ?? {}), ...e[k] }; return n; });
  return h(CreatorPreview, { binding: bindPreview(v), height: innerHeight - 60 });
}
function Workouts() {
  const [p, set] = useState<any>({ view: screen === 'muscles' ? 'muscles' : 'demo', clip: q.get('clip') ?? 'ex_squat', hold: null, side: 'front', muscles: { primary: ['quads'], secondary: ['glutes'] } });
  W.__edit = (e: any) => set((o: any) => ({ ...o, ...e }));
  return h(ExerciseStage, { ...p, onState: (s: string) => { W.__stage = s; } });
}
const Profile = () => h(Athlete3D, { label: 'x', onLive: () => { W.__stage = 'ready'; }, onFailed: () => { W.__stage = 'failed'; }, wantSnapshot: () => true, onSnapshot: (s: any) => { W.__poster = { idHash: s.idHash, w: s.w, h: s.h }; } } as any);
const S: Record<string, any> = { closet: Closet, creator: Creator, workouts: Workouts, muscles: Workouts, profile: Profile };
createRoot(document.getElementById('root')!).render(h('div', { style: { position: 'absolute', inset: 0, background: '#15151d' } }, h(S[screen])));
