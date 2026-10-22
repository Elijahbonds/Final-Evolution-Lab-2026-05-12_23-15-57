import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// HONEST-CLAIM (SCREENS-OPT tip 3). /try is a guest run that is saved nowhere: signup only links the
// guest session to the new account for the funnel (app/api/signup/route.ts), no score crosses over.
// So nothing /try renders may promise to save this run or this score. Source scan, like
// claim-not-block.test.ts, because the copy is static JSX and a render needs the whole Babylon stage.
const read = (rel: string) => readFileSync(path.resolve(__dirname, '../..', rel), 'utf8');

/** The source with comments removed, so a code note about saving is not mistaken for rendered copy. */
function rendered(src: string): string {
  return src
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')    // JSX comments
    .replace(/\/\*[\s\S]*?\*\//g, '')        // block comments
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');  // line comments (not the // in a URL)
}

// Every file whose copy a signed-out visitor can see on /try.
const TRY_FILES = [
  'app/try/page.tsx',
  'components/games/guest-dunk-shell.tsx',
  'components/games/dunk-babylon.tsx',
  'components/games/boot-splash.tsx',
];

const SAVE_PROMISE = /save (this|my) (run|score)/i;

describe('HONEST-CLAIM: /try promises only what really happens', () => {
  it.each(TRY_FILES)('%s renders 0 strings that promise to save this run or score', (rel) => {
    expect(rendered(read(rel))).not.toMatch(SAVE_PROMISE);
  });

  it('the scan sees the old copy when it is there (control)', () => {
    expect(rendered('<button>CLAIM YOUR ATHLETE — SAVE THIS RUN</button>')).toMatch(SAVE_PROMISE);
    expect(rendered('<p>Save this run, earn XP</p>')).toMatch(SAVE_PROMISE);
    expect(rendered('// the old copy said save this run\n<p>Make your athlete</p>')).not.toMatch(SAVE_PROMISE);
  });

  const shell = rendered(read('components/games/guest-dunk-shell.tsx'));

  it('the claim button and the sheet use the honest wording', () => {
    expect(shell).toMatch(/<Flame className="h-4 w-4" \/> MAKE YOUR ATHLETE\s*</);
    expect(shell).toMatch(/aria-label="Make your athlete"/);
    expect(shell).toMatch(/>Make your athlete</);
    expect(shell).toMatch(/Create an account to save future scores/);
    expect(shell).not.toMatch(/Claim your athlete/i);
  });

  it('the sheet still says sign-up opens in a new tab and the contest stays', () => {
    expect(shell).toMatch(/Sign-up opens in a new tab — your contest stays right here\./);
  });

  it('no guest-save copy or flag ships before the GuestSave table exists', () => {
    expect(shell).not.toMatch(/GUEST_SAVE_ENABLED/);
    expect(shell).not.toMatch(/Save your \{?score/i);
  });
});
