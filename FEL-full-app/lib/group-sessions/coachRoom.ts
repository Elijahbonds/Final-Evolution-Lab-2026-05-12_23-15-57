// lib/group-sessions/coachRoom.ts — GROUP-SESSIONS (2026-12-29): everything the coach's page runs, in one place.
//
// The coach's end existed as parts: the session (./coach.ts) and the star of links (./star.ts). This joins them, with
// no React in it, so the join can be tested on fake links:
//
//   · a link is opened to every athlete on the session's list, and to nobody else;
//   · THE COACH'S ASK FOR VIDEO STARTS ON (owner, 2026-12-28: "Athlete is asked at the start of each session";
//     "Start ticked"). It is the coach's own yes and nobody else's: each adult athlete is then asked on their own
//     phone and chooses. The coach can turn it off before starting or at any time. It is chosen each session and is
//     not saved: a coach's page that starts again starts ticked again.
//   · a tile's picture is handed out only while that athlete's agreement stands (`streamOf`), so a stream that is
//     still attached after a "Stop video" cannot be drawn by a caller that forgot to check.
//
// WHO MAY BE ASKED is the door's answer, `adults` (athlete id → true for a verified adult). Anyone not listed as
// exactly true is never asked and never drawn: under 18, age unknown, a name left out. With no door (today: the
// server does not answer this yet) the list is empty, nobody is eligible, and the board has no video control.
//
// BEHIND THE SWITCH. Nothing reachable makes one: components/group-sessions/coach-live.tsx draws nothing while
// train.groupSessions is 0, and the dev harness is a 404 outside development.
//
// Client-safe. No DOM, no timers: `tick()` is called by whoever owns the timer.
import { videoAgreed } from '@/lib/coach/live/videoConsent';
import { CoachSession, type CoachOptions, type CoachSnapshot, type CoachView } from './coach';
import type { Port } from './transport';

/** Owner, 2026-12-28: "Start ticked". The coach's ask is on when a session opens; the athlete still chooses. */
export const GROUP_ASK_VIDEO_AT_START = true;

/** The coach's end of the network: a Port, and (a real star only) the calls ./star.ts CoachStar adds. */
export type CoachPort = Port & {
  add?(athleteId: string): void;
  streamOf?(athleteId: string): MediaStream | null;
  onRemote?: ((athleteId: string, stream: MediaStream) => void) | null;
  close?(): void;
};

export interface CoachRoomOptions extends Omit<CoachOptions, 'port' | 'videoEligible' | 'askVideo'> {
  port: CoachPort;
  /** The door's answer: athlete id → true for a verified adult. Left out: nobody may be asked. */
  adults?: Readonly<Record<string, boolean>>;
  /** The coach's choice as the session opens. Left out: GROUP_ASK_VIDEO_AT_START. */
  askVideo?: boolean;
  /** An athlete's picture arrived or changed: redraw. */
  onChange?: () => void;
}

/** Is anyone on the list a verified adult (so there is a choice to make at all)? */
export function anyoneMayBeAsked(invited: Readonly<Record<string, string>>, adults: Readonly<Record<string, boolean>> | undefined): boolean {
  return Object.keys(invited).some((id) => adults?.[id] === true);
}

export class CoachRoom {
  readonly session: CoachSession;
  /** There is a video choice to make: at least one invited athlete is a verified adult. */
  readonly canAskVideo: boolean;
  private asking: boolean;
  private stopped = false;

  constructor(private readonly o: CoachRoomOptions) {
    const { port, adults, askVideo, onChange, ...rest } = o;
    this.canAskVideo = anyoneMayBeAsked(o.invited, adults);
    this.asking = this.canAskVideo && (askVideo ?? GROUP_ASK_VIDEO_AT_START) === true;
    this.session = new CoachSession({ ...rest, port, videoEligible: adults ?? {}, askVideo: this.asking });
    if (port.add) {
      port.onRemote = () => onChange?.();
      for (const id of Object.keys(o.invited)) port.add(id);
    }
  }

  /** The coach is asking the athletes who may be asked. Always false when nobody may be. */
  get askingVideo(): boolean { return this.asking; }

  /** The coach's own yes or no to seeing the athletes, said on the coach's page. Each adult athlete is told at once. */
  setAskVideo(agree: boolean): void {
    if (this.stopped || !this.canAskVideo) return;
    this.asking = agree === true;
    this.session.askVideo(this.asking);
  }

  /** One athlete's picture for their tile: only while the coach and that athlete both agree, right now. */
  streamOf = (athleteId: string): MediaStream | null => {
    if (this.stopped) return null;
    return videoAgreed(this.session.videoOf(athleteId)) ? this.o.port.streamOf?.(athleteId) ?? null : null;
  };

  tick(): void { if (!this.stopped) this.session.tick(); }
  view(): CoachView { return this.session.view(); }
  /** Numbers only (the clock, the seats, the counts), for a reload on the same device. */
  snapshot(): CoachSnapshot { return this.session.snapshot(); }

  /** The page is leaving: every link is closed. */
  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    try { this.o.port.close?.(); } catch { /* already closed */ }
  }
}
