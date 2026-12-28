// lib/group-sessions/star.ts — GROUP-SESSIONS (2026-12-27): the real shape of a session's network, as two Ports.
//
// A STAR: one link per athlete, every one ending at the coach's page. The coach's Port holds a link to each athlete; an
// athlete's Port holds one link, to the coach. There is no link between two athletes, so nothing an athlete sends can
// reach another athlete except what the coach's page chooses to send on (a board, a shout-out key).
//
// A link is the 1-to-1 sessions' LiveLink (lib/coach/live/link.ts): a reliable control channel and an unreliable pose
// channel on one peer connection, with the relay behind them. This file is written against the small shape below;
// lib/group-sessions/liveStar.ts makes real LiveLinks of that shape (2026-12-28: LiveLink now takes the group's parser).
//
// VIDEO (owner, 2026-12-28: "Yes, I see each athlete's video on my board"). An athlete's camera picture may go on that
// athlete's ONE link, which ends at the coach, and only while the coach and that athlete both agree
// (lib/coach/live/videoConsent.ts, one agreement per athlete). The star is what keeps it from every other athlete:
//   · AthleteStar.setVideo puts a track on the link to the coach. It has no other link.
//   · CoachStar has NO call that sends a picture, and no call that takes a stream in: what it receives from one athlete
//     (streamOf) can be drawn on the coach's board and cannot be passed on to another phone from here.
//
// Pure: no DOM (the browser's track and stream appear as types only). The caller makes the links.
import { RELAY_POSE_HZ } from '@/lib/coach/live/timing';
import { COACH, type Port } from './transport';
import { CTL_MAX_CHARS } from './wire';

/** What a session needs of one link. LiveLink's sendCtl, sendPose and close have these shapes. */
export interface GroupLink {
  sendCtl(m: never): boolean;
  sendPose(buf: ArrayBuffer, relayDue: boolean): 'direct' | 'relay' | 'dropped';
  close(): void;
  /** An athlete's link only: put the camera track on it, or (null) take it off at once. LiveLink.setVideo. */
  setVideo?(track: MediaStreamTrack | null): void;
  /** An athlete's link only: how much picture to send (the coach opened or closed this athlete's tile). */
  setVideoQuality?(q: 'grid' | 'focus'): void;
}

/** What a link tells its owner: LinkOptions' onCtl, onPose, onPeer and onRemote. */
export interface GroupLinkEvents {
  onCtl(m: unknown): void;
  onPose(buf: ArrayBuffer): void;
  onPeer(present: boolean): void;
  /** The coach's side only: what this one athlete is sending (their picture, while both agree). */
  onRemote?(stream: MediaStream): void;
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
  /** One athlete's stream arrived or changed (their camera picture, while both agree). For the board to redraw. */
  onRemote: ((athleteId: string, stream: MediaStream) => void) | null = null;
  private links = new Map<string, GroupLink>();
  private streams = new Map<string, MediaStream>();

  constructor(private readonly open: OpenLink) {}

  /** What one athlete is sending to the coach, for that athlete's tile. There is no way to send it on from here. */
  streamOf(athleteId: string): MediaStream | null { return this.streams.get(athleteId) ?? null; }

  /** Open the link to one invited athlete (the coach's page does this for each name on the session's list). */
  add(athleteId: string): void {
    if (athleteId === COACH || this.links.has(athleteId)) return;
    this.links.set(athleteId, this.open(athleteId, {
      onCtl: (m) => { if (this.links.has(athleteId)) this.onCtl?.(athleteId, JSON.stringify(m)); },
      onPose: (buf) => { if (this.links.has(athleteId)) this.onPose?.(athleteId, buf); },
      onPeer: (present) => { if (this.links.has(athleteId)) this.onPeer?.(athleteId, present); },
      onRemote: (stream) => { if (this.links.has(athleteId)) { this.streams.set(athleteId, stream); this.onRemote?.(athleteId, stream); } },
    }));
  }

  remove(athleteId: string): void {
    const l = this.links.get(athleteId);
    if (!l) return;
    this.links.delete(athleteId);
    this.streams.delete(athleteId);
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

  /** This phone's camera track, to the coach and nowhere else (this phone has no other link); null takes it off at once. */
  setVideo(track: MediaStreamTrack | null): void { this.link.setVideo?.(track); }
  setVideoQuality(q: 'grid' | 'focus'): void { this.link.setVideoQuality?.(q); }

  close(): void { this.link.close(); }
}
