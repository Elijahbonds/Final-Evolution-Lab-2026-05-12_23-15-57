import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { appRoot, normalizeScope, scopeRejection, storedJobsStillSafe, validateSplit } from './locked';

// All 56 tracked paths containing "karate" at the time of the security review.
const KARATE_PATHS = [
  "FEL-full-app/app/play/karate-vs/_components/loader.tsx",
  "FEL-full-app/app/play/karate-vs/page.tsx",
  "FEL-full-app/app/play/karate/_components/loader.tsx",
  "FEL-full-app/app/play/karate/page.tsx",
  "FEL-full-app/components/games/karate-3d.tsx",
  "FEL-full-app/components/games/karate-babylon.tsx",
  "FEL-full-app/components/games/karate-game.tsx",
  "FEL-full-app/components/games/karate-versus-3d.tsx",
  "FEL-full-app/components/games/karate-versus-game.tsx",
  "FEL-full-app/components/games/karate-vs-babylon.tsx",
  "FEL-full-app/docs/concept-lock/karate-endless-defects.md",
  "FEL-full-app/docs/concept-lock/karate-endless-signoff.md",
  "FEL-full-app/docs/concept-lock/karate-endless.md",
  "FEL-full-app/docs/concept-lock/karate-vs-signoff.md",
  "FEL-full-app/docs/concept-lock/karate-vs.md",
  "FEL-full-app/docs/handoff/cloth-bar-film/5-karate-gi.jpg",
  "FEL-full-app/docs/handoff/karate-endless-lock-for-main.patch",
  "FEL-full-app/docs/shots/ref/karate-vs.jpg",
  "FEL-full-app/lib/babylon/anim/authored/karate.ts",
  "FEL-full-app/lib/babylon/modes/KarateEndlessMode.ts",
  "FEL-full-app/lib/babylon/modes/KarateVSMode.improve.test.ts",
  "FEL-full-app/lib/babylon/modes/KarateVSMode.ts",
  "FEL-full-app/lib/babylon/modes/karate-vs-staked-pro.test.ts",
  "FEL-full-app/lib/babylon/visual/magicFx/karateLocked.test.ts",
  "FEL-full-app/lib/feel/cores/karate-constants.ts",
  "FEL-full-app/lib/feel/cores/karate-skin.ts",
  "FEL-full-app/lib/feel/karate-endless-economy.ts",
  "FEL-full-app/public/backdrops/karate.jpg",
  "FEL-full-app/public/venues/karate-bg.jpg",
  "FEL-full-app/scripts/karate-clash-tests.ts",
  "FEL-full-app/scripts/karate-endless-economy-tests.ts",
  "FEL-full-app/scripts/karate-neo-tests.ts",
  "FEL-full-app/scripts/karate-skin-tests.ts",
  "_archive/root-twin/app/play/karate-vs/_components/loader.tsx",
  "_archive/root-twin/app/play/karate-vs/page.tsx",
  "_archive/root-twin/app/play/karate/_components/loader.tsx",
  "_archive/root-twin/app/play/karate/page.tsx",
  "_archive/root-twin/components/games/karate-3d.tsx",
  "_archive/root-twin/components/games/karate-babylon.tsx",
  "_archive/root-twin/components/games/karate-game.tsx",
  "_archive/root-twin/components/games/karate-versus-3d.tsx",
  "_archive/root-twin/components/games/karate-versus-game.tsx",
  "_archive/root-twin/components/games/karate-vs-babylon.tsx",
  "_archive/root-twin/lib/babylon/anim/authored/karate.ts",
  "_archive/root-twin/lib/babylon/modes/KarateEndlessMode.ts",
  "_archive/root-twin/lib/babylon/modes/KarateVSMode.ts",
  "_archive/root-twin/lib/feel/cores/karate-constants.ts",
  "_archive/root-twin/lib/feel/cores/karate-skin.ts",
  "_archive/root-twin/lib/feel/karate-endless-economy.ts",
  "_archive/root-twin/public/backdrops/karate.jpg",
  "_archive/root-twin/public/mocap/descriptors/anim_karate_idle_stance.json",
  "_archive/root-twin/public/mocap/descriptors/anim_karate_punch_kick_combo.json",
  "_archive/root-twin/public/venues/karate-bg.jpg",
  "scripts/karate-clash-tests.ts",
  "scripts/karate-endless-economy-tests.ts",
  "scripts/karate-skin-tests.ts"
];
const job = (scope: string[]) => ({ title: 'Change the menu', detail: '', scope });

describe('Karate paths are locked', () => {
  it('lists 56 distinct paths', () => {
    expect(new Set(KARATE_PATHS).size).toBe(56);
  });
  it.each(KARATE_PATHS)('rejects %s in every spelling', (file) => {
    const rel = file.startsWith('FEL-full-app/') ? file.slice('FEL-full-app/'.length) : file;
    const encoded = rel.replace(/karate/i, '%6B%61rate');
    for (const variant of [rel, file, rel.toUpperCase(), './' + rel, rel.replace(/[/]/g, '//'), encoded, rel.replace(/[/]/g, String.fromCharCode(92))]) {
      expect(scopeRejection(variant), variant).toMatch(/locked area \(Karate\)/);
    }
    const v = validateSplit({ jobs: [job([rel])] });
    expect(v.jobs).toHaveLength(0);
    expect(v.rejected).toHaveLength(1);
    expect(validateSplit({ jobs: [{ title: 'Edit ＫＡＲＡＴＥ', detail: '', scope: ['components/menu/menu.tsx'] }] }).jobs).toHaveLength(0);
  });
});

describe('normalized and confined scopes', () => {
  it('stores the normalized scope', () => {
    expect(normalizeScope('components/./menu//menu.tsx')).toBe('components/menu/menu.tsx');
    expect(normalizeScope('FEL-full-app/components/menu/menu.tsx')).toBe('components/menu/menu.tsx');
    const v = validateSplit({ jobs: [job(['./components//menu/menu.tsx', 'components/menu/menu.tsx'])] });
    expect(v.jobs[0].scope).toEqual(['components/menu/menu.tsx']);
  });

  it.each([
    '.', '..', 'app', 'app/', 'lib', 'lib/', 'app/play', 'lib/babylon', 'lib/babylon/modes', 'components', 'LIB',
    'FEL-full-app', 'public', 'docs', 'docs/handoff',
  ])('rejects broad or protected parent folder %s', (folder) => {
    expect(scopeRejection(folder), folder).not.toBeNull();
  });

  it.each([
    '.github/workflows/ci.yml', '.env', '.env.local', 'prisma/schema.prisma', 'supabase/migrations/001.sql',
    'lib/auth.ts', 'lib/hub/miniControl/access.ts', 'app/api/owner/change-queue/route.ts', 'lib/hub/changeQueue/store.ts',
    'next.config.js', 'middleware.ts', 'tests/passion-7/fee-card-slash.test.ts', 'lib/age/accountBirth.test.ts',
    'lib/x/__tests__/a.ts', 'package.json',
  ])('rejects restricted area %s', (file) => {
    expect(scopeRejection(file), file).not.toBeNull();
  });

  it.each([
    'components/%252e%252e/outside.ts', 'components/%2e%2e/outside.ts', 'components/menu/[id].tsx',
    'components/menu/a.ts,lib/x.ts', 'components/menu/*.tsx', 'components/%00/a.ts', 'components/%zz/a.ts',
    '%2Fetc/passwd', 'https://example.invalid/a.ts',
  ])('rejects malformed or escaping path %s', (file) => {
    expect(scopeRejection(file), file).not.toBeNull();
  });

  it('checks real folders and symbolic links', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'change-queue-scope-'));
    mkdirSync(path.join(root, 'components', 'safe'), { recursive: true });
    mkdirSync(path.join(root, 'components', 'mixed', 'nested'), { recursive: true });
    writeFileSync(path.join(root, 'components', 'safe', 'Menu.tsx'), '');
    writeFileSync(path.join(root, 'components', 'mixed', 'nested', 'KarateCard.tsx'), '');
    symlinkSync(path.join(root, 'components', 'safe'), path.join(root, 'components', 'linked'));
    expect(scopeRejection('components/safe', root)).toBeNull();
    expect(scopeRejection('components/safe/Menu.tsx', root)).toBeNull();
    expect(scopeRejection('components/mixed', root)).toMatch(/contains a locked area/);
    expect(scopeRejection('components/linked/Menu.tsx', root)).toMatch(/symbolic link/);
    expect(scopeRejection('components/safe/Menu.tsx/child.ts', root)).not.toBeNull();
  });
});

describe('strict model output', () => {
  it.each([
    null, [], {}, { jobs: 'x' }, { jobs: [], extra: true },
    { jobs: [{ title: 'a', detail: '' }] },
    { jobs: [{ title: 'a', detail: '', scope: ['components/menu/a.tsx'], run: 'x' }] },
    { jobs: [{ title: 1, detail: '', scope: [] }] },
    { jobs: [{ title: 'a', detail: null, scope: [] }] },
    { jobs: [{ title: 'a', detail: '', scope: 'components/menu/a.tsx' }] },
    { jobs: [{ title: 'a', detail: '', scope: [3] }] },
    { jobs: [job([]), { title: 'a'.repeat(161), detail: '', scope: [] }] },
    { jobs: [{ title: 'a', detail: 'a'.repeat(601), scope: [] }] },
    { jobs: Array.from({ length: 21 }, () => job(['components/menu/a.tsx'])) },
  ])('refuses malformed output %#', (value) => {
    expect(() => validateSplit(value)).toThrow(/required job format/);
  });

  it('stores at most five rejected jobs and counts the rest', () => {
    const v = validateSplit({ jobs: Array.from({ length: 12 }, (_, i) => job(['lib/karate' + i + '.ts'])) });
    expect(v.rejected).toHaveLength(5);
    expect(v.droppedRejected).toBe(7);
  });

  it('revalidates stored jobs', () => {
    const root = appRoot();
    expect(storedJobsStillSafe([{ n: 1, title: 'Menu', detail: '', scope: ['components/menu/a.tsx'] }], root)).toBe(true);
    expect(storedJobsStillSafe([{ n: 1, title: 'Menu', detail: '', scope: ['lib'] }], root)).toBe(false);
    expect(storedJobsStillSafe([{ n: 1, title: 'Menu', detail: '', scope: ['./components/menu/a.tsx'] }], root)).toBe(false);
  });
});
