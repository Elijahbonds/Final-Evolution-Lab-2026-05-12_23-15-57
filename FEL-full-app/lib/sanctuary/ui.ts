/**
 * THE SANCTUARY'S PAGE STORE (lane/sanctuary): what the page draws over the garden (app/play/sanctuary/stage.tsx) and the care
 * buttons it sends back. The mode writes it a few times a second; the page reads it with useSyncExternalStore. The Coast's zoneUi
 * pattern. Pure: no Babylon, no DOM.
 */

import type { CareAction, MoodWord } from './care';
import type { FruitKind } from './layout';
import type { DwellerKind } from './roster';
import type { Basket } from './save';
import type { PartnerCard, PartnerLook } from './custom';
import type { RebirthView } from './rebirth';

export interface NearCard {
  id: string;
  kind: DwellerKind;
  name: string;
  /** The species' stage label, a visitor's "visiting", or the character partner's look. */
  form: string;
  mood: MoodWord;
  hearts: number;
  /** 0..100. */
  full: number;
  asleep: boolean;
  /** Your partner only: it follows you now. */
  following: boolean | null;
}

/** What the last care press did, for the short note on the card. */
export interface CareNote { id: string; action: CareAction; outcome: 'ok' | 'cooldown' | 'full' | 'asleep' | 'noFruit' | 'noRoom'; at: number }

export interface SanctuarySnapshot {
  near: NearCard | null;
  basket: Basket;
  /** A fruit was just picked (for a short note). */
  picked: { kind: FruitKind; at: number } | null;
  note: CareNote | null;
  /** The care buttons are on (sanctuary.careOn). */
  careOn: boolean;
  /** No partner in the save: the garden offers the picker. */
  needsPartner: boolean;
  dwellers: number;
  /** Slice 4: your partner's card while you stand by it (null otherwise), and whether you may rename it. */
  card: PartnerCard | null;
  renameOn: boolean;
  /** Slice 4 (ON since 2026-12-01): the partner card shows the tint and accessory picker. */
  tintOn: boolean;
  accessoriesOn: boolean;
  /** Slice 10's rebirth (sanctuary.rebirthOn): what it takes and how far along your partner is, while its card shows; else null. */
  rebirth: RebirthView | null;
  /** lane/finish-p6 (sanctuary.trainOn, 0): the card shows a Train button. */
  trainOn: boolean;
  /** lane/sanctuary-finish (sanctuary.exhibitionsOn): your partner's card offers a Garden run; the ribbons it has won; the run now. */
  exhibitionsOn: boolean;
  ribbons: number;
  race: RaceView | null;
}

/** lane/sanctuary-finish: the Garden run as the page draws it (names without their [PLACEHOLDER] tag). */
export interface RaceView {
  phase: 'gather' | 'count' | 'run' | 'done';
  /** 3, 2, 1 while counting; else 0. */
  count: number;
  /** Seconds since the off (the run), else 0. */
  t: number;
  /** The order now (the finish order once done), first first. */
  order: Array<{ id: string; name: string; partner: boolean; finished: boolean; time: number | null }>;
  /** Done, and your own partner came first: a ribbon was added to its card. */
  ribbon: boolean;
}

type Feed = (kind: FruitKind) => void;
type Act = (action: Exclude<CareAction, 'feed'>) => void;

function emptyBasket(): Basket { return { red: 0, blue: 0, gold: 0 }; }
const EMPTY: SanctuarySnapshot = { near: null, basket: emptyBasket(), picked: null, note: null, careOn: true, needsPartner: false, dwellers: 0, card: null, renameOn: false, tintOn: false, accessoriesOn: false, rebirth: null, trainOn: false, exhibitionsOn: false, ribbons: 0, race: null };

let snap: SanctuarySnapshot = EMPTY;
const subs = new Set<() => void>();
let onFeed: Feed | null = null;
let onAct: Act | null = null;
let onFollow: (() => void) | null = null;
let onRename: ((name: string) => void) | null = null;
let onLook: ((look: PartnerLook) => void) | null = null;
let onReborn: (() => void) | null = null;
let onRace: (() => void) | null = null;
let onRaceClose: (() => void) | null = null;

function set(patch: Partial<SanctuarySnapshot>): void {
  snap = { ...snap, ...patch };
  for (const f of subs) f();
}

const sameNear = (a: NearCard | null, b: NearCard | null): boolean =>
  a === b || (!!a && !!b && a.id === b.id && a.mood === b.mood && a.hearts === b.hearts && Math.round(a.full) === Math.round(b.full) && a.asleep === b.asleep && a.following === b.following && a.name === b.name && a.form === b.form);

export const sanctuaryUi = {
  subscribe(f: () => void): () => void { subs.add(f); return () => { subs.delete(f); }; },
  getSnapshot(): SanctuarySnapshot { return snap; },
  reset(): void { snap = { ...EMPTY, basket: emptyBasket() }; onFeed = null; onAct = null; onFollow = null; onRename = null; onLook = null; onReborn = null; onRace = null; onRaceClose = null; for (const f of subs) f(); },

  // the mode's side
  setNear(near: NearCard | null): void { if (!sameNear(near, snap.near)) set({ near }); },
  setBasket(basket: Basket, picked: FruitKind | null, at: number): void { set({ basket: { ...basket }, picked: picked ? { kind: picked, at } : snap.picked }); },
  setNote(note: CareNote): void { set({ note }); },
  setMeta(m: { careOn: boolean; needsPartner: boolean; dwellers: number; renameOn: boolean; tintOn?: boolean; accessoriesOn?: boolean; trainOn?: boolean }): void { set({ tintOn: false, accessoriesOn: false, trainOn: false, ...m }); },
  setCard(card: PartnerCard | null): void { if (JSON.stringify(card) !== JSON.stringify(snap.card)) set({ card }); },
  onRenamePartner(f: (name: string) => void): void { onRename = f; },
  onPickLook(f: (look: PartnerLook) => void): void { onLook = f; },
  setRebirth(v: RebirthView | null): void { if (JSON.stringify(v) !== JSON.stringify(snap.rebirth)) set({ rebirth: v }); },
  onRebirth(f: () => void): void { onReborn = f; },
  onCare(feed: Feed, act: Act, follow: () => void): void { onFeed = feed; onAct = act; onFollow = follow; },
  /** lane/sanctuary-finish: the run's switch and the ribbons; the run as it goes; the start and close handlers. */
  setExhibitions(on: boolean, ribbons: number): void { if (on !== snap.exhibitionsOn || ribbons !== snap.ribbons) set({ exhibitionsOn: on, ribbons }); },
  setRace(v: RaceView | null): void { if (JSON.stringify(v) !== JSON.stringify(snap.race)) set({ race: v }); },
  onRace(start: () => void, close: () => void): void { onRace = start; onRaceClose = close; },

  // the page's side
  feed(kind: FruitKind): void { onFeed?.(kind); },
  pet(): void { onAct?.('pet'); },
  play(): void { onAct?.('play'); },
  /** lane/finish-p6 (sanctuary.trainOn): a drill by you. */
  train(): void { onAct?.('train'); },
  toggleFollow(): void { onFollow?.(); },
  rename(name: string): void { onRename?.(name); },
  pickLook(look: PartnerLook): void { onLook?.(look); },
  /** The confirmed press only (the card's warning), never on its own. */
  rebirth(): void { onReborn?.(); },
  /** lane/sanctuary-finish: start a Garden run (the mode refuses one while a run is on, or with the switch off). */
  startRace(): void { onRace?.(); },
  /** lane/sanctuary-finish: put the finish order away (a run under way carries on). */
  closeRace(): void { onRaceClose?.(); },
};
