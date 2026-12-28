'use client';

// GROUP-SESSIONS (2026-12-28): one athlete's camera picture on the COACH'S board (owner: "Yes, I see each athlete's
// video on my board"). This is the only picture element in a group session, and it is only ever on the coach's page:
// the athlete's screen has no use for it and does not import it (components/group-sessions/screens.test.tsx).
//
// It is drawn only while the coach and that athlete both agree (CoachTile.video); the caller shows the stick figure at
// every other time. The element holds the stream only while it is mounted, and lets go of it when it is not.
// Muted: a tile is a picture. Not recorded: there is no recorder anywhere in a session.
import { useEffect, useRef } from 'react';

export function VideoTile({ stream, label }: { stream: MediaStream; label: string }) {
  const el = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const v = el.current;
    if (!v) return;
    if (v.srcObject !== stream) v.srcObject = stream;
    void v.play().catch(() => {});
    return () => { v.srcObject = null; };
  }, [stream]);
  return <video ref={el} autoPlay playsInline muted aria-label={label} data-gs-video className="absolute inset-0 h-full w-full object-contain" />;
}
