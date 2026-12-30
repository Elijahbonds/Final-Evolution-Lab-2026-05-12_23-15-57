/**
 * QUALITY PASS 15 — World Events in the city (`city.worldEvents`, ships 0: not mounted, nothing built, no storage read).
 *
 *   machine   cityEvents.ts WorldEvents, asked ten times a second with where the player is and whether they are on the ground.
 *   marker    ONE small ring (a torus, one unlit material, no texture), built the first time a marker is near and moved to the
 *             offer's spot or the step's spot; hidden when there is none, past EVENT_MARKER_M, or inside a room. One draw at most.
 *   prompt    words only, in the page's store (cityEventsUi; app/play/city/eventPrompt.tsx draws the chip). No button: an event
 *             starts when you stop at its marker, the way the city's walk-ups show their cards.
 *   resolve   the reward hook is called once (reputation only: cityRepLink.rewardWorldEvent), the people near are told through
 *             pass 13's reactor (`react.note('helped')`: they cheer), and for EVENT_THANKS_S a cheer or greeting there is a
 *             thank-you (cityEvents.setEventThanks, read by the line bank's hook).
 *   props     WAVE 8: what the steps' words speak of is drawn (cityEventProps.ts: cones, lanterns that light as you reach them,
 *             the ball, the banner poles), as kit pieces in at most TWO more meshes (cityKitProps.ts), near only, inside the
 *             kit's triangle cap. Vertex-colour stand-ins, not final art. Behind the same switch: `city.worldEvents`.
 *   storage   written only when something that outlives a reload changed (started, a step done, finished, ended quietly).
 * Nothing here moves, slows or stops the player, and nothing is solid.
 */

import { Color3, MeshBuilder, StandardMaterial, type Mesh, type Scene, type TransformNode } from '@babylonjs/core';
import { devOrAgentHooks } from '@/lib/agentRunHooks';
import { dayPartOf, type DayPart } from './cityLifePeople';
import { dayOf } from './cityMemory';
import {
  EVENT_MARKER_M, EVENT_NOTICE_M, EVENT_THANKS_S, WorldEvents, cityEventsUi, cityWorldEventsOn, openCityEventsDevice, setEventThanks, worldEventById,
  type CityEventsDevice, type EventsNote, type EventsStore, type EventsView,
} from './cityEvents';
import { eventRepStep, rewardWorldEvent } from './cityRepLink';
import { acquireKitProps, type KitPropsView } from './cityKitProps';   // wave 8: the steps' props (at most two meshes, shared)
import { eventPropKey, eventPropLayer, eventPropState } from './cityEventProps';

export interface EventsPlayer { pos: { x: number; z: number }; grounded?: boolean }
export interface CityEventsOpts {
  tier: string;
  player: EventsPlayer;
  /** Pass 13's reactor (null: `city.peopleReact` is off, nobody is told). */
  react?: { note(act: 'helped', door?: string | null): void } | null;
  inRoom?: () => boolean;
  groundY?: (x: number, z: number) => number | null;
  /** Tests hand these in; the city reads the switch, the device, the clock and lib/reputation. */
  on?: boolean;
  store?: EventsStore | null;
  today?: () => Date;
  part?: () => DayPart;
  repStep?: (place: string) => number;
  reward?: (place: string, eventId: string) => number | null;
}
export interface CityEventsMount {
  frame(dt: number): void;
  stats(): { view: EventsView; notes: number; rewards: Array<{ place: string; id: string; gained: number | null }>; marker: boolean; writes: number };
  /** Wave 8: what the steps' props are drawing now (null with no scene). */
  props(): ReturnType<KitPropsView['stats']> | null;
  dispose(): void;
}

// assumption: each of these (unseen).
/** How often the machine is asked (s). */
export const EVENTS_ASK_EVERY_S = 0.1;
/** The marker: its ring's size (m), how high it floats over the ground (m), how fast it turns (rad/s), its colours. */
export const MARKER = { diameter: 2.4, thickness: 0.18, up: 0.35, spin: 1.2, heroic: '#FFC83D', mentor: '#58D6FF' } as const;
/** The prompt's distance is rounded to this (m), so the page is not redrawn every step. */
export const METERS_STEP = 5;

/** Mounts World Events, or returns null with `city.worldEvents` 0 (nothing built, no storage read). */
export function mountCityEvents(scene: Scene | null, parent: TransformNode | null, o: CityEventsOpts): CityEventsMount | null {
  if (!(o.on ?? cityWorldEventsOn())) return null;
  const device: CityEventsDevice = openCityEventsDevice(...(o.store !== undefined ? [o.store] : []));
  const machine = new WorldEvents(device.read());
  const today = o.today ?? (() => new Date());
  const part = o.part ?? (() => dayPartOf(typeof window !== 'undefined' ? window.location.search : '', today()));
  const repStep = o.repStep ?? ((place: string) => eventRepStep(place));
  const reward = o.reward ?? ((place: string, id: string) => rewardWorldEvent(place, id));
  const rewards: Array<{ place: string; id: string; gained: number | null }> = [];
  let askSec = EVENTS_ASK_EVERY_S, notesSeen = 0, writes = 0, thanksLeft = 0, disposed = false, spin = 0;
  let mesh: Mesh | null = null, mat: StandardMaterial | null = null;
  // wave 8: the cones, lanterns, ball and set-up the prompts speak of, as kit props. Built lazily: nothing exists until a prop is near.
  const props: KitPropsView | null = scene ? acquireKitProps(scene, parent, { tier: o.tier }) : null;
  const dress = (v: EventsView, day: number): void => {
    if (!props) return;
    const st = eventPropState(machine.state(), day, v.phase === 'offer' && v.def ? v.def.id : null);
    props.set('events', eventPropKey(st), () => eventPropLayer(st));
    props.sync(o.player.pos.x, o.player.pos.z, false);
  };

  const world = () => ({ day: dayOf(today()), part: part(), repStep });

  const marker = (v: EventsView, show: boolean): void => {
    if (!scene) return;
    if (!show || !v.target || !v.def) { mesh?.setEnabled(false); return; }
    if (!mesh) {
      mesh = MeshBuilder.CreateTorus('city_event_marker', { diameter: MARKER.diameter, thickness: MARKER.thickness, tessellation: 20 }, scene);
      mat = new StandardMaterial('city_event_marker_mat', scene);
      mat.disableLighting = true; mat.diffuseColor = Color3.Black(); mat.specularColor = Color3.Black();
      mesh.material = mat; mesh.isPickable = false; mesh.receiveShadows = false;
      if (parent) mesh.parent = parent;
    }
    if (mat) mat.emissiveColor = Color3.FromHexString(v.def.kind === 'mentor' ? MARKER.mentor : MARKER.heroic);
    let y = 0;
    try { y = o.groundY?.(v.target.x, v.target.z) ?? 0; } catch { y = 0; }
    mesh.position.set(v.target.x, y + MARKER.up, v.target.z);
    mesh.rotation.y = spin;
    mesh.setEnabled(true);
  };

  const handle = (notes: readonly EventsNote[], w: { day: number }): void => {
    for (const n of notes) {
      notesSeen++;
      if (n.type !== 'resolved') continue;
      const def = worldEventById(n.id);
      if (!def) continue;
      let gained: number | null = null;
      try { gained = reward(def.place, `${def.id}:${w.day}`); } catch { gained = null; }
      rewards.push({ place: def.place, id: def.id, gained });
      setEventThanks({ door: def.door, lines: def.thanks });
      thanksLeft = EVENT_THANKS_S;
      try { o.react?.note('helped', null); } catch { /* the people's own trouble */ }
    }
  };

  const show = (v: EventsView): void => {
    const p = o.player.pos;
    const d = v.target ? Math.hypot(p.x - v.target.x, p.z - v.target.z) : 0;
    marker(v, !!v.target && d <= EVENT_MARKER_M);
    if (v.phase === 'none' || !v.def || (v.phase === 'offer' && d > EVENT_NOTICE_M)) { cityEventsUi.set(null); return; }
    const meters = v.target && d > v.target.r ? Math.max(METERS_STEP, Math.round(d / METERS_STEP) * METERS_STEP) : null;
    cityEventsUi.set({ id: v.def.id, phase: v.phase, kind: v.def.kind, title: v.def.title, text: v.text, step: v.step, steps: v.steps, meters, hold: Math.round(v.hold * 10) / 10 });
  };

  const seam = devOrAgentHooks() && typeof window !== 'undefined' ? { stats: () => api.stats(), state: () => machine.state(), props: () => api.props() } : null;

  const api: CityEventsMount = {
    frame(dt) {
      if (disposed) return;
      spin += dt * MARKER.spin;
      if (thanksLeft > 0) { thanksLeft -= dt; if (thanksLeft <= 0) setEventThanks(null); }
      if (o.inRoom?.()) { mesh?.setEnabled(false); cityEventsUi.set(null); props?.sync(o.player.pos.x, o.player.pos.z, true); return; }
      askSec += dt;
      if (askSec < EVENTS_ASK_EVERY_S) { if (mesh?.isEnabled()) mesh.rotation.y = spin; return; }
      const step = askSec; askSec = 0;
      const w = world();
      handle(machine.step({ ...w, dt: step, x: o.player.pos.x, z: o.player.pos.z, grounded: o.player.grounded ?? true }), w);
      if (machine.takeDirty() && device.write(machine.state())) writes++;
      const v = machine.view(w);
      show(v);
      dress(v, w.day);
    },
    stats: () => ({ view: machine.view(world()), notes: notesSeen, rewards: [...rewards], marker: !!mesh?.isEnabled(), writes }),
    props: () => props?.stats() ?? null,
    dispose() {
      if (disposed) return;
      disposed = true;
      cityEventsUi.set(null);
      setEventThanks(null);
      mesh?.dispose(); mat?.dispose(); mesh = null; mat = null;
      if (props) { props.set('events', null); props.sync(o.player.pos.x, o.player.pos.z, false); props.release(); }
      if (seam && (window as unknown as { __CITY_EVENTS__?: unknown }).__CITY_EVENTS__ === seam) delete (window as unknown as { __CITY_EVENTS__?: unknown }).__CITY_EVENTS__;
    },
  };
  if (seam) (window as unknown as { __CITY_EVENTS__?: unknown }).__CITY_EVENTS__ = seam;
  return api;
}
