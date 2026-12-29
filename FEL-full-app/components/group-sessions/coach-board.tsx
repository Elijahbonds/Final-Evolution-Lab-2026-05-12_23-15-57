'use client';

// GROUP-SESSIONS (2026-12-26): THE COACH'S BOARD. Up to eight athletes on one screen: each tile is a stick figure, a
// name, the station they are at, what they are doing and their count. The clock and where the session is sit on top,
// with the coach's three moves (owner: "The clock, and I can hold or skip"). Tap a tile to open it: a bigger figure,
// what the camera flagged on the last rep, a shout-out from the fixed list, and the score for a station only the coach
// can score.
//
// A TILE IS THE STICK FIGURE, drawn from 105 bytes of numbers (lib/group-sessions/wire.ts), unless that athlete and the
// coach have BOTH agreed to video (owner, 2026-12-28: "Yes, I see each athlete's video on my board"): then the tile
// shows that athlete's camera picture (./video-tile.tsx) and goes back to the figure the moment either stops. An
// under-18 or an athlete whose age is not known is never asked and their tile is always the figure. Coach voice lines are
// the template's slots; a slot that is still [PLACEHOLDER] draws nothing unless `showSlots` (the dev harness) is on.
import { useState } from 'react';
import { Chip, Title, type ChipTone } from '@/components/ui/fel';
import { VIDEO_WORDS } from '@/lib/coach/live/videoConsent';
import { TYPE } from '@/lib/design/type';
import { MOVEMENT_SPECS } from '@/lib/coach/formReview/movements';
import type { CoachSession, CoachTile, CoachView, TileStatus } from '@/lib/group-sessions/coach';
import { SHOUT_KEYS, shoutWords, type ShoutKey } from '@/lib/group-sessions/reactions';
import { MEASURE_MAX, openVoiceSlots, stationsOf, type SessionTemplate, type Station } from '@/lib/group-sessions/template';
import { clockText } from '@/lib/group-sessions/timeline';
import { RecapPanel } from './recap-panel';
import { SkeletonTile } from './skeleton-tile';
import { VideoTile } from './video-tile';
import { COUNT_WORD, SEGMENT_WORD, VIDEO_W, W } from './words';

const STATUS_TONE: Record<TileStatus, ChipTone> = { working: 'success', resting: 'neutral', away: 'danger', notInFrame: 'warning' };
const BTN = `fel-press min-h-11 min-w-11 rounded-xl border border-fel-wire-15 bg-fel-surface-2 px-4 text-white ${TYPE.small}`;
const BTN_MAIN = `fel-press min-h-11 min-w-11 rounded-xl bg-fel-cyan px-5 text-fel-bg ${TYPE.small}`;

export interface CoachBoardProps {
  template: SessionTemplate;
  view: CoachView;
  session: Pick<CoachSession, 'poseOf' | 'start' | 'pause' | 'skip' | 'end' | 'focus' | 'shoutOut' | 'enterScore'> & Partial<Pick<CoachSession, 'askVideo'>>;
  /** One athlete's camera stream (CoachStar.streamOf). Left out, or null for an athlete: that tile is the stick figure. */
  streamOf?: (athleteId: string) => MediaStream | null;
  /** The coach is asking athletes for video right now (the lobby choice, or the button). Left out: no button. */
  askingVideo?: boolean;
  /** Someone on the session's list may be asked (CoachRoom.canAskVideo), so the start screen's choice shows before
   *  anyone has joined. Left out: it shows once an athlete who may be asked is seated. */
  canAskVideo?: boolean;
  /** Dev harness only: mark where each [PLACEHOLDER] coach line will go. */
  showSlots?: boolean;
}

function countOf(t: CoachTile): string {
  if (t.grading === 'none') return COUNT_WORD.none;
  if (t.grading === 'camera') return `${t.tally.clean} / ${t.tally.reps}`;
  return t.tally.reps > 0 ? String(t.tally.clean) : W.noScore;
}

/** The picture for a tile: only while both agreed (t.video) and a stream is there. Anything else is the stick figure. */
function pictureOf(t: CoachTile, streamOf: CoachBoardProps['streamOf']): MediaStream | null {
  return t.here && t.video && t.videoOffered ? streamOf?.(t.athleteId) ?? null : null;
}

function Tile({ t, station, session, open, onOpen, counting, streamOf }: { t: CoachTile; station: Station | null; session: CoachBoardProps['session']; open: boolean; onOpen: () => void; counting: boolean; streamOf: CoachBoardProps['streamOf'] }) {
  const state = t.lastFaults.length ? 'fault' : t.status === 'working' ? 'clean' : 'tracking';
  const picture = pictureOf(t, streamOf);
  return (
    <button type="button" onClick={onOpen} aria-pressed={open} data-gs-tile={t.athleteId} data-gs-tile-video={picture ? '1' : '0'}
      className={`fel-press relative min-h-24 overflow-hidden rounded-xl border bg-fel-bg text-left ${open ? 'border-fel-cyan' : 'border-fel-wire-15'}`}>
      {picture && <VideoTile stream={picture} label={`${t.name}: ${VIDEO_W.tileOn}`} />}
      {t.here && !picture && <SkeletonTile read={() => { const p = session.poseOf(t.athleteId); return p && p.present ? p.image : null; }} state={state} label={`${t.name}: ${W.status[t.status]}`} />}
      <span className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2">
        <span className={`${TYPE.small} truncate text-white`}>{t.place ? `${t.place}. ` : ''}{t.name}</span>
        {/* while the group moves, the station named on the tile is the next one: no count is shown against it */}
        {counting && <span className={`${TYPE.heading} shrink-0 tabular-nums text-white`}>{countOf(t)}</span>}
      </span>
      <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-2">
        <span className={`${TYPE.label} truncate text-fel-soft`}>{station?.name ?? ''}</span>
        {/* working is the green figure and a moving count; the chip is for what needs the coach's eye */}
        {t.status !== 'working' && <Chip tone={STATUS_TONE[t.status]}>{W.status[t.status]}</Chip>}
      </span>
    </button>
  );
}

function FocusPanel({ t, station, session, onClose, streamOf }: { t: CoachTile; station: Station | null; session: CoachBoardProps['session']; onClose: () => void; streamOf: CoachBoardProps['streamOf'] }) {
  const picture = pictureOf(t, streamOf);
  const [score, setScore] = useState(t.tally.clean);
  const measured = t.grading === 'coach' || t.grading === 'jump';
  const labels = station?.movement ? MOVEMENT_SPECS[station.movement].label_of : {};
  const bump = (d: number) => setScore((s) => Math.max(0, Math.min(MEASURE_MAX, s + d)));
  return (
    <aside data-gs-focus={t.athleteId} className="absolute inset-0 z-10 flex gap-3 overflow-y-auto bg-fel-bg p-3 xl:inset-y-0 xl:left-auto xl:w-96 xl:flex-col xl:border-l xl:border-fel-line">
      <div className="relative min-h-40 flex-1 overflow-hidden rounded-xl border border-fel-wire-15 bg-fel-bg">
        {picture && <VideoTile stream={picture} label={`${t.name}: ${VIDEO_W.tileOn}`} />}
        {t.here && !picture && <SkeletonTile read={() => { const p = session.poseOf(t.athleteId); return p && p.present ? p.image : null; }} state={t.lastFaults.length ? 'fault' : 'clean'} label={t.name} />}
      </div>
      <div className="flex w-1/2 shrink-0 flex-col gap-3 xl:w-auto">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Title kind="sheet" className="truncate">{t.name}</Title>
            <p className={`${TYPE.small} text-fel-soft`}>{station?.name ?? ''}</p>
          </div>
          <button type="button" className={BTN} onClick={onClose}>{W.close}</button>
        </div>
        <p className={`${TYPE.title} tabular-nums text-white`}>{countOf(t)} <span className={`${TYPE.small} text-fel-dim`}>{t.grading === 'camera' ? COUNT_WORD.camera : t.grading === 'jump' ? COUNT_WORD.jump : ''}</span></p>
        {t.lastFaults.length > 0 && (
          <div className="flex flex-wrap gap-2">{t.lastFaults.map((f) => <Chip key={f} tone="warning">{labels[f] ?? f}</Chip>)}</div>
        )}
        {measured && (
          <div data-gs-score className="flex flex-wrap items-center gap-2">
            <span className={`${TYPE.label} text-fel-dim`}>{W.score}</span>
            <button type="button" className={BTN} aria-label="minus 10" onClick={() => bump(-10)}>-10</button>
            <button type="button" className={BTN} aria-label="minus 1" onClick={() => bump(-1)}>-1</button>
            <span className={`${TYPE.heading} min-w-11 text-center tabular-nums text-white`}>{score}</span>
            <button type="button" className={BTN} aria-label="plus 1" onClick={() => bump(1)}>+1</button>
            <button type="button" className={BTN} aria-label="plus 10" onClick={() => bump(10)}>+10</button>
            <button type="button" className={BTN_MAIN} onClick={() => session.enterScore(t.athleteId, score)}>{W.save}</button>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <span className={`${TYPE.label} w-full text-fel-dim`}>{W.shout}</span>
          {SHOUT_KEYS.map((k: ShoutKey) => {
            const w = shoutWords(k)!;
            return <button key={k} type="button" className={BTN} aria-label={w.label} onClick={() => session.shoutOut(k, t.athleteId)}><span aria-hidden>{w.glyph}</span> {w.label}</button>;
          })}
        </div>
      </div>
    </aside>
  );
}

export function CoachBoard({ template, view, session, streamOf, askingVideo, canAskVideo, showSlots = false }: CoachBoardProps) {
  const stations = stationsOf(template);
  const { seg, leftMs } = view.at;
  const part = template.parts[seg.part];
  const focused = view.tiles.find((t) => t.athleteId === view.focus) ?? null;
  const unit = template.standings === 'placePoints' ? W.points : COUNT_WORD.camera;
  const name = (id: string) => view.tiles.find((t) => t.athleteId === id)?.name ?? '';

  if (view.phase === 'ended' && view.recap) {
    return (
      <div data-gs-coach="recap" className="min-h-screen bg-fel-bg p-4 text-white">
        <RecapPanel stations={stations} unit={unit} standings={view.recap.standings.map((r) => ({ key: r.athleteId, name: name(r.athleteId), place: r.place, points: r.points, reps: r.reps, you: false }))}
          stationWinners={view.recap.stationWinners.map((w) => ({ stationIdx: w.stationIdx, names: w.athleteIds.map(name), value: w.value }))}
          marks={[...view.recap.bests, ...view.recap.firstMarks].filter((m) => m.kind !== 'station' || m.was !== null).map((m) => ({ who: name(m.athleteId), stationIdx: m.stationIdx, value: m.clean, was: m.was, test: m.kind === 'test' }))}
          attendance={view.recap.attendance.map((a) => ({ who: name(a.athleteId), status: ['full', 'late', 'leftEarly', 'part'].indexOf(a.status), visits: a.visits, of: a.of }))}
          wins={view.recap.standings.map((r) => ({ who: name(r.athleteId), n: view.recap!.blockWinners.filter((w) => w.athleteIds.includes(r.athleteId)).length }))} />
      </div>
    );
  }

  const running = view.phase === 'live';
  const slots = showSlots ? openVoiceSlots(template).filter((v) => (v.when === 'part' ? v.partId === part?.id : v.when === ({ countIn: 'welcome', work: 'work', rest: 'rest', rotate: 'rotate', roundBreak: 'roundBreak', partBreak: 'partBreak', test: 'test', finisher: 'finisher', done: 'wrap' } as const)[seg.kind])) : [];
  return (
    <div data-gs-coach={view.phase} className="relative flex h-screen flex-col gap-2 bg-fel-bg p-2 text-white md:p-3">
      <header className="flex shrink-0 items-center gap-3">
        <p className={`${TYPE.title} w-24 shrink-0 tabular-nums text-white`} data-gs-clock>{view.phase === 'waiting' ? clockText(view.at.seg.durMs) : clockText(leftMs)}</p>
        <div className="min-w-0 flex-1">
          <Title kind="sheet" className="truncate">{view.phase === 'paused' ? W.paused : view.phase === 'waiting' ? W.waitingCoach : SEGMENT_WORD[seg.kind]}</Title>
          <p className={`${TYPE.label} truncate text-fel-soft`}>
            {part ? `${W.blockOf(seg.part + 1, template.parts.length)}: ${part.name}` : ''}{part && (seg.kind === 'work' || seg.kind === 'rotate' || seg.kind === 'rest') ? ` · ${W.roundOf(seg.round + 1, part.rounds)}` : ''}
          </p>
        </div>
        <div className="hidden gap-2 xl:flex">{slots.map((v) => <Chip key={v.id} tone="accent">{W.slot(v.id)}</Chip>)}</div>
        <div className="flex shrink-0 gap-2">
          {running
            ? <button type="button" className={BTN} onClick={() => session.pause()}>{W.hold}</button>
            : <button type="button" className={BTN_MAIN} onClick={() => session.start()}>{view.phase === 'waiting' ? W.start : W.go}</button>}
          <button type="button" className={BTN} onClick={() => session.skip()} disabled={view.phase === 'waiting'}>{W.skip}</button>
          <button type="button" className={BTN} onClick={() => session.end()} disabled={view.phase === 'waiting'}>{W.end}</button>
          {askingVideo !== undefined && session.askVideo && view.phase !== 'waiting' && view.tiles.some((t) => t.videoOffered) && (
            <button type="button" className={`${BTN} max-sm:hidden`} data-gs-ask-video aria-pressed={askingVideo} onClick={() => session.askVideo?.(!askingVideo)}>{askingVideo ? VIDEO_W.coachStop : VIDEO_W.coachAsk}</button>
          )}
        </div>
      </header>
      {/* 2026-12-29: on a narrow upright phone the header has no room for a fourth button (it was cut off at the edge),
          so there the same button sits on its own line under the header. */}
      {askingVideo !== undefined && session.askVideo && view.phase !== 'waiting' && view.tiles.some((t) => t.videoOffered) && (
        <button type="button" className={`${BTN} shrink-0 self-start sm:hidden`} data-gs-ask-video-narrow aria-pressed={askingVideo} onClick={() => session.askVideo?.(!askingVideo)}>{askingVideo ? VIDEO_W.coachStop : VIDEO_W.coachAsk}</button>
      )}
      {/* THE START SCREEN'S CHOICE (owner, 2026-12-28: "Athlete is asked at the start of each session"; "Start ticked").
          Before the coach starts, the ask is a switch that says where it stands, in the 1-to-1 start screen's own
          form ("...: yes" / "...: no"). It is on to begin with when the caller says so; each athlete still chooses. */}
      {askingVideo !== undefined && session.askVideo && view.phase === 'waiting' && (canAskVideo ?? view.tiles.some((t) => t.videoOffered)) && (
        <button type="button" role="switch" aria-checked={askingVideo} data-gs-ask-start={askingVideo ? '1' : '0'} className={`${BTN} shrink-0 self-start`} onClick={() => session.askVideo?.(!askingVideo)}>
          {VIDEO_W.coachAsk}: {askingVideo ? VIDEO_WORDS.yes : VIDEO_WORDS.no}
        </button>
      )}
      <div className="flex min-h-0 flex-1 gap-3">
        <div className="grid min-h-0 flex-1 auto-rows-fr grid-cols-2 gap-2 md:grid-cols-4">
          {view.tiles.map((t) => (
            <Tile key={t.athleteId} t={t} station={t.stationIdx === null ? null : stations[t.stationIdx]} session={session} streamOf={streamOf} counting={seg.kind === 'work' || seg.kind === 'test' || seg.kind === 'finisher' || seg.kind === 'rest'} open={view.focus === t.athleteId} onOpen={() => session.focus(view.focus === t.athleteId ? null : t.athleteId)} />
          ))}
        </div>
        <aside className="hidden w-72 shrink-0 flex-col gap-2 overflow-y-auto rounded-xl border border-fel-line bg-fel-surface p-3 xl:flex">
          <p className={`${TYPE.label} text-fel-dim`}>{W.standings} · {unit}</p>
          <ol className="flex flex-col gap-1">
            {view.standings.map((r) => (
              <li key={r.athleteId} className={`${TYPE.small} flex justify-between gap-2 text-white`}>
                <span className="truncate">{r.place ?? '-'}. {name(r.athleteId)}</span><span className="tabular-nums">{r.points ?? 0}</span>
              </li>
            ))}
          </ol>
          <p className={`${TYPE.label} mt-2 text-fel-dim`}>{W.shout}</p>
          <div className="flex flex-wrap gap-2">
            {SHOUT_KEYS.map((k) => { const w = shoutWords(k)!; return <button key={k} type="button" className={BTN} aria-label={`${w.label}. ${W.shoutAll}`} onClick={() => session.shoutOut(k)}><span aria-hidden>{w.glyph}</span></button>; })}
          </div>
          <ul className="flex flex-col gap-1">
            {view.feed.slice().reverse().map((f) => { const w = shoutWords(f.key); return w ? <li key={f.n} className={`${TYPE.small} text-fel-soft`}><span aria-hidden>{w.glyph}</span> {w.label} · {f.from < 0 ? W.you : view.tiles[f.from]?.name ?? ''}</li> : null; })}
          </ul>
        </aside>
      </div>
      {focused && <FocusPanel key={`${focused.athleteId}:${view.block}`} t={focused} station={focused.stationIdx === null ? null : stations[focused.stationIdx]} session={session} streamOf={streamOf} onClose={() => session.focus(null)} />}
    </div>
  );
}
