import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  coachElijahPageOn,
  firstCohortOn,
  groupOnlineSessionsOn,
  groupSpotCheckoutOn,
  strictGroupAdultGateOn,
} from '@/lib/group-sessions-8/flags';
import { COACH_ELIJAH_PROFILE, PUBLIC_BUSINESS_CONTACT } from '@/lib/group-sessions-8/coachProfile';
import { firstCohortTemplate } from '@/lib/group-sessions-8/firstCohort';
import {
  groupRoomIceServers,
  MEDIA_LADDER,
  nextStepDownTier,
  ROOM_P2P_PRIVACY_NOTICE,
} from '@/lib/group-sessions-8/mediaLadder';
import { acceptControlSignal } from '@/components/group-sessions-8/group-room';

const APP_ROOT = process.cwd();

function walkFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

describe('T-GRP8-01 & T-GRP8-02: Default-OFF switches and migration SQL safety (C-11, C-12)', () => {
  it('T-GRP8-01: all 4 switches default OFF with empty env', () => {
    const empty: NodeJS.ProcessEnv = {};
    expect(groupOnlineSessionsOn(empty)).toBe(false);
    expect(groupSpotCheckoutOn(empty)).toBe(false);
    expect(coachElijahPageOn(empty)).toBe(false);
    expect(firstCohortOn(empty)).toBe(false);
    expect(strictGroupAdultGateOn(empty)).toBe(false);
  });

  it('T-GRP8-01: spot checkout requires online sessions switch ON', () => {
    expect(groupSpotCheckoutOn({ GROUP_SPOT_CHECKOUT_ENABLED: '1' })).toBe(false);
    expect(groupSpotCheckoutOn({ GROUP_ONLINE_SESSIONS_ENABLED: '1', GROUP_SPOT_CHECKOUT_ENABLED: '1' })).toBe(true);
  });

  it('T-GRP8-02 / C-11 / C-12: pending SQL is additive, idempotent, has removedAt, DO-guarded constraints, and RLS+REVOKE on all 10 group tables', () => {
    const sql = readFileSync(join(APP_ROOT, 'prisma/pending/2026-12-26-group-sessions-8.sql'), 'utf8');
    // Additive & re-runnable
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "sessionMode"');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "holdExpiresAt"');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "stripeCheckoutId"');
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS "saleId"');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "GroupRoomState"');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "GroupRoomPeer"');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "GroupRoomSignal"');
    // C-1 & C-12: persisted removedAt column & DO-guarded ADD CONSTRAINT
    expect(sql).toContain('"removedAt" TIMESTAMP(3)');
    expect(sql).toContain("pg_constraint WHERE conname = 'GroupClass_sessionMode_check'");
    expect(sql).toContain("pg_constraint WHERE conname = 'GroupClass_maxSeats_online_check'");
    // No destructive statements in active SQL (ignore rollback comment lines)
    const activeSql = sql
      .split('\n')
      .filter((l) => !l.trim().startsWith('--'))
      .join('\n');
    expect(activeSql).not.toMatch(/\bDROP\s+TABLE\b/i);
    expect(activeSql).not.toMatch(/\bTRUNCATE\b/i);
    // C-11: RLS + guarded REVOKE ALL + restrictive deny_api on all 3 new + 7 existing group tables
    const all10Tables = [
      'GroupRoomState',
      'GroupRoomPeer',
      'GroupRoomSignal',
      'GroupClass',
      'GroupPass',
      'GroupSeat',
      'GroupWaitlist',
      'GroupGym',
      'GroupTrainer',
      'InPersonSession',
    ];
    for (const tbl of all10Tables) {
      expect(sql).toContain(`ALTER TABLE "${tbl}" ENABLE ROW LEVEL SECURITY;`);
      expect(sql).toContain(`REVOKE ALL ON TABLE "${tbl}" FROM anon, authenticated;`);
      expect(sql).toContain(`CREATE POLICY "${tbl}_deny_api" ON "${tbl}" AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);`);
    }
  });
});

describe('T-GRP8-17..22: Media ladder, STUN-only ICE, no recording, coach profile, first cohort, copy & brand hygiene', () => {
  it('T-GRP8-17: STUN-only ICE ignores any TURN env vars', () => {
    const prevUrl = process.env.COACH_CALL_TURN_URL;
    process.env.COACH_CALL_TURN_URL = 'turn:paid.example.com:3478';
    try {
      const servers = groupRoomIceServers();
      expect(servers.length).toBeGreaterThan(0);
      for (const s of servers) {
        for (const u of s.urls) {
          expect(u.startsWith('stun:')).toBe(true);
          expect(u).not.toMatch(/^turns?:/i);
        }
      }
    } finally {
      if (prevUrl === undefined) delete process.env.COACH_CALL_TURN_URL;
      else process.env.COACH_CALL_TURN_URL = prevUrl;
    }
  });

  it('T-GRP8-18: adaptive media ladder steps down video before audio (audio never dropped first)', () => {
    expect(MEDIA_LADDER.coachSpotlight.maxBitrateBps).toBe(450_000);
    expect(MEDIA_LADDER.athleteNormal.maxBitrateBps).toBe(150_000);
    expect(MEDIA_LADDER.athleteLow.maxBitrateBps).toBe(60_000);
    expect(MEDIA_LADDER.audio.maxBitrateBps).toBe(24_000);
    expect(nextStepDownTier('normal', 0.02)).toBe('normal');
    expect(nextStepDownTier('normal', 0.12)).toBe('low');
    expect(nextStepDownTier('low', 0.12)).toBe('audio_only');
    expect(nextStepDownTier('audio_only', 0.25)).toBe('audio_only');
  });

  it('T-GRP8-19 & C-6: zero MediaRecorder / recording code in group-sessions-8 files and explicit privacy/not-recorded notice', () => {
    const dirs = [
      join(APP_ROOT, 'lib/group-sessions-8'),
      join(APP_ROOT, 'components/group-sessions-8'),
      join(APP_ROOT, 'app/groups/online'),
      join(APP_ROOT, 'app/coach/elijah'),
      join(APP_ROOT, 'app/api/group-sessions'),
    ];
    for (const d of dirs) {
      for (const f of walkFiles(d)) {
        const text = readFileSync(f, 'utf8');
        expect(text, `MediaRecorder found in ${f}`).not.toContain('MediaRecorder');
        expect(text, `captureStream recording found in ${f}`).not.toContain('ondataavailable');
      }
    }
    expect(ROOM_P2P_PRIVACY_NOTICE.toLowerCase()).toContain('peer-to-peer');
    expect(ROOM_P2P_PRIVACY_NOTICE.toLowerCase()).toContain('ip address');
    expect(ROOM_P2P_PRIVACY_NOTICE.toLowerCase()).toContain('not recorded');
  });

  it('C-2 client helper: accepts coach state signals and rejects non-coach state signals', () => {
    expect(acceptControlSignal({ fromPeerId: 'coach-1', kind: 'state' }, 'coach-1')).toBe(true);
    expect(acceptControlSignal({ fromPeerId: 'ath-2', kind: 'state' }, 'coach-1')).toBe(false);
    expect(acceptControlSignal({ fromPeerId: 'ath-2', kind: 'state' }, null)).toBe(false);
    expect(acceptControlSignal({ fromPeerId: 'ath-2', kind: 'ice' }, 'coach-1')).toBe(true);
  });

  it('T-GRP8-20 & T-GRP8-21: /coach/elijah profile and first-cohort template match exact spec defaults & public business contact', () => {
    expect(COACH_ELIJAH_PROFILE.name).toBe('Elijah Bonds');
    expect(COACH_ELIJAH_PROFILE.contact.line).toBe(PUBLIC_BUSINESS_CONTACT.line);
    expect(PUBLIC_BUSINESS_CONTACT.line).toContain('18543 Devonshire St #2012, Northridge, CA 91324');
    expect(PUBLIC_BUSINESS_CONTACT.line).toContain('(424) 415-8330');
    expect(PUBLIC_BUSINESS_CONTACT.line).toContain('FinalEvolution.us@gmail.com');

    const tpl = firstCohortTemplate({});
    expect(tpl.minSeats).toBe(6);
    expect(tpl.maxSeats).toBe(8);
    expect(tpl.weeks).toBe(8);
    expect(tpl.sessionsPerWeek).toBe(2);
    expect(tpl.dropInCents).toBe(6500);
    expect(tpl.packageCents).toBe(40000);
    expect(tpl.ageRule).toBe('Adults 18+ only');
  });

  it('T-GRP8-22: zero forbidden brand/person names or banned clinical/vertical-inch copy in new files', () => {
    const banned = [
      /\bDSTRKT\b/i,
      /\bPaul Fabritz\b/i,
      /\bFMS\b/,
      /\bSFMA\b/,
      /\bNASM\b/,
      /\bEXOS\b/,
      /\bNintendo\b/i,
      /\bPok[eé]mon\b/i,
      /\bAnimal Crossing\b/i,
      /\bPlayStation\b/i,
      /\bXbox\b/i,
      /\bGranada\b/i,
      /\b818\b/,
      /\bComing soon\b/i,
      /\bTBD\b/,
    ];
    const dirs = [
      join(APP_ROOT, 'lib/group-sessions-8'),
      join(APP_ROOT, 'components/group-sessions-8'),
      join(APP_ROOT, 'app/coach/elijah'),
      join(APP_ROOT, 'app/groups/online'),
    ];
    for (const d of dirs) {
      for (const f of walkFiles(d)) {
        const text = readFileSync(f, 'utf8');
        for (const rx of banned) {
          expect(text, `Banned term ${rx} in ${f}`).not.toMatch(rx);
        }
      }
    }
  });
});
