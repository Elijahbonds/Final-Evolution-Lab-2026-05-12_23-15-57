'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Title } from '@/components/ui/fel/title';
import { ROOM_P2P_PRIVACY_NOTICE } from '@/lib/group-sessions-8/mediaLadder';

interface LobbyData {
  state: 'scheduled' | 'lobby' | 'live' | 'ended';
  startsAt: string | null;
  athletesBooked: number;
  capacity: number;
  roster: { name: string; ready: boolean }[];
  me: { ready: boolean; role: 'coach' | 'athlete' };
  coachName: string;
}

export function GroupSessionLobby({ sessionId }: { sessionId: string }) {
  const [data, setData] = useState<LobbyData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [previewErr, setPreviewErr] = useState<string | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/group-sessions/lobby?session=${encodeURIComponent(sessionId)}`, { cache: 'no-store' });
      const j = (await r.json()) as LobbyData & { error?: string; message?: string };
      if (!r.ok) {
        setErr(j.message ?? j.error ?? 'Could not load lobby.');
        return;
      }
      setErr(null);
      setData(j);
    } catch {
      setErr('Network error loading lobby.');
    }
  }, [sessionId]);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), 4000);
    return () => window.clearInterval(id);
  }, [load]);

  useEffect(() => {
    let active = true;
    async function startPreview() {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        if (!active) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = s;
        if (videoRef.current) videoRef.current.srcObject = s;
      } catch {
        if (active) setPreviewErr('Camera or microphone permission is off. You can still join audio-only.');
      }
    }
    void startPreview();
    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, []);

  const postAction = async (action: string) => {
    setBusy(true);
    try {
      const r = await fetch('/api/group-sessions/lobby', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session: sessionId, action }),
      });
      if (!r.ok) {
        const j = (await r.json().catch(() => ({}))) as { error?: string };
        setErr(j.error ?? 'Action failed.');
      } else {
        await load();
      }
    } finally {
      setBusy(false);
    }
  };

  const toggleCam = () => {
    const next = !camOn;
    setCamOn(next);
    streamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
  };

  const toggleMic = () => {
    const next = !micOn;
    setMicOn(next);
    streamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
  };

  const canEnter = data && (data.me.role === 'coach' || data.state === 'lobby' || data.state === 'live');

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-fel-cyan">Online Group Lobby</p>
          <Title className="mt-1">Small-group session (up to 8 athletes)</Title>
        </div>
        <span className="rounded-full border border-fel-wire-20 bg-fel-wash-10 px-3 py-1 text-xs font-semibold text-white">
          Not recorded.
        </span>
      </div>

      <p className="mt-3 rounded-lg border border-fel-wire-10 bg-fel-surface px-3.5 py-2.5 text-xs text-fel-white-80">
        {ROOM_P2P_PRIVACY_NOTICE}
      </p>

      {err ? (
        <div className="mt-4 rounded-xl border border-red-400/40 bg-red-950/50 p-4 text-sm text-red-100">{err}</div>
      ) : null}

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <div className="rounded-xl border border-fel-wire-15 bg-fel-surface p-4">
          <div className="aspect-video overflow-hidden rounded-lg bg-black">
            <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
          </div>
          {previewErr ? <p className="mt-2 text-xs text-amber-200">{previewErr}</p> : null}
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={toggleMic}
              className="min-h-[44px] flex-1 rounded-lg border border-fel-wire-20 bg-fel-wash-10 px-3 text-sm font-semibold text-white hover:bg-fel-wash-15"
            >
              {micOn ? 'Mute mic' : 'Unmute mic'}
            </button>
            <button
              type="button"
              onClick={toggleCam}
              className="min-h-[44px] flex-1 rounded-lg border border-fel-wire-20 bg-fel-wash-10 px-3 text-sm font-semibold text-white hover:bg-fel-wash-15"
            >
              {camOn ? 'Camera off' : 'Camera on'}
            </button>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-fel-wire-15 bg-fel-surface p-4">
          <div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-fel-white-70">Coach</span>
              <span className="font-semibold">{data?.coachName ?? 'Coach'}</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-sm">
              <span className="text-fel-white-70">Room status</span>
              <span className="font-semibold uppercase text-fel-cyan">{data?.state ?? 'loading'}</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-sm">
              <span className="text-fel-white-70">Booked spots</span>
              <span className="font-semibold">
                {data ? `${data.athletesBooked} / ${data.capacity}` : '—'}
              </span>
            </div>

            <div className="mt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-fel-white-60">Roster</p>
              <ul className="mt-2 space-y-1.5 text-sm">
                {(data?.roster ?? []).map((item, idx) => (
                  <li key={`${item.name}-${idx}`} className="flex items-center justify-between rounded-lg bg-fel-wash-5 px-3 py-2">
                    <span>{item.name}</span>
                    <span className={`text-xs font-semibold ${item.ready ? 'text-fel-cyan' : 'text-fel-white-50'}`}>
                      {item.ready ? 'Ready' : 'Waiting'}
                    </span>
                  </li>
                ))}
                {data && data.roster.length === 0 ? (
                  <li className="text-xs text-fel-white-60">No athletes checked in yet.</li>
                ) : null}
              </ul>
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-2">
            {data ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void postAction(data.me.ready ? 'not_ready' : 'ready')}
                className="min-h-[44px] w-full rounded-lg border border-fel-cyan/50 bg-fel-cyan/15 px-4 text-sm font-semibold text-fel-cyan hover:bg-fel-cyan/25 disabled:opacity-50"
              >
                {data.me.ready ? 'Mark not ready' : "I'm ready"}
              </button>
            ) : null}

            {data?.me.role === 'coach' && data.state === 'scheduled' ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void postAction('open')}
                className="min-h-[44px] w-full rounded-lg bg-fel-cyan px-4 text-sm font-bold text-fel-bg hover:opacity-90 disabled:opacity-50"
              >
                Open lobby
              </button>
            ) : null}

            {data?.me.role === 'coach' && (data.state === 'scheduled' || data.state === 'lobby') ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void postAction('start')}
                className="min-h-[44px] w-full rounded-lg bg-fel-gold px-4 text-sm font-bold text-fel-bg hover:opacity-90 disabled:opacity-50"
              >
                Start session
              </button>
            ) : null}

            {canEnter && data.state !== 'ended' ? (
              <Link
                href={`/groups/online/${encodeURIComponent(sessionId)}/room`}
                className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-white px-4 text-sm font-bold text-fel-bg hover:opacity-90"
              >
                Enter live room
              </Link>
            ) : (
              <p className="text-center text-xs text-fel-white-60">
                {data?.state === 'ended' ? 'This session has ended.' : 'Waiting for your coach to open the room.'}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
