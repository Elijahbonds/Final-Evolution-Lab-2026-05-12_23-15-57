'use client';

// lib/group-sessions/poseCamera.ts — GROUP-SESSIONS (2026-12-29): the athlete's real camera, as ./athletePhone.ts
// needs it. It is the app's one camera owner (lib/pose/PoseService.ts), started the way the 1-to-1 live session starts
// it (components/coach/live/client-live.tsx): the front camera, read on the phone for the stick figure and the reps.
//
// THE VIDEO TRACK is a copy of the track the pose reader is already using. This file never asks the browser for a
// second camera. ./athletePhone.ts calls videoTrack() only while the coach and the athlete both agree, and stops the
// copy itself when either takes it back; stopping the copy leaves the pose reader's own track running.
//
// Not run anywhere yet: the only caller is the athlete's live component, which draws nothing while
// train.groupSessions is 0. No real camera has been through it.
import { poseService } from '@/lib/pose/PoseService';
import type { PhoneCamera } from './athletePhone';

export function poseCamera(): PhoneCamera {
  const svc = poseService();
  let mine = false;
  return {
    async start() {
      mine = svc.state === 'idle' || svc.state === 'error';   // someone else already owns it: leave it on when we go
      return svc.start({ facingMode: 'user' });
    },
    stop() { if (mine) svc.stop(); mine = false; },
    onFrame: (cb) => svc.onFrame(cb),
    aspect() {
      const cam = svc.status.camera;
      return cam && cam.width > 0 && cam.height > 0 ? cam.width / cam.height : undefined;
    },
    async videoTrack() {
      const own = svc.video?.srcObject;
      const track = typeof MediaStream !== 'undefined' && own instanceof MediaStream ? own.getVideoTracks()[0] : undefined;
      return track ? track.clone() : null;
    },
  };
}
