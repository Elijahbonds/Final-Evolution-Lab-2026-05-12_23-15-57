'use client';

import { useEffect, useRef, useState } from 'react';
import { initialVideoConsent, videoAgreed, videoStateLine, VIDEO_WORDS, type VideoConsent } from '@/lib/coach/live/videoConsent';
import { LiveVideoSender } from '@/lib/coach/live/videoSender';
import { parseCtl } from '@/lib/coach/live/wire';

type Ice = { urls: string[]; username?: string; credential?: string };

/**
 * The live room. Native RTCPeerConnection. No recorder lives in this folder:
 * lib/coach-store/call/no-recording.scan.test.ts fails the build if one appears.
 *
 * VIDEO BY AGREEMENT (owner, 2026-12-26: "video if both agree"). Joining opens the microphone only. This room used to
 * open the camera at Join and send it at once, both ways. Now a camera track is made only after BOTH people have agreed
 * to video in the call (lib/coach/live/videoConsent.ts, the same rule and the same words as the coach's live session);
 * either of them stops it at once, and screen sharing follows the same agreement. The video slot is negotiated empty at
 * the start, so agreeing later needs no new offer. Both people here are verified adults: the door (joinCall) lets
 * nobody else in.
 *
 * NOT DONE HERE, an owner call (docs/COACH-LIVE.md): this booked call has no stick figure or rep count, so its default
 * is voice only. The coach's live session (/coach/live) has them and can open a booking.
 */
export function CallRoom({ bookingId }: { bookingId: string }) {
  const localRef = useRef<HTMLVideoElement>(null);
  const remoteRef = useRef<HTMLVideoElement>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const cameraRef = useRef<MediaStreamTrack | null>(null);
  const displayRef = useRef<MediaStreamTrack | null>(null);
  const slotRef = useRef<RTCRtpTransceiver | null>(null);
  const ctlRef = useRef<RTCDataChannel | null>(null);
  const senderRef = useRef<LiveVideoSender | null>(null);
  const roleRef = useRef<'coach' | 'client'>('client');
  const stopRef = useRef<(() => void) | null>(null);
  const [phase, setPhase] = useState<'lobby' | 'connecting' | 'live' | 'failed'>('lobby');
  const [message, setMessage] = useState('Not recorded.');
  const [audioOn, setAudioOn] = useState(true);
  const [consent, setConsent] = useState<VideoConsent>(() => initialVideoConsent(true));
  const [role, setRole] = useState<'coach' | 'client'>('client');
  const [canShare, setCanShare] = useState(false);
  const agreed = videoAgreed(consent);

  // The other person's picture is on the page only while both agree: a stopped picture is taken away, not frozen.
  useEffect(() => {
    const v = remoteRef.current;
    if (!v) return;
    const want = agreed ? remoteStreamRef.current : null;
    if (v.srcObject !== want) v.srcObject = want;
  }, [agreed]);

  useEffect(() => {
    setCanShare(typeof navigator.mediaDevices?.getDisplayMedia === 'function');
    return () => stopRef.current?.();
  }, []);

  const start = async () => {
    setPhase('connecting');
    const infoRes = await fetch(`/api/coach-store/call/${bookingId}`);
    const info = await infoRes.json();
    if (!infoRes.ok) { setMessage(info.error || 'Could not join'); setPhase('failed'); return; }
    const me: 'coach' | 'client' = info.role === 'coach' ? 'coach' : 'client';
    const other: 'coach' | 'client' = me === 'coach' ? 'client' : 'coach';
    roleRef.current = me;
    setRole(me);
    // The microphone only. No camera is opened here.
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    streamRef.current = stream;
    const pc = new RTCPeerConnection({ iceServers: info.iceServers as Ice[] });
    pcRef.current = pc;
    stream.getTracks().forEach((track) => pc.addTrack(track, stream));
    // The video slot, with no track on it. The side that offers makes it; the other side finds it in the offer (below).
    if (!info.polite) slotRef.current = pc.addTransceiver('video', { direction: 'sendrecv' });
    const remote = new MediaStream();
    remoteStreamRef.current = remote;
    pc.ontrack = (ev) => {
      if (!remote.getTracks().includes(ev.track)) remote.addTrack(ev.track);
      if (remoteAudioRef.current && remoteAudioRef.current.srcObject !== remote) {
        remoteAudioRef.current.srcObject = remote;
        void remoteAudioRef.current.play().catch(() => { /* the Join tap is the gesture */ });
      }
    };
    // One channel on a fixed id, so neither side waits for the other to open it. It carries each person's yes or no.
    const channel = pc.createDataChannel('fel-call', { negotiated: true, id: 0 });
    ctlRef.current = channel;
    const tell = (agree: boolean) => { if (channel.readyState === 'open') channel.send(JSON.stringify({ t: 'video', role: me, agree })); };
    // The camera track. Called by the sender only while both people agree to video; never before.
    const makeTrack = async (): Promise<MediaStreamTrack | null> => {
      try { return (await navigator.mediaDevices.getUserMedia({ video: true, audio: false })).getVideoTracks()[0] ?? null; }
      catch { return null; }
    };
    const sender = new LiveVideoSender<MediaStreamTrack>({
      eligible: true,
      makeTrack,
      setLinkVideo: (t) => {
        cameraRef.current = t;
        if (!t) { try { displayRef.current?.stop(); } catch { /* ended */ } displayRef.current = null; }
        void slotRef.current?.sender.replaceTrack(t).catch(() => {});
        if (localRef.current) localRef.current.srcObject = t ? new MediaStream([t]) : null;
      },
      onChange: (st) => setConsent(st),
      onFail: () => setMessage('Your camera could not start.'),
    });
    senderRef.current = sender;
    channel.onopen = () => { sender.apply({ t: 'gone', who: other }); tell(sender.state[me]); };
    channel.onclose = () => { sender.apply({ t: 'gone', who: other }); };
    channel.onmessage = (ev) => {
      const m = parseCtl(ev.data);
      // Only the other person's own choice is taken from them.
      if (m?.t === 'video' && m.role === other) sender.apply({ t: 'choose', who: other, agree: m.agree });
    };
    let last = 0;
    let connected = false;
    const started = Date.now();
    const send = async (kind: string, payload: unknown) => {
      await fetch(`/api/coach-store/call/${bookingId}/signal`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, payload: JSON.stringify(payload), epoch: 0 }),
      });
    };
    pc.onicecandidate = (ev) => { if (ev.candidate) void send('ice', ev.candidate); };
    pc.onconnectionstatechange = () => {
      // The other person dropped off: their yes to video is gone.
      if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed') sender.apply({ t: 'gone', who: other });
      if (pc.connectionState !== 'connected') return;
      connected = true;
      setPhase('live');
      void pc.getStats().then((stats) => {
        let via = 'host';
        stats.forEach((report) => {
          const row = report as { type?: string; state?: string; nominated?: boolean; localCandidateId?: string };
          if (row.type === 'candidate-pair' && row.state === 'succeeded' && row.nominated && row.localCandidateId) {
            const local = stats.get(row.localCandidateId) as { candidateType?: string } | undefined;
            if (local?.candidateType === 'srflx' || local?.candidateType === 'relay' || local?.candidateType === 'host') via = local.candidateType;
          }
        });
        console.warn(`[coach-store] connected via ${via}`);
      });
    };
    if (!info.polite) {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await send('offer', offer);
    }
    const poll = async () => {
      const res = await fetch(`/api/coach-store/call/${bookingId}/signal?after=${last}`);
      const json = await res.json();
      for (const row of json.signals ?? []) {
        last = row.id;
        const payload = JSON.parse(row.payload);
        if (row.kind === 'offer' && info.polite) {
          await pc.setRemoteDescription(payload);
          // The offer's video slot: agree to both directions, still with no track on it.
          const slot = pc.getTransceivers().find((t) => t.receiver.track?.kind === 'video');
          if (slot) { slot.direction = 'sendrecv'; slotRef.current = slot; }
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await send('answer', answer);
        } else if (row.kind === 'answer') await pc.setRemoteDescription(payload);
        else if (row.kind === 'ice') await pc.addIceCandidate(payload);
      }
      if (!connected && Date.now() - started > 20000) setPhase('failed');
    };
    let timer = 0;
    let stopped = false;
    const loop = () => {
      const wait = document.hidden ? 10000 : connected ? 5000 : 1000;
      timer = window.setTimeout(() => {
        void poll().finally(() => { if (!stopped) loop(); });
      }, wait);
    };
    loop();
    stopRef.current = () => {
      stopped = true;
      window.clearTimeout(timer);
      sender.close();        // the camera, if it is on, stops first
      pc.close();
      stream.getTracks().forEach((track) => track.stop());
    };
  };

  const fail = async (toReview: boolean) => {
    await fetch(`/api/coach-store/bookings/${bookingId}/connection-failed`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ toReview }),
    });
    setMessage(toReview ? 'Switched to video review. You will not be charged again.' : 'Reschedule is free and does not use your one change.');
  };

  const setMic = (on: boolean) => {
    streamRef.current?.getAudioTracks().forEach((track) => { track.enabled = on; });
    setAudioOn(on);
  };

  /** My own yes or no to video, said here, during the call. */
  const chooseVideo = (agree: boolean) => {
    const sender = senderRef.current;
    if (!sender) return;
    const me = roleRef.current;
    sender.apply({ t: 'choose', who: me, agree });
    const ch = ctlRef.current;
    if (ch?.readyState === 'open') ch.send(JSON.stringify({ t: 'video', role: me, agree }));
  };

  const shareScreen = async () => {
    const slot = slotRef.current;
    // A screen is a picture too: only while both people agree to video.
    if (!slot || !senderRef.current?.sending || !navigator.mediaDevices?.getDisplayMedia) return;
    const display = await navigator.mediaDevices.getDisplayMedia({ video: true });
    const track = display.getVideoTracks()[0];
    if (!track) return;
    // The agreement may have been taken back while the browser's picker was open.
    if (!senderRef.current?.sending) { track.stop(); return; }
    displayRef.current = track;
    await slot.sender.replaceTrack(track);
    track.onended = () => {
      if (displayRef.current === track) displayRef.current = null;
      const camera = cameraRef.current;
      if (camera && senderRef.current?.sending) void slot.sender.replaceTrack(camera);
    };
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-6 text-white">
      <p className="text-sm">Not recorded</p>
      {phase === 'lobby' ? <button className="mt-4 rounded-xl bg-cyan-300 px-4 py-2 font-bold text-black" type="button" onClick={() => { void start(); }}>Join</button> : null}
      {phase === 'lobby' ? <p className="mt-3 text-sm text-fel-white-70" data-call-video-lobby>{VIDEO_WORDS.lobby}</p> : null}
      <audio ref={remoteAudioRef} autoPlay className="hidden" data-call-audio />
      <video ref={localRef} autoPlay muted playsInline className={`mt-4 w-full rounded-xl bg-black ${agreed ? '' : 'hidden'}`} />
      <video ref={remoteRef} autoPlay playsInline muted className={`mt-4 w-full rounded-xl bg-black ${agreed ? '' : 'hidden'}`} />
      {phase === 'connecting' || phase === 'live' ? (
        <div className="mt-3 space-y-2" data-call-video-consent data-video-on={agreed ? '1' : '0'}>
          <p className="text-sm font-semibold" data-call-video-state role="status">{videoStateLine(consent, role)}</p>
          <div className="space-x-2">
            <button type="button" className="rounded-xl border px-3 py-2" onClick={() => setMic(!audioOn)}>{audioOn ? 'Mute' : 'Unmute'}</button>
            <button type="button" className="rounded-xl border px-3 py-2" data-call-video-toggle onClick={() => chooseVideo(!consent[role])}>{consent[role] ? VIDEO_WORDS.stop : VIDEO_WORDS.agree}</button>
            {canShare && agreed ? <button type="button" className="rounded-xl border px-3 py-2" onClick={() => { void shareScreen(); }}>Share screen</button> : null}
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
