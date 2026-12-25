// lane/builder-bar: the Studio on a static page for ./shots.mts.
//   studio.html?view=studio      the whole Closet (components/closet-view.tsx), its two answers served by the probe
//   studio.html?view=stage       the stage alone; __look(<look>) dresses it, __cam(<numbers>) puts the camera somewhere exact
import { createElement as h, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import AvatarPreview, { type StudioApi } from '@/components/closet/avatar-preview';
import { ClosetView } from '@/components/closet-view';
import { defaultFace } from '@/lib/closet/wearable-catalog';
import { emptyCreatorDoc } from '@/lib/creator/look/doc';
import { sanitizeCreatorDoc } from '@/lib/creator/look/sanitize';

const W = window as unknown as Record<string, any>;
const q = new URLSearchParams(location.search);
const none = () => undefined;
const events: any = { onTapBody: (t: any) => { W.__tap = t; }, onTapPart: none, onTapEmpty: none, onMovePart: none, onTransformPart: none, onMoveSticker: none, onPadAction: none };

function Stage() {
  const api = useRef<StudioApi | null>(null);
  const [p, set] = useState<any>({ face: defaultFace(), body: 'kit-male', creator: null, frame: null, tab: q.get('tab') ?? 'face', palette: {} });
  W.__api = api;
  // a look goes in through the save route's own sanitiser, so a picture never shows what a save would drop
  W.__look = (l: any) => set({ face: { ...defaultFace(), ...(l.face ?? {}) }, body: l.body ?? 'kit-male', frame: l.frame ?? null, tab: l.tab ?? 'face', palette: l.palette ?? {}, creator: l.doc ? sanitizeCreatorDoc({ ...emptyCreatorDoc(), ...l.doc }) : null });
  return h(AvatarPreview, { face: p.face, palette: { jersey: '#2A3442', shorts: '#1A2230', shoes: '#E8E8E8', accent: '#C8A24A', ...p.palette }, jersey: { number: 0, name: '' }, wardrobe: { tops: 'top_lab', shorts: 'shorts_court', shoes: 'shoes_flight' }, accessories: [], creator: p.creator, wornParts: [], body: p.body, frame: p.frame, presentation: null,
    studio: { tab: p.tab, focus: null, selectedPart: null, sticker: null, region: null, knobs: false, events, apiRef: api } } as any);
}
const root = createRoot(document.getElementById('root')!);
if (q.get('view') === 'stage') root.render(h('div', { style: { position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 42%, #2b3040 0%, #14151c 70%)' } }, h(Stage)));
else root.render(h(ClosetView, { adult: true, fullBleed: true } as any));
