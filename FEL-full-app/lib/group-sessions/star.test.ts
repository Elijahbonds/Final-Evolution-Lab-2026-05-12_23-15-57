// GROUP-SESSIONS (2026-12-27): the star of links. The real sessions run over it with fake links (two ends in memory);
// what a link is, is lib/coach/live/link.ts LiveLink, whose shape is checked here at compile time.
import { describe, expect, it } from 'vitest';
import type { LiveLink } from '@/lib/coach/live/link';
import { AthleteSession } from './athlete';
import { CoachSession } from './coach';
import { AthleteStar, CoachStar, type GroupLink, type GroupLinkEvents, type OpenLink } from './star';
import { SHORT_SESSION as T } from './templates/short';
import { COACH } from './transport';
import { encodeCtl, encodePose } from './wire';
import { simPose } from './sim';

// LiveLink's sendCtl, sendPose, close and setVideo are the shape a group link needs. Real LiveLinks: liveStar.test.ts.
const fits = (l: LiveLink): GroupLink => l;
void fits;

/** Two-ended links in memory. A message is delivered on the next pump, as a data channel delivers after the send returns. */
function net() {
  const ends = new Map<string, GroupLinkEvents>();
  const queue: (() => void)[] = [];
  const mode = new Map<string, 'direct' | 'relay'>();
  const sent = { ctl: [] as string[], pose: [] as string[], relayPose: 0 };
  const key = (a: string, b: string) => `${a}>${b}`;
  const open = (owner: string): OpenLink => (peer, ev) => {
    ends.set(key(owner, peer), ev);
    if (ends.has(key(peer, owner))) queue.push(() => { ends.get(key(owner, peer))?.onPeer(true); ends.get(key(peer, owner))?.onPeer(true); });
    return {
      sendCtl: (m: never) => { sent.ctl.push(key(owner, peer)); queue.push(() => ends.get(key(peer, owner))?.onCtl(JSON.parse(JSON.stringify(m)))); return true; },
      sendPose: (buf, relayDue) => {
        const how = mode.get(owner) ?? 'direct';
        if (how === 'relay' && !relayDue) return 'dropped';
        if (how === 'relay') sent.relayPose++;
        sent.pose.push(key(owner, peer));
        queue.push(() => ends.get(key(peer, owner))?.onPose(buf));
        return how;
      },
      close: () => { ends.delete(key(owner, peer)); queue.push(() => ends.get(key(peer, owner))?.onPeer(false)); },
    };
  };
  const pump = () => { for (let i = 0; i < 10_000 && queue.length; i++) queue.shift()!(); };
  return { open, pump, mode, sent };
}

const NAMES = { a1: 'Ari', a2: 'Bo', a3: 'Cam' };
function session() {
  const n = net();
  let t = 0;
  const now = () => t;
  const star = new CoachStar(n.open(COACH));
  const coach = new CoachSession({ template: T, mode: 'graded', bests: {}, invited: NAMES, port: star, now });
  const phones = new Map(Object.keys(NAMES).map((id) => {
    const port = new AthleteStar(id, n.open(id), now);
    return [id, { port, s: new AthleteSession({ template: T, port, now }) }] as const;
  }));
  for (const id of Object.keys(NAMES)) star.add(id);
  const to = (ms: number) => { while (t < ms) { t = Math.min(ms, t + 50); coach.tick(); for (const p of phones.values()) p.s.tick(); n.pump(); } };
  n.pump(); to(200); coach.start(); to(400);
  return { n, star, coach, phones, to, now };
}

describe('the star of links', () => {
  it('a whole session start runs over it: every phone is seated, on the coach\'s clock, and its counts reach the board', () => {
    const x = session();
    expect(x.coach.view().tiles.map((t) => [t.athleteId, t.here])).toEqual([['a1', true], ['a2', true], ['a3', true]]);
    x.to(12_000);
    for (const p of x.phones.values()) { expect(p.s.view().phase).toBe('live'); expect(Math.abs(p.s.elapsed() - x.coach.view().elapsedMs)).toBeLessThan(60); }
    const a1 = x.phones.get('a1')!.s;
    for (let i = 0; i < 3; i++) a1.rep({ read: true, faults: [] });
    a1.rep({ read: true, faults: ['kneeValgus'] });
    x.to(13_500);
    expect(x.coach.view().tiles[0].tally).toEqual({ reps: 4, clean: 3, unread: 0 });
    expect(x.phones.get('a2')!.s.view().board.find((r) => r.name === 'Ari')).toMatchObject({ reps: 4, clean: 3 });   // the board, from the coach
  });

  it('IT IS A STAR: every link has the coach at one end; a phone\'s message "to" another athlete goes to the coach and nowhere else', () => {
    const x = session();
    x.phones.get('a1')!.port.sendCtl('a2', encodeCtl({ t: 'rx', k: 'fire' }));
    x.phones.get('a1')!.port.sendPose('a2', encodePose(simPose('squat', 0.3, 1), 1, x.now()));
    x.n.pump();
    for (const k of [...x.n.sent.ctl, ...x.n.sent.pose]) expect(k.split('>').includes(COACH), k).toBe(true);
    // the coach's page has no way to send a pose at all
    const before = x.n.sent.pose.length;
    x.star.sendPose();
    expect(x.n.sent.pose.length).toBe(before);
    expect(x.star.athletes).toEqual(['a1', 'a2', 'a3']);
  });

  it('only the athletes the coach opened a link for exist; a link taken away reads as that athlete gone, seat kept', () => {
    const x = session();
    x.star.add(COACH); x.star.add('a1');                    // neither makes a second link
    expect(x.star.athletes).toHaveLength(3);
    x.star.remove('a2'); x.n.pump(); x.to(1_000);
    expect(x.coach.view().tiles.map((t) => t.here)).toEqual([true, false, true]);
    expect(x.phones.get('a2')!.s.view().coachHere).toBe(false);
  });

  it('through the relay a phone sends pose at the relay\'s own 8 a second, the rest dropped; direct, every frame goes', () => {
    const x = session();
    const port = x.phones.get('a3')!.port;
    const frame = encodePose(simPose('squat', 0.2, 1), 1, 0);
    const base = x.n.sent.pose.length;
    for (let i = 0; i < 40; i++) { x.to(x.now() + 50); port.sendPose(COACH, frame); }     // two seconds at 20 a second
    expect(x.n.sent.pose.length - base).toBe(40);
    x.n.mode.set('a3', 'relay');
    for (let i = 0; i < 40; i++) { x.to(x.now() + 50); port.sendPose(COACH, frame); }
    expect(x.n.sent.relayPose).toBeGreaterThanOrEqual(13);
    expect(x.n.sent.relayPose).toBeLessThanOrEqual(17);
  });

  it('VIDEO: the coach\'s end of the star has no call that sends a picture or takes a stream in; an athlete\'s end has one link to put its own on', () => {
    const x = session();
    for (const k of ['setVideo', 'setVideoQuality', 'sendVideo', 'forward', 'addStream', 'addTrack']) expect(k in x.star, k).toBe(false);
    expect(x.star.streamOf('a1')).toBeNull();                 // nothing arrives until that athlete sends, and it is read-only here
    expect(typeof x.phones.get('a1')!.port.setVideo).toBe('function');
    x.phones.get('a1')!.port.setVideo(null);                  // a link with no video (these fakes) takes the call and does nothing
  });

  it('text that is not a message never reaches a link', () => {
    const x = session();
    const n = x.n.sent.ctl.length;
    x.phones.get('a1')!.port.sendCtl(COACH, 'not json');
    x.star.sendCtl('a1', 'x'.repeat(9000));
    x.star.sendCtl('nobody', encodeCtl({ t: 'hz', hz: 10 }));
    expect(x.n.sent.ctl.length).toBe(n);
  });
});
