'use client';

// The client's side of a live session (COACH-LIVE, 2026-10-25). The phone runs the app's own pose pipeline
// (lib/pose/PoseService, the one camera owner — started here the way the dunk film starts it) and:
//   · streams compact pose frames (lib/coach/live/wire.ts, ~20 a second) to the coach over the link's pose channel;
//   · counts the coach's set and flags each rep with the Mirror's audits (lib/coach/live/reader.ts), on every camera
//     frame, and sends each rep as it closes;
//   · shows the coach's cue on screen (looked up by its key: only the preset words can appear);
//   · sends NO camera video by default: the coach sees a stick figure and the rep count (owner, 2026-12-26). Video is
//     sent only after BOTH the client and the coach have agreed during the session (lib/coach/live/videoConsent.ts);
//     the camera track for the link is not made until then (lib/coach/live/videoSender.ts), and either of them stops it
//     at once. A teen's phone is never offered the choice: the door said no, so no yes counts.
//   · is ASKED ONCE when the coach's yes arrives (owner, 2026-12-28: "Athlete is asked at the start of each session";
//     lib/coach/live/videoAsk.ts): "Turn on video" is the same action as the standing button, "Not now" agrees to
//     nothing. While the camera is going to the coach, a line on this screen says so.
// The self-view is SelfView (components/games/body-play.tsx), the app's one way to show the camera picture.
// Nothing is recorded.

import { useEffect, useRef, useState } from 'react';
import { SelfView } from '@/components/games/body-play';
import { poseService } from '@/lib/pose/PoseService';
import type { PoseFrame } from '@/lib/pose/landmarks';
import { VOICE_CONSTRAINTS } from '@/lib/party/social/voice';
import { HttpSignaller, LiveLink, type LinkMode } from '@/lib/coach/live/link';
import { encodePose, wireRep, type Ctl } from '@/lib/coach/live/wire';
import { PoseThinner, POSE_SEND_HZ, RELAY_POSE_HZ } from '@/lib/coach/live/timing';
import { createLiveReader, type LiveReader } from '@/lib/coach/live/reader';
import { cueText, LIVE_SPECS, setupLine, type LiveMovement } from '@/lib/coach/live/movements';
import { initialVideoConsent, videoAgreed, videoStateLine, VIDEO_WORDS, type VideoConsent } from '@/lib/coach/live/videoConsent';
import { LiveVideoSender } from '@/lib/coach/live/videoSender';
import { VIDEO_ASK_WORDS, videoAskShown } from '@/lib/coach/live/videoAsk';
import { MODE_WORDS, NOT_RECORDED, type LiveJoin } from './live-words';
import { Title } from '@/components/ui/fel/title';

/** How long a cue stays on the client's screen. (new) */
export const CUE_SHOW_MS = 5000;

export function ClientLive({ room, join, signalApi = '/api/coach/live/signal' }: { room: string; join: LiveJoin; signalApi?: string }) {
  const [phase, setPhase] = useState<'lobby' | 'starting' | 'live' | 'ended'>('lobby');
  const [consent, setConsent] = useState<VideoConsent>(() => initialVideoConsent(join.clientVideo));
  const [mode, setMode] = useState<LinkMode>('connecting');
  const [coachHere, setCoachHere] = useState(false);
  const [movement, setMovement] = useState<LiveMovement | null>(null);
  const [set, setSet] = useState<{ id: number; movement: LiveMovement; reps: number; flagged: number } | null>(null);
  const [cue, setCue] = useState<{ id: number; text: string } | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [sending, setSending] = useState<{ video: boolean; pose: boolean; voice: boolean }>({ video: false, pose: false, voice: false });
  // The coach's question was answered on this page (either way): it is not put again this session.
  const [askAnswered, setAskAnswered] = useState(false);

  const link = useRef<LiveLink | null>(null);
  const reader = useRef<{ id: number; movement: LiveMovement; r: LiveReader } | null>(null);
  const tracks = useRef<MediaStreamTrack[]>([]);
  const unsub = useRef<(() => void) | null>(null);
  const startedPose = useRef(false);
  const cueTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hello = useRef<Ctl | null>(null);
  const sender = useRef<LiveVideoSender | null>(null);

  const teardown = () => {
    unsub.current?.(); unsub.current = null;
    sender.current?.close();       // the camera track for the link, if there is one, stops first
    link.current?.close();
    tracks.current.forEach((t) => t.stop()); tracks.current = [];
    if (startedPose.current) { poseService().stop(); startedPose.current = false; }
    if (cueTimer.current) clearTimeout(cueTimer.current);
  };
  useEffect(() => () => teardown(), []);

  const onCtl = (m: Ctl) => {
    const l = link.current;
    switch (m.t) {
      case 'hello':
        if (m.role !== 'coach') return;
        setCoachHere(true);
        // A coach who has just joined (or joined again) has agreed to nothing yet. They are told where this side stands.
        sender.current?.apply({ t: 'gone', who: 'coach' });
        l?.sendCtl({ t: 'video', role: 'client', agree: sender.current?.state.client === true });
        return;
      case 'video':
        // Only the coach's own choice is taken from the coach. A message naming the client is not the client's yes.
        if (m.role === 'coach') sender.current?.apply({ t: 'choose', who: 'coach', agree: m.agree });
        return;
      case 'ping': l?.sendCtl({ t: 'pong', a: m.a, b: performance.now() }); return;
      case 'exercise': setMovement(m.movement); return;
      case 'set_start':
        reader.current = { id: m.set, movement: m.movement, r: createLiveReader(m.movement) };
        setMovement(m.movement);
        setSet({ id: m.set, movement: m.movement, reps: 0, flagged: 0 });
        return;
      case 'set_stop': {
        const cur = reader.current;
        if (!cur || cur.id !== m.set) return;
        l?.sendCtl({ t: 'set_done', set: cur.id, movement: cur.movement, reps: cur.r.reps().map(wireRep) });
        reader.current = null;
        setSet(null);
        return;
      }
      case 'cue': {
        const text = cueText(m.key);
        l?.sendCtl({ t: 'cue_ack', id: m.id });
        if (!text) return;
        setCue({ id: m.id, text });
        if (cueTimer.current) clearTimeout(cueTimer.current);
        cueTimer.current = setTimeout(() => setCue(null), CUE_SHOW_MS);
        return;
      }
      case 'end': sender.current?.close(); setPhase('ended'); setTimeout(teardown, 300); return;
      default:
    }
  };
  const onCtlRef = useRef(onCtl);
  onCtlRef.current = onCtl;

  const start = async () => {
    setPhase('starting');
    const note = (s: string) => setNotes((n) => [...n, s]);
    const svc = poseService();
    startedPose.current = svc.state === 'idle' || svc.state === 'error';
    const poseOk = await svc.start({ facingMode: 'user' });
    if (!poseOk) note(`The pose tracker did not start${svc.why ? `: ${svc.why}` : ''}. Your coach will not see reps or form flags.`);
    let audio: MediaStreamTrack | null = null;
    try { audio = (await navigator.mediaDevices.getUserMedia({ audio: VOICE_CONSTRAINTS.audio, video: false })).getAudioTracks()[0] ?? null; }
    catch { note('Your microphone is off or blocked: your coach cannot hear you. Cues still show here.'); }
    tracks.current = [audio].filter((t): t is MediaStreamTrack => !!t);
    setSending({ video: false, pose: poseOk, voice: !!audio });
    // the camera's shape, for the coach's pose-only stage
    const cam = svc.status.camera;
    const aspect = cam && cam.width && cam.height ? cam.width / cam.height : 3 / 4;
    // A session always starts without video: the hello says so, whoever is joining.
    hello.current = { t: 'hello', role: 'client', video: false, aspect };
    // The camera track for the link. Called by the sender only while both people agree to video; never before.
    const makeTrack = async (): Promise<MediaStreamTrack | null> => {
      const own = svc.video?.srcObject;
      if (own instanceof MediaStream && own.getVideoTracks()[0]) return own.getVideoTracks()[0].clone();
      try { return (await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false })).getVideoTracks()[0] ?? null; }
      catch { return null; }
    };
    sender.current = new LiveVideoSender<MediaStreamTrack>({
      eligible: join.clientVideo,
      makeTrack,
      setLinkVideo: (t) => link.current?.setVideo(t),
      onChange: (st, on) => { setConsent(st); setSending((x) => (x.video === on ? x : { ...x, video: on })); },
      onFail: () => note('Your camera video could not start. Your coach sees your pose only.'),
    });
    const l = new LiveLink({
      role: 'client', iceServers: join.iceServers, signaller: new HttpSignaller(room, signalApi),
      local: { audio },
      onCtl: (m) => onCtlRef.current(m), onPose: () => {}, onRemote: (s) => playCoach(s),
      onMode: (m) => {
        setMode(m);
        if ((m === 'direct' || m === 'relay') && hello.current) {
          l.sendCtl(hello.current);
          l.sendCtl({ t: 'video', role: 'client', agree: sender.current?.state.client === true });
        }
      },
      // The coach joined, joined again or left: their yes to video is gone until they give it again.
      onPeer: (here) => { sender.current?.apply({ t: 'gone', who: 'coach' }); setCoachHere(here); },
    });
    link.current = l;
    await l.start();
    const thin = new PoseThinner(POSE_SEND_HZ), relayThin = new PoseThinner(RELAY_POSE_HZ);
    let seq = 0;
    unsub.current = svc.onFrame((f: PoseFrame) => {
      const cur = reader.current;
      if (cur) {
        const rep = cur.r.step(f);
        if (rep) {
          l.sendCtl({ t: 'rep', set: cur.id, movement: cur.movement, rep: wireRep(rep) });
          setSet((s) => (s && s.id === cur.id ? { ...s, reps: rep.n, flagged: s.flagged + (rep.faults.length ? 1 : 0) } : s));
        }
      }
      if (!thin.take(f.t)) return;
      l.sendPose(encodePose(f, seq++, performance.now()), relayThin.take(f.t));
    });
    setPhase('live');
  };

  const audioEl = useRef<HTMLAudioElement | null>(null);
  const playCoach = (s: MediaStream) => {
    const a = audioEl.current;
    if (!a || a.srcObject === s) return;
    a.srcObject = s;
    void a.play().catch(() => {});
  };

  const leave = () => { teardown(); setPhase('ended'); };

  /** The client's own yes or no to video, said on this screen, during the session. */
  const chooseVideo = (agree: boolean) => {
    const sv = sender.current;
    if (!sv || !join.clientVideo) return;
    setAskAnswered(true);
    sv.apply({ t: 'choose', who: 'client', agree });
    link.current?.sendCtl({ t: 'video', role: 'client', agree });
  };

  return (
    <div className="mx-auto max-w-xl space-y-3 px-4 py-4 text-white" data-live-role="client" data-live-mode={mode}>
      <audio ref={audioEl} autoPlay className="hidden" data-live-coach-audio />
      <div className="flex flex-wrap items-center gap-2">
        <Title kind="sheet">Live session</Title>
        {phase !== 'lobby' && <span className="rounded-full border border-fel-wire-15 px-2 py-0.5 text-xs text-fel-white-70">{MODE_WORDS[mode]}</span>}
        <span className="text-xs text-fel-white-50">{NOT_RECORDED}</span>
      </div>
      {phase === 'lobby' && (
        <div className="fel-card space-y-3 rounded-xl p-4" data-live-lobby>
          <p className="text-sm text-fel-white-75" data-live-pose-only>
            Your coach sees your movement as a stick figure, your rep count and form notes, and you can talk. Your camera picture stays on this device.
          </p>
          {join.clientVideo && <p className="text-sm text-fel-white-60" data-live-video-lobby>{VIDEO_WORDS.lobby}</p>}
          <p className="text-xs text-fel-white-55">Prop your phone up so your whole body is in the picture.</p>
          <button type="button" data-live-join onClick={() => { void start(); }} className="rounded-xl bg-cyan-300 px-4 py-2 font-bold text-black">Join live session</button>
        </div>
      )}
      {phase !== 'lobby' && (
        <>
          {mode === 'relay' && (
            <p className="rounded-lg border border-amber-300/40 bg-amber-300/10 p-2 text-sm text-amber-100" data-live-relay-note>
              No direct connection on this network. Your reps, form notes and cues still go through; voice and video need a direct connection.
            </p>
          )}
          {notes.map((n) => <p key={n} className="text-sm text-amber-200">{n}</p>)}
          {phase === 'live' && !coachHere && <p className="text-sm text-fel-white-60" data-live-waiting>Waiting for your coach…</p>}
          <div className="relative">
            <SelfView className="w-full" />
            {cue && (
              <div className="absolute inset-x-2 top-2 rounded-xl bg-cyan-300 px-3 py-2 text-center text-lg font-black text-black shadow-lg" data-live-cue={cue.id} role="status">
                {cue.text}
              </div>
            )}
          </div>
          <div className="fel-card flex items-center gap-3 rounded-xl p-3">
            <div className="text-center">
              <div className="text-4xl font-black tabular-nums" data-client-rep-count>{set?.reps ?? 0}</div>
              <div className="text-[12px] uppercase tracking-wider text-fel-white-50">{set ? `Set ${set.id}` : 'Between sets'}</div>
            </div>
            <div className="text-sm text-fel-white-75">
              {movement ? <><div className="font-semibold">{LIVE_SPECS[movement].label}</div><div className="text-fel-white-60">{setupLine(movement)}</div></> : 'Your coach picks the exercise.'}
            </div>
          </div>
          {phase === 'live' && videoAskShown(consent, askAnswered) && (
            <div className="space-y-2 rounded-xl border border-cyan-300/60 bg-cyan-300/10 p-3" data-live-video-ask role="dialog" aria-label={VIDEO_ASK_WORDS.ask}>
              <p className="text-base font-bold">{VIDEO_ASK_WORDS.ask}</p>
              <p className="text-sm text-fel-white-70">{VIDEO_ASK_WORDS.detail}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" data-live-video-ask-yes onClick={() => chooseVideo(true)} className="min-h-11 rounded-xl bg-cyan-300 px-4 py-2 font-bold text-black">{VIDEO_ASK_WORDS.yes}</button>
                <button type="button" data-live-video-ask-not-now onClick={() => setAskAnswered(true)} className="min-h-11 rounded-xl border border-fel-wire-20 px-4 py-2 text-sm font-bold text-fel-white-85">{VIDEO_ASK_WORDS.notNow}</button>
              </div>
            </div>
          )}
          {phase === 'live' && sending.video && (
            <p className="rounded-lg border border-red-400/50 bg-red-400/10 p-2 text-sm font-semibold text-red-100" data-live-camera-on role="status">{VIDEO_ASK_WORDS.on}</p>
          )}
          {join.clientVideo && phase === 'live' && (
            <div className="fel-card space-y-2 rounded-xl p-3" data-live-video-consent data-video-on={videoAgreed(consent) ? '1' : '0'}>
              <p className="text-sm font-semibold" data-live-video-state role="status">{videoStateLine(consent, 'client')}</p>
              <button type="button" data-live-video-toggle onClick={() => chooseVideo(!consent.client)}
                className="rounded-lg border border-fel-wire-20 px-3 py-1.5 text-sm font-bold text-fel-white-85">
                {consent.client ? VIDEO_WORDS.stop : VIDEO_WORDS.agree}
              </button>
              <p className="text-xs text-fel-white-55">{VIDEO_WORDS.hint}</p>
            </div>
          )}
          <p className="text-[12px] text-fel-dim" data-live-sending>
            Sending: {[sending.pose ? 'pose' : null, sending.video ? 'video' : null, sending.voice ? 'voice' : null].filter(Boolean).join(', ') || 'nothing yet'}. {NOT_RECORDED}
          </p>
          {phase === 'ended'
            ? <p className="text-sm text-fel-white-70" data-live-ended>The session has ended. Your coach posts the summary to your thread.</p>
            : <button type="button" onClick={leave} className="w-full rounded-xl border border-fel-wire-20 px-4 py-2 text-sm font-bold text-fel-white-85">Leave</button>}
        </>
      )}
    </div>
  );
}
