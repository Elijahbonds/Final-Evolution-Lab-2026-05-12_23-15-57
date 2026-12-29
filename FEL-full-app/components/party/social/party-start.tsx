'use client';
// "Start together" (PARTY-CHAT lane, 2026-10-13). Owner: the HOST can pull everyone into a multiplayer mode — 5 s
// "Joining X…" with Cancel; decliners stay in the party; after the match everyone is still in the party.
//
// The modes are the ones with a real netd match seat today (server/netd/src/partyRules.ts ONLINE_MODES: the `?net=`
// call sites in OneVOneMode, ThreeVThreeMode, KarateEndlessMode). netd picks one match room for the party and each
// member's seat in it; this page only counts down and navigates — a CLIENT navigation, so the party (in the root
// layout) never unloads, and a full reload would resume it anyway.
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Play } from 'lucide-react';
import { partyClient } from '@/lib/party/social/client';
import { isHost, type PartyState } from '@/lib/party/social/state';
import { ONLINE_MODES, humansFor } from '@/server/netd/src/partyRules';
import { startableModes } from '@/lib/party/social/startable';
import { nextGame, sync } from '@/lib/party/social/run';
import { FROM_PARAM, FROM_VENICE, partyVeniceReturn, SPOT_PARAM, writeReturn } from '@/lib/adventure/venice/hubReturn';   // venice-v1: every member back to the court
import { FROM_CITY, partyCityReturn, writeCityPartyMark } from '@/lib/adventure/city/cityLinks';   // lane/city-c2: or back to the city's court (a lean module)
import { Bracket } from '@/components/hoops/last-form-bracket';   // lane/hoops-online: Last Form Standing with friends
import { lastFormOn, teamById, type CupMode, type CupSize } from '@/lib/hoops/lastForm';

export function StartSection({ s }: { s: PartyState }) {
  const modes = startableModes();
  const [mode, setMode] = useState(modes[0].id);
  const [runOn, setRunOn] = useState(() => partyClient().runOn);
  const host = isHost(s);
  const pick = modes.find((m) => m.id === mode) ?? modes[0];
  if (!host) {
    return <p className="text-xs text-fel-white-50">The host can start a game for the whole party. Until then, play anything — the party comes with you.</p>;
  }
  const crowd = s.members.filter((m) => m.connected).length;
  const seats = humansFor(pick, s.features);
  // lane/online-play: on a party server without six-seat 3v3 (a party1 build), say why it seats two
  const capped = seats < pick.humans;
  const brOld = pick.id === 'adventure_br' && !s.features.includes('br1');   // lane/br-online: an older party server does not know the mode
  const c = partyClient();
  const party2 = s.features.includes('party2');
  const line = sync(c.run, s.members.filter((m) => m.connected).map((m) => m.peer));
  const run = runOn && party2 && pick.id !== 'adventure_br' ? nextGame(line, seats) : null;
  const nameOf = (peer: string) => s.members.find((m) => m.peer === peer)?.name ?? 'PLAYER';
  return (
    <section aria-label="Start together" className="space-y-2 rounded-xl border border-fel-wire-10 bg-white/[0.03] p-3">
      <h3 className="font-mono fel-face-app text-[12px] tracking-[0.25em] text-fel-white-50">START TOGETHER</h3>
      <div className="flex gap-2">
        <label className="sr-only" htmlFor="party-start-mode">Game to start together</label>
        <select id="party-start-mode" data-testid="party-start-mode" value={pick.id} onChange={(e) => setMode(e.target.value)}
          className="min-w-0 flex-1 rounded-lg bg-fel-wash-10 px-2 py-2 text-sm outline-none">
          {modes.map((m) => <option key={m.id} value={m.id} className="bg-[#0b0e13]">{m.title} · {humansFor(m, s.features)} players</option>)}
        </select>
        <button type="button" data-testid="party-start-go" disabled={brOld || !!s.start && !s.start.declined && s.start.at > Date.now()}
          onClick={() => c.startTogether(pick.id)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-fel-them px-3 text-sm font-bold text-black disabled:opacity-50">
          <Play className="h-4 w-4" /> Start
        </button>
      </div>
      <p className="text-[12px] text-fel-white-50">
        Everyone gets 5 seconds to cancel. {pick.title} seats {seats}{crowd > seats ? ` — the first ${seats} in the party play, everyone else stays in the party` : ''}.
        {brOld ? <span data-testid="party-start-br-old"> The battle royale needs a party server update.</span> : null}
        {capped ? <span data-testid="party-start-capped"> Up to {pick.humans} need a party server update.</span> : null}
      </p>
      {party2 ? (
        <label className="flex items-center gap-2 text-[12px] text-fel-white-70">
          <input type="checkbox" data-testid="party-run-on" checked={runOn} onChange={(e) => { c.runOn = e.target.checked; setRunOn(e.target.checked); }} />
          Winners stay on
        </label>
      ) : (
        <p className="text-[12px] text-fel-white-50" data-testid="party-run-off">Winners stay on needs a party server update.</p>
      )}
      {run && run.away.length ? (
        <p className="text-[12px] text-fel-white-70" data-testid="party-next-up">
          {line.holders.length ? 'On the court' : 'First game'}: <b>{run.home.map(nameOf).join(' & ')}</b> vs <b>{run.away.map(nameOf).join(' & ')}</b>
          {line.streak > 1 ? ` · ${line.streak} wins in a row` : ''}
          {run.sitting.length ? ` · next up: ${run.sitting.map(nameOf).join(', ')}` : ''}
        </p>
      ) : null}
    </section>
  );
}

/** lane/hoops-online (bracket1): LAST FORM STANDING with friends — the host draws a bracket for the party (one team each, bots fill
 *  the rest) and starts each game together; everyone sees the bracket. Friends only: it lives in the party, nowhere public. */
export function CupSection({ s }: { s: PartyState }) {
  const [mode, setMode] = useState<CupMode>('onevone');
  const [size, setSize] = useState<CupSize>(4);
  if (!lastFormOn()) return null;
  const host = isHost(s);
  const c = partyClient();
  const cup = s.cup ?? null;
  if (!s.features.includes('bracket1')) {
    return host ? <p className="text-[12px] text-fel-white-50" data-testid="party-cup-off">Last Form Standing with friends needs a party server update.</p> : null;
  }
  if (!cup) {
    if (!host) return null;
    return (
      <section aria-label="Last Form Standing" className="space-y-2 rounded-xl border border-fel-wire-10 bg-white/[0.03] p-3">
        <h3 className="font-mono fel-face-app text-[12px] tracking-[0.25em] text-fel-white-50">LAST FORM STANDING</h3>
        <p className="text-[12px] text-fel-white-60">A knockout bracket for the party: one team each, bots fill the rest. Lose and you are out.</p>
        <div className="flex flex-wrap gap-2">
          {(['onevone', 'threevthree'] as const).map((m) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={`rounded-full border px-3 py-1 text-xs font-bold ${mode === m ? 'border-fel-them bg-fel-them text-black' : 'border-fel-wire-25'}`}>{m === 'onevone' ? '1V1' : '3V3'}</button>)}
          {([4, 8] as const).map((n) => <button key={n} type="button" aria-pressed={size === n} onClick={() => setSize(n)} className={`rounded-full border px-3 py-1 text-xs font-bold ${size === n ? 'border-fel-them bg-fel-them text-black' : 'border-fel-wire-25'}`}>{n} TEAMS</button>)}
          <button type="button" data-testid="party-cup-start" onClick={() => c.startCup(mode, size, 'pro')} className="rounded-lg bg-fel-them px-3 py-1 text-xs font-bold text-black">Draw the bracket</button>
        </div>
      </section>
    );
  }
  const champ = cup.champion ? teamById(cup, cup.champion) : null;
  return (
    <section aria-label="Last Form Standing" data-testid="party-cup" className="space-y-2 rounded-xl border border-fel-them/30 bg-white/[0.03] p-3">
      <h3 className="font-mono text-[12px] tracking-[0.25em] text-fel-white-50">LAST FORM STANDING · {cup.mode === 'onevone' ? '1V1' : '3V3'}</h3>
      {champ ? <p className="text-sm font-bold text-fel-them" data-testid="party-cup-champion">{champ.name} is the last form standing.</p> : null}
      <Bracket cup={cup} onPlay={host && !champ ? () => { c.playCup(); } : undefined} playLabel="START THIS GAME TOGETHER" />
      {host ? <button type="button" onClick={() => c.endCup()} className="rounded-lg border border-fel-wire-25 px-3 py-1 text-xs font-bold">{champ ? 'Close the bracket' : 'Stop the bracket'}</button> : <p className="text-[12px] text-fel-white-50">The host starts each game.</p>}
    </section>
  );
}

/** The "Joining X…" card everyone in the party gets. Shown over anything, even a game: the host asked for it. */
export function StartCountdown({ s }: { s: PartyState }) {
  const router = useRouter();
  const offer = s.start;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!offer) return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [offer]);
  // at zero: in you go (a seat), or a word that you are staying (the mode is full, or you cancelled)
  useEffect(() => {
    if (!offer || offer.declined) return;
    const wait = Math.max(0, offer.at - Date.now());
    const go = setTimeout(() => {
      const c = partyClient();
      if (c.getState().start?.id !== offer.id || c.getState().start?.declined) return;
      c.patch({ start: null });
      if (!offer.seat) return;
      const q = new URLSearchParams({ net: offer.room, peer: offer.seat, party: '1' });
      if (offer.st) q.set('st', offer.st);   // netd-redeploy: the signed seat (a party server that signs them); the match room reads it at its door
      // lane/br-online: how many are on their way, so the match starts the moment the last one has loaded
      if (offer.mode === 'adventure_br') q.set('n', String(Math.min(6, c.getState().members.filter((m) => m.connected).length)));
      // lane/hoops-online: a bracket game against a bot plays the bot's level (the host's bracket names the game in play)
      const cup = c.getState().cup;
      if (cup && typeof cup.playing === 'number') { const m = cup.matches[cup.playing]; const bot = [teamById(cup, m?.a ?? null), teamById(cup, m?.b ?? null)].find((t) => t && !t.human); if (bot) q.set('tier', bot.tier); }
      // venice-v1: the host started it from a Venice court — every member's game comes back to that court
      const venice = partyVeniceReturn(c.getState().members);
      if (venice) { q.set(FROM_PARAM, FROM_VENICE); q.set(SPOT_PARAM, venice); writeReturn({ id: venice, route: offer.path }, Date.now()); }
      // lane/city-c2: the host started it from a court in the city ("In Lanternside · …") — every member comes back to the city
      const city = venice ? null : partyCityReturn(c.getState().members);
      if (city) { q.set(FROM_PARAM, FROM_CITY); q.set(SPOT_PARAM, city); writeCityPartyMark(city, offer.path, Date.now()); }
      router.push(`${offer.path}?${q.toString()}`);
      // the host's page connects first so the host is the match's authority (netd: first in holds it)
    }, wait + (offer.seat && !offer.seat.startsWith('h') ? 400 : 0));
    return () => clearTimeout(go);
  }, [offer?.id, offer?.declined]);   // eslint-disable-line react-hooks/exhaustive-deps
  // a declined offer's card closes itself once the moment has passed
  useEffect(() => {
    if (!offer?.declined) return;
    const t = setTimeout(() => partyClient().patch({ start: null }), Math.max(0, offer.at - Date.now()) + 1500);
    return () => clearTimeout(t);
  }, [offer?.id, offer?.declined]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!offer) return null;
  const left = Math.max(0, Math.ceil((offer.at - now) / 1000));
  const host = isHost(s);
  return (
    <div className="fixed inset-x-0 top-[max(0.5rem,env(safe-area-inset-top))] z-[80] flex justify-center px-3" role="alertdialog" aria-live="assertive" aria-label={`Joining ${offer.title}`}>
      <div data-testid="party-start-countdown" className="w-full max-w-sm rounded-2xl border border-fel-them/40 bg-[#0b0e13]/95 p-3 text-white shadow-2xl backdrop-blur">
        {offer.declined ? (
          <p className="text-sm">You&apos;re sitting this one out — you&apos;re still in the party.</p>
        ) : !offer.seat ? (
          <div className="space-y-2">
          <p className="text-sm">The party is starting <b>{offer.title}</b>. It seats {(() => { const m = ONLINE_MODES.find((x) => x.id === offer.mode); return m ? humansFor(m, s.features) : 2; })()} — you&apos;re staying in the party this time.</p>
          {/* lane/online-play: a seat on the bench — the shared game, drawn here, nothing sent (netd: a w… peer) */}
          <button type="button" data-testid="party-start-watch" onClick={() => {
            // netd-redeploy: the bench the party server signed for this member, when it signs seats; otherwise a name of the page's own
            const q = new URLSearchParams({ net: offer.room, peer: offer.watch?.peer ?? `w${Math.random().toString(36).slice(2, 8)}`, party: '1' });
            if (offer.watch) q.set('st', offer.watch.st);
            const venice = partyVeniceReturn(partyClient().getState().members);
            if (venice) { q.set(FROM_PARAM, FROM_VENICE); q.set(SPOT_PARAM, venice); writeReturn({ id: venice, route: offer.path }, Date.now()); }
            const city = venice ? null : partyCityReturn(partyClient().getState().members);   // lane/city-c2
            if (city) { q.set(FROM_PARAM, FROM_CITY); q.set(SPOT_PARAM, city); writeCityPartyMark(city, offer.path, Date.now()); }
            partyClient().patch({ start: null });
            router.push(`${offer.path}?${q.toString()}`);
          }} className="rounded-lg border border-fel-wire-25 px-3 py-1.5 text-sm font-bold">Watch</button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-fel-them font-mono text-xl font-black text-black" aria-hidden>{left}</span>
            <p className="flex-1 text-sm font-bold">Joining {offer.title}… <span className="block text-xs font-normal text-fel-white-55">with your party · {left} s</span></p>
            <button type="button" data-testid="party-start-cancel" onClick={() => partyClient().decline()} className="rounded-lg border border-fel-wire-25 px-3 py-2 text-sm font-bold">Cancel</button>
          </div>
        )}
        {host && !offer.declined && offer.at > now ? (
          <button type="button" data-testid="party-start-stop" onClick={() => { partyClient().cancelStart(); partyClient().patch({ start: null }); }} className="mt-2 w-full rounded-lg bg-fel-wash-10 py-1.5 text-xs">Stop it for everyone</button>
        ) : null}
      </div>
    </div>
  );
}
