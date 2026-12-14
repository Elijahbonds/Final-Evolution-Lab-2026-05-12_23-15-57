// lane/hoops-sound: the booth's director — the call each bucket earns, Side by Side and the bracket, the hook for the powers lane,
// and the promise of the brief: no line again inside N possessions.
import { describe, expect, it } from 'vitest';
import { PBP_NO_REPEAT_POSS, PlayByPlay, playOf } from './PlayByPlay';

const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

describe('PlayByPlay', () => {
  it('the open: the run, Side by Side, or the bracket round; once; 3-Point has none', () => {
    const a = new PlayByPlay({ mode: 'ones' });
    expect(a.tip()!.event).toBe('tip.ones'); expect(a.tip()).toBeNull();
    expect(new PlayByPlay({ mode: 'threes' }).tip()!.event).toBe('tip.threes');
    expect(new PlayByPlay({ mode: 'ones', sbs: true }).tip()!.event).toBe('tip.sbs');
    expect(new PlayByPlay({ mode: 'ones', cup: 'final', sbs: true }).tip()!.event).toBe('cup.final');
    expect(new PlayByPlay({ mode: 'three' }).tip()).toBeNull();
  });

  it('what a bucket means: the first, the lead, the tie, the cut, the run, the extension; the winner is left to the result', () => {
    const p = new PlayByPlay({ mode: 'ones', noRepeatPoss: 0 });
    let t = 0; const at = (us: number, them: number) => p.score(us, them, (t += 5), 11)?.event ?? null;
    expect(at(0, 0)).toBeNull();            // the first read is the baseline
    expect(at(0, 1)).toBe('first');
    expect(at(1, 1)).toBe('tie');
    expect(at(2, 1)).toBe('lead');
    expect(at(2, 2)).toBe('tie');
    expect(at(2, 3)).toBe('lead');
    expect(at(2, 4)).toBe('run');           // three unanswered
    expect(at(2, 5)).toBeNull();
    expect(at(2, 6)).toBe('run');           // five unanswered
    expect(at(2, 7)).toBe('extend');        // up five
    expect(at(2, 8)).toBeNull();
    expect(at(3, 8)).toBeNull();
    expect(at(4, 8)).toBeNull();
    expect(at(5, 8)).toBe('run');           // three back
    expect(at(6, 8)).toBe('cut');           // was down six, now within two
    expect(at(6, 11)).toBeNull();           // the winning bucket: the result says it
    expect(p.final('loss')!.event).toBe('final.loss');
    expect(p.final('loss')).toBeNull();     // once
  });

  it('the result picks its story: comeback, blowout, wire to wire, close', () => {
    const run = (path: [number, number][], r: 'win' | 'loss' = 'win') => {
      const p = new PlayByPlay({ mode: 'ones', noRepeatPoss: 0 }); let t = 0;
      for (const [u, th] of path) p.score(u, th, (t += 5), 11);
      return p.final(r)!.event;
    };
    expect(run([[0, 0], [0, 5], [11, 9]])).toBe('final.win.comeback');
    expect(run([[0, 0], [11, 2]])).toBe('final.win.blowout');
    expect(run([[0, 0], [1, 0], [5, 4], [11, 7]])).toBe('final.win.wire');
    expect(run([[0, 0], [0, 2], [11, 10]])).toBe('final.win.close');
    expect(run([[0, 0], [0, 2], [9, 11]], 'loss')).toBe('final.loss.close');
  });

  it('Side by Side: player one and player two, no plays called (the MC has them), the result names the winner by seat', () => {
    const p = new PlayByPlay({ mode: 'ones', sbs: true, noRepeatPoss: 0 });
    p.score(0, 0, 0, 11);
    const c = p.score(0, 1, 5, 11)!;
    expect(c.event).toBe('first'); expect(c.side).toBe('p2');
    expect(p.hear('game.dunk', [], 10)).toBeNull();
    expect(p.hear('momentum.hot', [], 12)).toBeNull();
    expect(p.final('win')!.side).toBe('p1');
  });

  it('the bracket: a win in FINAL FORM is the title, earlier rounds advance, a loss is out', () => {
    expect(new PlayByPlay({ mode: 'ones', cup: 'final' }).final('win')!.event).toBe('cup.champion');
    expect(new PlayByPlay({ mode: 'ones', cup: 'first' }).final('win')!.event).toBe('cup.advance');
    expect(new PlayByPlay({ mode: 'threes', cup: 'evolved' }).final('loss')!.event).toBe('cup.out');
  });

  it('plays: the mic moments map to the play calls, which are play calls (heard only once rendered)', () => {
    expect(playOf('game.poster')).toEqual({ event: 'make.poster', side: 'us' });
    expect(playOf('game.rival.make')).toEqual({ event: 'make', side: 'them' });
    expect(playOf('game.point')).toBeNull();
    const c = new PlayByPlay({ mode: 'ones' }).hear('game.steal', [], 1)!;
    expect(c.event).toBe('steal'); expect(c.context).toBe(false);
    const g = new PlayByPlay({ mode: 'ones' }).hear('game.point', ['side:them'], 1)!;
    expect(g.event).toBe('point'); expect(g.side).toBe('them'); expect(g.context).toBe(true);
  });

  it('THE HOOK for hoops-powers: evolutions and the rule card, typed; Side by Side skips the evolutions but reads the card', () => {
    const p = new PlayByPlay({ mode: 'ones' });
    expect(p.power({ kind: 'evo.on', side: 'us', power: 'fastTwitch' }, 1)!.event).toBe('evo.on');
    expect(p.power({ kind: 'evo.knocked', side: 'them' }, 2)!.priority).toBe(2);
    expect(p.power({ kind: 'rule.card', card: 'any' }, 3)!.event).toBe('rule.card');
    const s = new PlayByPlay({ mode: 'ones', sbs: true });
    expect(s.power({ kind: 'evo.ready', side: 'us' }, 1)).toBeNull();
    expect(s.power({ kind: 'rule.card' }, 1)).not.toBeNull();
  });

  it(`no line twice inside ${PBP_NO_REPEAT_POSS} possessions, over many long simulated games on one device`, () => {
    let recent: string[] = [];
    for (let game = 0; game < 6; game++) {
      const rnd = seeded(77 + game);
      const p = new PlayByPlay({ mode: game % 2 ? 'threes' : 'ones', noRepeatPoss: PBP_NO_REPEAT_POSS, rnd, recent });
      const lastPoss = new Map<string, number>();
      const check = (c: ReturnType<PlayByPlay['tip']>) => {
        if (!c) return;
        const prev = lastPoss.get(c.lineId);
        if (prev !== undefined) expect(p.possessions - prev, `${c.lineId} again`).toBeGreaterThanOrEqual(PBP_NO_REPEAT_POSS);
        lastPoss.set(c.lineId, p.possessions);
      };
      check(p.tip());
      let us = 0, them = 0, t = 0;
      p.score(0, 0, t, 21);
      const plays = ['game.make', 'game.three', 'game.layup', 'game.dunk', 'game.steal', 'game.block', 'game.miss', 'game.stolen', 'game.rival.make', 'game.ankles'];
      while (us < 21 && them < 21) {
        t += 4;
        const m = plays[Math.floor(rnd() * plays.length)];
        check(p.hear(m, [], t));
        if (m === 'game.rival.make' || (m === 'game.miss' && rnd() < 0.5)) them += rnd() < 0.3 ? 2 : 1;
        else if (m.startsWith('game.make') || ['game.three', 'game.layup', 'game.dunk', 'game.ankles'].includes(m)) us += m === 'game.three' ? 2 : 1;
        if (rnd() < 0.15) check(p.hear('game.point', [], t));
        check(p.score(us, them, t + 0.5, 21));
      }
      check(p.final(us > them ? 'win' : 'loss'));
      // within a game the window holds; across games the device memory carries the last ones forward
      recent = [...recent, ...p.history].slice(-80);
    }
    expect(recent.length).toBeGreaterThan(40);
  });

  it('the device memory: a line said last run is not the first choice this run', () => {
    const first = new PlayByPlay({ mode: 'ones', rnd: () => 0 }).tip()!;
    const next = new PlayByPlay({ mode: 'ones', rnd: () => 0, recent: [first.lineId] }).tip()!;
    expect(next.lineId).not.toBe(first.lineId);
  });
});
