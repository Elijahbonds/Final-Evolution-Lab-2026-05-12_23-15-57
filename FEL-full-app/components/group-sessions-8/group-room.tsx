'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Title } from '@/components/ui/fel/title';
import { GroupTileGrid, type RoomTilePeer } from './tile-grid';
import {
  MEDIA_LADDER,
  nextStepDownTier,
  ROOM_P2P_PRIVACY_NOTICE,
  type QualityTier,
} from '@/lib/group-sessions-8/mediaLadder';

interface RoomPerson { peerId: string; name: string; role: 'coach' | 'athlete'; ready: boolean }

interface JoinResponse {
  role: 'coach' | 'athlete';
  peerId: string;
  coachPeerId: string | null;
  spotlightPeerId: string | null;
  peers: RoomPerson[];
  iceServers: RTCIceServer[];
  state: 'scheduled' | 'lobby' | 'live' | 'ended';
  privacyNotice: string;
}

interface IncomingSignal {
  id: number;
  fromPeerId: string;
  toPeerId: string;
  kind: 'offer' | 'answer' | 'ice' | 'bye' | 'state';
  payload: string;
}

/**
 * Pure helper (tested directly) enforcing C-2 on the client:
 * ignores any control signal ('state' or coach moderation) whose sender is NOT the server-authenticated coachPeerId.
 */
export function acceptControlSignal(signal: Pick<IncomingSignal, 'fromPeerId' | 'kind'>, coachPeerId: string | null): boolean {
  if (signal.kind !== 'state') return true;
  if (!coachPeerId) return false;
  return signal.fromPeerId === coachPeerId;
}

/**
 * B-3 (C-2): Honor parsed.removedPeerId on a `bye` signal ONLY when sender is the verified coachPeerId.
 * An athlete sending `bye` can only close their own peer connection (`signal.fromPeerId`).
 */
export function resolveByeTarget(
  signal: Pick<IncomingSignal, 'fromPeerId' | 'payload'>,
  coachPeerId: string | null,
): string {
  try {
    const parsed = JSON.parse(signal.payload) as { removedPeerId?: unknown };
    if (
      coachPeerId &&
      signal.fromPeerId === coachPeerId &&
      typeof parsed?.removedPeerId === 'string' &&
      parsed.removedPeerId.length > 0
    ) {
      return parsed.removedPeerId;
    }
  } catch {
    // ignore malformed bye JSON and close sender only
  }
  return signal.fromPeerId;
}

/**
 * The tiles after the server sent the room's current people (it does with every newcomer's offer). A tile keeps its picture;
 * a person who is gone from the list goes, unless their picture is still arriving (never hide someone who is connected).
 */
export function mergeRoomPeers(prev: readonly RoomTilePeer[], now: readonly RoomPerson[], localPeerId: string): RoomTilePeer[] {
  const listed = new Set(now.map((p) => p.peerId));
  const kept = prev.filter((p) => listed.has(p.peerId) || p.peerId === localPeerId || !!p.stream);
  const known = new Set(kept.map((p) => p.peerId));
  return [...kept, ...now.filter((p) => !known.has(p.peerId)).map((p) => ({ ...p, stream: null, videoOff: false }))];
}

export function GroupSessionRoom({ sessionId }: { sessionId: string }) {
  const [join, setJoin] = useState<JoinResponse | null>(null);
  const [peers, setPeers] = useState<RoomTilePeer[]>([]);
  const [spotlightPeerId, setSpotlightPeerId] = useState<string | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [screenOn, setScreenOn] = useState(false);
  const [tier, setTier] = useState<QualityTier>('normal');
  const [ended, setEnded] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const lastSignalIdRef = useRef(0);
  const joinRef = useRef<JoinResponse | null>(null);
  /** The coach's address in the room, from the server only (join, then the people list): the coach can join after an athlete. */
  const coachPeerIdRef = useRef<string | null>(null);
  /** True once the camera question is answered: an offer answered before that would connect without this person's picture. */
  const mediaReadyRef = useRef(false);

  /** True once the room is left: a camera allowed after that (the browser was still asking) is stopped at once. */
  const leftRef = useRef(false);

  /** Every way out of the room ends here: connections closed, camera, microphone and screen share stopped. */
  const leaveMedia = useCallback(() => {
    leftRef.current = true;
    pcsRef.current.forEach((pc) => pc.close());
    pcsRef.current.clear();
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
  }, []);

  const endRoom = useCallback(() => {
    leaveMedia();
    setPeers([]);
    setEnded(true);
  }, [leaveMedia]);

  const sendSignal = useCallback(
    async (toPeerId: string, kind: IncomingSignal['kind'], payload: unknown) => {
      const me = joinRef.current;
      if (!me) return;
      await fetch('/api/group-sessions/signal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session: sessionId,
          peerId: me.peerId,
          toPeerId,
          kind,
          payload: typeof payload === 'string' ? payload : JSON.stringify(payload),
        }),
      }).catch(() => undefined);
    },
    [sessionId],
  );

  const closePeer = useCallback((remotePeerId: string) => {
    const pc = pcsRef.current.get(remotePeerId);
    if (pc) {
      pc.close();
      pcsRef.current.delete(remotePeerId);
    }
    setPeers((prev) => prev.filter((p) => p.peerId !== remotePeerId));
  }, []);

  const ensurePeerConnection = useCallback(
    (remotePeerId: string, iceServers: RTCIceServer[]): RTCPeerConnection => {
      const existing = pcsRef.current.get(remotePeerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({ iceServers });
      pcsRef.current.set(remotePeerId, pc);

      const local = localStreamRef.current;
      if (local) {
        const shared = screenStreamRef.current?.getVideoTracks()[0];
        for (const track of local.getTracks()) {
          pc.addTrack(track.kind === 'video' && shared ? shared : track, local);
        }
      } else {
        // no camera or microphone here: still ask for the others' sound and picture
        pc.addTransceiver('audio', { direction: 'recvonly' });
        pc.addTransceiver('video', { direction: 'recvonly' });
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          void sendSignal(remotePeerId, 'ice', ev.candidate.toJSON());
        }
      };

      pc.ontrack = (ev) => {
        const stream = ev.streams[0];
        if (!stream) return;
        setPeers((prev) =>
          prev.map((p) => (p.peerId === remotePeerId ? { ...p, stream, videoOff: false } : p)),
        );
      };

      return pc;
    },
    [sendSignal],
  );

  const applyQualityTier = useCallback((next: QualityTier) => {
    setTier(next);
    const stream = localStreamRef.current;
    if (!stream) return;
    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      if (next === 'audio_only') {
        videoTrack.enabled = false;
        setCamOn(false);
      } else {
        const profile = next === 'low' ? MEDIA_LADDER.athleteLow : MEDIA_LADDER.athleteNormal;
        void videoTrack
          .applyConstraints({
            width: { ideal: profile.width },
            height: { ideal: profile.height },
            frameRate: { max: profile.maxFramerate },
          })
          .catch(() => undefined);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    leftRef.current = false;
    async function boot() {
      try {
        const r = await fetch(`/api/group-sessions/room?session=${encodeURIComponent(sessionId)}`, { cache: 'no-store' });
        const j = (await r.json()) as JoinResponse & { error?: string; message?: string };
        if (!active) return;
        if (!r.ok) {
          setErr(j.message ?? j.error ?? 'Unable to enter room.');
          return;
        }
        joinRef.current = j;
        coachPeerIdRef.current = j.coachPeerId;
        mediaReadyRef.current = false;
        setJoin(j);
        setSpotlightPeerId(j.spotlightPeerId);

        if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
          const profile = j.role === 'coach' ? MEDIA_LADDER.coachSpotlight : MEDIA_LADDER.athleteNormal;
          try {
            const s = await navigator.mediaDevices.getUserMedia({
              audio: { channelCount: 1 },
              video: { width: { ideal: profile.width }, height: { ideal: profile.height }, frameRate: { max: profile.maxFramerate } },
            });
            if (!active || leftRef.current) {
              s.getTracks().forEach((t) => t.stop());
              return;
            }
            localStreamRef.current = s;
          } catch {
            setCamOn(false);
          }
        }
        if (!active || leftRef.current) return;

        setPeers(
          j.peers.map((p) => ({
            ...p,
            stream: p.peerId === j.peerId ? localStreamRef.current : null,
            videoOff: p.peerId === j.peerId ? !localStreamRef.current : false,
          })),
        );

        // The newcomer offers to everyone already in the room. Joins are serialized under the room's lock on the server, so of any
        // two people exactly one was there first: no glare, and nobody left unconnected.
        for (const remote of j.peers) {
          if (remote.peerId === j.peerId) continue;
          const pc = ensurePeerConnection(remote.peerId, j.iceServers);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          await sendSignal(remote.peerId, 'offer', offer);
          if (!active || leftRef.current) return;
        }
        mediaReadyRef.current = true;
      } catch {
        if (active && !leftRef.current) {
          leaveMedia();
          setErr('Network error entering room.');
        }
      }
    }
    void boot();
    return () => {
      active = false;
      leaveMedia();
    };
  }, [sessionId, ensurePeerConnection, sendSignal, leaveMedia]);

  // Poll signaling endpoint + enforce server-authenticated coach control signals (C-2)
  useEffect(() => {
    if (!join || ended || err) return;
    let busy = false; // a slow answer must not be read twice
    const id = window.setInterval(async () => {
      if (busy) return;
      busy = true;
      try {
        const r = await fetch(
          `/api/group-sessions/signal?session=${encodeURIComponent(sessionId)}&after=${lastSignalIdRef.current}&peerId=${encodeURIComponent(join.peerId)}`,
          { cache: 'no-store' },
        );
        // B-4 (C-4): tear down all peer connections, tracks, and polling immediately on 403/404/409
        if (r.status === 403 || r.status === 404 || r.status === 409) {
          endRoom();
          return;
        }
        if (!r.ok) return;
        const j = (await r.json()) as {
          state: string;
          spotlightPeerId: string | null;
          signals: IncomingSignal[];
          peers?: RoomPerson[];
        };
        if (j.state === 'ended') {
          endRoom();
          return;
        }
        setSpotlightPeerId(j.spotlightPeerId);
        // the poll still says "I am here" while the camera question is open; the signals wait on the server
        if (!mediaReadyRef.current) return;
        if (j.peers) {
          const people = j.peers;
          coachPeerIdRef.current = people.find((p) => p.role === 'coach')?.peerId ?? coachPeerIdRef.current;
          setPeers((prev) => mergeRoomPeers(prev, people, join.peerId));
        }

        for (const sig of j.signals) {
          if (sig.id > lastSignalIdRef.current) lastSignalIdRef.current = sig.id;
          // C-2: ignore any control signal not sent by the authenticated coachPeerId
          if (!acceptControlSignal(sig, coachPeerIdRef.current)) continue;

          if (sig.kind === 'bye') {
            closePeer(resolveByeTarget(sig, coachPeerIdRef.current));
            continue;
          }

          if (sig.kind === 'state') {
            try {
              const parsed = JSON.parse(sig.payload) as { action?: string; spotlightPeerId?: string | null };
              if (parsed.action === 'mute_all' && join.role === 'athlete') {
                setMicOn(false);
                localStreamRef.current?.getAudioTracks().forEach((t) => {
                  t.enabled = false;
                });
              } else if (parsed.action === 'spotlight') {
                setSpotlightPeerId(parsed.spotlightPeerId ?? null);
              }
            } catch {
              // ignore malformed state
            }
            continue;
          }

          const pc = ensurePeerConnection(sig.fromPeerId, join.iceServers);
          try {
            const parsed = JSON.parse(sig.payload);
            if (sig.kind === 'offer') {
              await pc.setRemoteDescription(new RTCSessionDescription(parsed));
              const ans = await pc.createAnswer();
              await pc.setLocalDescription(ans);
              await sendSignal(sig.fromPeerId, 'answer', ans);
            } else if (sig.kind === 'answer') {
              await pc.setRemoteDescription(new RTCSessionDescription(parsed));
            } else if (sig.kind === 'ice') {
              await pc.addIceCandidate(new RTCIceCandidate(parsed));
            }
          } catch {
            // ignore transient ICE race
          }
        }
      } catch {
        // transient poll error
      } finally {
        busy = false;
      }
    }, 1500);
    return () => window.clearInterval(id);
  }, [join, ended, err, sessionId, closePeer, endRoom, ensurePeerConnection, sendSignal]);

  // Adaptive step-down monitor: audio is never dropped before video
  useEffect(() => {
    if (!join || join.role !== 'athlete' || ended) return;
    const id = window.setInterval(() => {
      const next = nextStepDownTier(tier, 0);
      if (next !== tier) applyQualityTier(next);
    }, 8000);
    return () => window.clearInterval(id);
  }, [join, ended, tier, applyQualityTier]);

  const toggleMic = () => {
    const next = !micOn;
    setMicOn(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
  };

  const toggleCam = () => {
    const next = !camOn;
    setCamOn(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
  };

  const sendVideoTrack = (track: MediaStreamTrack | null) => {
    pcsRef.current.forEach((pc) => {
      const sender = pc.getSenders().find((sd) => sd.track?.kind === 'video');
      if (sender) void sender.replaceTrack(track).catch(() => undefined);
    });
  };

  /** The share ended (the button, or the browser's own "stop sharing"): the camera comes back to the others. */
  const stopScreenShare = () => {
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    sendVideoTrack(localStreamRef.current?.getVideoTracks()[0] ?? null);
    setScreenOn(false);
  };

  const toggleScreenShare = async () => {
    if (!join || join.role !== 'coach') return;
    if (screenOn) {
      stopScreenShare();
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) return;
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: MEDIA_LADDER.coachScreenShare.width },
          height: { ideal: MEDIA_LADDER.coachScreenShare.height },
          frameRate: { max: MEDIA_LADDER.coachScreenShare.maxFramerate },
        },
        audio: false,
      });
      screenStreamRef.current = s;
      setScreenOn(true);
      const track = s.getVideoTracks()[0];
      if (track) {
        sendVideoTrack(track);
        track.onended = stopScreenShare;
      }
    } catch {
      // user cancelled screen share
    }
  };

  const coachAction = async (action: string, targetPeerId?: string) => {
    const r = await fetch('/api/group-sessions/lobby', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session: sessionId, action, ...(targetPeerId ? { targetPeerId } : {}) }),
    }).catch(() => null);
    if (!r?.ok) return; // nothing changed on the server: the buttons stay for another try
    if (action === 'end') endRoom();
    if (action === 'remove' && targetPeerId) closePeer(targetPeerId);
    if (action === 'spotlight') setSpotlightPeerId(targetPeerId ?? null);
  };

  const muteAllAthletes = async () => {
    if (!join || join.role !== 'coach') return;
    for (const p of peers) {
      if (p.role === 'athlete') {
        await sendSignal(p.peerId, 'state', { action: 'mute_all' });
      }
    }
  };

  if (err) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 text-white">
        <div className="rounded-xl border border-red-400/40 bg-red-950/50 p-5 text-sm text-red-100">{err}</div>
      </div>
    );
  }

  if (ended) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 text-center text-white">
        <Title>Session ended</Title>
        <p className="mt-2 text-sm text-fel-white-70">Thanks for training. This session was not recorded.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-3 py-4 text-white sm:px-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-fel-cyan" />
          <span className="text-sm font-semibold">Live Group Room</span>
          <span className="rounded-full border border-fel-wire-20 bg-fel-wash-10 px-2.5 py-0.5 text-xs font-semibold">
            Not recorded.
          </span>
        </div>
        <span className="text-xs text-fel-white-70">
          {peers.filter((p) => p.role === 'athlete').length} / 8 athletes
        </span>
      </div>

      <p className="mb-3 text-xs text-fel-white-65">{join?.privacyNotice ?? ROOM_P2P_PRIVACY_NOTICE}</p>

      <GroupTileGrid
        peers={peers}
        localPeerId={join?.peerId ?? ''}
        spotlightPeerId={spotlightPeerId}
        canCoachControl={join?.role === 'coach'}
        onSpotlight={(pid) => void coachAction('spotlight', pid)}
        onRemove={(pid) => void coachAction('remove', pid)}
      />

      <div className="mt-4 flex flex-wrap items-center justify-center gap-2 rounded-xl border border-fel-wire-15 bg-fel-surface p-3">
        <button
          type="button"
          onClick={toggleMic}
          className="min-h-[44px] rounded-lg border border-fel-wire-20 bg-fel-wash-10 px-4 text-sm font-semibold text-white hover:bg-fel-wash-15"
        >
          {micOn ? 'Mute' : 'Unmute'}
        </button>
        <button
          type="button"
          onClick={toggleCam}
          className="min-h-[44px] rounded-lg border border-fel-wire-20 bg-fel-wash-10 px-4 text-sm font-semibold text-white hover:bg-fel-wash-15"
        >
          {camOn ? 'Camera off' : 'Camera on'}
        </button>
        {join?.role === 'coach' ? (
          <>
            <button
              type="button"
              onClick={() => void toggleScreenShare()}
              className="min-h-[44px] rounded-lg border border-fel-cyan/50 bg-fel-cyan/15 px-4 text-sm font-semibold text-fel-cyan"
            >
              {screenOn ? 'Stop share' : 'Share screen'}
            </button>
            <button
              type="button"
              onClick={() => void muteAllAthletes()}
              className="min-h-[44px] rounded-lg border border-fel-gold/50 bg-fel-gold/15 px-4 text-sm font-semibold text-fel-gold"
            >
              Mute all
            </button>
            <button
              type="button"
              onClick={() => void coachAction('end')}
              className="min-h-[44px] rounded-lg bg-red-600 px-4 text-sm font-bold text-white hover:bg-red-500"
            >
              End session
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
