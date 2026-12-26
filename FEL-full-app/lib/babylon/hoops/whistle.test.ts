// lane/rig-bar-whistle: the whistle stops the play (hoops/whistle).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { AIR_STEP_MS, AIR_WAIT_MS, Whistle } from './whistle';

/** A mode's clock in small: timers that die with their possession. */
function game(on = true) {
  let token = 1, now = 0; const timers: { at: number; tok: number; fn: () => void }[] = [];
  const later = (ms: number, fn: () => void): void => { timers.push({ at: now + ms, tok: token, fn }); };
  const run = (ms: number): void => { for (const end = now + ms; now < end;) { now += 10; for (const t of timers.splice(0)) if (t.at > now) timers.push(t); else if (t.tok === token) t.fn(); } };
  return { w: new Whistle(() => token, () => on), later, run, hand: () => { token++; }, at: () => now, token: () => token };
}

describe('the whistle stops the play', () => {
  it('nothing starts from the whistle to the hand-over, and the next possession is live', () => {
    const g = game(); expect(g.w.dead).toBe(false); g.w.handOver(900, 'me', g.later, () => false, g.hand);
    expect(g.w.dead).toBe(true); g.run(890); expect(g.w.dead).toBe(true); expect(g.token()).toBe(1); g.run(20); expect(g.token()).toBe(2); expect(g.w.dead).toBe(false);
  });
  it('a body in the air comes down first', () => {
    const g = game(); let air = true; g.w.handOver(900, 'foe', g.later, () => air, g.hand); g.run(1500); expect(g.token()).toBe(1); air = false; g.run(2 * AIR_STEP_MS); expect(g.token()).toBe(2);
  });
  it('nothing holds a possession for good', () => { const g = game(); g.w.handOver(900, 'me', g.later, () => true, g.hand); g.run(900 + AIR_WAIT_MS + 200); expect(g.token()).toBe(2); });
  it('the called team\'s basket does not count, the fouled team\'s does; a second whistle changes nothing', () => {
    const g = game(); g.w.blow('foe'); g.w.blow('me'); expect(g.w.waves('foe')).toBe(true); expect(g.w.waves('me')).toBe(false); g.hand(); expect(g.w.waves('foe')).toBe(false);
  });
  it('a possession that ends on its own takes the call with it', () => { const g = game(); let n = 0; g.w.handOver(900, 'me', g.later, () => false, () => { n++; }); g.hand(); g.run(3000); expect(n).toBe(0); });
  it('off: the hand-over comes at its time whatever is in the air, nothing is stopped and every basket counts', () => {
    const g = game(false); g.w.handOver(900, 'me', g.later, () => true, g.hand); expect(g.w.dead).toBe(false); expect(g.w.waves('me')).toBe(false); g.run(910); expect(g.token()).toBe(2);
  });
  it('both modes ask it wherever a shot starts, and every call that waits goes through it', () => {
    for (const f of ['OneVOneMode', 'ThreeVThreeMode']) {
      const s = readFileSync(path.resolve(__dirname, `../modes/${f}.ts`), 'utf8'), body = (name: string): string => s.slice(s.indexOf(`function ${name}(`), s.indexOf(`function ${name}(`) + 420);
      for (const n of ['startDunk', 'startFootwork', 'stripBall', 'handCheckFoul', ...(f === 'ThreeVThreeMode' ? ['teammateShoots'] : [])]) expect(body(n), `${f} ${n}`).toContain('if (whistle.dead) return');
      expect(s).toMatch(/if \(whistle\.dead\) shotBuffer\.clear\(\);[^\n]*\n\s*else\n\s*if \([^\n]*actionHeld > 0\.02 \|\| shotBuffer\.consume\(\)/);   // on its own line: the shot's own line is other guards' to read
      expect(s).toMatch(/if \(!whistle\.dead\)[^\n]*\n\s*\{ \/\/ H2e [^\n]*THE HOP STEP ON A DOUBLE TAP/);
      // a call from the book is never carried out by a bare timer while the ball is live
      expect(s.match(/[^a-zA-Z]later\(\d+, \(\) => \(call\.ball === 'me'/g) ?? [], f).toEqual([]);
    }
  });
});
