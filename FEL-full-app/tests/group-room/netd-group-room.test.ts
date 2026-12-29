// The group-session room of eight (server/netd/src/groupRoomRules.ts, lib/group-sessions/room8.ts). Ships OFF.
// With both switches off nothing changes: a normal party is six. On, a party asked for as a group room holds eight and a
// normal party on the same server still holds six.
import { readFileSync } from 'node:fs';
import { join as pathJoin } from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  GROUP_ROOM_SEATS, GROUP_ROOM_KIND, GROUP_ROOM_FEATURE, groupRoomOn, asksGroupRoom, groupRoomMaxFor, withGroupRoomFeature,
} from '../../server/netd/src/groupRoomRules';
import { PARTY_MAX, PARTY_MAX_FIVE, PARTY_FEATURES, partyMaxFor } from '../../server/netd/src/partyRules';
import { createParty, connect, stateFor, partyMax, inviteOnly, rights, type Party, type Claims } from '../../server/netd/src/party';
import { groupRoomEnabled, openGroupRoom, isGroupRoom, serverHasGroupRoom } from '@/lib/group-sessions/room8';
import { applyFrame, EMPTY_PARTY, partyCap } from '@/lib/party/social/state';

const T0 = 3_000_000;
let n = 0;
const rand = () => `g${(++n).toString(36)}`;
const adult = (name: string): Claims => ({ uid: `uid-${name}`, pub: `pub-${name}`, name, adult: true });
const teen = (name: string): Claims => ({ uid: `uid-${name}`, pub: `pub-${name}`, name, adult: false });
const fill = (p: Party, count: number) => {
  const out: string[] = [];
  for (let i = 0; i < count; i++) { const r = connect(p, { claims: adult(`a${i}`) }, T0, rand); if (!r.ok) throw new Error(`${i}: ${r.reason}`); out.push(r.member.peer); }
  return out;
};
const src = (rel: string) => readFileSync(pathJoin(process.cwd(), rel), 'utf8');

describe('the switch', () => {
  it('netd: only exactly "1" is on; unset and "0" are off', () => {
    for (const raw of [undefined, '', '0', 'true', 'on', ' 1', '2']) expect(groupRoomOn(raw), String(raw)).toBe(false);
    expect(groupRoomOn('1')).toBe(true);
  });
  it('the app: only exactly "1" is on; unset and "0" are off', () => {
    for (const raw of [undefined, '', '0', 'true', 'yes']) expect(groupRoomEnabled(raw), String(raw)).toBe(false);
    expect(groupRoomEnabled('1')).toBe(true);
  });
  it('both ship "0" in .env.example', () => {
    const env = src('.env.example');
    expect(env).toContain('NETD_GROUP_ROOM_ON="0"');
    expect(env).toContain('NEXT_PUBLIC_GROUP_ROOM_ON="0"');
  });
});

describe('with the switch OFF nothing changes', () => {
  it('a hello that asks for the room gets the party it would have had', () => {
    for (const otherwise of [PARTY_MAX, 7, PARTY_MAX_FIVE]) {
      expect(groupRoomMaxFor(GROUP_ROOM_KIND, false, otherwise)).toBe(otherwise);
      expect(groupRoomMaxFor(undefined, false, otherwise)).toBe(otherwise);
    }
    expect(groupRoomMaxFor(GROUP_ROOM_KIND, false, partyMaxFor(undefined, false))).toBe(6);
  });
  it('the features are the same array, unmarked', () => {
    const f = [...PARTY_FEATURES];
    expect(withGroupRoomFeature(f, false)).toBe(f);
    expect(f).not.toContain(GROUP_ROOM_FEATURE);
  });
  it('a normal party holds six and the seventh is refused', () => {
    const p = createParty('AAAAAA', T0, groupRoomMaxFor(GROUP_ROOM_KIND, false, partyMaxFor(undefined, false)));
    expect(p.max).toBeUndefined();
    fill(p, 6);
    expect(connect(p, { claims: adult('seventh') }, T0, rand)).toEqual({ ok: false, reason: 'full' });
  });
});

describe('with the switch ON', () => {
  it('eight is the number, and only the word "group" asks for it', () => {
    expect(GROUP_ROOM_SEATS).toBe(8);
    expect(asksGroupRoom('group')).toBe(true);
    for (const room of [undefined, null, true, 8, 'Group', 'party', '', ['group']]) expect(asksGroupRoom(room), String(room)).toBe(false);
  });
  it('a group room holds eight; the ninth is refused', () => {
    const p = createParty('BBBBBB', T0, groupRoomMaxFor('group', true, partyMaxFor(undefined, false)));
    expect(partyMax(p)).toBe(8);
    const peers = fill(p, 8);
    expect(new Set(peers).size).toBe(8);
    expect(connect(p, { claims: adult('ninth') }, T0, rand)).toEqual({ ok: false, reason: 'full' });
    expect(stateFor(p, peers[0]).max).toBe(8);
  });
  it('a normal party on the same server still holds six', () => {
    const cap = groupRoomMaxFor(undefined, true, partyMaxFor(undefined, false));
    expect(cap).toBe(PARTY_MAX);
    const p = createParty('CCCCCC', T0, cap);
    fill(p, 6);
    expect(connect(p, { claims: adult('seventh') }, T0, rand)).toEqual({ ok: false, reason: 'full' });
    expect(stateFor(p, [...p.members.keys()][0]).max).toBe(6);
  });
  it('a group room is eight even where normal parties are ten, and asking for a size does not make one', () => {
    expect(groupRoomMaxFor('group', true, 10)).toBe(8);
    expect(groupRoomMaxFor(undefined, true, partyMaxFor(8, false))).toBe(6);
    expect(groupRoomMaxFor(undefined, true, partyMaxFor(8, true))).toBe(6);
  });
  it('the features carry the mark', () => {
    expect(withGroupRoomFeature([...PARTY_FEATURES], true)).toEqual([...PARTY_FEATURES, GROUP_ROOM_FEATURE]);
    expect(GROUP_ROOM_FEATURE).toMatch(/^[a-z0-9]{1,16}$/);   // the app's reducer keeps only marks of this shape
  });
  it('the teen rules are the party\'s own at eight: a room a teen is in is invite-only, and the teen has no voice or typed words', () => {
    const p = createParty('DDDDDD', T0, 8);
    const first = connect(p, { claims: teen('t') }, T0, rand);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(inviteOnly(p)).toBe(true);
    expect(rights(first.member)).toEqual({ text: false, voice: false });
  });
});

describe('the server shell and the app', () => {
  it('partyServer reads NETD_GROUP_ROOM_ON and wraps the old cap, not replaces it', () => {
    const s = src('server/netd/src/partyServer.ts');
    expect(s).toContain('groupRoomOn(process.env.NETD_GROUP_ROOM_ON)');
    expect(s).toContain('groupRoomMaxFor(msg.room, groupOn(), partyMaxFor(msg.size, fiveOn(), limitsFromEnv(process.env).partyMax))');
  });
  it('openGroupRoom: off makes a normal party, on asks for the room', () => {
    const calls: string[] = [];
    const client = { create: (name: string) => { calls.push(`create:${name}`); }, createGroupRoom: (name: string) => { calls.push(`group:${name}`); } };
    openGroupRoom(client, 'Coach', false);
    openGroupRoom(client, 'Coach', true);
    openGroupRoom(client, 'Coach');   // the shipped default
    expect(calls).toEqual(['create:Coach', 'group:Coach', 'create:Coach']);
  });
  it('the party client sends the word only for a group room', () => {
    const s = src('lib/party/social/client.ts');
    expect(s).toContain("createGroupRoom(name: string): void { this.open({ create: true, room: 'group' }, name, null); }");
    expect(s).toContain('if (this.target!.room) hello.room = this.target!.room;');
  });
  it('the party client opens a session\'s room through the switch', () => {
    expect(src('lib/party/social/client.ts')).toContain('createSessionRoom(name: string): void { openGroupRoom(this, name); }');
  });
  it('the app knows what it got from the server, not from its own switch', () => {
    expect(isGroupRoom({})).toBe(false);
    expect(isGroupRoom({ max: 8 })).toBe(true);
    expect(isGroupRoom({ max: 10 })).toBe(false);
    expect(serverHasGroupRoom(['party1', 'party2'])).toBe(false);
    expect(serverHasGroupRoom(['party1', GROUP_ROOM_FEATURE])).toBe(true);
    const live = applyFrame({ ...EMPTY_PARTY }, { t: 'p_state', code: 'BBBBBB', you: 'p1', host: 'p1', max: 8, members: [], knocking: [] }, new Set(), T0);
    expect(partyCap(live)).toBe(8);
    expect(isGroupRoom(live)).toBe(true);
  });
});
