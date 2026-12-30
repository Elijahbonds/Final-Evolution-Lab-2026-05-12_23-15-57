'use client';

// /play/coast, open-world pass phase 3 (finding your way), behind coast.wayfinding (0 = none of this): the mini-map — the land
// and the shallows as they are, the dock and the bridge, the boat, the sports spots, the townsfolk with a quest to give, your
// quest's goal in gold with a line to it, and you — north up, top centre between the way back and the log; on an
// upright phone (2026-12-30, pictured: it lay under the Map and Quests buttons) smaller, under the way back. It draws nothing
// until the mode says where you are (lib/adventure/coast/zoneWayfinding.ts zonePos: null with the knob off).

import { useMemo, useSyncExternalStore } from 'react';
import { MAP_H, MAP_W, goalFor, mapDecks, mapMarks, mapRuns, toZoneMap, wayStatus, zonePos } from '@/lib/adventure/coast/zoneWayfinding';
import type { QuestEntry } from '@/lib/adventure/coast/zoneQuests';

const MARK_FILL = { boat: '#1F6FB2', sport: '#facc15', person: '#ffffff' } as const;

export function CoastMiniMap({ quests }: { quests: readonly QuestEntry[] }) {
  const me = useSyncExternalStore(zonePos.subscribe, zonePos.getSnapshot, zonePos.getSnapshot);
  const runs = useMemo(() => (me ? mapRuns() : []), [me !== null]);   // eslint-disable-line react-hooks/exhaustive-deps
  const decks = useMemo(() => mapDecks(), []);
  const marks = useMemo(() => mapMarks(quests), [quests]);
  if (!me) return null;
  const goal = goalFor(quests, me);
  const [px, py] = toZoneMap(me.x, me.z);
  const deg = (Math.atan2(Math.sin(me.yaw), -Math.cos(me.yaw)) * 180) / Math.PI;
  const g = goal ? toZoneMap(goal.x, goal.z) : null;
  return (
    <div data-testid="coast-minimap" className="pointer-events-none absolute left-1/2 top-3 z-10 -translate-x-1/2 max-[479px]:left-3 max-[479px]:top-[3.75rem] max-[479px]:translate-x-0 rounded-xl border border-fel-wire-15 bg-black/55 p-1.5 backdrop-blur">
      <p data-testid="coast-minimap-status" className="sr-only" aria-live="polite">{wayStatus(goal, me)}</p>
      <svg aria-hidden="true" className="max-[479px]:h-auto max-[479px]:w-[84px]" width={MAP_W} height={MAP_H} viewBox={`0 0 ${MAP_W} ${MAP_H}`}>
        <rect x={0} y={0} width={MAP_W} height={MAP_H} rx={4} fill="#1B4F72" opacity={0.55} />
        {runs.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.kind === 'land' ? '#E8D3A8' : '#6FB7C9'} opacity={r.kind === 'land' ? 0.95 : 0.7} />)}
        {decks.map((d, i) => <line key={i} x1={d[0]} y1={d[1]} x2={d[2]} y2={d[3]} stroke="#8B5E3C" strokeWidth={1.5} />)}
        {marks.map((m) => <circle key={m.id} data-testid={`coast-minimap-${m.id}`} cx={m.x} cy={m.y} r={m.kind === 'person' ? 2 : 2.6} fill={MARK_FILL[m.kind]} stroke="#000" strokeWidth={0.6} />)}
        {g && <line data-testid="coast-minimap-way" x1={px} y1={py} x2={g[0]} y2={g[1]} stroke="#FFD166" strokeWidth={1} strokeDasharray="3 2" />}
        {g && <circle data-testid="coast-minimap-goal" cx={g[0]} cy={g[1]} r={4} fill="none" stroke="#FFD166" strokeWidth={1.8} />}
        <path d="M0,-5 L3.8,4 L0,2 L-3.8,4 Z" transform={`translate(${px} ${py}) rotate(${deg})`} fill="#fff" stroke="#000" strokeWidth={0.9} />
      </svg>
    </div>
  );
}
