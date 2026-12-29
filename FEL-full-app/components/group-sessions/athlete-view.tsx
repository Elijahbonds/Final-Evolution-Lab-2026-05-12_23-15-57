'use client';

// GROUP-SESSIONS (2026-12-26): THE ATHLETE'S SCREEN, on their own phone. The clock, the station they are at and the one
// after it, their own stick figure, their count, the board for the station, and the five shout-outs. Portrait stacks;
// landscape (the phone propped on its side to see the whole body) puts the board beside the figure.
//
// VIDEO (owner, 2026-12-28): when the coach asks, this screen puts the question once ("Turn on video" / "Not now").
// While this athlete's camera is going to the coach the screen says so, with "Stop video" beside it, the whole time.
// This screen shows no camera picture of anyone: the athlete's own figure is the stick figure, and no other athlete's
// picture can arrive here (lib/group-sessions/star.ts).
//
// What they see of the others is a name, a count and a place: nobody's pose leaves that person's phone for anywhere
// but the coach. A count is what the camera graded, a jump is what the phone measured, a coach-scored station says so,
// and a station that is not scored says "Not scored".
//
// THE DEMO (2026-12-29, plan section 16). With `renderDemo` given, the station's card shows the exercise demo beside
// the athlete's own figure whenever they are NOT working: getting ready, moving to the next station (the demo is of
// the station they are going to), a break, on hold, waiting to start. While they work the card is their own figure
// alone, as before, so the camera's reader has the phone to itself. assumption: between sets is when a demo is wanted.
// Left out (every caller before 2026-12-29): no demo, the screen exactly as it was. This file does not import the
// stage; the caller hands the element in (./station-demo.tsx).
import type { ReactNode } from 'react';
import { Chip, Title } from '@/components/ui/fel';
import { TYPE } from '@/lib/design/type';
import { MOVEMENT_SPECS } from '@/lib/coach/formReview/movements';
import type { AthleteView as View } from '@/lib/group-sessions/athlete';
import type { Lm } from '@/lib/pose/landmarks';
import { SHOUT_KEYS, shoutWords, type ShoutKey } from '@/lib/group-sessions/reactions';
import { openVoiceSlots, stationsOf, type SessionTemplate, type Station } from '@/lib/group-sessions/template';
import { clockText, isWork } from '@/lib/group-sessions/timeline';
import { RecapPanel } from './recap-panel';
import { SkeletonTile } from './skeleton-tile';
import { COUNT_WORD, SEGMENT_WORD, VIDEO_W, W } from './words';

export interface AthleteScreenProps {
  template: SessionTemplate;
  view: View;
  /** This phone's own landmarks, for its own figure (never sent anywhere from here). */
  readPose: () => readonly Lm[] | null;
  onShout: (key: ShoutKey) => void;
  /** This athlete's own yes or no to video (AthleteSession.chooseVideo). Left out: no video control is drawn. */
  onVideo?: (agree: boolean) => void;
  /** "Not now" to the coach's question (AthleteSession.declineVideo). */
  onVideoNotNow?: () => void;
  showSlots?: boolean;
  /** The exercise demo for a station (./station-demo.tsx). Left out: no demo is drawn. */
  renderDemo?: (station: Station) => ReactNode;
  /** A line for the page to say something of its own under the clock (the live page: the camera is not on yet). */
  banner?: ReactNode;
}

const VIDEO_BTN = `fel-press min-h-11 min-w-11 rounded-xl border border-fel-wire-15 bg-fel-surface-2 px-4 text-white ${TYPE.small}`;
const VIDEO_BTN_MAIN = `fel-press min-h-11 min-w-11 rounded-xl bg-fel-cyan px-4 text-fel-bg ${TYPE.small}`;

const SHOUT_BTN = `fel-press flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-fel-wire-15 bg-fel-surface-2 ${TYPE.heading}`;

export function AthleteScreen({ template, view, readPose, onShout, onVideo, onVideoNotNow, showSlots = false, renderDemo, banner }: AthleteScreenProps) {
  const stations = stationsOf(template);
  if (view.phase === 'ended' && view.recap) {
    const r = view.recap;
    return (
      <div data-gs-athlete="recap" className="min-h-screen bg-fel-bg p-4 text-white">
        <RecapPanel stations={stations} unit={template.standings === 'placePoints' ? W.points : COUNT_WORD.camera}
          standings={r.standings.map((x) => ({ key: String(x.seat), name: x.name, place: x.place, points: x.points, reps: x.reps, you: x.you }))}
          stationWinners={r.stationsWon.map((w) => ({ stationIdx: w.stationIdx, names: [W.you], value: w.value }))}
          marksTitle={W.marks}
          marks={r.marks.map((m) => ({ who: '', stationIdx: m.stationIdx, value: m.clean, was: m.was, test: m.kind === 'test' }))}
          attendance={r.attendance ? [{ who: '', status: r.attendance.status, visits: r.attendance.visits, of: r.attendance.of }] : []}
          wins={r.blocksWon > 0 ? [{ who: W.you, n: r.blocksWon }] : []} />
      </div>
    );
  }
  const { seg, leftMs } = view.at;
  const part = template.parts[seg.part];
  const station = view.stationIdx === null ? null : stations[view.stationIdx];
  const next = view.nextStationIdx === null ? null : stations[view.nextStationIdx];
  const working = view.phase === 'live' && isWork(seg.kind);
  const counting = isWork(seg.kind);
  const labels = station?.movement ? MOVEMENT_SPECS[station.movement].label_of : {};
  const big = view.grading === 'camera' ? String(view.tally.clean) : view.grading === 'jump' ? (view.tally.reps > 0 ? String(view.tally.clean) : '-') : view.grading === 'coach' ? (view.tally.reps > 0 ? String(view.tally.clean) : '-') : '';
  const shout = view.shout ? shoutWords(view.shout.key) : null;
  const slot = showSlots && station ? openVoiceSlots(template).find((v) => v.when === 'station' && v.stationId === station.id) : null;
  const demo = renderDemo && station && !working ? renderDemo(station) : null;
  const heading = view.phase === 'waiting' || view.phase === 'connecting' ? W.waiting : view.phase === 'paused' ? W.paused : SEGMENT_WORD[seg.kind];
  return (
    <div data-gs-athlete={view.phase} className="flex min-h-screen flex-col gap-3 bg-fel-bg p-3 text-white landscape:h-screen landscape:flex-row">
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <header className="flex items-center gap-3">
          <p className={`${TYPE.display} shrink-0 tabular-nums text-white`} data-gs-clock>{clockText(view.phase === 'waiting' || view.phase === 'connecting' ? seg.durMs : leftMs)}</p>
          <div className="min-w-0 flex-1">
            <Title kind="sheet" className={working ? 'text-fel-emerald' : undefined}>{heading}</Title>
            <p className={`${TYPE.label} text-fel-soft`}>{part ? `${W.blockOf(seg.part + 1, template.parts.length)} · ${W.roundOf(seg.round + 1, part.rounds)}` : ''}</p>
          </div>
        </header>
        {!view.coachHere && view.phase !== 'connecting' && <Chip tone="warning">{W.coachAway}</Chip>}
        {banner}
        {onVideo && view.video.ask && (
          <section data-gs-video-ask role="dialog" aria-label={VIDEO_W.ask} className="flex flex-col gap-2 rounded-xl border border-fel-cyan bg-fel-surface p-3">
            <p className={`${TYPE.heading} text-white`}>{VIDEO_W.ask}</p>
            <p className={`${TYPE.small} text-fel-soft`}>{VIDEO_W.askDetail}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={VIDEO_BTN_MAIN} data-gs-video-yes onClick={() => onVideo(true)}>{VIDEO_W.yes}</button>
              <button type="button" className={VIDEO_BTN} data-gs-video-not-now onClick={() => onVideoNotNow?.()}>{VIDEO_W.notNow}</button>
            </div>
          </section>
        )}
        {onVideo && view.video.offered && view.video.coachAsks && !view.video.ask && (
          <div data-gs-video-state={view.video.on ? 'on' : 'off'} className="flex flex-wrap items-center justify-between gap-2" role="status">
            {view.video.on ? <Chip tone="danger">{VIDEO_W.on}</Chip> : <span className={`${TYPE.small} text-fel-soft`}>{VIDEO_W.off}</span>}
            <button type="button" className={VIDEO_BTN} data-gs-video-toggle onClick={() => onVideo(!view.video.mine)}>{view.video.mine ? VIDEO_W.stop : VIDEO_W.yes}</button>
          </div>
        )}
        <section className="relative min-h-48 flex-1 overflow-hidden rounded-xl border border-fel-wire-15 bg-fel-bg">
          {demo
            ? (
              // (between the card's own top and bottom lines, so neither lies over the demo on a narrow phone)
              <div className="absolute inset-x-0 bottom-20 top-20 grid grid-cols-2 border-y border-fel-wire-15">
                <div className="relative"><SkeletonTile read={readPose} state="tracking" label={station?.name ?? ''} /></div>
                <div className="relative border-l border-fel-wire-15" data-gs-demo-box>{demo}</div>
              </div>
            )
            : <SkeletonTile read={readPose} state={view.lastFaults.length ? 'fault' : working ? 'clean' : 'tracking'} label={station?.name ?? ''} />}
          <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-3">
            <div className="min-w-0">
              <p className={`${TYPE.label} text-fel-dim`}>{W.station}</p>
              <p className={`${TYPE.heading} text-white`}>{station?.name ?? ''}</p>
              {station && station.equipment.length > 0 && <p className={`${TYPE.small} capitalize text-fel-soft`}>{station.equipment.join(', ')}</p>}
            </div>
            <div className="shrink-0 text-right">
              {/* the count is the station being worked: while the group moves, the station named here is the NEXT one */}
              {big && counting && <p className={`${TYPE.display} tabular-nums text-white`} data-gs-count>{big}</p>}
              <p className={`${TYPE.small} text-fel-soft`}>{COUNT_WORD[view.grading]}</p>
              {view.grading === 'camera' && counting && <p className={`${TYPE.small} text-fel-dim`}>{W.counted(view.tally.reps)}</p>}
            </div>
          </div>
          <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2 p-3">
            <div className="flex flex-wrap gap-2">
              {view.lastFaults.map((f) => <Chip key={f} tone="warning">{labels[f] ?? f}</Chip>)}
              {slot && <Chip tone="accent">{W.slot(slot.id)}</Chip>}
            </div>
            {next && <p className={`${TYPE.small} text-fel-soft`}>{W.next}: <span className="text-white">{next.name}</span></p>}
          </div>
        </section>
      </div>
      <div className="flex shrink-0 flex-col gap-3 landscape:w-72">
        <section className="flex-1 rounded-xl border border-fel-line bg-fel-surface p-3 landscape:overflow-y-auto">
          <p className={`${TYPE.label} text-fel-dim`}>{W.board}</p>
          <ol className="mt-2 flex flex-col gap-1">
            {view.board.map((r) => (
              <li key={r.seat} className={`${TYPE.small} flex items-baseline justify-between gap-3 ${r.you ? 'text-fel-cyan' : r.here ? 'text-white' : 'text-fel-dim'}`}>
                <span className="truncate">{r.place ? `${r.place}. ` : ''}{r.name}{r.you ? ` (${W.you})` : ''}{r.stationIdx !== null && stations[r.stationIdx] ? <span className="text-fel-dim"> · {stations[r.stationIdx].name}</span> : null}</span><span className="tabular-nums">{r.clean}</span>
              </li>
            ))}
          </ol>
          {shout && <p className={`${TYPE.small} mt-2 text-fel-soft`} role="status"><span aria-hidden>{shout.glyph}</span> {shout.label}</p>}
        </section>
        <div className="flex justify-between gap-2" role="group" aria-label={W.shout}>
          {SHOUT_KEYS.map((k) => { const w = shoutWords(k)!; return <button key={k} type="button" className={SHOUT_BTN} aria-label={w.label} onClick={() => onShout(k)}><span aria-hidden>{w.glyph}</span></button>; })}
        </div>
      </div>
    </div>
  );
}
