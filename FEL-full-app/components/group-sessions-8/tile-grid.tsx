'use client';

import React, { useEffect, useRef } from 'react';

export interface RoomTilePeer {
  peerId: string;
  name: string;
  role: 'coach' | 'athlete';
  ready: boolean;
  muted?: boolean;
  videoOff?: boolean;
  stream?: MediaStream | null;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'A';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function VideoBox({
  peer,
  isSpotlight,
  isLocal,
  canCoachControl,
  onSpotlight,
  onRemove,
}: {
  peer: RoomTilePeer;
  isSpotlight: boolean;
  isLocal: boolean;
  canCoachControl: boolean;
  onSpotlight?: (peerId: string) => void;
  onRemove?: (peerId: string) => void;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (peer.stream && !peer.videoOff) {
      if (el.srcObject !== peer.stream) el.srcObject = peer.stream;
    } else {
      el.srcObject = null;
    }
  }, [peer.stream, peer.videoOff]);

  const ringClass = isSpotlight
    ? 'border-[#FFD700] ring-2 ring-[#FFD700]/60'
    : peer.role === 'coach'
      ? 'border-[#00E5FF]/60'
      : 'border-white/15';

  return (
    <div
      data-peer-id={peer.peerId}
      className={`relative overflow-hidden rounded-xl border bg-[#0E131D] ${ringClass} ${isSpotlight ? 'aspect-video w-full' : 'aspect-video'}`}
    >
      {peer.stream && !peer.videoOff ? (
        <video
          ref={ref}
          autoPlay
          playsInline
          muted={isLocal}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#111827] text-white">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#00E5FF]/40 bg-[#0A0E17] text-sm font-bold text-[#00E5FF]">
            {initials(peer.name)}
          </div>
          <span className="text-xs text-white/70">{peer.videoOff ? 'Audio only' : 'Connecting'}</span>
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/80 via-black/40 to-transparent px-3 py-2 text-xs text-white">
        <span className="truncate font-semibold">
          {peer.name}
          {isLocal ? ' (You)' : ''}
        </span>
        <span className="flex items-center gap-1.5">
          {peer.role === 'coach' ? (
            <span className="rounded bg-[#00E5FF]/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#00E5FF]">
              Coach
            </span>
          ) : null}
          {isSpotlight ? (
            <span className="rounded bg-[#FFD700]/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#FFD700]">
              Spotlight
            </span>
          ) : null}
          {peer.muted ? <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px]">Muted</span> : null}
        </span>
      </div>

      {canCoachControl && peer.role === 'athlete' ? (
        <div className="absolute right-2 top-2 flex gap-1.5">
          {onSpotlight ? (
            <button
              type="button"
              onClick={() => onSpotlight(peer.peerId)}
              className="min-h-[44px] min-w-[44px] rounded-lg border border-[#FFD700]/40 bg-black/75 px-2.5 text-xs font-semibold text-[#FFD700] hover:bg-black"
            >
              Spotlight
            </button>
          ) : null}
          {onRemove ? (
            <button
              type="button"
              onClick={() => onRemove(peer.peerId)}
              className="min-h-[44px] min-w-[44px] rounded-lg border border-red-400/50 bg-black/75 px-2.5 text-xs font-semibold text-red-200 hover:bg-black"
            >
              Remove
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function GroupTileGrid({
  peers,
  localPeerId,
  spotlightPeerId,
  canCoachControl,
  onSpotlight,
  onRemove,
}: {
  peers: RoomTilePeer[];
  localPeerId: string;
  spotlightPeerId: string | null;
  canCoachControl: boolean;
  onSpotlight?: (peerId: string) => void;
  onRemove?: (peerId: string) => void;
}) {
  const coach = peers.find((p) => p.role === 'coach') ?? null;
  const activeSpotlight =
    peers.find((p) => p.peerId === spotlightPeerId) ?? coach ?? peers[0] ?? null;
  const others = peers.filter((p) => p.peerId !== activeSpotlight?.peerId);

  return (
    <div className="flex flex-col gap-3">
      {activeSpotlight ? (
        <VideoBox
          peer={activeSpotlight}
          isSpotlight
          isLocal={activeSpotlight.peerId === localPeerId}
          canCoachControl={canCoachControl}
          onSpotlight={onSpotlight}
          onRemove={onRemove}
        />
      ) : null}

      {others.length > 0 ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {others.map((peer) => (
            <VideoBox
              key={peer.peerId}
              peer={peer}
              isSpotlight={false}
              isLocal={peer.peerId === localPeerId}
              canCoachControl={canCoachControl}
              onSpotlight={onSpotlight}
              onRemove={onRemove}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
