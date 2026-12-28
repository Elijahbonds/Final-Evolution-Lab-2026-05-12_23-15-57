// ONE PAGE FRAME (docs/QUALITY-PLAN.md Q1; guard pattern: components/games/tv-hud/migration.scan.test.ts).
// Every page-level title is the kit's: <Title> / <PageHeader> / <HeroHeader> (components/ui/fel). A raw <h1> anywhere else
// in app/, components/ or lib/ fails, unless its file is on the list below with its reason. THE LIST ONLY SHRINKS: an entry
// whose file no longer has a raw <h1> fails too, so a migrated file cannot stay excused.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { TITLE_CLASS } from './title';
import { TYPE } from '@/lib/design/type';

const ROOT = join(__dirname, '..', '..', '..');

/** file → why its <h1> is not the kit's yet. Remove the entry when the file is migrated. */
export const RAW_TITLE_ALLOWED: Record<string, string> = {
  'app/train/combine/page.tsx': "pinned word for word by tests/every-screen/phase4.test.tsx (the '← Train' header); it is TYPE.heading written out, so it already looks like a sheet title",
  'components/auth-form.tsx': 'pinned word for word by tests/every-screen/phase6.test.tsx (sign-in and sign-up sizes); it is 30 px, the page title size',
  'components/ladder-view.tsx': 'pinned word for word by tests/screen-fixes/visual-pass-3.test.tsx (the /ladder header at 390 px)',
  'app/privacy/page.tsx': 'not JSX: a markdown-to-HTML replace of the policy text, styled by the legal page',
  'components/closet-view.tsx': 'the Closet lane owns this file (2026-12-26 outfits work); migrate when that lane lands',
  'components/reliability/global-error-boundary.tsx': 'the root crash screen renders its own <html> with no stylesheet, so it is inline-styled on purpose',
  'components/controller-link/host-stage.tsx': 'the TV stage of a running game (10-foot type), phase 3 of the plan',
  'components/nexus-studio/studio-app.tsx': 'Nexus Studio is a tool with its own chrome, held and unlinked',
  'components/studio/studio-shell.tsx': 'the old Cell studio shell, a tool with its own chrome',
  'components/games/acting-game.tsx': 'an older 2D game host; in-game screens are phase 3 of the plan',
  'components/games/irl-game.tsx': 'an older 2D game host; in-game screens are phase 3 of the plan',
  'components/games/place-loading-card.tsx': "a game's loading card over the scene; in-game screens are phase 3",
  'components/games/boot-splash.tsx': "every mode's start card. The owner switched the one start card on (ui.oneStartCard, 2026-12-26); the card still draws its own title, and in-game screens are phase 3",
  'lib/babylon/error-boundary.tsx': 'the 3D scene error card inside a game canvas; in-game screens are phase 3',
  'app/dev/rig/_components/rig-harness.tsx': 'developer harness, unlisted',
  'app/dev/anim/_components/anim-harness-client.tsx': 'developer harness, unlisted',
  'components/dev/controller-link-harness.tsx': 'developer harness, unlisted',
  'components/dev/pose-recorder/pose-recorder.tsx': 'developer harness, unlisted',
};

function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    if (e === 'node_modules' || e === 'api') continue;
    const p = join(dir, e);
    if (statSync(p).isDirectory()) { walk(p, out); continue; }
    if (/\.tsx$/.test(e) && !/\.test\.tsx$/.test(e)) out.push(p);
  }
  return out;
}

/** A raw <h1 in code (a comment that says "<h1>" is not one). */
export const rawTitles = (src: string): number =>
  src.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l) && /<h1[\s>]/.test(l)).length;

const KIT = 'components/ui/fel/';
const files = ['app', 'components', 'lib'].flatMap((d) => walk(join(ROOT, d))).map((f) => relative(ROOT, f));
const raw = files.filter((f) => !f.startsWith(KIT) && rawTitles(readFileSync(join(ROOT, f), 'utf8')) > 0);

describe('one page frame: every page title is the kit\'s', () => {
  it('the scan sees a hand-made title and passes a kit one (controls)', () => {
    expect(rawTitles('<main>\n  <h1 className="text-3xl font-black">Shop</h1>\n</main>')).toBe(1);
    expect(rawTitles('<main>\n  <h1>Shop</h1>\n</main>')).toBe(1);
    expect(rawTitles('<main>\n  <Title>Shop</Title>\n  // was <h1 className="x">\n</main>')).toBe(0);
  });

  it('no raw <h1> outside the kit, except the listed files', () => {
    expect(raw.filter((f) => !(f in RAW_TITLE_ALLOWED))).toEqual([]);
  });

  it('the list only shrinks: every listed file still has a raw <h1>', () => {
    expect(Object.keys(RAW_TITLE_ALLOWED).filter((f) => !raw.includes(f))).toEqual([]);
  });

  it('the list is at most its 2026-12-26 size (18)', () => {
    expect(Object.keys(RAW_TITLE_ALLOWED).length).toBeLessThanOrEqual(18);
  });

  it('there are three title looks, each a role of the type scale, each white', () => {
    expect(Object.keys(TITLE_CLASS)).toEqual(['hero', 'page', 'sheet']);
    expect(TITLE_CLASS.hero).toBe(`${TYPE.display} text-white`);
    expect(TITLE_CLASS.page).toBe(`${TYPE.title} text-white`);
    expect(TITLE_CLASS.sheet).toBe(`${TYPE.heading} text-white`);
  });

  it('the kit titles are in use: at least 100 files draw their title with <Title> or <PageHeader>', () => {
    const using = files.filter((f) => /<(Title|PageHeader)\b/.test(readFileSync(join(ROOT, f), 'utf8')));
    expect(using.length).toBeGreaterThanOrEqual(100);
  });
});
