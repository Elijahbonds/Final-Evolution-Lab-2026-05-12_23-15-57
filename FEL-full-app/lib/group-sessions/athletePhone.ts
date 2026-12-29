// lib/group-sessions/athletePhone.ts — GROUP-SESSIONS (2026-12-29): everything one athlete's page runs, in one place.
//
// The pieces existed and were tested apart: the session (./athlete.ts), the camera's readers (./phone.ts), the video
// agreement's track (lib/coach/live/videoSender.ts) and the link to the coach (./star.ts). No page joined them. This
// does, with no React in it, so the join itself can be tested with a made-up camera and a fake link:
//
//   camera feed ─▶ CameraLoop ─▶ PhoneInputs ─▶ AthleteSession.rep() / measure() ─▶ the count, to the coach
//   the coach's ask + this athlete's own tap ─▶ LiveVideoSender ─▶ the camera track, on this phone's one link
//   the coach opened this athlete's tile (the session's poseHz) ─▶ the picture's size (GROUP_VIDEO grid / focus)
//
// VIDEO. `adult` is the door's answer for THIS phone. Not exactly true (under 18, age unknown, left out): no video
// track is ever asked of the camera and the question is never put, whatever arrives. For an adult the track is made
// only after the coach asked AND the athlete tapped "Turn on video", and it is stopped inside the call that ends
// either yes (lib/coach/live/videoSender.ts; nothing about that rule is changed here).
//
// BEHIND THE SWITCH. Nothing reachable makes one of these: the component that does (components/group-sessions/
// athlete-live.tsx) draws nothing while train.groupSessions is 0, and the dev harness is a 404 outside development.
//
// Client-safe. No DOM, no timers: `tick()` is called by whoever owns the timer.
import { LiveVideoSender, type StoppableTrack } from '@/lib/coach/live/videoSender';
import type { Lm } from '@/lib/pose/landmarks';
import { AthleteSession, type AthleteView } from './athlete';
import { CameraLoop, type CameraLoopStats, type PoseFeed } from './cameraLoop';
import type { PhoneStep } from '@/lib/group-sessions/phone';   // (the full path: a scan elsewhere reads a bare ./phone import as another feature's file)
import type { ShoutKey } from './reactions';
import type { SessionTemplate } from './template';
import type { Port } from './transport';
import { FOCUS_POSE_HZ } from './wire';

/** The athlete's camera, as this needs it. The real one wraps lib/pose/PoseService (./poseCamera.ts). */
export interface PhoneCamera<T extends StoppableTrack = MediaStreamTrack> extends PoseFeed {
  /** Turn the camera and the pose reader on. false: it would not start (no permission, no camera). */
  start(): Promise<boolean>;
  stop(): void;
  /** The picture's width over its height, once the camera is on. */
  aspect(): number | undefined;
  /** A camera track for the link. Called ONLY while the coach and this athlete both agree to video. */
  videoTrack(): Promise<T | null>;
}

/** The link to the coach: a Port, and (a real link only) where the camera track goes. ./star.ts AthleteStar fits. */
export type PhonePort<T extends StoppableTrack = MediaStreamTrack> = Port & {
  setVideo?(track: T | null): void;
  setVideoQuality?(q: 'grid' | 'focus'): void;
  close?(): void;
};

export interface AthletePhoneOptions<T extends StoppableTrack = MediaStreamTrack> {
  template: SessionTemplate;
  port: PhonePort<T>;
  camera: PhoneCamera<T>;
  /** This page's clock, ms. */
  now: () => number;
  /** The door's answer for this phone: true = a verified adult, who may be asked for video. Anything else: never. */
  adult?: boolean;
  /** A rep closed or a jump was measured. */
  onStep?: (step: PhoneStep) => void;
  /** The camera gave no video track although both agreed. */
  onVideoFail?: () => void;
}

export type CameraState = 'off' | 'starting' | 'on' | 'failed';

export class AthletePhone<T extends StoppableTrack = MediaStreamTrack> {
  readonly session: AthleteSession;
  private readonly sender: LiveVideoSender<T>;
  private loop: CameraLoop | null = null;
  private cam: CameraState = 'off';
  private quality: 'grid' | 'focus' = 'grid';
  private stopped = false;

  constructor(private readonly o: AthletePhoneOptions<T>) {
    this.sender = new LiveVideoSender<T>({
      eligible: o.adult === true,
      makeTrack: () => o.camera.videoTrack(),
      setLinkVideo: (track) => {
        o.port.setVideo?.(track);
        // a track that has just gone on the link is sent at the size the coach's board needs right now
        if (track) o.port.setVideoQuality?.(this.quality);
      },
      onFail: () => o.onVideoFail?.(),
    });
    this.session = new AthleteSession({ template: o.template, port: o.port, now: o.now, video: this.sender });
  }

  get camera(): CameraState { return this.cam; }
  /** A camera track is on the link right now. */
  get sendingVideo(): boolean { return this.sender.sending; }
  get stats(): CameraLoopStats | null { return this.loop?.stats ?? null; }

  /** Turn the camera on and begin reading it. The session itself needs no camera: with none, the athlete still sees
   *  the clock and the stations, and the coach can score them by hand. */
  async startCamera(): Promise<boolean> {
    if (this.stopped || this.cam === 'on' || this.cam === 'starting') return this.cam === 'on';
    this.cam = 'starting';
    let ok = false;
    try { ok = await this.o.camera.start(); } catch { ok = false; }
    if (this.stopped) { if (ok) this.o.camera.stop(); return false; }
    if (!ok) { this.cam = 'failed'; return false; }
    this.loop = new CameraLoop({
      template: this.o.template, session: this.session, feed: this.o.camera, now: this.o.now,
      aspect: this.o.camera.aspect(), onStep: (s) => this.o.onStep?.(s),
    });
    this.loop.start();
    this.cam = 'on';
    return true;
  }

  /** The session's own timer work, and the picture's size following the coach's open tile. Call a few times a second. */
  tick(): void {
    if (this.stopped) return;
    this.session.tick();
    const want: 'grid' | 'focus' = this.session.poseHz >= FOCUS_POSE_HZ ? 'focus' : 'grid';
    if (want !== this.quality) {
      this.quality = want;
      if (this.sender.sending) this.o.port.setVideoQuality?.(want);
    }
  }

  /** The session's view. "Camera on" is said only while a camera track really is on the link: both yeses AND a track
   *  (a camera that gave no track is not "on", whatever was agreed). */
  view(): AthleteView {
    const v = this.session.view();
    return v.video.on && !this.sender.sending ? { ...v, video: { ...v.video, on: false } } : v;
  }
  /** This phone's own landmarks, for its own figure. Never sent from here. */
  readPose = (): readonly Lm[] | null => this.loop?.readPose() ?? null;

  /** This athlete's own yes or no to video. */
  chooseVideo(agree: boolean): void { if (!this.stopped) this.session.chooseVideo(agree); }
  /** "Not now": the question goes away; nothing is agreed. */
  declineVideo(): void { this.session.declineVideo(); }
  shoutOut(key: ShoutKey): void { this.session.shoutOut(key); }

  /** The page is leaving: the camera track for the coach stops first, then the reader, then the camera, then the link. */
  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.sender.close();
    this.loop?.stop();
    this.loop = null;
    if (this.cam === 'on' || this.cam === 'starting') { try { this.o.camera.stop(); } catch { /* already off */ } }
    this.cam = 'off';
    try { this.o.port.close?.(); } catch { /* already closed */ }
  }
}
