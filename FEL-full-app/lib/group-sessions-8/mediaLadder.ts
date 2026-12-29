// lib/group-sessions-8/mediaLadder.ts — Browser-native WebRTC media ladder and STUN-only ICE config ($0/mo, no relay).

export interface StreamProfile {
  readonly width: number;
  readonly height: number;
  readonly maxFramerate: number;
  readonly maxBitrateBps: number;
}

export const MEDIA_LADDER = {
  coachSpotlight: { width: 640, height: 360, maxFramerate: 24, maxBitrateBps: 450_000 } as StreamProfile,
  coachScreenShare: { width: 1280, height: 720, maxFramerate: 8, maxBitrateBps: 800_000 } as StreamProfile,
  athleteNormal: { width: 320, height: 180, maxFramerate: 15, maxBitrateBps: 150_000 } as StreamProfile,
  athleteLow: { width: 160, height: 90, maxFramerate: 10, maxBitrateBps: 60_000 } as StreamProfile,
  audio: { codec: 'opus', channels: 1, maxBitrateBps: 24_000 } as const,
} as const;

export type QualityTier = 'normal' | 'low' | 'audio_only';

export const STEP_DOWN_ORDER: readonly QualityTier[] = ['normal', 'low', 'audio_only'] as const;

export const PACKET_LOSS_STEP_DOWN_THRESHOLD = 0.08;

/** Audio is never dropped before video: normal (150 kbps) -> low (60 kbps) -> audio_only (audio + initials tile). */
export function nextStepDownTier(current: QualityTier, packetLossRatio: number, availableBitrateBps?: number): QualityTier {
  const congested =
    packetLossRatio > PACKET_LOSS_STEP_DOWN_THRESHOLD ||
    (typeof availableBitrateBps === 'number' && availableBitrateBps > 0 && availableBitrateBps < MEDIA_LADDER.athleteLow.maxBitrateBps);
  if (!congested) return current;
  if (current === 'normal') return 'low';
  return 'audio_only';
}

export interface StunIceServer {
  urls: string[];
}

const STUN_ONLY_SERVERS: readonly StunIceServer[] = [{ urls: ['stun:stun.l.google.com:19302'] }];

/** Room ICE list is strictly STUN-only, ignoring any TURN env vars to guarantee $0/mo operation. */
export function groupRoomIceServers(): StunIceServer[] {
  return STUN_ONLY_SERVERS.map((s) => ({ urls: [...s.urls] }));
}

export const ROOM_P2P_PRIVACY_NOTICE =
  'Live video connects directly peer-to-peer between participants in this session, which shares your network IP address with connected peers. Sessions are not recorded.';
