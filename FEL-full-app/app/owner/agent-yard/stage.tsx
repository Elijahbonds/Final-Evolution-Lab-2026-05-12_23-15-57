'use client';
// THE AGENT YARD's canvas and readout (docs/AGENT-YARD.md). Dev only (page.tsx 404s outside `next dev`).
//
// It builds the shipped Venice hub prototype and mounts the yard INTO that scene, so the yard is in the hub rather
// than beside it: you can walk from the courts down the path to the ranks. Nothing of the prototype is edited — this
// adds to its scene and nothing more.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArcRotateCamera, Engine, Vector3 } from '@babylonjs/core';
import { buildVeniceProto, type ProtoHandle } from '@/lib/adventure/venice/protoScene';
import { mountAgentYard, rosterKeyOf, type YardHandle } from '@/lib/babylon/agents/AgentYard';
import { mountYardDress, type YardDressView } from '@/lib/babylon/agents/yardDressView';
import { dressedPreview } from '@/lib/agents/yardDress';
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

export function AgentYardStage({ doorEnabled = false }: { doorEnabled?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const proto = useRef<ProtoHandle | null>(null);
  const doorway = useRef<DoorwayHandle | null>(null);
  const dress = useRef<YardDressView | null>(null);
  const [doorOn, setDoorOn] = useState(false);
  // THE WALK-UP CARD: up while the walker stands in the doorway's ring, only while the switch is on.
  const [atDoor, setAtDoor] = useState(false);
  const yard = useRef<YardHandle | null>(null);
  // `built` is the survey the scene was made from and is set ONCE: re-running the build effect on every tick would
  // tear the hub down and put the camera back where it started, every thirty seconds.
  const [built, setBuilt] = useState<FleetSurvey | null>(null);
  const [survey, setSurvey] = useState<FleetSurvey | null>(null);
  const [movedAt, setMovedAt] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<AgentState, number> | null>(null);
  const [rows, setRows] = useState<{ name: string; state: AgentState; line: string }[]>([]);
  const [stats, setStats] = useState<{ drawCalls: number; textureMb: number; fps: number } | null>(null);
  // the list is the reference, not the view: the yard is what you came to look at
  const [open, setOpen] = useState(false);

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
        return;                                   // a missed tick is not news; the readout keeps its last read time
      }
      const y = yard.current, h = proto.current;
      if (!alive || !y || !h || !next?.facts) return;
      setSurvey(next);
      if (y.rosterKey === rosterKeyOf(next)) {
        const r = y.refresh(next, next.takenMs);
        setCounts(r.counts);
        setRows(r.members.map((m) => ({ name: m.def.name, state: m.state, line: m.line })));
        if (r.moved.length) setMovedAt(`${r.moved.map((m) => `${m.name} \u2192 ${m.to}`).join(', ')}`);
      } else {
        // a lane appeared or went quiet: the ranks themselves change, so the yard is rebuilt — the scene and your
        // camera are not, because only the yard's own root is disposed.
        y.dispose();
        const ny = mountAgentYard(h.scene, next, next.takenMs);
        yard.current = ny;
        dress.current?.hideOldFloor();   // the rebuilt yard laid its flat rectangles again
        setCounts(ny.counts);
        setRows(ny.members.map((m) => ({ name: m.def.name, state: m.state, line: m.line })));
        setMovedAt('the ranks changed \u2014 a lane came or went');
        (window as unknown as { __agentYard?: unknown }).__agentYard = { scene: h.scene, yard: ny, engine: h.scene.getEngine() };
      }
    };
    const t = setInterval(() => { void tick(); }, REFRESH_MS);
    return () => { alive = false; clearInterval(t); };
  }, [built]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !built) return;
    const engine = new Engine(canvas, true, { stencil: true });
    const h = buildVeniceProto(engine, { tier: 'desktop' });
    proto.current = h;
    const y = mountAgentYard(h.scene, built, built.takenMs);
    yard.current = y;
    // lane/hub-yard: the game's own ground, planting and street furniture over the yard (art.yardDressed; null while it is 0)
    dress.current = mountYardDress(h.scene, { force: dressedPreview(window.location.search) });
    // THE OPEN-WORLD LINK: the doorway at the gate, only while its own switch is on (off by default).
    const door = agentOfficeDoorOn({ enabled: doorEnabled });
    setDoorOn(door);
    if (door) doorway.current = buildOfficeDoorway(h.scene);
    setCounts(y.counts);
    setRows(y.members.map((m) => ({ name: m.def.name, state: m.state, line: m.line })));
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
      window.removeEventListener('resize', onResize);
      delete (window as unknown as { __agentYard?: unknown }).__agentYard;
      doorway.current?.dispose();
      doorway.current = null;
      dress.current?.dispose();
      dress.current = null;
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

  const taken = survey ? new Date(survey.takenMs) : null;
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black text-white">
      <canvas ref={ref} className="h-full w-full touch-none outline-none" aria-label="The agent yard" tabIndex={0} />
      <div className={`absolute left-3 top-3 ${open ? 'max-h-[94vh] w-[23rem] overflow-y-auto' : 'w-auto max-w-sm'} space-y-2 rounded-lg bg-fel-backdrop-70 p-3 text-sm`}>
        <div className="flex items-baseline gap-2">
          <p className="font-bold">The agent yard</p>
          <button type="button" className="rounded bg-fel-wash-15 px-2 py-0.5 text-xs" onClick={() => setOpen((v) => !v)}>
            {open ? 'hide the list' : `show all ${rows.length}`}
          </button>
        </div>
        {taken ? (
          <p className="text-xs text-fel-white-60">
            git, against {survey?.against} · read {taken.toLocaleTimeString()}
          </p>
        ) : <p className="text-xs text-fel-white-60">reading git…</p>}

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

        <ul className={`space-y-1 pt-1 text-xs ${open ? '' : 'hidden'}`}>
          {rows.map((r) => (
            <li key={r.name} className="flex gap-2">
              <span className="mt-1 inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: STATE_COLOUR[r.state] }} />
              <span>
                <span className="font-semibold">{r.name}</span>
                <span className="text-fel-white-60"> — {r.line}</span>
              </span>
            </li>
          ))}
        </ul>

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
