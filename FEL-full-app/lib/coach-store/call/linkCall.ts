// lib/coach-store/call/linkCall.ts — (2026-12-29) a booked call on the live link: everything but the page.
//
// The booked call room (components/coach-store/call/room.tsx) drives a raw peer connection itself. This is the same
// call on lib/coach/live/link.ts LiveLink, which the coach's live session and the group sessions already use: one
// place that offers, answers, restarts a dropped link and carries the yes or no to video. The page
// (components/coach-store/call/room-link.tsx) hands in the microphone and the camera and draws what this says.
// Behind ./linkFlag.ts, off.
//
// THE SAME RULES AS THE ROOM IT REPLACES
//   - joining opens the microphone only (the page's one getUserMedia at Join is audio only);
//   - VIDEO BY AGREEMENT (owner, 2026-12-26: "video if both agree"): a camera track is made only once BOTH people have
//     said yes in the call (lib/coach/live/videoConsent.ts through videoSender.ts), either of them stops it at once,
//     and when the other person leaves, drops or reloads their yes is gone;
//   - each person's choice is taken only from that person;
//   - a call with no direct path after CALL_FAIL_AFTER_MS (20 s, the room's number) is "failed": the page shows the
//     paid booking's two choices. Voice cannot travel on the link's relay, so a relayed link is not a live call.
//   - nothing is recorded.
//
// WHAT IS DIFFERENT (flagged in ./linkFlag.ts for the owner): the live link carries the CLIENT's picture only, so the
// coach's camera is not sent and there is no screen share.
import { LiveLink, type LinkMode, type Signaller } from '@/lib/coach/live/link';
import { initialVideoConsent, videoAgreed, videoConsentStep, type VideoConsent, type VideoConsentEvent } from '@/lib/coach/live/videoConsent';
import { LiveVideoSender, type StoppableTrack } from '@/lib/coach/live/videoSender';
import type { Ctl } from '@/lib/coach/live/wire';

/** The room's own number: no connection this long after Join and the call is shown as failed. */
export const CALL_FAIL_AFTER_MS = 20_000;

export type CallPhase = 'connecting' | 'live' | 'failed' | 'closed';
type Role = 'coach' | 'client';

export interface LinkCallDeps<T extends StoppableTrack> {
  /** From the server (GET /api/coach-store/call/<bookingId>): the page cannot choose it. */
  role: Role;
  iceServers: RTCIceServer[];
  signaller: Signaller;
  /** The microphone, opened by the page at Join. */
  mic: MediaStreamTrack | null;
  /** The camera, for the client's page. Called only while both people agree; never at Join. */
  makeCamera(): Promise<T | null>;
  /** Something the page draws changed. */
  onChange(): void;
  /** The other person's sound (and, for the coach, the client's picture when both agree). */
  onRemote(stream: MediaStream): void;
  /** Both agreed, and this person's camera gave no track. */
  onCameraFail?(): void;
  timers?: { failAfterMs?: number; relayAfterMs?: number; connectTimeoutMs?: number };
}

export class LinkCall<T extends StoppableTrack = MediaStreamTrack> {
  private readonly link: LiveLink;
  private readonly sender: LiveVideoSender<T> | null;
  private state: VideoConsent = initialVideoConsent(true);   // both people in a booked call are verified adults (joinCall)
  private mode: LinkMode = 'connecting';
  private everLive = false;
  private failed = false;
  private closed = false;
  private failTimer: ReturnType<typeof setTimeout> | null = null;
  private track: T | null = null;
  private readonly me: Role;
  private readonly other: Role;

  constructor(private readonly d: LinkCallDeps<T>) {
    this.me = d.role;
    this.other = d.role === 'coach' ? 'client' : 'coach';
    // Only the client's page ever makes a camera track: the link carries the client's picture and no other.
    this.sender = this.me === 'client' ? new LiveVideoSender<T>({
      eligible: true,
      makeTrack: () => d.makeCamera(),
      setLinkVideo: (t) => { this.track = t; this.link.setVideo(t as unknown as MediaStreamTrack | null); },
      onChange: (s) => { this.state = s; d.onChange(); },
      onFail: () => d.onCameraFail?.(),
    }) : null;
    this.link = new LiveLink({
      role: this.me,
      iceServers: d.iceServers,
      signaller: d.signaller,
      local: { audio: d.mic },
      onCtl: (m, via) => this.onCtl(m, via),
      onPose: () => { /* a booked call has no stick figure */ },
      onRemote: (s) => d.onRemote(s),
      onMode: (m) => this.onMode(m),
      onPeer: () => this.apply({ t: 'gone', who: this.other }),
      ...(d.timers ? { timers: { ...(d.timers.relayAfterMs !== undefined ? { relayAfterMs: d.timers.relayAfterMs } : {}), ...(d.timers.connectTimeoutMs !== undefined ? { connectTimeoutMs: d.timers.connectTimeoutMs } : {}) } } : {}),
    });
  }

  async start(): Promise<void> {
    this.failTimer = setTimeout(() => {
      this.failTimer = null;
      if (this.closed || this.everLive) return;
      this.failed = true;
      this.d.onChange();
    }, this.d.timers?.failAfterMs ?? CALL_FAIL_AFTER_MS);
    await this.link.start();
  }

  /** connecting until the two are joined directly; failed if that has not happened in time (it can still come). */
  get phase(): CallPhase { return this.closed ? 'closed' : this.everLive ? 'live' : this.failed ? 'failed' : 'connecting'; }
  /** Is the direct link up right now? */
  get connected(): boolean { return this.mode === 'direct'; }
  get consent(): VideoConsent { return this.state; }
  get agreed(): boolean { return videoAgreed(this.state); }
  /** The client's own camera track while it is on the call (for their own preview); null at every other time. */
  get camera(): T | null { return this.track; }

  /** My own yes or no to video, said in the call. */
  chooseVideo(agree: boolean): void {
    if (this.closed) return;
    this.apply({ t: 'choose', who: this.me, agree });
    this.tell();
  }

  close(): void {
    if (this.closed) return;
    if (this.failTimer) clearTimeout(this.failTimer);
    this.failTimer = null;
    this.sender?.close();          // the camera, if it is on, stops first
    this.state = videoConsentStep(this.state, { t: 'end' });
    this.closed = true;
    this.link.close();
    this.d.onChange();
  }

  private apply(e: VideoConsentEvent): void {
    if (this.closed) return;
    if (this.sender) { this.sender.apply(e); return; }      // (its onChange sets the state and tells the page)
    this.state = videoConsentStep(this.state, e);
    this.d.onChange();
  }

  /** Say where I stand, on the direct channel only: a picture cannot travel on the relay, so nothing is agreed there. */
  private tell(): void {
    if (this.mode === 'direct') this.link.sendCtl({ t: 'video', role: this.me, agree: this.state[this.me] } as Ctl);
  }

  private onCtl(m: Ctl, via: 'direct' | 'relay'): void {
    // Only the other person's own choice is taken from them, and only over the direct channel.
    if (via === 'direct' && m.t === 'video' && m.role === this.other) this.apply({ t: 'choose', who: this.other, agree: m.agree });
  }

  private onMode(m: LinkMode): void {
    const was = this.mode;
    this.mode = m;
    if (m === 'direct') {
      // A link that has just come up: the other person's page may be a new one, so their yes starts again from them.
      this.everLive = true;
      this.apply({ t: 'gone', who: this.other });
      this.tell();
    } else if (was === 'direct') {
      this.apply({ t: 'gone', who: this.other });           // they dropped off: their yes is gone
    }
    this.d.onChange();
  }
}
