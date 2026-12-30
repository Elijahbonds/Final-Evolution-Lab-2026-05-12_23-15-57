'use client';
// The pieces, drawn with the switch forced one way: `old` = ui.oneFace 0, `new` = 1 (set on this page only).
import { useEffect, useState } from 'react';
import { RosterStrip } from '@/components/coach/coach-queue/roster-strip';
import { GroupTileGrid } from '@/components/group-sessions-8/tile-grid';
import { ProfilePhoto } from '@/components/creator-platform/creator-frame';
import { PersonFace } from '@/components/people/person-face';
import { FACE_SIZES, type FaceSize } from '@/lib/people/face';

const PEOPLE = ['Maya Okafor', 'Dev Patel', 'Lucía Fernández', 'Sam', 'Noor Al-Amin', 'Kenji Watanabe', 'Aaliyah Brooks', 'Tomás de la Cruz', 'Priya', 'Jordan Ellis', 'Chen Wei', 'Ola Adeyemi'];
const ROSTER = PEOPLE.map((name, i) => ({ id: `a${i}`, name, days: [1, 0, 1, 1, 0, 0, 1].map((d, k) => ((k + i) % 3 ? d : 0)), programId: null }));
const PEERS = PEOPLE.slice(0, 4).map((name, i) => ({ peerId: `p${i}`, name, role: (i ? 'athlete' : 'coach') as 'coach' | 'athlete', ready: true, videoOff: true, stream: null }));

export function OneFaceSheet({ side }: { side: 'old' | 'new' }) {
  const [ready, setReady] = useState(false);
  useEffect(() => { void import('@/lib/feel-panel/feel').then((m) => { m.setFeelUser(true); m.setFeelSession(null); if (side === 'new') m.setFeelOverride('ui.oneFace', 1); else m.resetFeelOverride('ui.oneFace'); setReady(true); }); }, [side]);
  if (!ready) return null;
  return (
    <div data-sheet-ready className="mx-auto flex max-w-[680px] flex-col gap-6 text-white">
      <h1 className="text-sm text-fel-dim">{side === 'new' ? 'The shared face (ui.oneFace 1)' : 'Today (ui.oneFace 0)'}</h1>
      <RosterStrip roster={ROSTER} onOpen={() => {}} />
      <div><GroupTileGrid peers={PEERS} localPeerId="p1" spotlightPeerId={null} canCoachControl={false} /></div>
      <div className="flex items-end gap-4">
        <ProfilePhoto name="Maya Okafor" photoUrl={null} /><ProfilePhoto name="Dev Patel" photoUrl="/brand/missing-picture.jpg" /><ProfilePhoto name="Elijah Bonds" photoUrl="/brand/bonds-dunk-gym.jpg" />
      </div>
      {side === 'new' && <div className="flex items-end gap-3">{(Object.keys(FACE_SIZES) as FaceSize[]).map((s) => <PersonFace key={s} name="Noor Al-Amin" size={s} ring={s === 'md'} />)}</div>}
    </div>
  );
}
