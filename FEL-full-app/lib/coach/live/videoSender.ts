// lib/coach/live/videoSender.ts — the client's camera track for the link: made only on mutual consent, stopped at once.
//
// THE RULE THIS HOLDS (owner, 2026-12-26): no video track exists for the link until BOTH people have agreed
// (lib/coach/live/videoConsent.ts). Before that the camera is read on the phone for the stick figure and nothing else;
// `makeTrack` is not called, so there is no track to send, by mistake or otherwise.
//
//   · `apply(event)` moves the consent state. When it becomes agreed, the track is made and handed to the link.
//   · When it stops being agreed, the link is told to stop FIRST and the track is stopped, in the same call, before
//     anything is awaited. A track still being made when consent was withdrawn is stopped the moment it arrives and
//     never reaches the link.
//   · `close()` ends it for good: nothing can be made afterwards.
//
// No DOM and no network of its own: the two things it touches are handed in, so it is tested with fakes
// (videoSender.test.ts).

import { initialVideoConsent, videoAgreed, videoConsentStep, type VideoConsent, type VideoConsentEvent } from './videoConsent';

/** The one part of a MediaStreamTrack this needs. */
export interface StoppableTrack { stop(): void }

export interface VideoSenderDeps<T extends StoppableTrack> {
  /** The door's answer (a verified adult client). False: no track is ever made. */
  eligible: boolean;
  /** Make the camera track for the link. Called only while both have agreed. null when the camera would not give one. */
  makeTrack(): Promise<T | null>;
  /** Hand the track to the link, or null to stop sending. Called with null before the track is stopped. */
  setLinkVideo(track: T | null): void;
  /** The state changed, or the track came or went. */
  onChange?(state: VideoConsent, sending: boolean): void;
  /** The camera gave no track although both agreed. */
  onFail?(): void;
}

export class LiveVideoSender<T extends StoppableTrack = MediaStreamTrack> {
  private s: VideoConsent;
  private track: T | null = null;
  /** Counts every start and stop, so a track that arrives late knows whether it is still wanted. */
  private turn = 0;
  private closed = false;

  constructor(private readonly deps: VideoSenderDeps<T>) {
    this.s = initialVideoConsent(deps.eligible);
  }

  get state(): VideoConsent { return this.s; }
  /** A track is on the link right now. */
  get sending(): boolean { return this.track !== null; }

  apply(e: VideoConsentEvent): VideoConsent {
    if (this.closed) return this.s;
    const before = videoAgreed(this.s);
    this.s = videoConsentStep(this.s, e);
    const after = videoAgreed(this.s);
    if (before && !after) this.stopNow();
    else if (!before && after) void this.startNow();
    this.deps.onChange?.(this.s, this.sending);
    return this.s;
  }

  /** The session is over: stop, and never start again. */
  close(): void {
    if (this.closed) return;
    this.s = videoConsentStep(this.s, { t: 'end' });
    this.stopNow();
    this.closed = true;
    this.deps.onChange?.(this.s, false);
  }

  private stopNow(): void {
    this.turn++;
    const t = this.track;
    this.track = null;
    // The link stops sending first; then the track itself is ended. Both happen before this call returns.
    try { this.deps.setLinkVideo(null); } catch { /* the link may be gone already */ }
    try { t?.stop(); } catch { /* already ended */ }
  }

  private async startNow(): Promise<void> {
    const turn = ++this.turn;
    let t: T | null = null;
    try { t = await this.deps.makeTrack(); } catch { t = null; }
    const stillWanted = !this.closed && turn === this.turn && videoAgreed(this.s);
    if (!stillWanted) { try { t?.stop(); } catch { /* ended */ } return; }
    if (!t) { this.deps.onFail?.(); return; }
    this.track = t;
    this.deps.setLinkVideo(t);
    this.deps.onChange?.(this.s, true);
  }
}
