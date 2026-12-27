// lib/group-sessions/star.ts — GROUP-SESSIONS (2026-12-27): the real shape of a session's network, as two Ports.
//
// A STAR: one link per athlete, every one ending at the coach's page. The coach's Port holds a link to each athlete; an
// athlete's Port holds one link, to the coach. There is no link between two athletes, so nothing an athlete sends can
// reach another athlete except what the coach's page chooses to send on (a board, a shout-out key).
//
// A link is the 1-to-1 sessions' LiveLink (lib/coach/live/link.ts): a reliable control channel and an unreliable pose
// channel on one peer connection, with the relay behind them and the coach's microphone on its audio slot. This file is
// written against the small shape below, which LiveLink almost fills.
//
// WHAT LiveLink LACKS TODAY (docs/GROUP-SESSIONS-PLAN.md section 11 has the exact change): it reads every control
// message through the 1-to-1 parser (lib/coach/live/wire.ts parseCtl), which knows only the 1-to-1 messages, so a group
// message (a seat list, a board, a count) is dropped as it arrives, by the direct channel and by the relay alike. Until
// LiveLink takes its parser as an option, a real group session cannot run on it and the in-memory hub stays the only
// transport. Nothing in lib/coach/live was edited.
//
// Pure: no DOM. The caller makes the links.
import { RELAY_POSE_HZ } from '@/lib/coach/live/timing';
import { COACH, type Port } from './transport';
import { CTL_MAX_CHARS } from './wire';

/** What a session needs of one link. LiveLink's sendCtl, sendPose and close have these shapes. */
export interface GroupLink {
  sendCtl(m: never): boolean;
  sendPose(buf: ArrayBuffer, relayDue: boolean): 'direct' | 'relay' | 'dropped';
  close(): void;
}

/** What a link tells its owner: LinkOptions' onCtl, onPose and onPeer. */
export interface GroupLinkEvents {
  onCtl(m: unknown): void;
  onPose(buf: ArrayBuffer): void;
  onPeer(present: boolean): void;
}

export type OpenLink = (peerId: string, events: GroupLinkEvents) => GroupLink;

function toMessage(text: string): unknown | null {
  if (text.length > CTL_MAX_CHARS) return null;
  try { return JSON.parse(text) as unknown; } catch { return null; }
}

/** The coach's page: a link to each athlete it has opened one for. */
export class CoachStar implements Port {
  readonly id = COACH;
  onCtl: Port['onCtl'] = null;
  onPose: Port['onPose'] = null;
  onPeer: Port['onPeer'] = null;
  private links = new Map<string, GroupLink>();

  constructor(private readonly open: OpenLink) {}

  /** Open the link to one invited athlete (the coach's page does this for each name on the session's list). */
  add(athleteId: string): void {
    if (athleteId === COACH || this.links.has(athleteId)) return;
    this.links.set(athleteId, this.open(athleteId, {
      onCtl: (m) => { if (this.links.has(athleteId)) this.onCtl?.(athleteId, JSON.stringify(m)); },
      onPose: (buf) => { if (this.links.has(athleteId)) this.onPose?.(athleteId, buf); },
      onPeer: (present) => { if (this.links.has(athleteId)) this.onPeer?.(athleteId, present); },
    }));
  }

  remove(athleteId: string): void {
    const l = this.links.get(athleteId);
    if (!l) return;
    this.links.delete(athleteId);
    l.close();
    this.onPeer?.(athleteId, false);
  }

  get athletes(): string[] { return [...this.links.keys()]; }

  sendCtl(to: string, text: string): void {
    const m = toMessage(text);
    if (m !== null) this.links.get(to)?.sendCtl(m as never);
  }

  /** The coach's page sends no pose to anyone: there is no call that could carry one athlete's body to another. */
  sendPose(): void { /* refused */ }

  close(): void { for (const id of [...this.links.keys()]) this.remove(id); }
}

/** An athlete's phone: one link, to the coach. */
export class AthleteStar implements Port {
  onCtl: Port['onCtl'] = null;
  onPose: Port['onPose'] = null;   // never called: nobody sends a phone a pose
  onPeer: Port['onPeer'] = null;
  private readonly link: GroupLink;
  private lastRelay = -Infinity;

  constructor(readonly id: string, open: OpenLink, private readonly now: () => number) {
    this.link = open(COACH, {
      onCtl: (m) => this.onCtl?.(COACH, JSON.stringify(m)),
      onPose: () => { /* a phone takes no pose */ },
      onPeer: (present) => this.onPeer?.(COACH, present),
    });
  }

  /** Whatever `to` says, it goes to the coach: this phone has no other link. */
  sendCtl(_to: string, text: string): void {
    const m = toMessage(text);
    if (m !== null) this.link.sendCtl(m as never);
  }

  /** Direct: every frame the caller gives. Through the relay: the 1-to-1 relay's own rate, the rest dropped. */
  sendPose(_to: string, bytes: ArrayBuffer): void {
    const t = this.now();
    const due = t - this.lastRelay >= 1000 / RELAY_POSE_HZ - 0.5;
    if (this.link.sendPose(bytes, due) === 'relay') this.lastRelay = t;
  }

  close(): void { this.link.close(); }
}
