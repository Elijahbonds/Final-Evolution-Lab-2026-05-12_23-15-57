'use client';

// GROUP-SESSIONS (2026-12-29): THE ATHLETE'S LIVE PAGE PIECE. The athlete's screen (./athlete-view.tsx) joined to a
// real session on this phone: the link to the coach, the camera's readers, the video agreement.
//
// SWITCHED OFF. It draws nothing and makes nothing while train.groupSessions is 0 (lib/group-sessions/switches.ts),
// and it needs a way to open the link (`open`, lib/group-sessions/liveStar.ts liveOpenLink, which is itself null while
// the switch is off). No page mounts it yet: a session's signal routes and its door need the database
// (docs/GROUP-SESSIONS-PLAN.md section 11).
//
// WHAT IT JOINS (all of it lib/group-sessions/athletePhone.ts, tested without React):
//   · the camera is read ON THE PHONE: each frame goes to the Mirror's set reader (reps) or the body reader (jumps),
//     and what leaves is a count and a stick figure's numbers;
//   · the camera PICTURE goes to the coach only after the coach asked and this athlete tapped "Turn on video", and
//     only for a verified adult (`adult`, the door's answer). Under 18 or age unknown: never asked, never sent;
//   · the exercise demo shows on the station's card between sets (./station-demo.tsx).
//
// This file opens no camera itself and draws no picture of anyone: the camera is lib/group-sessions/poseCamera.ts
// (the app's one camera owner), and the athlete's own figure is the stick figure.
import { useEffect, useReducer, useRef, useState } from 'react';
import { TYPE } from '@/lib/design/type';
import { AthletePhone, type CameraState, type PhoneCamera } from '@/lib/group-sessions/athletePhone';
import { poseCamera } from '@/lib/group-sessions/poseCamera';
import { AthleteStar, type OpenLink } from '@/lib/group-sessions/star';
import { groupSessionsOn } from '@/lib/group-sessions/switches';
import type { SessionTemplate } from '@/lib/group-sessions/template';
import { AthleteScreen } from './athlete-view';
import { StationDemo } from './station-demo';
import { LIVE_W } from './words';

export interface AthleteLiveProps {
  template: SessionTemplate;
  /** This athlete's id on the session's list. */
  athleteId: string;
  /** How to open the link to the coach (liveOpenLink). null: nothing is drawn. */
  open: OpenLink | null;
  /** The door's answer for this athlete: true = a verified adult, who may be asked for video. Anything else: never. */
  adult?: boolean;
  /** The camera. Left out: the app's own (lib/group-sessions/poseCamera.ts). A test passes a made-up one. */
  camera?: PhoneCamera;
  /** Timer pace, ms. */
  tickMs?: number;
}

const BTN = `fel-press min-h-11 min-w-11 rounded-xl bg-fel-cyan px-4 text-fel-bg ${TYPE.small}`;

export function AthleteLive(p: AthleteLiveProps) {
  if (!groupSessionsOn() || !p.open) return null;
  return <AthleteLiveOn {...p} open={p.open} />;
}

function AthleteLiveOn({ template, athleteId, open, adult, camera, tickMs = 200 }: AthleteLiveProps & { open: OpenLink }) {
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  const phone = useRef<AthletePhone | null>(null);
  const [cam, setCam] = useState<CameraState>('off');

  useEffect(() => {
    const now = () => performance.now();
    const ph = new AthletePhone({ template, port: new AthleteStar(athleteId, open, now), camera: camera ?? poseCamera(), now, adult: adult === true });
    phone.current = ph;
    setCam('off');
    redraw();
    const id = window.setInterval(() => { ph.tick(); redraw(); }, tickMs);
    return () => { window.clearInterval(id); ph.stop(); if (phone.current === ph) phone.current = null; };
  }, [template, athleteId, open, adult, camera, tickMs]);

  const ph = phone.current;
  if (!ph) return null;
  const startCamera = () => { setCam('starting'); void ph.startCamera().then(() => setCam(ph.camera)); };
  const view = ph.view();
  const banner = cam === 'on' || view.phase === 'ended' ? null : (
    <div data-gs-camera={cam} className="flex flex-wrap items-center justify-between gap-2" role="status">
      <span className={`${TYPE.small} text-fel-soft`}>{cam === 'failed' ? LIVE_W.cameraFailed : LIVE_W.cameraOff}</span>
      <button type="button" className={BTN} disabled={cam === 'starting'} onClick={startCamera}>{LIVE_W.cameraStart}</button>
    </div>
  );
  return (
    <AthleteScreen template={template} view={view} readPose={ph.readPose} banner={banner}
      onShout={(k) => ph.shoutOut(k)} onVideo={(agree) => { ph.chooseVideo(agree); redraw(); }} onVideoNotNow={() => { ph.declineVideo(); redraw(); }}
      renderDemo={(s) => <StationDemo station={s} />} />
  );
}
