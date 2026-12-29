/**
 * THE LASTING STAGE (lane/travel, world.seams; docs/WORLD-SEAMS.md): the pages of the city and the Coast share it, so a crossing changes the
 * address and the buttons but never the picture. A place's canvas lives in the stage's own box, not in the page: leaving one page for the other
 * moves the box, and the game in it keeps running.
 *
 *   attach   a page shows its place: the one already playing (you flew in), or a fresh start (a link, the Play tab, the browser's Back)
 *   want     the seam asks for the next place: it is built behind (stageGate.ts), one at most; forgotten when you turn away for good
 *   cross    it takes over in the same frame; the page follows; the old place is let go a moment later
 *
 * Two places at once only while you cross: 88 + 76 MB of textures by their phone rows, under the phone's 256.
 */
import { InputBus, runMode, type ModePhase } from '@/lib/babylon';
import type { FelInput } from '@/lib/babylon/core/InputBus';
import { StageGate } from '@/lib/babylon/core/stageGate';
import { SoundKit, type AmbientKind } from '@/lib/babylon/audio/SoundKit';
import { MODES } from '@/lib/babylon/modes/registry';
import { cityCoastHref } from '@/lib/adventure/city/cityReturn';
import { CITY_ROUTE, cityDoorHref } from '@/lib/adventure/city/cityReturn';
import { sanctuaryHrefFrom } from '@/lib/sanctuary/door';
import { PLACES } from './crossings';
import { WORLD, type WorldPlace } from './islands';
import { ferryTo, seamOf, setStagePort, type Seam } from './seam';
import { setSail } from './sail';

/** Any place with a page on the stage. */
type PlaceId = WorldPlace;

const MODE: Record<PlaceId, string> = { city: 'city', coast: 'coast_zone', sanctuary: 'sanctuary' };
const BED: Record<PlaceId, AmbientKind> = { city: 'ocean', coast: 'ocean', sanctuary: 'wind' };
/** The next place is let go when nobody has asked for it for this long (you turned back). [TUNE] */
const FORGET_MS = 20_000;
/** The old place is taken down this long after the change, in the cloud. [TUNE] */
const LET_GO_MS = 1_200;
/** The city's door to the garden (cityDoors), and the Coast's address when you come from the garden, its own boat still leading to the city. */
const GARDEN_GATE = 'sts.gardengate', COAST_BACK = cityCoastHref();
/** A page that never comes back for the stage ends it. */
const ORPHAN_MS = 6_000;
/** A thumb still on the glass while the buttons are changed: its letting-go is held back this long. [TUNE] */
const GRACE_MS = 1_500;

interface Zone { id: PlaceId; gate: StageGate; bus: InputBus; box: HTMLDivElement; phase: ModePhase; detail?: number | string; stop: (() => void) | null; gone: boolean; askedAt: number }
export interface PageHooks { guest: boolean; onPhase(p: ModePhase, detail?: number | string): void; go(href: string): void; warm(href: string): void }

/** One place's line from the stage: the keys, pads and thumbs belong to the stage's own bus, and only the place you are in hears them. */
class ZoneBus extends InputBus { override start(): void { /* the stage's */ } override stop(): void { /* the stage's */ } }

/** What is held down right now, kept from the bus. Pure. */
export class Held {
  private readonly down = new Map<string, FelInput>();
  see(e: FelInput): void { if (letsGo(e)) this.down.delete(keyOf(e)); else this.down.set(keyOf(e), e); }
  /** Not START and SELECT (they are the page's), nor the travel button (a tap). */
  list(): FelInput[] { return [...this.down.entries()].filter(([k]) => k !== 'b:START' && k !== 'b:SELECT' && !k.startsWith('d:')).map(([, e]) => e); }
}
/** Is this event a hand letting go? */
export const letsGo = (e: FelInput): boolean => (e.t === 'button' || e.t === 'dpad' ? !e.pressed : e.t === 'stick' ? e.x === 0 && e.y === 0 : e.value === 0);

const keyOf = (e: FelInput): string => (e.t === 'button' ? `b:${e.btn}` : e.t === 'dpad' ? `d:${e.dir}` : `${e.t}:${e.side}`);
/** While a touch screen's buttons are changed under a thumb: what lets go is held back a moment, and forgotten only for the control you press again. Pure. */
export class Grace {
  private until = 0;
  private late = new Map<string, FelInput>();
  open(until: number): void { this.until = until; }
  get on(): boolean { return this.until > 0; }
  /** Hold this one back? */
  holds(e: FelInput, now: number): boolean {
    if (!this.until || now >= this.until) return false;
    if (letsGo(e)) { this.late.set(keyOf(e), e); return true; }
    this.late.delete(keyOf(e));
    return false;
  }
  /** What is let go now that the moment is over (empty before it). */
  due(now: number): FelInput[] { if (!this.until || now < this.until) return []; this.until = 0; const l = [...this.late.values()]; this.late.clear(); return l; }
}

class WorldStage {
  readonly bus = new InputBus();
  private readonly held = new Held();
  private root: HTMLDivElement | null = null;
  private now: Zone | null = null;
  private next: Zone | null = null;
  private page: { id: PlaceId; hooks: PageHooks } | null = null;
  private orphan: ReturnType<typeof setTimeout> | null = null;
  private forget: ReturnType<typeof setInterval> | null = null;
  private readonly grace = new Grace();
  private started = false;
  /** Between the change of place and the next page: the picture stands over the page change. */
  private crossing = false;
  /** How often the next place could not be built, in a row. */
  private fails = 0;

  /** A page shows its place. Returns its way out (the box stays for the next page). */
  attach(id: PlaceId, parent: HTMLElement, after: Node | null, hooks: PageHooks): () => void {
    if (this.orphan) { clearTimeout(this.orphan); this.orphan = null; }
    this.start();
    const root = this.root!;
    root.style.zIndex = ''; root.style.position = 'absolute'; root.style.display = '';
    this.crossing = false;
    parent.insertBefore(root, after);
    const me = (this.page = { id, hooks });
    // the browser's Back (or Forward) to a place the running game still holds: you are taken there through the haze; any other place starts afresh
    if (this.now && this.now.id !== id && !(this.now.phase === 'playing' && ferryTo(id))) this.end(this.now, false);
    if (!this.now) this.now = this.build(id, hooks.guest, true);
    else hooks.onPhase(this.now.phase, this.now.detail);
    this.dropNextIf((z) => z.id === id);
    // the page's address asks for the place itself: the buttons are on screen now, a thumb may let go again
    if (this.grace.on) this.grace.open(performance.now() + GRACE_MS);
    return () => {
      if (this.page !== me) return;
      this.page = null;
      if (toWorld(id)) this.crossing = true;   // the browser's Back or Forward to a place of this world: the picture waits for its page
      // on the way to the next place the picture stays up; leaving for any other page ends it at once (a moment later: React mounts twice in dev)
      if (this.crossing) { root.style.zIndex = '40'; root.style.position = 'fixed'; } else root.style.display = 'none';
      document.body.appendChild(root);
      this.orphan = setTimeout(() => { if (!this.page) this.endAll(); }, this.crossing ? ORPHAN_MS : 60);
    };
  }

  /** The boat: true when it can be taken without leaving the picture; else the page goes the plain way. */
  ferry(to: PlaceId): boolean { const z = this.now; return !!z && z.phase === 'playing' && ferryTo(to); }

  /** End the place on screen and start it again from its save (you picked your partner in the garden). */
  restart(id: PlaceId): void { if (this.now?.id !== id) return; const p = this.page; this.end(this.now, false); if (p) this.now = this.build(id, p.hooks.guest, true); }

  private start(): void {
    if (this.started) return;
    this.started = true;
    this.root = document.createElement('div');
    this.root.style.cssText = 'position:absolute;inset:0;overflow:hidden;background:#000';
    this.root.dataset.testid = 'world-stage';
    const bus = this.bus, emit = bus.emit.bind(bus);
    bus.emit = (e: FelInput): void => {
      if (e.src !== 'body' && this.grace.holds(e, performance.now())) return;   // the old page's buttons going away are not your hand letting go
      emit(e);
    };
    bus.on((e) => { this.held.see(e); this.now?.bus.emit(e); });
    bus.start();
    this.forget = setInterval(() => { for (const e of this.grace.due(performance.now())) emit(e); this.dropNextIf((z) => performance.now() - z.askedAt > FORGET_MS); }, 250);
    setSail((to) => this.ferry(to));
    setStagePort<PlaceId>({
      want: (to, from) => {
        if (this.now?.id !== from || this.now.phase !== 'playing' || !this.page) return;
        const n = this.next;
        if (n && n.phase === 'error') {   // try once more; then the plain way, by the next page's own loading line
          this.end(n, true);
          if (++this.fails >= 2) { this.fails = 0; this.page.hooks.go(this.addressOf(to, from)); }
          return;
        }
        if (n) { if (n.id === to) n.askedAt = performance.now(); return; }
        this.next = this.build(to, this.page.hooks.guest, false);
        this.page.hooks.warm(PLACES[to].route);
      },
      ready: (to): Seam | null => (this.next?.id === to && this.next.phase === 'ready' ? seamOf(to) ?? null : null),
      cross: (to, from) => this.cross(to, from),
      plain: (to, from) => { this.page?.hooks.go(this.addressOf(to, from)); },
      moved: (to, from) => {   // the same game, now showing the other place: only the page changes
        if (this.now?.id !== from) return;
        this.now.id = to;
        if (this.page?.id === to) return;   // its page is already here (you came by Back)
        this.crossing = true;
        if (touchScreen()) this.grace.open(performance.now() + ORPHAN_MS);
        this.page?.hooks.go(this.addressOf(to, from));
      },
    });
  }

  private build(id: PlaceId, guest: boolean, live: boolean): Zone {
    const box = document.createElement('div'); box.style.cssText = `position:absolute;inset:0;${live ? '' : 'visibility:hidden'}`;
    const canvas = document.createElement('canvas'); canvas.className = 'absolute inset-0 h-full w-full touch-none outline-none'; canvas.tabIndex = 0;
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;outline:none';
    canvas.setAttribute('aria-label', `${WORLD[id].name}: walk, ride and fly; step into a ring to play`);
    box.appendChild(canvas); this.root!.appendChild(box);
    const z: Zone = { id, gate: new StageGate(), bus: new ZoneBus(), box, phase: 'loading', stop: null, gone: false, askedAt: performance.now() };
    if (live) z.gate.open();
    runMode(MODES[MODE[id]], {
      canvas, input: z.bus, guest, gate: z.gate, onHud: () => {}, resultSink: async () => {},
      onPhase: (p, detail) => {
        if (z.gone) return;
        z.phase = p; z.detail = detail;
        if (z === this.now) {
          this.page?.id === z.id && this.page.hooks.onPhase(p, detail);
          if (p === 'ready') setTimeout(() => { if (!z.gone && z.phase === 'ready') this.bus.emit({ t: 'button', btn: 'START', pressed: true }); }, 50);
        } else if (p === 'error') { console.warn(`[WORLD] ${id} could not be built behind: ${String(detail)}`); }
      },
    }).then((s) => { if (z.gone) s(); else z.stop = s; }).catch((e) => { z.phase = 'error'; z.detail = String((e as Error)?.message ?? e); if (z === this.now) this.page?.hooks.onPhase('error', z.detail); });
    return z;
  }

  private cross(to: PlaceId, from: PlaceId): void {
    const z = this.next, old = this.now;
    if (!z || z.id !== to || !old || old.id !== from) return;
    this.next = null; this.now = z; this.fails = 0; this.crossing = true;
    z.gate.open();
    for (const e of this.held.list()) z.bus.emit(e);   // what you hold crosses with you
    old.gate.live = false;
    // the old picture stands until the new place has drawn its first with you in it
    const show = (): void => { z.box.style.visibility = ''; old.box.style.visibility = 'hidden'; };
    const s = to === 'sanctuary' ? null : seamOf(to); if (s) s.whenDrawn(show); else show();
    if (touchScreen()) this.grace.open(performance.now() + ORPHAN_MS);   // until the new page's buttons are there (attach shortens it)
    this.page?.hooks.go(this.addressOf(to, from));
    setTimeout(() => { this.end(old, true); if (this.now && SoundKit.ambientKind() === null) SoundKit.startAmbient(BED[this.now.id]); }, LET_GO_MS);
  }

  /** The next page's address: it says where you came from, so its boat and its links lead back there. */
  private addressOf(to: PlaceId, from: PlaceId): string {
    if (to === 'sanctuary') return from === 'city' ? cityDoorHref({ id: GARDEN_GATE }, WORLD.sanctuary.route) : sanctuaryHrefFrom('coast');
    return to === 'city' ? CITY_ROUTE : from === 'city' ? cityCoastHref() : COAST_BACK;
  }

  private end(z: Zone, handedOver: boolean): void {
    if (z.gone) return;
    z.gone = true; z.gate.live = false; z.gate.handedOver = handedOver;
    z.stop?.(); z.stop = null; z.box.remove();
    if (this.now === z) this.now = null;
    if (this.next === z) this.next = null;
  }
  private dropNextIf(when: (z: Zone) => boolean): void { if (this.next && when(this.next)) this.end(this.next, true); }

  private endAll(): void {
    if (this.next) this.end(this.next, true);
    if (this.now) this.end(this.now, false);
    if (this.forget) clearInterval(this.forget);
    this.crossing = false; this.fails = 0;
    setSail(null); setStagePort(null); this.bus.stop(); this.root?.remove(); this.root = null; this.started = false; this.grace.due(Infinity);
  }
}

/** Is the address the browser is going to a place on this stage? */
export const isWorldPath = (path: string, leaving?: PlaceId): boolean => Object.values(WORLD).some((p) => p.id !== leaving && p.route === path.replace(/\/$/, ''));
const toWorld = (leaving: PlaceId): boolean => { try { return isWorldPath(window.location.pathname, leaving); } catch { return false; } };

const touchScreen = (): boolean => { try { return window.matchMedia('(pointer: coarse)').matches; } catch { return false; } };
let stage: WorldStage | null = null;
export const worldStage = (): WorldStage => (stage ??= new WorldStage());
