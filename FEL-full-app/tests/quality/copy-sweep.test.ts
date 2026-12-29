// QUALITY-PLAN Q11: system talk is off the player's pages. Each line the sweep replaced stays replaced.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '..', '..');
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8');

const SWEPT: ReadonlyArray<[file: string, gone: string, now: string]> = [
  ['app/creator/athlete/_components/athlete-creator.tsx', 'schema layer is in place', 'This part of the creator is not ready yet.'],
  ['components/cards-view.tsx', 'Server-authoritative wallet', 'Cards made by FEL. Your balance is kept on our side, not on this device.'],
  ['components/shop-view.tsx', 'Server-authoritative wallet', 'Cards made by FEL. Your balance is kept on our side, not on this device.'],
  ['components/shop-view.tsx', 'RECENT LEDGER', 'RECENT ACTIVITY'],
  ['components/games/end-screen/end-screen.tsx', 'No rewards recorded for this run.', 'No rewards from this run.'],
  ['app/not-found.tsx', 'Route lost', 'Page not found'],
  ['app/not-found.tsx', 'THIS LANE IS CLOSED', 'WE CAN&apos;T FIND THAT PAGE'],
  ['app/not-found.tsx', 'does not resolve anymore', 'Nothing you were doing is lost.'],
  ['app/not-found.tsx', 'stale link', 'Tell us about a broken link.'],
  ['app/not-found.tsx', 'guest dunk session', 'Try a dunk session, no account needed.'],
  ['app/not-found.tsx', 'main mode list', 'Pick from every game.'],
];

describe('the copy sweep', () => {
  for (const [file, gone, now] of SWEPT) {
    it(`${file}: "${gone}" is gone`, () => {
      const s = read(file);
      expect(s).not.toContain(gone);
      expect(s).toContain(now);
    });
  }
  it('Lab Credits and PRQ are spelled out where first met: the Wallet\'s earn rows and the top bar\'s ring', () => {
    expect(read('app/wallet/page.tsx')).toContain('?? 0} Lab Credits`');
    expect(read('app/wallet/page.tsx')).not.toMatch(/\?\? 0\} LC`/);
    expect(read('components/shell/status-rail.tsx')).toContain("t('shell.rail.prqScore'");
    expect(read('messages/en/shell.json')).toContain('"prq": "PRQ: your readiness score"');
  });
  it('grades were not softened: the grade code is not touched by the sweep (owner: "An F is an F")', () => {
    for (const [file] of SWEPT) expect(file).not.toMatch(/grade/i);
  });
});
