'use client';

// /play/city — the city map and the quick menu (lane/city-shell, phase C1; WORLD-LOCATIONS-SPEC §5.5 "Menus and fast travel stay").
//   Map    every district in its map colour, Venice's courts, the square, you (north up, the sea on the left); a stop per district:
//          tap one (on the map or in the list) and you are there (fast travel: cityUi.travel → the mode's next frame).
//   Modes  the Play shelf's families, every mode one tap straight to its own page, as from the Play tab: the city is never a step
//          in front of a game (owner card 2026-12-08).

import { useSyncExternalStore, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { MapPin, X } from 'lucide-react';
import { FindCounts } from '@/components/adventure/travel-finds';   // lane/travel (travel.finds, 0 = nothing)
import { hubPos } from '@/lib/adventure/venice/hubUi';
import { CITY_DISTRICTS, CITY_NAME, CITY_RECT, CITY_STOPS, GATE_ARCHES, pieceRect, type CityDistrict } from '@/lib/adventure/city/cityLayout';
import { cityUi } from '@/lib/adventure/city/cityUi';
import { CITY_HERE, writeCityReturn } from '@/lib/adventure/city/cityReturn';   // lane/travel: a game from this list comes back to where you stood
import { v1Spots } from '@/lib/adventure/venice/hubWorld';
import { FAMILIES } from '@/lib/nav/families';
import { MODE_INFO } from '@/lib/game-data';
import { isUnlistedMode } from '@/lib/unlisted-modes';
import { DOORS_OFF, doorsOnList, type DoorsOn } from '@/lib/adventure/city/cityDoors';   // lane/city-c2: the open doors on the map
import { cityServiceDoors } from '@/lib/adventure/city/cityServices';   // lane/city-c3: and the real services' doors
import { cityArtsDoors } from '@/lib/adventure/city/cityArts';   // lane/city-c4a: and the arts'
import { citySportsDoors } from '@/lib/adventure/city/citySports';   // lane/city-c5: and the sports places'
import { cityEdgesDoors } from '@/lib/adventure/city/cityEdges';   // lane/city-c6: and the edges' places and start grids
import { cityStormDoors } from '@/lib/adventure/city/cityStormside';   // lane/city-c7: and Stormside's six (city.stormside)
import { sweepPlaceholder } from '@/lib/ui/placeholderTags';   // lane/fel-quality-phase1 #4 (ui.placeholderSweep, ships 0 = each name as before)

const W = CITY_RECT.maxX - CITY_RECT.minX, H = CITY_RECT.maxZ - CITY_RECT.minZ;

/** Pure: the district's label point (the mean of its cells' centres). */
export function labelAt(d: Pick<CityDistrict, 'cells'>): [number, number] {
  let x = 0, z = 0;
  for (const [k, r] of d.cells) { const q = pieceRect(k, r); x += (q.minX + q.maxX) / 2; z += (q.minZ + q.maxZ) / 2; }
  return [x / d.cells.length, z / d.cells.length];
}

/** Pure: the quick menu's rows — every shelved, listed mode with its own page, by family. */
export function quickModes(): Array<{ family: string; modes: Array<{ key: string; name: string; href: string }> }> {
  return FAMILIES.map((f) => ({
    family: f.label,
    modes: f.modes.filter((k) => !isUnlistedMode(k) && MODE_INFO[k]?.href).map((k) => ({ key: k, name: MODE_INFO[k].name, href: MODE_INFO[k].href })),
  })).filter((f) => f.modes.length > 0);
}

export function CityMap({ onClose, district, tab0 = 'map', doors = DOORS_OFF, world = null }: { onClose: () => void; district: string | null; tab0?: 'map' | 'modes'; doors?: DoorsOn; /** lane/travel (world.seams): every place on one map; null = the two tabs as before */ world?: ReactNode }) {
  const [tab, setTab] = useState<'map' | 'modes' | 'world'>(tab0);
  const me = useSyncExternalStore(hubPos.subscribe, hubPos.getSnapshot, () => null);
  const go = (id: string) => { cityUi.travel(id); onClose(); };
  const here = CITY_DISTRICTS.find((d) => d.id === district);
  return (
    <div data-testid="city-map" role="dialog" aria-label={`${CITY_NAME} map`} className="absolute inset-0 z-30 flex flex-col bg-black/85 p-3 pt-16 backdrop-blur">
      <div className="mx-auto flex w-full max-w-2xl items-center gap-2">
        <p className="flex-1 text-lg font-bold">{CITY_NAME}{here ? <span className="ml-2 text-base font-normal text-fel-white-75">· you are in {here.name}</span> : null}</p>
        <button type="button" onClick={onClose} data-testid="city-map-close" aria-label="Close the map" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-fel-wire-25"><X aria-hidden className="h-5 w-5" /></button>
      </div>
      <div className="mx-auto mt-2 flex w-full max-w-2xl gap-2" role="tablist">
        {(world ? (['map', 'world', 'modes'] as const) : (['map', 'modes'] as const)).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} data-testid={`city-tab-${t}`} onClick={() => setTab(t)}
            className={`min-h-[44px] flex-1 rounded-xl px-3 text-base font-bold ${tab === t ? 'bg-fel-them text-black' : 'border border-fel-wire-25 text-white'}`}>
            {t === 'map' ? 'Map · go to' : t === 'world' ? 'Every place' : 'Modes'}
          </button>
        ))}
      </div>
      {tab === 'world' ? world : tab === 'map' ? (
        <div className="mx-auto mt-3 flex min-h-0 w-full max-w-2xl flex-1 flex-col gap-3 overflow-y-auto">
          <svg data-testid="city-map-svg" viewBox={`${CITY_RECT.minX} ${CITY_RECT.minZ} ${W} ${H}`} className="w-full shrink-0 rounded-xl bg-[#1E5A86]" role="img" aria-label="The city: the sea west, the districts east of the beach">
            {CITY_DISTRICTS.map((d) => d.cells.map(([k, r]) => { const q = pieceRect(k, r); return <rect key={`${d.id}${k},${r}`} x={q.minX} y={q.minZ} width={64.5} height={64.5} fill={d.color} opacity={d.edge && !d.walkable ? 0.45 : d.id === district ? 1 : 0.8} />; }))}
            {v1Spots().map((s) => <rect key={s.id} x={s.at[0] - 9} y={s.at[1] - 15} width={18} height={30} fill="#3B6E8F" />)}
            {GATE_ARCHES.map((a) => <circle key={a.id} cx={a.x} cy={a.z} r={7} fill={a.lit ? '#FFC65A' : '#4A4F5C'} stroke="#000" strokeWidth={2} />)}
            {cityServiceDoors(doors).map((d) => <circle key={d.id} data-testid={`city-map-service-${d.id}`} cx={d.ring[0]} cy={d.ring[1]} r={7} fill={d.colors.awning} stroke="#000" strokeWidth={2}><title>{sweepPlaceholder(d.name)}</title></circle>)}
            {cityArtsDoors(doors).map((d) => <circle key={d.id} data-testid={`city-map-arts-${d.id}`} cx={d.ring[0]} cy={d.ring[1]} r={7} fill={d.colors.awning} stroke="#000" strokeWidth={2}><title>{sweepPlaceholder(d.name)}</title></circle>)}{/* lane/city-c4a */}
            {citySportsDoors(doors).map((d) => <circle key={d.id} data-testid={`city-map-sports-${d.id}`} cx={d.ring[0]} cy={d.ring[1]} r={7} fill={d.colors.awning} stroke="#000" strokeWidth={2}><title>{sweepPlaceholder(d.name)}</title></circle>)}{/* lane/city-c5 */}
            {cityEdgesDoors(doors).map((d) => <circle key={d.id} data-testid={`city-map-edges-${d.id}`} cx={d.ring[0]} cy={d.ring[1]} r={7} fill={d.colors.awning} stroke="#000" strokeWidth={2}><title>{sweepPlaceholder(d.name.replace('[PLACEHOLDER] ', ''))}</title></circle>)}{/* lane/city-c6 */}
            {cityStormDoors(doors).map((d) => <circle key={d.id} data-testid={`city-map-storm-${d.id}`} cx={d.ring[0]} cy={d.ring[1]} r={7} fill={d.isDrained ? '#6E7278' : d.colors.awning} stroke="#000" strokeWidth={2}><title>{sweepPlaceholder(d.name)}</title></circle>)}{/* lane/city-c7: grey while drained */}
            {doorsOnList(doors).map((d) => <rect key={d.id} data-testid={`city-map-door-${d.id}`} x={d.ring[0] - 9} y={d.ring[1] - 9} width={18} height={18} fill="#FFC65A" stroke="#000" strokeWidth={3}><title>{sweepPlaceholder(d.name)}</title></rect>)}
            {CITY_DISTRICTS.filter((d) => d.walkable).map((d) => { const [x, z] = labelAt(d); return <text key={d.id} x={x} y={z} textAnchor="middle" fontSize={28} fontWeight={800} fill="#fff" stroke="#000" strokeWidth={5} paintOrder="stroke">{d.name}</text>; })}
            {CITY_STOPS.map((s) => (
              <g key={s.id} role="button" aria-label={`Go to ${s.name}`} onClick={() => go(s.id)} style={{ cursor: 'pointer' }}>
                <circle cx={s.at[0]} cy={s.at[1]} r={13} fill="#facc15" stroke="#000" strokeWidth={3} />
              </g>
            ))}
            {me && <path d="M0,-22 L16,18 L0,9 L-16,18 Z" transform={`translate(${me.x} ${me.z}) rotate(${(Math.atan2(Math.sin(me.yaw), -Math.cos(me.yaw)) * 180) / Math.PI})`} fill="#fff" stroke="#000" strokeWidth={3} data-testid="city-map-me" />}
            <text x={CITY_RECT.maxX - 20} y={CITY_RECT.minZ + 40} textAnchor="end" fontSize={32} fontWeight={800} fill="#fff">N</text>
          </svg>
          <FindCounts />{/* lane/travel */}
          <ul className="grid grid-cols-1 gap-2 pb-4 sm:grid-cols-2" aria-label="Go to">
            {CITY_STOPS.map((s) => (
              <li key={s.id}>
                <button type="button" data-testid={`city-go-${s.id}`} onClick={() => go(s.id)}
                  className="inline-flex min-h-[44px] w-full items-center gap-2 rounded-xl border border-fel-wire-20 bg-fel-wash-5 px-3 text-left text-base font-bold">
                  <MapPin aria-hidden className="h-4 w-4 shrink-0 text-[#facc15]" /> {s.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="mx-auto mt-3 min-h-0 w-full max-w-2xl flex-1 overflow-y-auto pb-4" data-testid="city-modes">
          {quickModes().map((f) => (
            <section key={f.family} className="mt-2">
              <p className="text-base font-bold text-fel-white-80">{f.family}</p>
              <div className="mt-1 grid grid-cols-2 gap-2">
                {f.modes.map((m) => (
                  <Link key={m.key} href={m.href} onClick={() => writeCityReturn(CITY_HERE, m.href, Date.now())} className="inline-flex min-h-[44px] items-center rounded-xl border border-fel-wire-20 bg-fel-wash-5 px-3 text-base font-bold">{m.name}</Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
