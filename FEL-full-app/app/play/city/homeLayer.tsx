'use client';

// /play/city — lane/homes-cities (homes.on, homes.build; both ship 0 = none of this is drawn): your home's cards and its build tool.
//   HomeCardBody   the walk-up card at each thing that does
//                  something (its real pages, one tap each; a page in a closed room is an "Opens soon" line, the city's one rule).
//   HomeBuildLayer the build tool for one thumb: the picture is the handle (drag to look or to move what you hold, tap to choose), the
//                  shelf is under it, and one big button sets down. A keyboard has the same acts; a pad is read by the mode itself.
// The tool's rules are lib/homes/tool.ts; this file only draws them and hands on what the fingers did (lib/homes/ui.ts).

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { Check, Hammer, Hand, Play, Redo2, RotateCw, Rotate3d, Trash2, Undo2, X } from 'lucide-react';
import { PARTS, SHELVES, THINGS, THING_KINDS, type PartKind, type Shelf, type ThingDef, type ThingKind } from '@/lib/homes/catalog';
import { FINISHES, FLOORS, PAINTS, ROOFS } from '@/lib/homes/lists';
import { HOME_TEMPLATES } from '@/lib/homes/templates';
import { shelfPicture } from '@/lib/homes/shelfOrder';
import { USES, usedItemOf } from '@/lib/homes/uses';
import { homeUi, type HomeAsk } from '@/lib/homes/ui';
import { homesBuildOn, homesOn, homesUnlocksOn, homesUpstairsOn } from '@/lib/homes/knobs';
import { rideUi } from '@/lib/adventure/city/cityVehicles';
import { cityOpensSplit } from '@/lib/adventure/city/cityClosedRooms';
import { mayHave, type Earned } from '@/lib/homes/unlocks';
import { readDeviceStory } from '@/lib/worldLife/worlds';
import { MODE_INFO } from '@/lib/game-data';
import { SoonLines } from './soonLines';
import { getSoundtrackPlayer } from '@/lib/soundtrack/client';
import { HomeAccountCopy, useHomeAccount } from './homeAccount';

const useHomeUi = () => useSyncExternalStore(homeUi.subscribe, homeUi.getSnapshot, homeUi.getSnapshot);
const ask = (a: HomeAsk): void => homeUi.ask(a);

/** The two switches, read on the client after mount; and the signed-in player's own mastery, asked for once, for the trophy wall. */
/** `account` false: a home that is not the account's (the coast's). */
export function useHomes(signedIn: boolean, account = true): { on: boolean; build: boolean; building: boolean; indoors: boolean; seated: boolean } {
  const [s, setS] = useState({ on: false, build: false });
  useEffect(() => { setS({ on: homesOn(), build: homesBuildOn() }); }, []);
  useEffect(() => {
    if (!s.on || !signedIn) return;
    let live = true;
    fetch('/api/mastery').then((r) => (r.ok ? r.json() : null)).then((j: { mastery?: Record<string, { tierIndex?: number }> } | null) => {
      if (live && j?.mastery) homeUi.mastery = Object.entries(j.mastery).map(([mode, v]) => ({ mode, name: MODE_INFO[mode]?.name ?? mode, tier: Number(v?.tierIndex) || 0 })).filter((m) => m.tier > 0);
    }).catch(() => { /* the wall says how to bring them */ });
    if (homesUnlocksOn()) fetch('/api/training-days').then((r) => (r.ok ? r.json() : null)).then((j: { weeks?: { weeksDone?: number } } | null) => { if (live && typeof j?.weeks?.weeksDone === 'number') homeUi.weeks = j.weeks.weeksDone; }).catch(() => { /* the story is the other road */ });
    return () => { live = false; };
  }, [s.on, signedIn]);
  const ui = useHomeUi(), building = s.on && !!ui.building;
  useHomeAccount(account && s.on && signedIn, building);
  return { ...s, building, indoors: ui.at === 'in', seated: s.on && !!ui.live?.seated };
}

/** Is this walk-up one of the home's? (Your door has none: it opens as you come, and you walk in.) */
export const isHomeSpot = (id: string | null | undefined): boolean => !!usedItemOf(id);

/** At home, beside the map button: change your room, or your house and yard. And on a device that has no home of yours, the one on your account. */
export function HomeChip({ build }: { build: boolean }) {
  const { at, ready, visiting } = useHomeUi();
  if (!at || !build || visiting) return null;
  return <button type="button" data-testid="home-build" aria-label={at === 'in' ? 'Change your room' : 'Change your house and yard'} title={at === 'in' ? 'Change your room' : 'Change your house and yard'} onClick={() => ask({ do: 'open', place: at })} disabled={!ready} className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-fel-them px-3 text-black"><Hammer aria-hidden className="h-5 w-5" /></button>;
}
export function HomeDoorNote() { const { at, visiting } = useHomeUi(); return at === 'yard' && !visiting ? <HomeAccountCopy door /> : null; }

const GOLD = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-fel-them px-4 text-base font-bold text-black';
const LINE = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-fel-them/60 px-4 text-base font-bold text-white';

export function HomeCardBody({ inside, build: may, signedIn, onOpen }: { inside: boolean; build: boolean; signedIn: boolean; onOpen: (href: string, game: boolean) => void }) {
  const ui = useHomeUi(), build = may && !ui.visiting;
  const kind = Object.keys(USES).find((u) => u === ui.useAt) as keyof typeof USES | undefined;
  if (!kind) return null;
  const use = USES[kind], { open, soon } = cityOpensSplit(use.opens), won = ui.trophies.filter((t) => t.piece !== 'trophy_empty'), next = ui.trophies.filter((t) => t.piece === 'trophy_empty' && t.words);
  // a thing that answers on the spot: one button, and it does it
  if (ui.live?.seated) return <button type="button" data-testid="home-live" onClick={() => ask({ do: 'use' })} className={`${GOLD} shrink-0`}>{ui.live.label}</button>;
  if (ui.live) return (
    <>
      <button type="button" data-testid="home-live" onClick={() => ask({ do: 'use' })} className={GOLD}>{ui.live.label}</button>
      {open.map((o) => <button key={o.href} type="button" data-testid="home-open" onClick={() => onOpen(o.href, !!o.game)} className={LINE}>{o.label}</button>)}
      <SoonLines soon={soon} />
    </>
  );
  // the hoop's card is a low one: you have to see the ring you shoot at
  if (kind === 'hoop') return (
    <>
      <Shoot />
      <div className="grid grid-cols-3 gap-2">
        {open.map((o) => <button key={o.href} type="button" data-testid={o.href === open[0].href ? 'home-open' : 'home-open-1'} onClick={() => onOpen(o.href, true)} className="min-h-[44px] rounded-xl border border-fel-them/60 px-2 text-sm font-bold leading-tight text-white">{signedIn ? o.label : `Sign in: ${o.label}`}</button>)}
        {build && <button type="button" data-testid="home-build-card" onClick={() => ask({ do: 'open', place: 'yard' })} className="min-h-[44px] rounded-xl border border-fel-them/60 px-2 text-sm font-bold leading-tight text-white">Change your yard</button>}
      </div>
    </>
  );
  return (
    <>
      <p data-testid="home-use" className="text-base text-fel-white-80">{use.line}</p>
      {kind === 'trophies' && (
        <ul data-testid="home-trophies" className="flex flex-col gap-1 text-sm">
          {won.map((t) => <li key={t.id} className="flex items-center gap-2 font-bold text-white"><span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ background: t.hex }} />{t.words}</li>)}
          {next.map((t) => <li key={t.id} className="flex items-center gap-2 text-fel-white-70"><span aria-hidden className="h-3 w-3 shrink-0 rounded-full border border-fel-wire-30" />{t.words}</li>)}
        </ul>
      )}
      {kind === 'music' && <Records />}
      {kind === 'rides' && <button type="button" data-testid="home-ride" onClick={() => rideUi.request('board')} className={GOLD}>Take your board</button>}
      {open.map((o, i) => (
        <button key={o.href} type="button" data-testid={i ? `home-open-${i}` : 'home-open'} onClick={() => onOpen(o.href, !!o.game)} className={i || kind === 'music' ? LINE : GOLD}>
          {o.game && <Play aria-hidden className="h-4 w-4" />} {o.game && !signedIn ? `Sign in: ${o.label}` : o.label}
        </button>
      ))}
      <SoonLines soon={soon} />
      {build && <button type="button" data-testid="home-build-card" onClick={() => ask({ do: 'open', place: inside ? 'in' : 'yard' })} className={LINE}><Hammer aria-hidden className="h-4 w-4" /> {inside ? 'Change your room' : 'Change your house and yard'}</button>}
    </>
  );
}

/** The record player: the game's own soundtrack (lib/soundtrack), by its own rules and its own switch. No song is loaded or chosen here. */
function Records() {
  const player = getSoundtrackPlayer(), [, turn] = useState(0);
  useEffect(() => player?.subscribe(() => turn((n) => n + 1)), [player]);
  const s = player?.snapshot() ?? null, on = !!s?.enabled && s.playing;
  useEffect(() => { homeUi.record = on; return () => { /* it plays on when you walk away */ }; }, [on]);
  if (!player || !s) return null;
  return (
    <>
      <p data-testid="home-record" role="status" className="text-sm font-bold text-white">{on && s.track ? `Playing: ${s.track.title}` : s.enabled ? 'The needle is up.' : 'Music is off.'}</p>
      {s.enabled && <button type="button" data-testid="home-record-next" onClick={() => player.skip()} className={GOLD}>Put on another record</button>}
      <button type="button" data-testid="home-record-power" onClick={() => player.setEnabled(!s.enabled)} className={s.enabled ? LINE : GOLD}>{s.enabled ? 'Lift the needle' : 'Put a record on'}</button>
    </>
  );
}

/** The yard's shoot-around: a mark sweeps the bar, and letting it go in the middle drops it. The mark moves by style alone (no render a frame). */
function Shoot() {
  const { shots } = useHomeUi(), mark = useRef<HTMLSpanElement | null>(null);
  useEffect(() => { let id = 0; const go = () => { if (mark.current) mark.current.style.left = `${homeUi.bar * 100}%`; id = requestAnimationFrame(go); }; id = requestAnimationFrame(go); return () => cancelAnimationFrame(id); }, []);
  const word = shots.flying && !shots.last ? 'In the air' : shots.last === 'swish' ? (shots.row > 1 ? `Good. ${shots.row} in a row` : 'Good') : shots.last === 'short' ? 'Short. Let go a little later' : shots.last === 'long' ? 'Long. Let go a little sooner' : 'Let go when the mark is in the middle';
  return (
    <>
      <div aria-hidden className="relative h-4 overflow-hidden rounded-full bg-fel-wash-10"><span className="absolute inset-y-0 left-[41.5%] w-[17%] bg-fel-them" /><span ref={mark} className="absolute inset-y-0 w-1.5 -translate-x-1/2 rounded-full bg-white" /></div>
      <div className="flex items-center gap-3">
        <p data-testid="home-shot" role="status" className="min-w-0 flex-1 text-sm font-bold text-white">{word}{shots.taken > 0 && <span className="text-fel-white-70"> ({shots.made} of {shots.taken})</span>}</p>
        <button type="button" data-testid="home-shoot" disabled={shots.flying} onClick={() => ask({ do: 'shoot' })} className={`${GOLD} min-w-[120px] disabled:opacity-60`}>Shoot</button>
      </div>
    </>
  );
}

type Tab = Shelf | 'build' | 'colour' | 'homes';
const EDGE: readonly PartKind[] = ['wall_window', 'wall_shutters', 'wall_wide', 'wall_flowerbox', 'wall_door', 'wall'];
const INNER: readonly PartKind[] = ['wall', 'wall_arch', 'rail'];
const YARD: readonly PartKind[] = ['fence', 'gate'];

function Picture({ k, size }: { k: ThingKind | PartKind; size: string }) {
  return <span aria-hidden className={`block ${size} shrink-0 bg-no-repeat`} style={shelfPicture(k)} />;
}
function Tile({ on, label, onClick, children, testId }: { on: boolean; label: string; onClick: () => void; children: React.ReactNode; testId?: string }) {
  return (
    <button type="button" data-testid={testId} aria-pressed={on} onClick={onClick}
      className={`flex w-[84px] shrink-0 snap-start flex-col items-center gap-1 rounded-xl border p-1 text-center text-xs font-bold leading-tight text-white ${on ? 'border-fel-them bg-fel-wash-10' : 'border-fel-wire-10 bg-fel-wash-5'}`}>
      {children}<span className="line-clamp-2 min-h-[2lh]">{label}</span>
    </button>
  );
}
function Swatches({ list, on, pick, id }: { list: ReadonlyArray<{ name: string; hex: string }>; on: number | null; pick: (i: number) => void; id: string }) {
  return (
    <div role="group" aria-label={id} className="flex gap-1.5 overflow-x-auto pb-1">
      {list.map((p, i) => (
        <button key={p.name} type="button" aria-label={p.name} aria-pressed={on === i} title={p.name} data-testid={`home-${id}-${i}`} onClick={() => pick(i)}
          className={`h-11 w-11 shrink-0 rounded-full border-4 ${on === i ? 'border-white' : 'border-fel-wire-20'}`} style={{ background: p.hex }} />
      ))}
    </div>
  );
}
const small = 'inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-xl bg-fel-backdrop-75 px-3 text-sm font-bold text-white disabled:opacity-40';

export function HomeBuildLayer({ account = true }: { account?: boolean } = {}) {
  const ui = useHomeUi();
  const [tab, setTab] = useState<Tab>('living');
  const [sure, setSure] = useState<string | null>(null);
  const place = ui.building, [upstairs, setUpstairs] = useState(false), [more, setMore] = useState<Earned>({ open: true, line: null });
  useEffect(() => { if (!place || !homesUpstairsOn()) return; setUpstairs(true); setMore(mayHave('upstairs', { flags: readDeviceStory()?.flags ?? null, weeks: homeUi.weeks }, homesUnlocksOn(), ui.floors > 1)); }, [place, ui.floors]);
  useEffect(() => { setTab(place === 'yard' ? 'build' : 'living'); setSure(null); }, [place]);

  // the keyboard's own keys (moving and turning arrive through the mode, as a pad's do)
  useEffect(() => {
    if (!place) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null, onButton = !!t && (t.tagName === 'BUTTON' || t.tagName === 'A'), k = e.key.toLowerCase();
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); ask({ do: e.shiftKey ? 'redo' : 'undo' }); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (k === 'enter' && !onButton) { e.preventDefault(); ask({ do: 'press' }); } else if (k === 'r') ask({ do: 'turn' }); else if (k === 'delete' || k === 'backspace') ask({ do: 'take' }); else if (k === '[' || k === ']') ask({ do: 'spin', by: k === '[' ? -Math.PI / 4 : Math.PI / 4 });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [place]);

  // the picture is the handle: one finger drags or taps, two fingers bring it nearer
  const ptr = useRef(new Map<number, { x: number; y: number }>()), moved = useRef(0), pinch = useRef(0);
  const at = (e: RPointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, h: r.height }; };
  const spread = () => { const [a, b] = [...ptr.current.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  const down = (e: RPointerEvent) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* fine */ } ptr.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptr.current.size === 1) { moved.current = 0; const p = at(e); ask({ do: 'down', x: p.x, y: p.y }); } else pinch.current = spread(); };
  const move = (e: RPointerEvent) => {
    const was = ptr.current.get(e.pointerId);
    if (!was) return;
    const dx = e.clientX - was.x, dy = e.clientY - was.y;
    ptr.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptr.current.size > 1) { const s = spread(); if (pinch.current > 0 && s > 0) ask({ do: 'zoom', by: pinch.current / s }); pinch.current = s; moved.current = 99; return; }
    moved.current += Math.hypot(dx, dy);
    if (moved.current > 6) ask({ do: 'drag', dx: dx / at(e).h, dy: dy / at(e).h });
  };
  const up = (e: RPointerEvent) => { if (!ptr.current.delete(e.pointerId)) return; if (ptr.current.size) return; const p = at(e); if (moved.current <= 6) ask({ do: 'tap', x: p.x, y: p.y }); ask({ do: 'up' }); };

  if (!place) return null;
  const name = (k: ThingKind | PartKind): string => (k in THINGS ? THINGS[k as ThingKind].name : PARTS[k as PartKind].name);
  const tabs: Array<{ id: Tab; name: string }> = [...(place === 'yard' ? [{ id: 'build' as const, name: 'House' }] : []), ...SHELVES.filter((s) => THING_KINDS.some((k) => fits(k, s.id, place))), ...(place === 'in' ? [{ id: 'build' as const, name: 'Walls' }] : []), { id: 'colour' as const, name: 'Colours' }, { id: 'homes' as const, name: 'Homes' }];
  const brushIs = (p: PartKind) => ui.brush?.kind === 'edge' && ui.brush.p === p;
  const flatTile = (kind: 'floor' | 'path', on: boolean, label: string) => (
    <Tile key={label} on={ui.brush?.kind === kind && ui.brush.on === on} label={label} testId={`home-${kind}-${on ? 'on' : 'off'}`} onClick={() => ask({ do: 'brush', b: ui.brush?.kind === kind && ui.brush.on === on ? null : { kind, on } })}>
      <span aria-hidden className={`grid h-14 w-14 place-items-center rounded-lg border-2 border-dashed text-2xl font-bold ${on ? 'border-fel-them text-fel-them' : 'border-fel-wire-30 text-fel-white-70'}`}>{on ? '+' : '−'}</span>
    </Tile>
  );
  const cur = ui.held ?? ui.chosen, note = ui.held ? ui.why : ui.said ?? ui.why;
  const hint = ui.held ? 'Drag to move it. Set it down where it is green.' : ui.brush ? 'Tap where it should go.' : ui.chosen ? null : 'Tap a thing to choose it, or take one from the shelf.';
  return (
    <div data-testid="home-builder" className="absolute inset-0 z-20 select-none">
      <div className="absolute inset-0 touch-none" role="application" aria-label="Your home from above. Drag to look round or to move what you hold; tap to choose." onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={(e) => ask({ do: 'zoom', by: e.deltaY > 0 ? 1.1 : 0.9 })} />
      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col items-center gap-2 p-3" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
        <div className="pointer-events-auto flex w-full max-w-xl items-center gap-2">
          <span aria-hidden className="w-[84px] shrink-0" />{/* the page's own Play link stands here */}
          <div className="min-w-0 flex-1 rounded-xl bg-fel-backdrop-75 px-3 py-1.5" role="meter" aria-label="Room left in your home" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((1 - Math.min(1, ui.used)) * 100)}>
            <p className="text-xs font-bold text-white">Room left {Math.round((1 - Math.min(1, ui.used)) * 100)}%</p>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-fel-wash-10"><div className="h-full rounded-full bg-fel-them" style={{ width: `${Math.max(3, (1 - Math.min(1, ui.used)) * 100)}%` }} /></div>
          </div>
          <button type="button" data-testid="home-done" onClick={() => ask({ do: 'close' })} className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-fel-them px-4 text-base font-bold text-black"><Check aria-hidden className="h-5 w-5" /> Done</button>
        </div>
        {(note ?? hint) && <p data-testid="home-note" role="status" className={`max-w-sm rounded-full px-4 py-2 text-center text-sm font-bold ${note ? 'bg-fel-backdrop-80 text-fel-them' : 'bg-fel-backdrop-60 text-white'}`}>{note ?? hint}</p>}
        {!ui.kept && <p role="alert" className="max-w-sm rounded-xl bg-fel-backdrop-80 px-4 py-2 text-center text-sm font-bold text-white">This device would not save the last change. It stays until you leave.</p>}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 mx-auto max-w-3xl">
        <div className="pointer-events-auto ml-auto flex w-fit gap-2 p-3">
          {place === 'in' && ui.floors > 1 && <button type="button" data-testid="home-floor-go" onClick={() => ask({ do: 'floor', to: ui.level ? 0 : 1 })} className={small}>{ui.level ? 'Go downstairs' : 'Go upstairs'}</button>}
          <button type="button" aria-label="Look from another side" data-testid="home-spin" onClick={() => ask({ do: 'spin', by: Math.PI / 2 })} className={small}><Rotate3d aria-hidden className="h-5 w-5" /></button>
          <button type="button" aria-label="Undo" data-testid="home-undo" disabled={!ui.canUndo} onClick={() => ask({ do: 'undo' })} className={small}><Undo2 aria-hidden className="h-5 w-5" /></button>
          <button type="button" aria-label="Redo" data-testid="home-redo" disabled={!ui.canRedo} onClick={() => ask({ do: 'redo' })} className={small}><Redo2 aria-hidden className="h-5 w-5" /></button>
        </div>
      <div className="pointer-events-auto rounded-t-2xl border-t border-fel-wire-15 bg-fel-backdrop-80 px-3 pt-2 backdrop-blur" style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' } as CSSProperties}>
        {cur && (
          <div data-testid="home-chosen" className="mb-2 flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <Picture k={cur.k} size="h-11 w-11" />
              <p className="min-w-0 flex-1 truncate text-base font-bold text-white">{name(cur.k)}</p>
              {(cur.k in THINGS) && <button type="button" aria-label="Turn it" data-testid="home-turn" onClick={() => ask({ do: 'turn' })} className={small}><RotateCw aria-hidden className="h-5 w-5" /></button>}
              {ui.held && <button type="button" aria-label={ui.held.fresh ? 'Back on the shelf' : 'Leave it where it was'} data-testid="home-drop" onClick={() => ask({ do: 'drop' })} className={small}><X aria-hidden className="h-5 w-5" /></button>}
              {ui.held && <button type="button" data-testid="home-place" aria-disabled={!ui.ok} onClick={() => ask({ do: 'press' })} className={`inline-flex min-h-[48px] items-center gap-1 rounded-xl px-5 text-base font-bold ${ui.ok ? 'bg-fel-them text-black' : 'bg-fel-wash-10 text-fel-white-70'}`}>Set down</button>}
              {!ui.held && ui.chosen && ui.chosen.k !== 'stairs' && <button type="button" aria-label="Take it away" data-testid="home-take" onClick={() => ask({ do: 'take' })} className={small}><Trash2 aria-hidden className="h-5 w-5" /></button>}
              {!ui.held && ui.chosen?.thing && <button type="button" data-testid="home-lift" onClick={() => ask({ do: 'lift' })} className="inline-flex min-h-[48px] items-center gap-1 rounded-xl bg-fel-them px-4 text-base font-bold text-black"><Hand aria-hidden className="h-5 w-5" /> Move</button>}
            </div>
            <Swatches id="paint" list={PAINTS} on={cur.col} pick={(col) => ask({ do: 'paint', col })} />
          </div>
        )}
        {!ui.held && (
          <>
            <div role="tablist" aria-label="Shelves" className="flex gap-1 overflow-x-auto pb-2">
              {tabs.map((t) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} data-testid={`home-tab-${t.id}`} onClick={() => { setTab(t.id); setSure(null); if (ui.brush) ask({ do: 'brush', b: null }); }} className={`min-h-[44px] shrink-0 rounded-full px-4 text-sm font-bold ${tab === t.id ? 'bg-fel-wash-10 text-fel-them' : 'text-fel-white-70'}`}>{t.name}</button>)}
            </div>
            <div className="max-h-[34vh] overflow-y-auto pb-1">
              {SHELVES.some((s) => s.id === tab) && (
                <div className="flex snap-x gap-2 overflow-x-auto pb-1">
                  {THING_KINDS.filter((k) => fits(k, tab as Shelf, place)).map((k) => <Tile key={k} on={false} label={THINGS[k].name} testId={`home-thing-${k}`} onClick={() => ask({ do: 'hold', k })}><Picture k={k} size="h-14 w-14" /></Tile>)}
                </div>
              )}
              {tab === 'build' && (
                <div className="flex snap-x gap-2 overflow-x-auto pb-1">
                  {place === 'yard' && [flatTile('floor', true, 'Bigger house'), flatTile('floor', false, 'Smaller house')]}
                  {place === 'in' && ui.level > 0 && [flatTile('floor', true, 'More floor'), flatTile('floor', false, 'Less floor')]}
                  {upstairs && !more.open && <p data-testid="home-storey-locked" className="w-[180px] shrink-0 snap-start self-center text-sm font-bold text-fel-white-80">{more.line}</p>}
                  {upstairs && more.open && ui.floors < 2 && <Tile on={false} label="Second floor" testId="home-storey-on" onClick={() => ask({ do: 'edit', e: { do: 'storey', on: true } })}><Picture k="stairs" size="h-14 w-14" /></Tile>}
                  {upstairs && ui.floors > 1 && <Tile on={sure === 'storey'} label={sure === 'storey' ? 'Tap again: all of upstairs goes' : 'Take second floor away'} testId="home-storey-off" onClick={() => { if (sure === 'storey') { ask({ do: 'edit', e: { do: 'storey', on: false } }); setSure(null); } else setSure('storey'); }}><span aria-hidden className="grid h-14 w-14 place-items-center rounded-lg border-2 border-dashed border-fel-wire-30 text-2xl font-bold text-fel-white-70">−</span></Tile>}
                  {(place === 'yard' ? [...EDGE, ...YARD] : ui.level ? [...INNER, ...EDGE.filter((p) => p !== 'wall' && p !== 'wall_door')] : INNER).map((p) => <Tile key={p} on={brushIs(p)} label={place === 'in' && p === 'wall' && !ui.level ? 'Wall between rooms' : p === 'wall' ? 'Plain wall' : PARTS[p].name} testId={`home-part-${p}`} onClick={() => ask({ do: 'brush', b: brushIs(p) ? null : { kind: 'edge', p } })}><Picture k={p} size="h-14 w-14" /></Tile>)}
                  {place === 'yard' && [flatTile('path', true, 'Path'), flatTile('path', false, 'Take path away')]}
                </div>
              )}
              {tab === 'colour' && (
                <div className="flex flex-col gap-2 text-sm font-bold text-white">
                  <p>All walls</p><Swatches id="walls" list={PAINTS} on={null} pick={(col) => ask({ do: 'edit', e: { do: 'walls', col } })} />
                  <Choices list={FINISHES} id="finish" pick={(m) => ask({ do: 'edit', e: { do: 'walls', m } })} />
                  {place === 'in' ? <><p>Floor</p><Swatches id="floor" list={PAINTS} on={null} pick={(col) => ask({ do: 'edit', e: { do: 'floors', col } })} /><Choices list={FLOORS} id="floorkind" pick={(m) => ask({ do: 'edit', e: { do: 'floors', m } })} /></>
                    : <><p>Roof</p><Swatches id="roof" list={ROOFS} on={null} pick={(col) => ask({ do: 'edit', e: { do: 'roof', col } })} /><Choices list={[{ name: 'Pointed' }, { name: 'Sloped all round' }, { name: 'Flat' }]} id="roofkind" pick={(i) => ask({ do: 'edit', e: { do: 'roof', kind: (['gable', 'hip', 'flat'] as const)[i] } })} /></>}
                  <p>Frames and doorposts</p><Swatches id="trim" list={PAINTS} on={null} pick={(col) => ask({ do: 'edit', e: { do: 'trim', col } })} />
                </div>
              )}
              {tab === 'homes' && (
                <div className="flex flex-col gap-2">
                  {HOME_TEMPLATES.map((t) => (
                    <button key={t.id} type="button" data-testid={`home-template-${t.id}`} onClick={() => { if (sure === t.id) { ask({ do: 'template', id: t.id }); setSure(null); } else setSure(t.id); }} className="rounded-xl border border-fel-wire-15 bg-fel-wash-5 p-3 text-left text-white">
                      <span className="block text-base font-bold">{sure === t.id ? `Tap again to start from ${t.name}` : t.name}</span>
                      <span className="block text-sm text-fel-white-80">{sure === t.id ? 'Your home now goes into the spare slot, whole.' : t.line}</span>
                    </button>
                  ))}
                  {ui.spare && <button type="button" data-testid="home-spare" onClick={() => ask({ do: 'spare' })} className="min-h-[44px] rounded-xl border border-fel-them/60 px-4 text-base font-bold text-white">Swap with the home in the spare slot</button>}
                  {account && <HomeAccountCopy />}
                </div>
              )}
            </div>
          </>
        )}
      </div>
      </div>
    </div>
  );
}
function Choices({ list, id, pick }: { list: ReadonlyArray<{ name: string }>; id: string; pick: (i: number) => void }) {
  return <div className="flex flex-wrap gap-2">{list.map((f, i) => <button key={f.name} type="button" data-testid={`home-${id}-${i}`} onClick={() => pick(i)} className="min-h-[44px] rounded-xl border border-fel-wire-15 bg-fel-wash-5 px-4 text-sm font-bold text-white">{f.name}</button>)}</div>;
}
/** Is this thing on this shelf, here? */
function fits(k: ThingKind, shelf: Shelf, place: 'in' | 'yard'): boolean { const d: ThingDef = THINGS[k]; return !d.fixed && shelf !== 'shops' && d.shelf === shelf && (!d.where || (d.where === 'in') === (place === 'in')); }
