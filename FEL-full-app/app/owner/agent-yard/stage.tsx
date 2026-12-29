'use client';
// THE AGENT YARD's canvas and readout (docs/AGENT-YARD.md). Dev only (page.tsx 404s outside `next dev`).
//
// It builds the shipped Venice hub prototype and mounts the yard INTO that scene, so the yard is in the hub rather
// than beside it: you can walk from the courts down the path to the ranks. Nothing of the prototype is edited — this
// adds to its scene and nothing more.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArcRotateCamera, Engine, PointerEventTypes, Vector3 } from '@babylonjs/core';
import { buildVeniceProto, type ProtoHandle } from '@/lib/adventure/venice/protoScene';
import { mountAgentYard, rosterKeyOf, type YardHandle, type YardMember } from '@/lib/babylon/agents/AgentYard';
import type { FocusView } from '@/lib/babylon/agents/agentFocus';
import { YARD_SORTS, YARD_SORT_LABEL, sortYardRows, type YardSort } from '@/lib/agents/yardSort';
import { LOG_CAP, logCoverage, moveWords, recordMoves, type LogEntry } from '@/lib/agents/yardLog';
import { unclaimedWords } from '@/lib/agents/unclaimed';
import { staleCloneWarning, yardFreshness } from '@/lib/agents/freshness';
import { announce, stepFocus, yardKeyAction } from '@/lib/babylon/agents/agentKeys';
import { agoWords } from '@/lib/agents/agentState';
import { mountOfficeScreens, type ScreenWallHandle } from '@/lib/babylon/agents/OfficeScreens';
import { YARD } from '@/lib/agents/yardLayout';
import { displayNameOf } from '@/lib/agents/agentDisplayNames';
import { emptySurvey, type FleetSurvey } from '@/lib/agents/survey';
import { STATE_COLOUR, type AgentState } from '@/lib/agents/agentState';
import { agentOfficeDoorOn, cameFromWorld, inDoorRing, officeDoorway, officeEntryHref, officeExitHref } from '@/lib/agents/agentOfficeDoor';
import { buildOfficeDoorway, type DoorwayHandle } from '@/lib/babylon/agents/agentOfficeDoorView';

/**
 * How often the yard re-reads git. Each tick runs the same read-only survey the terminal script runs, so it costs a
 * few git commands and nothing else — but it is still work, so the yard holds still while the tab is hidden. [TUNE]
 */
const REFRESH_MS = 30_000;

const ORDER: AgentState[] = ['working', 'review', 'blocked', 'idle', 'offline'];
const WORD: Record<AgentState, string> = {
  working: 'working', review: 'waiting on a merge', blocked: 'blocked', idle: 'idle', offline: 'nothing landed yet',
};

/** Puts a camera over the yard, framed on the ranks. Additive: the prototype's own cameras are left as they are. */
/** A readout row: what the list shows, plus the id a click focuses and the stamp "last worked" orders on. */
interface YardRow {
  readonly id: string;
  readonly name: string;
  readonly state: AgentState;
  readonly line: string;
  readonly age: string;
  readonly lastMs?: number;
  /** The branch git found it on. The status line carries the commit SUBJECT, which is a different thing: on a big
   *  display across the room, "which branch" is the question a screen answers and the subject is the detail. */
  readonly branch?: string;
}

// The office keeps the commit time on the member and renders the words from it (agentState.agoWords), rather
// than storing a pre-made string: the readout and the name tag then cannot disagree about how old something is.
const rowOf = (m: YardMember, now: number, s?: FleetSurvey): YardRow => ({
  id: m.def.id,
  name: displayNameOf(m.def),
  state: m.state,
  line: m.line,
  age: agoWords(m.lastMs, now),
  lastMs: m.lastMs,
  branch: s?.facts.find((f) => f.id === m.def.id)?.branch,
});

/**
 * Put the camera in front of one body. Separate from `yardCamera` because the yard view holds you 8 m out — far
 * enough that the whole rank reads — and at that distance a face does not. The limits are set BEFORE the position,
 * or the old floor clamps the new one and the camera stops short of where it was sent.
 */
function focusCamera(h: ProtoHandle, v: FocusView): void {
  const scene = h.scene;
  const existing = scene.getCameraByName('agent_yard_cam') as ArcRotateCamera | null;
  const target = new Vector3(v.at[0], v.at[1], v.at[2]);
  const cam = existing ?? new ArcRotateCamera('agent_yard_cam', 0, 0, 1, target, scene);
  cam.lowerRadiusLimit = 1.5;
  cam.upperRadiusLimit = 400;
  cam.minZ = 0.2;
  cam.maxZ = 2400;
  cam.setTarget(target);
  cam.setPosition(new Vector3(v.from[0], v.from[1], v.from[2]));
  scene.activeCamera = cam;
  const canvas = scene.getEngine().getRenderingCanvas();
  if (canvas) cam.attachControl(canvas, true);
}

function yardCamera(h: ProtoHandle, y: YardHandle, close = false): void {
  const scene = h.scene;
  const pick = close ? y.closeLook : y.look;
  const target = new Vector3(pick.at[0], pick.at[1], pick.at[2]);
  const from = new Vector3(pick.from[0], pick.from[1], pick.from[2]);
  const existing = scene.getCameraByName('agent_yard_cam') as ArcRotateCamera | null;
  const cam = existing ?? new ArcRotateCamera('agent_yard_cam', 0, 0, 1, target, scene);
  cam.setTarget(target);
  cam.setPosition(from);
  cam.lowerRadiusLimit = 8;
  cam.upperRadiusLimit = 400;
  cam.wheelDeltaPercentage = 0.02;
  cam.minZ = 0.4;
  cam.maxZ = 2400;
  scene.activeCamera = cam;
  const canvas = scene.getEngine().getRenderingCanvas();
  if (canvas) cam.attachControl(canvas, true);
}

export function AgentYardStage(
  { interact = false, log = false, freshness = false, keys = false, doorEnabled = false, screens = false }:
  { interact?: boolean; log?: boolean; freshness?: boolean; keys?: boolean; doorEnabled?: boolean; screens?: boolean },
) {
  const ref = useRef<HTMLCanvasElement>(null);
  const proto = useRef<ProtoHandle | null>(null);
  const doorway = useRef<DoorwayHandle | null>(null);
  const [doorOn, setDoorOn] = useState(false);
  // THE WALK-UP CARD: up while the walker stands in the doorway's ring, only while the switch is on.
  const [atDoor, setAtDoor] = useState(false);
  const yard = useRef<YardHandle | null>(null);
  const wall = useRef<ScreenWallHandle | null>(null);
  // `built` is the survey the scene was made from and is set ONCE: re-running the build effect on every tick would
  // tear the hub down and put the camera back where it started, every thirty seconds.
  const [built, setBuilt] = useState<FleetSurvey | null>(null);
  const [survey, setSurvey] = useState<FleetSurvey | null>(null);
  const [movedAt, setMovedAt] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<AgentState, number> | null>(null);
  const [rows, setRows] = useState<YardRow[]>([]);
  const [stats, setStats] = useState<{ drawCalls: number; textureMb: number; fps: number } | null>(null);
  // the list is the reference, not the view: the yard is what you came to look at
  const [open, setOpen] = useState(false);
  // The new interactions, both behind AGENT_YARD_INTERACT_ENABLED. With the flag off `sort` never leaves 'roster'
  // and `focused` never leaves null, so the readout and the scene behave exactly as they did before.
  const [sort, setSort] = useState<YardSort>('roster');
  const [focused, setFocused] = useState<string | null>(null);
  /**
   * WHAT MOVED WHILE YOU WATCHED. Behind AGENT_YARD_LOG_ENABLED and in memory only — it dies with the tab, and
   * nothing is written anywhere. `watchingSince` is when this page started looking, which is what the panel can
   * honestly claim to speak for; the log itself only knows what it saw.
   */
  const [changes, setChanges] = useState<readonly LogEntry[]>([]);
  /** Consecutive polls that failed since the last good one. Zero on every success. */
  const [failedReads, setFailedReads] = useState(0);
  /**
   * THE KEYBOARD CURSOR, separate from `focused`. Moving the cursor says who is under it; only Enter travels. A
   * reader going down thirty agents should not take thirty camera flights, and for anyone listening rather than
   * looking, a camera move is noise.
   */
  const [cursor, setCursor] = useState<string | null>(null);
  /** What a live region reads out. Re-announced on every move, including onto the same row. */
  const [said, setSaid] = useState('');
  /** The handler is installed once; this keeps it reading the live cursor rather than the one it closed over. */
  const cursorRef = useRef<string | null>(null);
  /** Re-renders the freshness line while nothing else changes, so an age cannot sit still and look current. */
  const [, setClockTick] = useState(0);
  const watchingSince = useRef<number>(Date.now());

  // the survey first: the yard is built from it, so a reload shows the fleet as git has it now
  useEffect(() => {
    let alive = true;
    fetch('/api/owner/agents')
      .then((r) => r.json())
      .then((s: FleetSurvey) => { if (alive) { setSurvey(s); setBuilt(s); } })
      .catch((e: Error) => {
        if (!alive) return;
        const s = { ...emptySurvey(Date.now()), notes: [`could not read the survey: ${e.message}`] };
        setSurvey(s); setBuilt(s);
      });
    return () => { alive = false; };
  }, []);

  /**
   * LIVE: re-read git on a timer and move the bodies that have changed. A body's state comes from `agentStateOf`
   * either way, so an agent that goes quiet drops back to offline and FREEZES while you watch — the honesty rule
   * holds on a refresh exactly as it does on a reload.
   */
  useEffect(() => {
    if (!built) return;
    let alive = true;
    const tick = async () => {
      if (document.hidden || !alive) return;
      let next: FleetSurvey;
      try {
        next = (await (await fetch('/api/owner/agents')).json()) as FleetSurvey;
      } catch {
        // One dropped request is still not news — but it is COUNTED. Silently keeping the last read time is how a
        // route that started refusing an hour ago leaves a confident yard under a timestamp that reads as current.
        setFailedReads((n) => n + 1);
        return;
      }
      const y = yard.current, h = proto.current;
      if (!alive || !y || !h || !next?.facts) return;
      setSurvey(next);
      setFailedReads(0);
      if (y.rosterKey === rosterKeyOf(next)) {
        const r = y.refresh(next, next.takenMs);
        setCounts(r.counts);
        setRows(r.members.map((m) => rowOf(m, next.takenMs, next)));
        if (r.moved.length) setMovedAt(`${r.moved.map((m) => `${m.name} \u2192 ${m.to}`).join(', ')}`);
        // recordMoves returns the SAME array on a quiet tick, so this cannot repaint the panel for nothing
        if (log) setChanges((was) => recordMoves(was, r.moved, next.takenMs));
      } else {
        // a lane appeared or went quiet: the ranks themselves change, so the yard is rebuilt — the scene and your
        // camera are not, because only the yard's own root is disposed.
        y.dispose();
        const ny = mountAgentYard(h.scene, next, next.takenMs);
        yard.current = ny;
        setCounts(ny.counts);
        setRows(ny.members.map((m) => rowOf(m, next.takenMs, next)));
        setMovedAt('the ranks changed \u2014 a lane came or went');
        (window as unknown as { __agentYard?: unknown }).__agentYard = { scene: h.scene, yard: ny, engine: h.scene.getEngine() };
      }
    };
    const t = setInterval(() => { void tick(); }, REFRESH_MS);
    return () => { alive = false; clearInterval(t); };
  }, [built, interact]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !built) return;
    const engine = new Engine(canvas, true, { stencil: true });
    const h = buildVeniceProto(engine, { tier: 'desktop' });
    proto.current = h;
    const y = mountAgentYard(h.scene, built, built.takenMs);
    yard.current = y;
    // THE OPEN-WORLD LINK: the doorway at the gate, only while its own switch is on (off by default).
    const door = agentOfficeDoorOn({ enabled: doorEnabled });
    setDoorOn(door);
    if (door) doorway.current = buildOfficeDoorway(h.scene);
    // The office's big displays, default OFF. Hung at the yard's north end, facing back down the ranks, so the
    // raised camera reads them across the room. Built from the yard's own bounds: this file holds no coordinates.
    if (screens) {
      wall.current = mountOfficeScreens(h.scene, {
        centreX: (YARD.minX + YARD.maxX) / 2,
        wallZ: YARD.minZ + 0.6,                   // just inside the rim, not buried in it
      });
    }
    setCounts(y.counts);
    setRows(y.members.map((m) => rowOf(m, built.takenMs, built)));
    // a raised oblique over the yard: every rank in one frame. Replacing the active camera leaves the prototype's
    // own cameras untouched, so the 'courts' and 'map' buttons still put theirs back.
    yardCamera(h, y);
    // opened through the doorway from the world: stand at the gate, facing the ranks
    if (door && cameFromWorld(window.location.search)) {
      const g = y.gate;
      h.view('walk', { x: g.pos.x, z: g.pos.z, lookX: g.lookAt.x, lookZ: g.lookAt.z });
    }
    // dev-only handle, so a probe can measure the scene instead of guessing at it from pixels
    (window as unknown as { __agentYard?: unknown }).__agentYard = { scene: h.scene, yard: y, engine };
    /**
     * CLICK A BODY TO LOOK AT IT. Installed only when AGENT_YARD_INTERACT_ENABLED is on — with the flag off there
     * is no observer on the scene at all, which is why this sits inside the branch rather than checking the flag
     * when a click arrives. POINTERPICK fires on a press-and-release in the same place, so dragging the camera
     * round the yard never focuses somebody by accident.
     */
    let picker: ReturnType<typeof h.scene.onPointerObservable.add> | null = null;
    if (interact) {
      picker = h.scene.onPointerObservable.add((info) => {
        if (info.type !== PointerEventTypes.POINTERPICK) return;
        const m = y.memberOfPick(info.pickInfo?.pickedMesh ?? null);
        if (!m) return;                              // the ground, the sky, a court: not everything is somebody
        const v = y.focusOn(m.def.id);
        setFocused(m.def.id);
        if (v) focusCamera(h, v);
      });
    }
    engine.runRenderLoop(() => h.scene.render());
    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize);
    const t = setInterval(() => {
      const s = h.stats();
      setStats({ drawCalls: s.drawCalls, textureMb: s.textureMb, fps: s.fps });
      if (door) {
        const cam = h.scene.activeCamera;
        const walking = !!cam && cam.name === 'vh_walk';
        const inside = walking && !!cam && inDoorRing(cam.position.x, cam.position.z);
        setAtDoor((was) => (was === inside ? was : inside));
      }
    }, 400);
    return () => {
      clearInterval(t);
      if (picker) h.scene.onPointerObservable.remove(picker);
      window.removeEventListener('resize', onResize);
      delete (window as unknown as { __agentYard?: unknown }).__agentYard;
      doorway.current?.dispose();
      doorway.current = null;
      wall.current?.dispose();
      wall.current = null;
      // a roster change may have replaced the first yard in this scene; that one holds the textures now
      if (yard.current && yard.current !== y) yard.current.dispose();
      y.dispose();
      h.dispose();
      engine.dispose();
    };
  }, [built, doorEnabled]);

  const look = useCallback((where: 'yard' | 'close' | 'walk' | 'courts' | 'map') => {
    const h = proto.current, y = yard.current;
    if (!h) return;
    if (where === 'map') { h.view('map'); return; }
    if (where === 'courts') { h.view('courts'); return; }
    if (where === 'walk') {
      // Put you on the path at the hub's east edge, facing the ranks, on the prototype's OWN walk camera — so from
      // here the yard is a walk, not a cut. WASD takes you down the path and in among the bodies.
      const g = y?.gate;
      // with the doorway switch on, start inside the doorway's walk-up ring (3 m toward the town), so the card is up
      const sx = g && agentOfficeDoorOn({ enabled: doorEnabled }) ? officeDoorway().ring[0] : g?.pos.x;
      h.view('walk', g ? { x: sx ?? g.pos.x, z: g.pos.z, lookX: g.lookAt.x, lookZ: g.lookAt.z } : undefined);
      return;
    }
    if (y) yardCamera(h, y, where === 'close');
  }, [doorEnabled]);

  /** Look one agent in the face, from the readout. Same path a click in the scene takes. */
  const focusRow = useCallback((id: string) => {
    const h = proto.current, y = yard.current;
    if (!h || !y) return;
    const v = y.focusOn(id);
    setFocused(id);
    if (v) focusCamera(h, v);
  }, []);

  /**
   * The freshness line is the one thing that must keep moving when nothing else does. If it only re-rendered on a
   * successful poll, a dead route would freeze "read 30s ago" on screen for ever — the exact lie this phase exists
   * to remove, reintroduced by the render path. Only mounted when the switch is on.
   */
  useEffect(() => {
    if (!freshness) return;
    const t = setInterval(() => setClockTick((n) => n + 1), 10_000);
    return () => clearInterval(t);
  }, [freshness]);

  /**
   * The keyboard moves through the readout IN THE ORDER IT IS DRAWN, so it composes with the sort rather than
   * fighting it: switch to `who needs me` and `j` walks the blocked agents first. The rendered order is held in a
   * ref because the handler is installed once and must not be rebuilt on every sort change or refresh.
   */
  const orderRef = useRef<readonly YardRow[]>([]);
  // The displays follow the readout. Every path that sets rows — first mount, a refresh, a rebuild when a lane comes
  // or goes — lands here, so the wall cannot drift out of step with the panel beside it. Panels whose content has not
  // changed are not redrawn, so a quiet tick costs nothing.
  useEffect(() => {
    if (!screens) return;
    wall.current?.repaint(rows);
  }, [screens, rows]);

  useEffect(() => {
    if (!keys) return;
    const onKey = (e: KeyboardEvent) => {
      const act = yardKeyAction({
        key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey,
        target: e.target as { tagName?: string; isContentEditable?: boolean } | null,
      });
      if (!act) return;                                  // not ours: leave the press entirely alone
      e.preventDefault();
      const order = orderRef.current;
      const ids = order.map((r) => r.id);
      if (act === 'clear') {
        setCursor(null);
        setFocused(null);
        const h = proto.current, y = yard.current;
        if (h && y) yardCamera(h, y);                    // back to the whole yard
        setSaid('back to the whole yard');
        return;
      }
      if (act === 'focus') {
        if (cursorRef.current) {
          focusRow(cursorRef.current);
          const r = order.find((x) => x.id === cursorRef.current);
          setSaid(r ? `looking at ${r.name}` : 'nobody selected');
        } else {
          setSaid('nobody selected');
        }
        return;
      }
      const next = stepFocus(ids, cursorRef.current, act === 'next' ? 1 : -1);
      setCursor(next);
      const i = next === null ? -1 : ids.indexOf(next);
      setSaid(announce(i === -1 ? null : order[i], { index: i, of: ids.length }));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [keys, focusRow]);

  cursorRef.current = cursor;
  const taken = survey ? new Date(survey.takenMs) : null;
  const fresh = survey && freshness ? yardFreshness(survey.takenMs, survey.fetchedMs, Date.now(), failedReads) : null;
  const freshTone = fresh?.level === 'stale' ? 'text-fel-gold' : fresh?.level === 'aging' ? 'text-fel-white-70' : 'text-fel-white-60';
  const shown = interact ? sortYardRows(rows, sort) : rows;
  // the keyboard walks the list as DRAWN, so sorting and the keys compose instead of disagreeing
  orderRef.current = shown;
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black text-white">
      <canvas ref={ref} className="h-full w-full touch-none outline-none" aria-label="The agent yard" tabIndex={0} />
      {keys ? (
        /*
          Every cursor move is read out here. aria-live="assertive" rather than "polite": the reader asked for this
          by pressing a key, so it should interrupt — a polite region queues behind whatever else is speaking and
          answers the press several agents too late. The region is always in the DOM; only its text changes, because
          a live region added at the same moment as its text is often not announced at all.
        */
        <p className="sr-only" role="status" aria-live="assertive" aria-atomic="true">{said}</p>
      ) : null}
      <div className={`absolute left-3 top-3 ${open ? 'max-h-[94vh] w-[23rem] overflow-y-auto' : 'w-auto max-w-sm'} space-y-2 rounded-lg bg-fel-backdrop-70 p-3 text-sm`}>
        <div className="flex items-baseline gap-2">
          <p className="font-bold">The agent yard</p>
          <button type="button" className="rounded bg-fel-wash-15 px-2 py-0.5 text-xs" onClick={() => setOpen((v) => !v)}>
            {open ? 'hide the list' : `show all ${rows.length}`}
          </button>
        </div>
        {taken ? (
          <>
            <p className={`text-xs ${freshTone}`}>
              {/* an AGE, not a wall clock: "read 51m ago" cannot be misread as current, and "09:41:03" can */}
              git, against {survey?.against} · {fresh ? fresh.readWords : `read ${taken.toLocaleTimeString()}`}
            </p>
            {fresh ? (
              <p className={`text-xs ${fresh.cloneLevel === 'fresh' ? 'text-fel-white-50' : 'text-fel-gold'}`}>
                {fresh.cloneWords}
                {staleCloneWarning(fresh) ? <><br />{staleCloneWarning(fresh)}</> : null}
              </p>
            ) : null}
          </>
        ) : <p className="text-xs text-fel-white-60">reading git…</p>}

        {keys ? (
          <p className="text-xs text-fel-white-50">j / k to move · enter to look · esc for the whole yard</p>
        ) : null}

        {counts ? (
          <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1 text-xs">
            {ORDER.filter((s) => counts[s] > 0).map((s) => (
              <span key={s} className="flex items-center gap-1">
                <span className="inline-block h-2 w-2 rounded-full" style={{ background: STATE_COLOUR[s] }} />
                {counts[s]} {WORD[s]}
              </span>
            ))}
          </div>
        ) : null}

        {doorOn ? (
          <p className="text-xs">
            <a className="rounded bg-fel-wash-15 px-2 py-1" href={officeExitHref()}>Back to the open world</a>
          </p>
        ) : null}

        {doorOn && atDoor ? (
          <div className="rounded-lg border border-fel-wash-15 bg-fel-backdrop-80 p-3" data-testid="agent-office-walk-up">
            <p className="font-bold">Agent Office</p>
            <p className="text-xs text-fel-white-60">The agents at their desks, each with a name tag.</p>
            <a className="mt-2 inline-block rounded bg-fel-wash-15 px-3 py-1 text-sm font-semibold" href={officeEntryHref()}>Agent office</a>
          </div>
        ) : null}

        <div className="flex gap-2 pt-1">
          {([['yard', 'yard'], ['close', 'close'], ['walk', 'walk in'], ['courts', 'courts'], ['map', 'map']] as const).map(([v, label]) => (
            <button key={v} type="button" className="rounded bg-fel-wash-15 px-2 py-1 text-xs" onClick={() => look(v)}>{label}</button>
          ))}
        </div>

        {interact && open ? (
          <div className="flex flex-wrap gap-1 pt-1">
            {YARD_SORTS.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={sort === m}
                className={`rounded px-2 py-1 text-xs ${sort === m ? 'bg-fel-wash-15 font-semibold' : 'bg-fel-wash-5'}`}
                onClick={() => setSort(m)}
              >
                {YARD_SORT_LABEL[m]}
              </button>
            ))}
          </div>
        ) : null}

        <ul className={`space-y-1 pt-1 text-xs ${open ? '' : 'hidden'}`}>
          {shown.map((r) => {
            const body = (
              <>
                <span className="mt-1 inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: STATE_COLOUR[r.state] }} />
                <span>
                  <span className="font-semibold">{r.name}</span>
                  {r.age ? <span className="text-fel-white-50"> · {r.age}</span> : null}
                  <span className="text-fel-white-60"> — {r.line}</span>
                </span>
              </>
            );
            const lit = focused === r.id ? 'bg-fel-wash-15' : '';
            // the keyboard cursor is marked apart from the camera's subject: you can read down the list without
            // moving the view, so "where I am" and "what I am looking at" are genuinely two different things
            const onCursor = keys && cursor === r.id ? ' ring-1 ring-fel-cyan' : '';
            return (
              <li key={r.id} className={`rounded ${lit}${onCursor}`} aria-current={keys && cursor === r.id ? 'true' : undefined}>
                {interact ? (
                  // a button, not a clickable <li>: the list is as reachable by keyboard as the yard is by mouse
                  <button type="button" className="flex w-full gap-2 px-1 py-0.5 text-left" onClick={() => focusRow(r.id)}>
                    {body}
                  </button>
                ) : (
                  <span className="flex gap-2 px-1 py-0.5">{body}</span>
                )}
              </li>
            );
          })}
        </ul>

        {log && open ? (
          <div className="pt-2 text-xs">
            <p className="font-semibold">what moved while you watched</p>
            {/*
              The honest line. This log knows ONLY what this tab saw since it was opened — close the page and it
              knows nothing — so it says how long it has been watching rather than letting an empty list read as
              "nothing has happened". Once the ring has wrapped it stops claiming to reach back to the start.
            */}
            <p className="text-fel-white-50">
              {(() => {
                const c = logCoverage(changes, watchingSince.current, survey?.takenMs ?? Date.now(), LOG_CAP);
                const watched = agoWords(watchingSince.current, survey?.takenMs ?? Date.now()) || 'under a minute';
                if (c.seen === 0) return `watching ${watched} \u2014 nothing has moved in that time`;
                if (c.full) return `the last ${c.seen} changes \u2014 older ones have scrolled off`;
                return `${c.seen} ${c.seen === 1 ? 'change' : 'changes'} in the ${watched} this page has been open`;
              })()}
            </p>
            <ul className="space-y-0.5 pt-1">
              {changes.map((e, i) => {
                const words = (
                  <>
                    <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: STATE_COLOUR[e.to] }} />
                    <span>
                      {moveWords(e)}
                      <span className="text-fel-white-50"> \u00b7 {agoWords(e.atMs, survey?.takenMs ?? Date.now()) || 'now'}</span>
                    </span>
                  </>
                );
                return (
                  <li key={`${e.atMs}-${e.id}-${i}`}>
                    {interact ? (
                      <button type="button" className="flex w-full items-baseline gap-2 px-1 text-left" onClick={() => focusRow(e.id)}>
                        {words}
                      </button>
                    ) : (
                      <span className="flex items-baseline gap-2 px-1">{words}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {survey?.unclaimed ? (
          <div className="pt-2 text-xs">
            {/*
              Rendered off the survey itself, not off a prop: with the switch off the server never computes or sends
              `unclaimed`, so there is nothing here to hide. An agent reading "offline" can mean nothing landed, or
              that something landed where the yard is not looking — this is the only place those come apart.
            */}
            <p className="font-semibold">branches no body here is showing</p>
            <p className="text-fel-white-50">{unclaimedWords(survey.unclaimed)}</p>
            {open && survey.unclaimed.length > 0 ? (
              <ul className="space-y-0.5 pt-1">
                {survey.unclaimed.map((u) => (
                  <li key={u.branch} className="flex items-baseline gap-2 px-1">
                    <span className={u.nearMiss ? 'text-fel-gold' : 'text-fel-white-50'}>{u.nearMiss ? '\u25b2' : '\u00b7'}</span>
                    <span>
                      <span className="font-mono">{u.branch}</span>
                      {u.nearMiss ? <span className="text-fel-gold"> \u2014 looks aimed at {u.nearMiss}</span> : null}
                      <span className="text-fel-white-50"> \u00b7 {agoWords(u.unixSec * 1000, survey.takenMs) || 'now'}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        {open && survey?.notes.length ? (
          <div className="pt-1 text-xs text-fel-white-60">
            <p className="font-semibold">notes</p>
            <ul className="list-disc pl-4">{survey.notes.map((n) => <li key={n}>{n}</li>)}</ul>
          </div>
        ) : null}

        {stats ? (
          <p className="font-mono text-xs text-fel-white-70">
            {stats.drawCalls} draws · {yard.current?.draws ?? 0} of them the yard · {stats.textureMb} MB tex · {stats.fps} fps
          </p>
        ) : null}
        <p className="text-xs text-fel-white-50">
          WASD or arrows to walk, drag to look. Re-reads git every {Math.round(REFRESH_MS / 1000)}s; holds still while
          the tab is hidden.
        </p>
        {movedAt ? <p className="text-xs text-fel-white-60">last change: {movedAt}</p> : null}
      </div>
    </div>
  );
}
