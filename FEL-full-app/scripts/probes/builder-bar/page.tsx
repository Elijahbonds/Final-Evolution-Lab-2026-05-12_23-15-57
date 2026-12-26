// lane/builder-bar: the Studio on a static page for ./shots.mts.
//   studio.html?view=studio      the whole Closet (components/closet-view.tsx), its two answers served by the probe
//   studio.html?view=stage       the stage alone; __look(<look>) dresses it, __cam(<numbers>) puts the camera somewhere exact
import '../art-on/knobs';
import { createElement as h, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import AvatarPreview, { type StudioApi } from '@/components/closet/avatar-preview';
import { ClosetView } from '@/components/closet-view';
import { defaultFace } from '@/lib/closet/wearable-catalog';
import { emptyCreatorDoc } from '@/lib/creator/look/doc';
import { sanitizeCreatorDoc } from '@/lib/creator/look/sanitize';
import { readBuilderBar } from '@/lib/creator/look/builderKnob';
import { START_FACES, wearFace } from '@/lib/creator/look/faces';

const W = window as unknown as Record<string, any>;
const q = new URLSearchParams(location.search);
const none = () => undefined;
const events: any = { onTapBody: (t: any) => { W.__tap = t; }, onTapPart: none, onTapEmpty: none, onMovePart: none, onTransformPart: none, onMoveSticker: none, onPadAction: none };

function Stage() {
  const api = useRef<StudioApi | null>(null);
  const [p, set] = useState<any>({ face: defaultFace(), body: 'kit-male', creator: null, frame: null, tab: q.get('tab') ?? 'face', palette: {} });
  W.__api = api;
  // a look goes in through the save route's own sanitiser, so a picture never shows what a save would drop
  // `start`: a starting face by id, put on the way the Face tab does it; `face` and `doc` go over it
  W.__look = (l0: any) => { const l = { ...l0 }; if (l.start) { const w = wearFace(defaultFace(), { ...emptyCreatorDoc(), ...(l.doc ?? {}) }, START_FACES.find((f) => f.id === l.start)!, l.body === 'kit-female'); l.face = { ...w.face, ...(l.face ?? {}) }; l.doc = w.doc; } set({ face: { ...defaultFace(), ...(l.face ?? {}) }, body: l.body ?? 'kit-male', frame: l.frame ?? null, tab: l.tab ?? 'face', palette: l.palette ?? {}, wardrobe: l.wardrobe ?? {}, accessories: l.accessories ?? [], worn: l.worn ?? [], creator: l.doc ? sanitizeCreatorDoc({ ...emptyCreatorDoc(), ...l.doc }) : null }); };
  return h(AvatarPreview, { face: p.face, palette: { jersey: '#2A3442', shorts: '#1A2230', shoes: '#E8E8E8', accent: '#C8A24A', ...p.palette }, jersey: { number: 0, name: '' }, wardrobe: { tops: 'top_lab', shorts: 'shorts_court', shoes: 'shoes_flight', ...p.wardrobe }, accessories: p.accessories ?? [], creator: p.creator, wornParts: p.worn ?? [], body: p.body, frame: p.frame, presentation: null,
    studio: { bar: readBuilderBar(), tab: p.tab, focus: null, selectedPart: null, sticker: null, region: null, knobs: false, events, apiRef: api } } as any);
}
const root = createRoot(document.getElementById('root')!);
if (q.get('view') === 'stage') root.render(h('div', { style: { position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 42%, #2b3040 0%, #14151c 70%)' } }, h(Stage)));
else root.render(h(ClosetView, { adult: true, fullBleed: true } as any));
