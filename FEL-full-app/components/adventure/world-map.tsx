'use client';

// lane/travel (world.seams, ships 0): one map with every place on it, the same in the city and on the Coast: you, the city's districts, the
// Coast's land, the Sanctuary, the story, and a list of where you can go. The page decides how you get there (the boat, a door, a stop).

import { useMemo, useSyncExternalStore } from 'react';
import { BookOpen, MapPin, Sailboat, Sprout, X } from 'lucide-react';
import { CITY_DISTRICTS, pieceRect } from '@/lib/adventure/city/cityLayout';
import { hubPos } from '@/lib/adventure/venice/hubUi';
import { MAP_W, mapRuns } from '@/lib/adventure/coast/zoneWayfinding';
import { ZONE_MAX_X, ZONE_MIN_X, ZONE_MIN_Z } from '@/lib/adventure/coast/zoneLayout';
import { MAP_INK, MAP_RECT, mapPlaces, onSheet, worldPos, type GoId, type MapDoors, type MapPlace } from '@/lib/adventure/world/worldMap';
import { COLOR } from '@/lib/design/tokens';
import { PLACES } from '@/lib/adventure/world/crossings';
import { WORLD, type WorldPlace } from '@/lib/adventure/world/islands';

const W = MAP_RECT.maxX - MAP_RECT.minX, H = MAP_RECT.maxZ - MAP_RECT.minZ;
const PX = (ZONE_MAX_X - ZONE_MIN_X) / MAP_W;   // the Coast's own map is in pixels: back to metres
const ICON = { coast: Sailboat, sanctuary: Sprout, story: BookOpen } as const;
const iconOf = (p: MapPlace) => ICON[p.go as keyof typeof ICON] ?? MapPin;

/** The sheet and the list, without a frame (the city shows them in a tab of its map). */
export function WorldMapBody({ here, doors, onGo }: { here: WorldPlace; doors: MapDoors; onGo: (id: GoId) => void }) {
  const city = useSyncExternalStore(hubPos.subscribe, hubPos.getSnapshot, () => null), coast = useSyncExternalStore(worldPos.subscribe, worldPos.getSnapshot, () => null);
  const raw = here === 'city' ? city : here === 'sanctuary' ? { x: 0, z: 0, yaw: 0 } : coast?.place === 'coast' ? coast : null, me = raw ? { ...onSheet(here, raw.x, raw.z), yaw: raw.yaw } : null;
  const runs = useMemo(() => mapRuns().map((r) => ({ kind: r.kind, w: r.w * PX, h: r.h * PX, ...onSheet('coast', ZONE_MIN_X + r.x * PX, ZONE_MIN_Z + r.y * PX) })), []);
  const places = mapPlaces(here, doors), r = PLACES.coast.rect, coastAt = onSheet('coast', (r.minX + r.maxX) / 2, r.minZ);
  const label = (x: number, z: number, t: string) => <text x={x} y={z} textAnchor="middle" fontSize={76} fontWeight={800} fill={COLOR.text} stroke={COLOR.bg} strokeWidth={14} paintOrder="stroke">{t}</text>;
  return (
    <div data-testid="world-map" className="mx-auto mt-3 flex min-h-0 w-full max-w-2xl flex-1 flex-col gap-3 overflow-y-auto">
      <svg data-testid="world-map-svg" viewBox={`${MAP_RECT.minX} ${MAP_RECT.minZ} ${W} ${H}`} role="img" aria-label={`Every place: ${PLACES.city.name}, ${PLACES.coast.name} to the north over the sea${doors.sanctuary ? ', the Sanctuary’s island' : ''}`} className="max-h-[55dvh] w-full shrink-0 rounded-xl" style={{ background: MAP_INK.sea }}>
        {CITY_DISTRICTS.map((d) => d.cells.map(([k, c]) => { const q = pieceRect(k, c); return <rect key={`${d.id}${k},${c}`} x={q.minX} y={q.minZ} width={64.5} height={64.5} fill={d.color} opacity={d.edge && !d.walkable ? 0.45 : 0.85} />; }))}
        {runs.map((q, i) => <rect key={i} x={q.x} y={q.z} width={q.w + 0.5} height={q.h + 0.5} fill={MAP_INK[q.kind]} />)}
        {label((PLACES.city.rect.minX + PLACES.city.rect.maxX) / 2, 120, PLACES.city.name)}
        {label(coastAt.x, coastAt.z - 30, PLACES.coast.name)}
        {places.map((p) => (
          <g key={p.go} role="button" tabIndex={0} aria-label={`${p.name}, ${p.way}`} data-testid={`world-at-${p.go}`} onClick={() => onGo(p.go)} onKeyDown={(e) => { if (e.key === 'Enter') onGo(p.go); }} style={{ cursor: 'pointer' }}>
            {p.big ? <><circle cx={p.x} cy={p.z} r={62} fill={p.go === 'sanctuary' || p.go === 'story' ? MAP_INK[p.go] : COLOR.them} opacity={p.go === 'coast' ? 0.9 : 1} stroke={COLOR.bg} strokeWidth={8} />{p.go !== 'coast' && label(p.x, p.z + 150, p.name)}</>
              : <circle cx={p.x} cy={p.z} r={24} fill={COLOR.them} stroke={COLOR.bg} strokeWidth={5} />}
          </g>
        ))}
        {me && <path data-testid="world-map-me" d="M0,-60 L44,48 L0,24 L-44,48 Z" transform={`translate(${me.x} ${me.z}) rotate(${(Math.atan2(Math.sin(me.yaw), -Math.cos(me.yaw)) * 180) / Math.PI})`} fill={COLOR.text} stroke={COLOR.bg} strokeWidth={8} />}
      </svg>
      <ul className="grid grid-cols-1 gap-2 pb-4 sm:grid-cols-2" aria-label="Go to">
        {places.map((p) => { const I = iconOf(p); return (
          <li key={p.go}>
            <button type="button" data-testid={`world-go-${p.go}`} onClick={() => onGo(p.go)}
              className={`inline-flex min-h-[44px] w-full items-center gap-2 rounded-xl border px-3 text-left text-base font-bold ${p.big ? 'border-fel-wire-30 bg-fel-wash-10' : 'border-fel-wire-20 bg-fel-wash-5'}`}>
              <I aria-hidden className="h-4 w-4 shrink-0 text-fel-them" /> <span className="flex-1">{p.name}</span> <span className="text-sm font-normal text-fel-white-75">{p.way}</span>
            </button>
          </li>); })}
      </ul>
    </div>
  );
}

/** The whole screen, for a place that has no map of its own (the Coast). */
export function WorldMap({ here, doors, onGo, onClose }: { here: WorldPlace; doors: MapDoors; onGo: (id: GoId) => void; onClose: () => void }) {
  return (
    <div data-testid="world-map-dialog" role="dialog" aria-label="Map of every place" className="absolute inset-0 z-30 flex flex-col bg-fel-backdrop-80 p-3 pt-16 backdrop-blur">
      <div className="mx-auto flex w-full max-w-2xl items-center gap-2">
        <p className="flex-1 text-lg font-bold">Map<span className="ml-2 text-base font-normal text-fel-white-75">· you are at {WORLD[here].name}</span></p>
        <button type="button" onClick={onClose} data-testid="world-map-close" aria-label="Close the map" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-fel-wire-25"><X aria-hidden className="h-5 w-5" /></button>
      </div>
      <WorldMapBody here={here} doors={doors} onGo={onGo} />
    </div>
  );
}
