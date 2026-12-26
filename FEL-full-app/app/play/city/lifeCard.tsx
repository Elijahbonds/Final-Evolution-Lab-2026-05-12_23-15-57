'use client';

// /play/city — lane/city-c8 (phase 8 of docs/WORLD-LOCATIONS-SPEC.md §6, "Life I: people", WITHOUT the channel; city.lifeNpcs).
//   useCityLife     what the walls and the court doors show, read only while the switch is on (0: nothing is fetched, today's page):
//                   the cleared cards (GET /api/city/life: published cards of verified adults only, CARD-SAFE-1), this week's
//                   Signature Challenge for the posters (GET /api/signature), and the trophy case (this device's records, with a
//                   verified adult's account bests through GET /api/bests, the end screen's own reads). Nothing is written anywhere.
//   LifeCardBody    a life place's card: the Legends Wall's kings, the Walk of Fame's plates, the signed voices, the approved portals,
//                   each frame opening the card page (/card/<slug>) or the made game (/play/shared/<token>); an honest empty state.
//   CourtLifeLines  on a court door's card: who is here now (the day's people), the poster and the trophy case.
// The city is never a step in front: every button opens its page directly (a game asks a guest to sign in first, as at a door).

import { useEffect, useState } from 'react';
import { IdCard, Play, Trophy } from 'lucide-react';
import { cityUi } from '@/lib/adventure/city/cityUi';
import {
  LEGEND_COURTS, NO_LIFE_CARDS, cardHref, litPortals, portalHref, readLifeAnswer, readPoster, shownVoices, trophyLines, TROPHY_MODES,
  type CityLifeCards, type PosterLine, type PublicCityCard, type TrophyLine,
} from '@/lib/adventure/city/cityLifeLinks';
import { lifePaintOf, type LifeDoor } from '@/lib/adventure/city/cityLifePlaces';
import { dayPartOf, whoIsHere, type DayPart } from '@/lib/adventure/city/cityLifePeople';
import { loadRecords, mergeAccountBest, readAccountBestAnswer } from '@/components/games/end-screen/records';

export interface CityLife { cards: CityLifeCards; poster: PosterLine[]; trophies: TrophyLine[]; part: DayPart }
const NONE: CityLife = { cards: NO_LIFE_CARDS, poster: [], trophies: [], part: 'midday' };

const getJson = async (url: string): Promise<unknown> => {
  try { const r = await fetch(url, { cache: 'no-store' }); return r.ok ? await r.json().catch(() => null) : null; } catch { return null; }
};

export function useCityLife(on: boolean, signedIn: boolean): CityLife {
  const [life, setLife] = useState<CityLife>(NONE);
  useEffect(() => {
    if (!on) return;
    let live = true;
    setLife((l) => ({ ...l, part: dayPartOf(window.location.search, new Date()) }));
    void getJson('/api/city/life').then((j) => {
      if (!live) return;
      const cards = readLifeAnswer(j);
      cityUi.paintLife(lifePaintOf(cards));   // the mode repaints the frames
      setLife((l) => ({ ...l, cards }));
    });
    void getJson('/api/signature').then((j) => { if (live) setLife((l) => ({ ...l, poster: readPoster(j) })); });
    void (async () => {
      let rec = loadRecords();
      if (signedIn) {
        const answers = await Promise.all(TROPHY_MODES.map((m) => getJson(`/api/bests?mode=${encodeURIComponent(m.key)}`).then((j) => readAccountBestAnswer(j, m.key))));
        for (const a of answers) rec = mergeAccountBest(rec, a);
      }
      if (live) setLife((l) => ({ ...l, trophies: trophyLines(rec) }));
    })();
    const t = setInterval(() => { if (live) setLife((l) => { const part = dayPartOf(window.location.search, new Date()); return part === l.part ? l : { ...l, part }; }); }, 60_000);
    return () => { live = false; clearInterval(t); };
  }, [on, signedIn]);
  return life;
}

const cardBtn = 'inline-flex min-h-[44px] min-w-0 items-center gap-2 rounded-xl border border-fel-wire-20 bg-white/[0.06] px-3 text-left text-sm font-bold leading-tight text-white';
const playBtn = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-fel-them px-3 text-sm font-bold text-black';

function CardButton({ card, sub, onOpen, testId }: { card: PublicCityCard; sub?: string; onOpen: (href: string, game: boolean) => void; testId: string }) {
  return (
    <button type="button" data-testid={testId} onClick={() => onOpen(cardHref(card.slug), false)} className={cardBtn}>
      <IdCard aria-hidden className="h-4 w-4 shrink-0" style={{ color: card.accent }} />
      <span className="min-w-0 truncate">{card.displayName}{sub ? <span className="font-normal text-fel-white-70"> · {sub}</span> : null}</span>
    </button>
  );
}

/** A life place's card. */
export function LifeCardBody({ door, life, signedIn, onOpen }: { door: LifeDoor; life: CityLife; signedIn: boolean; onOpen: (href: string, game: boolean) => void }) {
  const c = life.cards;
  const voices = door.look === 'booth' || door.look === 'tower' ? shownVoices(c) : [];
  const portals = door.look === 'portals' ? litPortals(c) : [];
  const kings = door.look === 'wall' ? LEGEND_COURTS.filter((k) => c.legends[k.mode]) : [];
  const plates = door.look === 'plates' ? c.fame : [];
  const empty = !kings.length && !plates.length && !voices.length && !portals.length;
  return (
    <>
      <p data-testid="city-life-line" className="text-base text-fel-white-80">{door.line}</p>
      {door.isDrained && door.drained && <p data-testid="city-life-drained" className="text-base text-fel-white-70">{door.drained}</p>}
      {door.look === 'wall' && LEGEND_COURTS.map((k) => {
        const king = c.legends[k.mode];
        return (
          <div key={k.mode} className="flex flex-col gap-1">
            <p className="text-sm text-fel-white-70">{k.label}</p>
            {king ? <CardButton card={king} sub={`best ${king.topScore}`} onOpen={onOpen} testId={`city-life-king-${k.mode}`} /> : <p className="text-sm text-fel-white-60">No king yet.</p>}
          </div>
        );
      })}
      {plates.length > 0 && <div className="grid grid-cols-2 gap-2">{plates.map((p) => <CardButton key={p.slug} card={p} onOpen={onOpen} testId={`city-life-plate-${p.slug}`} />)}</div>}
      {voices.map((v) => <CardButton key={v.id} card={v.card} sub={v.name} onOpen={onOpen} testId={`city-life-voice-${v.id}`} />)}
      {portals.map((p) => (
        <div key={p.token} className="flex flex-col gap-1">
          <button type="button" data-testid={`city-life-portal-${p.token}`} onClick={() => onOpen(portalHref(p.token), true)} className={playBtn}>
            <Play aria-hidden className="h-4 w-4" /> {signedIn ? `Play ${p.title}` : `Sign in to play ${p.title}`}
          </button>
          <CardButton card={p.card} sub="made it" onOpen={onOpen} testId={`city-life-maker-${p.token}`} />
        </div>
      ))}
      {empty && <p data-testid="city-life-empty" className="text-base text-fel-white-70">{door.empty}</p>}
      {door.look === 'wall' && (
        <div className="grid grid-cols-2 gap-2">
          {LEGEND_COURTS.map((k, i) => (
            <button key={k.mode} type="button" data-testid={i === 0 ? 'city-life-play' : `city-life-play-${k.mode}`} onClick={() => onOpen(k.play, true)} className={playBtn}>
              {signedIn ? `Beat the best: ${k.label.replace(/^Court \d \((.*)\)$/, '$1')}` : `Sign in: ${k.label.replace(/^Court \d \((.*)\)$/, '$1')}`}
            </button>
          ))}
        </div>
      )}
      <p data-testid="city-life-note" className="text-sm text-fel-white-60">{door.note}</p>
    </>
  );
}

/** On a court door's card: who is here now, this week's poster, and (the Commons Courts) your trophy case. */
export function CourtLifeLines({ doorId, life }: { doorId: string; life: CityLife }) {
  const who = whoIsHere(doorId, life.part, cityUi.lifePhone);
  const poster = doorId === 'com.courts' || doorId === 'com.blossom' ? life.poster : [];
  const trophies = doorId === 'com.courts' ? life.trophies : [];
  if (!who.length && !poster.length && doorId !== 'com.courts') return null;
  return (
    <div data-testid="city-life-court" className="flex flex-col gap-1">
      {who.map((w) => <p key={w} className="text-sm text-fel-white-80">{w}</p>)}
      {poster.length > 0 && (
        <div data-testid="city-life-poster" className="rounded-lg border border-[#D2453A]/50 p-2">
          <p className="text-sm font-bold text-fel-them">This week on the poster</p>
          {poster.map((p) => <p key={p.mode} className="text-sm text-fel-white-80">{p.label}: {p.twist}. Target {p.target}{p.top !== null ? `, top score ${p.top}` : ''}.</p>)}
        </div>
      )}
      {doorId === 'com.courts' && (
        <div data-testid="city-life-trophies" className="rounded-lg border border-[#E0B24A]/50 p-2">
          <p className="inline-flex items-center gap-1 text-sm font-bold text-[#E0B24A]"><Trophy aria-hidden className="h-4 w-4" /> Your trophy case</p>
          {trophies.length ? trophies.map((t) => <p key={t.key} className="text-sm text-fel-white-80">{t.label}: best {t.best}</p>) : <p className="text-sm text-fel-white-60">Empty for now. Your bests in the hoops games land here.</p>}
        </div>
      )}
    </div>
  );
}
