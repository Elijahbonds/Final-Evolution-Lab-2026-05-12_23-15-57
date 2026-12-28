'use client';

// lib/group-sessions/liveStar.ts — GROUP-SESSIONS (2026-12-28): the star's links, made of real LiveLinks.
//
// star.ts is written against a small link shape (GroupLink) and tested with links in memory. This file makes that
// shape out of the 1-to-1 sessions' LiveLink (lib/coach/live/link.ts), one per athlete, with the group's own
// control-message parser (LiveLink's `parse` option), so the same CoachStar and AthleteStar run over a real peer
// connection with the relay behind it.
//
// BEHIND THE SWITCH. `liveOpenLink` returns null while train.groupSessions is 0 (lib/group-sessions/switches.ts), so no
// link, no peer connection and no signal request can be made. Nothing calls it yet: a real session also needs the
// signal routes and the door (who is in the session, and who is a verified adult), which need the database
// (docs/GROUP-SESSIONS-PLAN.md section 14).
//
// WHO IS "THERE". A session speaks to a peer only once it is told the peer is up, and must not speak into a link that
// cannot carry it. A LiveLink can carry a control message when its direct channel is open, or when it is relaying AND
// the other page is known to be there (it said hello, or something arrived from it). That is `up` here; the session's
// own first message ("hi") then starts the conversation, exactly as it does over the in-memory hub.
//
// VIDEO (owner, 2026-12-28: "Yes, I see each athlete's video on my board"). A link has a video slot only when the door
// said this athlete may be asked (`videoFor`); for anyone else (under 18, age unknown) the link is made with
// `video: false` and has no slot at all. On a link that has one, the slot is answered empty; the athlete's camera goes
// on it only through setVideo, which the page's LiveVideoSender calls once the coach and that athlete both agree. The
// coach's LiveLink never sends a picture (its setVideo does nothing), so there is no path from one athlete's picture to
// another athlete's phone.
//
// VOICE is not here: `audio` defaults to nothing. Live voice to a group needs the relay (TURN), an owner call.
import { LiveLink, type LinkMode, type Signaller } from '@/lib/coach/live/link';
import type { GroupLink, GroupLinkEvents, OpenLink } from './star';
import { groupSessionsOn } from './switches';
import { parseCtl, type Ctl } from './wire';

/**
 * How much picture one athlete sends. FIRST VALUES, nobody has seen them on a real board (owner's eye is the judge):
 * small and cheap for a tile in the grid of eight, more for the one tile the coach has opened.
 * `longSide` is the picture's longer edge in pixels; the phone's camera frame is scaled down to it by the encoder.
 */
export const GROUP_VIDEO = {
  grid: { longSide: 320, fps: 15, maxKbps: 150 },
  focus: { longSide: 640, fps: 24, maxKbps: 500 },
} as const;
export type GroupVideoQuality = keyof typeof GROUP_VIDEO;

export interface LiveStarOptions {
  /** This page: the coach's (it opens a link to each athlete) or an athlete's (one link, to the coach). */
  role: 'coach' | 'athlete';
  iceServers: RTCIceServer[];
  /** The signal route for the link to one peer: one room per (session, athlete) pair. The caller's, because the routes
   *  and their entitlement check do not exist yet. */
  signallerFor(peerId: string): Signaller;
  /** The door's answer for the athlete at the far end (coach's page) or for this phone (athlete's page; peerId is the
   *  coach). Not true: the link is made with no video slot. Left out: no link has one. */
  videoFor?(peerId: string): boolean;
  /** This page's microphone, for live voice. Left out: no voice (it needs the relay; not decided). */
  audio?: MediaStreamTrack | null;
  /** A link's connection changed (for a "reconnecting" or "no direct connection" note). */
  onMode?(peerId: string, mode: LinkMode): void;
  /** LiveLink's own timers, for tests. */
  timers?: { relayAfterMs?: number; connectTimeoutMs?: number };
  /** The switch. Tests pass their own; the app never does. */
  on?: () => boolean;
}

/** The encoder settings for one quality, given the camera frame's size. Pure. */
export function videoEncoding(q: GroupVideoQuality, frame: { width?: number; height?: number }): { maxBitrate: number; maxFramerate: number; scaleResolutionDownBy: number } {
  const want = GROUP_VIDEO[q];
  const long = Math.max(frame.width ?? 0, frame.height ?? 0);
  return { maxBitrate: want.maxKbps * 1000, maxFramerate: want.fps, scaleResolutionDownBy: long > want.longSide ? long / want.longSide : 1 };
}

/** Put a quality on a peer connection's video sender, if it is sending. A browser that refuses is left as it was. */
function applyQuality(pc: RTCPeerConnection | null, q: GroupVideoQuality): void {
  try {
    const sender = pc?.getSenders?.().find((s) => s.track?.kind === 'video');
    if (!sender?.track) return;
    const p = sender.getParameters();
    const enc = videoEncoding(q, sender.track.getSettings?.() ?? {});
    p.encodings = (p.encodings?.length ? p.encodings : [{}]).map((e) => ({ ...e, ...enc }));
    void sender.setParameters(p).catch(() => {});
  } catch { /* an old browser: the picture goes at the browser's own size */ }
}

/**
 * The star's `open` for real links, or null while group sessions are switched off.
 * CoachStar(open) calls it once per athlete; AthleteStar(id, open, now) calls it once, for the coach.
 */
export function liveOpenLink(o: LiveStarOptions): OpenLink | null {
  if (!(o.on ?? groupSessionsOn)()) return null;
  return (peerId: string, events: GroupLinkEvents): GroupLink => {
    const video = o.videoFor?.(peerId) === true;
    let mode: LinkMode = 'connecting';
    let seen = false;
    let up = false;
    let quality: GroupVideoQuality = 'grid';
    const sync = (): void => {
      const now = mode === 'direct' || (mode === 'relay' && seen);
      if (now === up) return;
      up = now;
      events.onPeer(up);
    };
    const heard = (): void => { if (!seen) { seen = true; sync(); } };
    const link: LiveLink<Ctl> = new LiveLink<Ctl>({
      role: o.role === 'coach' ? 'coach' : 'client',
      iceServers: o.iceServers,
      signaller: o.signallerFor(peerId),
      local: { audio: o.audio ?? null },
      ...(o.timers ? { timers: o.timers } : {}),
      parse: parseCtl,
      ...(video ? {} : { video: false as const }),
      onCtl: (m) => { heard(); events.onCtl(m); },
      onPose: (buf) => { heard(); events.onPose(buf); },
      onRemote: (stream) => events.onRemote?.(stream),
      onMode: (m) => {
        mode = m;
        if (m === 'closed') seen = false;
        o.onMode?.(peerId, m);
        sync();
      },
      // hello: the other page started (again), so whatever it knew is gone: down, then up when the new link can carry.
      // LiveLink builds that new link right after this call, so a direct channel that is open now is about to close.
      onPeer: (here) => {
        if (up) { up = false; events.onPeer(false); }
        seen = here;
        if (mode === 'direct') mode = 'connecting';
        sync();
      },
    });
    void link.start();
    return {
      sendCtl: (m: never) => link.sendCtl(m as Ctl),
      sendPose: (buf, relayDue) => link.sendPose(buf, relayDue),
      close: () => link.close(),
      setVideo: (track) => {
        if (!video) return;
        link.setVideo(track);
        // the track is on the sender a moment after the call returns
        if (track) void Promise.resolve().then(() => applyQuality(link.peer, quality));
      },
      setVideoQuality: (q) => { quality = q; applyQuality(link.peer, q); },
    };
  };
}
