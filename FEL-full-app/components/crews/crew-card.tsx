'use client';

// quality pass 20 (audit Phase 14, "Crews and the social layer"): the crew card. A squad or a team seen as a crew: its own name,
// its member COUNT, a home place in the city, the crew standing (the step that place has for the player on this device) and the
// city rivals this device already knows. Behind crew.card: at 0 nothing is drawn and no device store is read.
//
// NOTHING HERE REACHES ANOTHER PERSON. No member is named, nothing is typed, nothing is sent: the picks (crew.identity) are a
// colour, an emblem and a home place from fixed lists, kept on this device. The only links are the real routes of the games a
// city rival plays (crew.rivalry). docs/DESIGN-CREWS-SOCIAL.md has the rules; components/crews/crew-card.test.tsx scans this file.
//
// Phones: one column, no fixed widths; every control is 44 px tall. Not seen on a screen yet.
import { useEffect, useState } from 'react';
import { Anchor, Compass, Crown, Flame, Leaf, Mountain, Rocket, Shield, Star, Sun, Waves, Zap, type LucideIcon } from 'lucide-react';
import { Chip, EmptyNote } from '@/components/ui/fel';
import { GROUP_COLORS } from '@/lib/groups/types';
import {
  CREW_COLOURS, CREW_EMBLEMS, buildCrewCard, crewPlaces, pickCrewLook, resetCrewLook, subscribeCrewPrefs,
  type CrewCardModel, type CrewDeviceOpts, type CrewEmblemId, type CrewSource,
} from '@/lib/crews';
import { CREW_COPY } from '@/lib/crews/lines';
import { crewCardOn, crewIdentityOn, crewRivalryOn } from '@/lib/crews/switches';

/** One picture per emblem id: the whole list, nothing else can be drawn. */
export const CREW_EMBLEM_ICONS: Readonly<Record<CrewEmblemId, LucideIcon>> = {
  star: Star, bolt: Zap, flame: Flame, shield: Shield, crown: Crown, wave: Waves,
  mountain: Mountain, rocket: Rocket, leaf: Leaf, anchor: Anchor, compass: Compass, sun: Sun,
};

export interface CrewPicker {
  places: ReadonlyArray<{ id: string; name: string }>;
  onColour: (c: CrewCardModel['colour']) => void;
  onEmblem: (e: CrewEmblemId) => void;
  onHome: (placeId: string | null) => void;
  onReset: () => void;
}

const h3 = 'mt-5 text-[14px] font-bold text-fel-white-90';

/** The card's markup from a model (the tests render this). `picker` = the crew look controls (crew.identity); `showRivals` = crew.rivalry. */
export function CrewCardView({ card, picker, showRivals = false }: { card: CrewCardModel; picker?: CrewPicker | null; showRivals?: boolean }) {
  const Emblem = CREW_EMBLEM_ICONS[card.emblem];
  return (
    <section data-testid="crew-card" data-crew-kind={card.kind} data-crew-colour={card.colour} data-crew-emblem={card.emblem}
      className="rounded-2xl border bg-white/[0.03] px-4 py-4 text-white" style={{ borderColor: `${card.colourHex}55` }}>
      <div className="flex min-w-0 items-start gap-3">
        <span role="img" aria-label={`${card.emblemLabel} emblem`} className="grid h-12 w-12 shrink-0 place-items-center rounded-xl"
          style={{ background: `${card.colourHex}22`, boxShadow: `inset 0 0 0 1px ${card.colourHex}88` }}>
          <Emblem aria-hidden className="h-6 w-6" style={{ color: card.colourHex }} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-bold uppercase tracking-wide text-fel-white-70">{CREW_COPY.title}</p>
          <h2 data-crew-name className="break-words text-[18px] font-bold leading-tight">{card.name}</h2>
          <p data-crew-members className="mt-0.5 text-[14px] text-fel-white-70">{card.membersWords}</p>
        </div>
      </div>

      <h3 className={h3}>{CREW_COPY.home}</h3>
      {card.home
        ? (
          <div data-crew-home={card.home.id} data-crew-home-from={card.home.from}>
            <p className="mt-1 text-[14px] font-bold text-white">{card.home.name}</p>
            {card.home.from === 'group' && <p className="mt-0.5 text-[12px] text-fel-white-60">{CREW_COPY.homeFromTeam}</p>}
          </div>
        )
        : <p data-crew-no-home className="mt-1 text-[14px] text-fel-white-70">{CREW_COPY.noHome}</p>}

      <h3 className={h3}>{CREW_COPY.standing}</h3>
      {card.standing && (
        <div className="mt-2 flex flex-wrap items-center gap-2" data-crew-standing={card.standing.tier}>
          <Chip tone="accent" testId="crew-standing-tier">{card.standing.tierName}</Chip>
        </div>
      )}
      <p data-crew-standing-words className="mt-1 text-[14px] text-fel-white-70">{card.standingWords}</p>

      {showRivals && (
        <>
          <h3 className={h3}>{CREW_COPY.rivals}</h3>
          {card.rivals.length === 0
            ? <div className="mt-2"><EmptyNote testId="crew-no-rivals" line={CREW_COPY.noRivals} /></div>
            : (
              <ul className="mt-2 grid gap-4" data-crew-rivals>
                {card.rivals.map((r) => (
                  <li key={r.id} data-crew-rival={r.id} data-crew-rival-home={r.atHome ? '1' : '0'} className="min-w-0">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="min-w-0 text-[14px] font-bold text-white">{r.name}</span>
                      <Chip tone={r.heat >= 3 ? 'warning' : 'neutral'}>{r.heatName}</Chip>
                    </div>
                    {r.atHome && <p className="mt-1 text-[14px] text-fel-white-70">{CREW_COPY.rivalAtHome}</p>}
                    <div className="mt-2"><Chip href={r.href} tone="accent" testId={`crew-rematch-${r.id}`}>{r.rematch}</Chip></div>
                  </li>
                ))}
              </ul>
            )}
        </>
      )}

      {picker && (
        <div data-crew-picker className="mt-5 border-t border-fel-wire-10 pt-4">
          <h3 className="text-[14px] font-bold text-fel-white-90">{CREW_COPY.look}</h3>
          <p className="mt-1 text-[12px] text-fel-white-60">{CREW_COPY.lookHow}</p>
          <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label={CREW_COPY.colour}>
            {CREW_COLOURS.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={card.colour === c} aria-label={c} data-crew-pick-colour={c} onClick={() => picker.onColour(c)}
                className={`h-11 w-11 rounded-full border-2 ${card.colour === c ? 'border-white' : 'border-transparent'}`} style={{ background: GROUP_COLORS[c] }} />
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label={CREW_COPY.emblem}>
            {CREW_EMBLEMS.map((e) => {
              const Icon = CREW_EMBLEM_ICONS[e.id];
              return (
                <button key={e.id} type="button" role="radio" aria-checked={card.emblem === e.id} aria-label={e.label} data-crew-pick-emblem={e.id} onClick={() => picker.onEmblem(e.id)}
                  className={`grid h-11 w-11 place-items-center rounded-xl border ${card.emblem === e.id ? 'border-white bg-fel-wash-10 text-white' : 'border-fel-wire-15 text-fel-white-70'}`}>
                  <Icon aria-hidden className="h-5 w-5" />
                </button>
              );
            })}
          </div>
          <label className="mt-3 block text-[12px] text-fel-white-70">
            {CREW_COPY.homePick}
            <select data-crew-pick-home value={card.home?.from === 'picked' ? card.home.id : ''} onChange={(ev) => picker.onHome(ev.target.value || null)}
              className="mt-1 block min-h-11 w-full rounded-lg border border-fel-wire-15 bg-fel-backdrop-40 px-3 text-[14px] text-white">
              <option value="">{CREW_COPY.homeNone}</option>
              {picker.places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <button type="button" data-crew-reset onClick={() => picker.onReset()} className="mt-3 inline-flex min-h-11 items-center text-[14px] font-bold text-fel-white-80 underline-offset-2 hover:underline">
            {CREW_COPY.reset}
          </button>
        </div>
      )}

      <p className="mt-4 text-[12px] text-fel-white-60">{CREW_COPY.onDevice}</p>
    </section>
  );
}

/** The mounted card: reads this device after mount (the server render and the first paint draw nothing: no hydration mismatch). */
export function CrewCard({ group, device }: { group: CrewSource; device?: CrewDeviceOpts }) {
  const on = crewCardOn();
  const [card, setCard] = useState<CrewCardModel | null>(null);
  const { id, kind, name, color, members } = group;
  const courtRef = group.homeCourt?.ref ?? null;
  const courtName = group.homeCourt?.name ?? '';
  useEffect(() => {
    if (!on) return;
    const src: CrewSource = { id, kind, name, color, members, homeCourt: courtRef ? { ref: courtRef, name: courtName } : null };
    const read = () => setCard(buildCrewCard(src, device));
    read();
    return subscribeCrewPrefs(read);
  }, [on, id, kind, name, color, members, courtRef, courtName, device]);
  if (!on || !card) return null;
  const picker: CrewPicker | null = crewIdentityOn()
    ? {
      places: crewPlaces(),
      onColour: (c) => { pickCrewLook(id, { colour: c }, device); },
      onEmblem: (e) => { pickCrewLook(id, { emblem: e }, device); },
      onHome: (placeId) => { pickCrewLook(id, { homePlace: placeId }, device); },
      onReset: () => { resetCrewLook(id, device); },
    }
    : null;
  return <CrewCardView card={card} picker={picker} showRivals={crewRivalryOn()} />;
}
