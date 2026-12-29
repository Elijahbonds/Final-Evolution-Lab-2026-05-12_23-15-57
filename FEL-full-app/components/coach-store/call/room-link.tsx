'use client';

import { useEffect, useRef, useState } from 'react';
import { initialVideoConsent, videoAgreed, videoStateLine, VIDEO_WORDS, type VideoConsent } from '@/lib/coach/live/videoConsent';
import { LinkCall, type CallPhase } from '@/lib/coach-store/call/linkCall';
import { CallLinkSignaller } from '@/lib/coach-store/call/linkSignaller';

type Ice = { urls: string[]; username?: string; credential?: string };

/**
 * The booked call room ON THE LIVE LINK (2026-12-29). Mounted by the session page only while
 * lib/coach-store/call/linkFlag.ts is on, which it is not; with it off the page mounts ./room.tsx exactly as before.
 *
 * The same page as ./room.tsx: the same door (GET /api/coach-store/call/<bookingId>), the same signal route, the same
 * words, Join opening the microphone only, video only while both people agree, the paid booking's two choices when the
 * connection will not hold. What carries it is lib/coach/live/link.ts LiveLink through lib/coach-store/call/linkCall.ts
 * instead of a peer connection driven from this file.
 *
 * Different, and the owner's call before the switch is turned on (linkFlag.ts): the coach's camera is not sent (the
 * link carries the client's picture only), and there is no screen share. No words were written for this page: every
 * line on it is one ./room.tsx already shows.
 *
 * No recorder lives in this folder: lib/coach-store/call/no-recording.scan.test.ts fails the build if one appears.
 */
export function CallRoomLink({ bookingId }: { bookingId: string }) {
  const localRef = useRef<HTMLVideoElement>(null);
  const remoteRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const micRef = useRef<MediaStream | null>(null);
  const callRef = useRef<LinkCall | null>(null);
  const [phase, setPhase] = useState<'lobby' | CallPhase>('lobby');
  const [message, setMessage] = useState('Not recorded.');
  const [audioOn, setAudioOn] = useState(true);
  const [consent, setConsent] = useState<VideoConsent>(() => initialVideoConsent(true));
  const [role, setRole] = useState<'coach' | 'client'>('client');
  const [camera, setCamera] = useState<MediaStreamTrack | null>(null);
  const agreed = videoAgreed(consent);

  // The other person's picture is on the page only while both agree: a stopped picture is taken away, not frozen.
  useEffect(() => {
    const v = remoteRef.current;
    if (!v) return;
    const want = agreed && role === 'coach' ? remoteStreamRef.current : null;
    if (v.srcObject !== want) v.srcObject = want;
  }, [agreed, role]);

  // My own camera, shown back to me while it is on the call.
  useEffect(() => {
    const v = localRef.current;
    if (v) v.srcObject = camera ? new MediaStream([camera]) : null;
  }, [camera]);

  useEffect(() => () => {
    callRef.current?.close();
    micRef.current?.getTracks().forEach((t) => t.stop());
  }, []);

  const start = async () => {
    setPhase('connecting');
    const infoRes = await fetch(`/api/coach-store/call/${bookingId}`);
    const info = await infoRes.json();
    if (!infoRes.ok) { setMessage(info.error || 'Could not join'); setPhase('failed'); return; }
    const me: 'coach' | 'client' = info.role === 'coach' ? 'coach' : 'client';
    setRole(me);
    // The microphone only. No camera is opened here.
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    micRef.current = stream;
    // The camera track. Called by the call only while both people agree to video; never before.
    const makeCamera = async (): Promise<MediaStreamTrack | null> => {
      try { return (await navigator.mediaDevices.getUserMedia({ video: true, audio: false })).getVideoTracks()[0] ?? null; }
      catch { return null; }
    };
    const call: LinkCall = new LinkCall({
      role: me,
      iceServers: (info.iceServers ?? []) as Ice[],
      signaller: new CallLinkSignaller(bookingId, me),
      mic: stream.getAudioTracks()[0] ?? null,
      makeCamera,
      onChange: () => { setPhase(call.phase); setConsent(call.consent); setCamera(call.camera); },
      onRemote: (remote) => {
        remoteStreamRef.current = remote;
        const a = remoteAudioRef.current;
        if (a && a.srcObject !== remote) { a.srcObject = remote; void a.play().catch(() => { /* the Join tap is the gesture */ }); }
        const v = remoteRef.current;
        if (v && call.agreed && me === 'coach' && v.srcObject !== remote) v.srcObject = remote;
      },
      onCameraFail: () => setMessage('Your camera could not start.'),
    });
    callRef.current = call;
    await call.start();
  };

  const fail = async (toReview: boolean) => {
    await fetch(`/api/coach-store/bookings/${bookingId}/connection-failed`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ toReview }),
    });
    setMessage(toReview ? 'Switched to video review. You will not be charged again.' : 'Reschedule is free and does not use your one change.');
  };

  const setMic = (on: boolean) => {
    micRef.current?.getAudioTracks().forEach((track) => { track.enabled = on; });
    setAudioOn(on);
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-6 text-white" data-call-on-link>
      <p className="text-sm">Not recorded</p>
      {phase === 'lobby' ? <button className="mt-4 rounded-xl bg-cyan-300 px-4 py-2 font-bold text-black" type="button" onClick={() => { void start(); }}>Join</button> : null}
      {phase === 'lobby' ? <p className="mt-3 text-sm text-fel-white-70" data-call-video-lobby>{VIDEO_WORDS.lobby}</p> : null}
      <audio ref={remoteAudioRef} autoPlay className="hidden" data-call-audio />
      <video ref={localRef} autoPlay muted playsInline className={`mt-4 w-full rounded-xl bg-black ${agreed && camera ? '' : 'hidden'}`} />
      <video ref={remoteRef} autoPlay playsInline muted className={`mt-4 w-full rounded-xl bg-black ${agreed && role === 'coach' ? '' : 'hidden'}`} />
      {phase === 'connecting' || phase === 'live' ? (
        <div className="mt-3 space-y-2" data-call-video-consent data-video-on={agreed ? '1' : '0'}>
          <p className="text-sm font-semibold" data-call-video-state role="status">{videoStateLine(consent, role)}</p>
          <div className="space-x-2">
            <button type="button" className="rounded-xl border px-3 py-2" onClick={() => setMic(!audioOn)}>{audioOn ? 'Mute' : 'Unmute'}</button>
            <button type="button" className="rounded-xl border px-3 py-2" data-call-video-toggle onClick={() => callRef.current?.chooseVideo(!consent[role])}>{consent[role] ? VIDEO_WORDS.stop : VIDEO_WORDS.agree}</button>
          </div>
          <p className="text-xs text-fel-white-55">{VIDEO_WORDS.hint}</p>
        </div>
      ) : null}
      {phase === 'failed' ? (
        <div className="mt-4 space-x-2">
          <button type="button" className="rounded-xl border px-3 py-2" onClick={() => { void fail(false); }}>Reschedule</button>
          <button type="button" className="rounded-xl border px-3 py-2" onClick={() => { void fail(true); }}>Switch to video review</button>
        </div>
      ) : null}
      <p className="mt-3 text-sm text-fel-white-70">{message}</p>
    </main>
  );
}
