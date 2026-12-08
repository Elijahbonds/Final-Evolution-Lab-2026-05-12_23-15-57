// REGISTRY DRIFT — the failure mode this tree keeps having (2026-09-13).
//
// Three separate times now a mode has been unreachable because a NAME did not line up, and each time it was
// found by accident rather than by a test:
//   · /dev/mode/snowboard answered "no registry mode" because the key is snowboard_slalom;
//   · MODES.brainbrawl was UNDEFINED while a host component called runMode() with it — a whole A+ mission
//     nobody could reach, and a host one wiring change away from throwing;
//   · ENABLED lists have named retired modes before.
//
// These are all the same bug: a string in one file that has to match a string in another, with nothing
// checking. So this checks.

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { MODES, ENABLED_BABYLON_MODES } from './registry';
import { stripComments } from '@/lib/testing/sourceScan';
import { BODY_PROFILES } from '@/lib/input/bodyProfiles';

const ROOT = path.resolve(__dirname, '../../..');

describe('the registry says what it means', () => {
  it('EVERY KEY MATCHES ITS MODE’S OWN modeId', () => {
    // the snowboard case: a key of `snowboard_slalom` over a mode whose id is `snowboard` means every probe,
    // deep link and agent list that uses one of them silently misses the other
    const mismatched = Object.entries(MODES)
      .filter(([key, def]) => def && def.modeId && def.modeId !== key)
      .map(([key, def]) => `${key} → modeId "${def.modeId}"`);
    // THE KNOWN SET, listed explicitly so a NEW mismatch fails while the legacy ones do not.
    //
    // These four are real and already compensated for downstream: sportKitDefaults.ts names this exact list
    // in its own comment and carries both spellings of each, so the kit lookup cannot miss. They are a
    // naming legacy rather than a defect — but they are also exactly why this test exists, because the next
    // one will not have a table quietly covering for it.
    const ALLOWED = [
      'snowboard_slalom → modeId "snowboard"',
      'penalty → modeId "soccer"',
      'karate_vs → modeId "karate-vs"',
    ];
    expect(mismatched.filter((m) => !ALLOWED.includes(m))).toEqual([]);
  });

  it('every entry is a real mode definition', () => {
    for (const [key, def] of Object.entries(MODES)) {
      expect(def, `${key} is undefined`).toBeTruthy();
      expect(typeof def.load, `${key}.load`).toBe('function');
      expect(typeof def.update, `${key}.update`).toBe('function');
      expect(typeof def.onInput, `${key}.onInput`).toBe('function');
      expect(def.camPreset, `${key}.camPreset`).toBeTruthy();
    }
  });

  it('EVERY ENABLED MODE EXISTS — an enabled list naming a mode that is gone ships a broken route', () => {
    const missing = [...ENABLED_BABYLON_MODES].filter((id) => !(id in MODES));
    expect(missing).toEqual([]);
  });
});

describe('the aliases are covered downstream', () => {
  it('every registry key whose modeId differs is carried by the sport kit table', () => {
    // the compensation this legacy relies on: if a key/modeId pair is not in sportKitDefaults under BOTH
    // spellings, a body in that mode silently falls back to the first garment in the slot
    const kits = fs.readFileSync(path.join(ROOT, 'lib/babylon/core/sportKitDefaults.ts'), 'utf8');
    for (const [key, def] of Object.entries(MODES)) {
      if (!def?.modeId || def.modeId === key) continue;
      const quoted = (n: string) => new RegExp(`['"]?${n.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}['"]?\\s*:`);
      expect(quoted(key).test(kits) || quoted(def.modeId).test(kits), `${key}/${def.modeId} is in no kit table`).toBe(true);
    }
  });
});

describe('nothing calls runMode with a mode that is not registered', () => {
  it('every MODES.<key> reference in the app resolves', () => {
    const files: string[] = [];
    const walk = (dir: string): void => {
      const abs = path.join(ROOT, dir);
      if (!fs.existsSync(abs)) return;
      for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
        if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
        const rel = path.join(dir, e.name);
        if (e.isDirectory()) walk(rel);
        else if (/\.tsx?$/.test(e.name) && !e.name.includes('.test.')) files.push(rel);
      }
    };
    walk('components'); walk('app');

    const bad: string[] = [];
    for (const rel of files) {
      const src = stripComments(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
      // only where the reference is handed to the harness — `MODES.map(...)` elsewhere is a different array
      for (const m of src.matchAll(/runMode\(\s*MODES(?:\.([a-z_0-9]+)|\[['"]([a-z_0-9]+)['"]\])/g)) {
        const key = m[1] ?? m[2];
        if (key && !(key in MODES)) bad.push(`${rel}: runMode(MODES.${key})`);
      }
    }
    expect(bad).toEqual([]);
  });
});

describe('EVERY ENABLED MODE HAS A DOOR', () => {
  // Aero Aces and Velocity Kart were ENABLED, registered, and reachable only from /dev/mode — no player
  // route at all, and an MP challenge that could never settle because no host posted their session. This is
  // the check that would have caught it the day they were added.
  //
  // A mode is mounted one of THREE ways and all three count: a literal `MODES.<key>` in a host, a factory
  // host handed `modeKey: '<key>'`, or a factory called with the id positionally — makeAirHost('bigair',
  // 'STOMP'). Missing that third spelling is what made this test first report Big Air as doorless when it
  // has had a /play route all along.
  it('every id in ENABLED_BABYLON_MODES is mounted by some host', () => {
    const files: string[] = [];
    const walk = (dir: string): void => {
      const abs = path.join(ROOT, dir);
      if (!fs.existsSync(abs)) return;
      for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
        if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
        const rel = path.join(dir, e.name);
        if (e.isDirectory()) walk(rel);
        else if (/\.tsx?$/.test(e.name) && !e.name.includes('.test.')) files.push(rel);
      }
    };
    walk('app'); walk('components');
    const all = files.map((f) => stripComments(fs.readFileSync(path.join(ROOT, f), 'utf8'))).join('\n');

    const undoored = [...ENABLED_BABYLON_MODES].filter((id) => {
      const literal = new RegExp(`MODES\\.${id}\\b`).test(all);
      const viaFactory = new RegExp(`modeKey:\\s*['"]${id}['"]`).test(all)
        || new RegExp(`modeKey=["']${id}["']`).test(all)
        || new RegExp(`make\\w*Host\\(\\s*['"]${id}['"]`).test(all)
        // Tiebreak keeps a grade-specific factory on the live route; the
        // registry carries a READY default only for dev/probe coverage.
        || (id === 'tiebreak' && /makeTiebreakMode\(/.test(all));
      return !literal && !viaFactory;
    });
    expect(undoored).toEqual([]);
  });
});

// MOVEMENT PLAY P3 (2026-09-24): the body profiles are one more table keyed by a name that has to line up — by modeId
// (what the harness knows), carrying the registry key (what MODE_VERBS and the routes know). A mode missing its row
// silently plays session-only; a row naming a mode that is gone is a card for nothing.
describe('every mode has its body profile', () => {
  it('every ENABLED key has a row whose key is that key and whose modeId is the mode\'s own — the four aliases included', () => {
    const rows = Object.values(BODY_PROFILES);
    const bad: string[] = [];
    for (const key of ENABLED_BABYLON_MODES) {
      const def = MODES[key];
      const row = rows.find((p) => p.key === key);
      if (!row) { bad.push(`${key}: no row`); continue; }
      if (row.modeId !== def.modeId) bad.push(`${key}: row modeId "${row.modeId}" vs the mode's "${def.modeId}"`);
      if (BODY_PROFILES[def.modeId] !== row) bad.push(`${key}: BODY_PROFILES["${def.modeId}"] is not its row`);
    }
    expect(bad).toEqual([]);
    const aliases = Object.entries(MODES).filter(([key, def]) => def.modeId !== key).map(([key, def]) => `${key}→${BODY_PROFILES[def.modeId]?.key}`);
    expect(aliases.sort()).toEqual(['karate_vs→karate_vs', 'penalty→penalty', 'snowboard_slalom→snowboard_slalom']);
  });

  it('no orphan rows: every row names a registered, enabled mode, once', () => {
    const rows = Object.values(BODY_PROFILES);
    expect(rows.filter((p) => !(p.key in MODES) || !ENABLED_BABYLON_MODES.has(p.key)).map((p) => p.key)).toEqual([]);
    // test changed (ADVENTURE A4, 2026-10-06): this was rows === every registered mode, which held only while every
    // registered mode was also enabled. A DEV-ONLY mode (registered for /dev/mode, not enabled, no player route) plays
    // session-only (resolveBodyProfile's fallback) and has no row; each one is named here, so a new gap still fails.
    // venice-v1 (2026-11-17): + 'venice_hub' (the Venice hub mounts on its own page, /play/venice, like the Adventure's)
    // coast-islands (2026-11-18): + 'coast_zone' (the Coast & Islands mounts on its own page, /play/coast, like the hub)
    // sanctuary (2026-11-25): + 'sanctuary' (the partner's home garden mounts on its own page, /play/sanctuary, like the Coast)
    // city-shell (2026-12-08): + 'city' (Lanternside, the city shell grown from Venice, mounts on its own page, /play/city)
    const DEV_ONLY = ['adventure', 'adventure_br', 'venice_hub', 'city', 'coast_zone', 'physics_arena', 'physics_arena_3pt', 'physics_arena_3v3', 'physics_arena_soccer', 'physics_arena_soccer_3v3', 'sanctuary'];
    for (const k of DEV_ONLY) expect(ENABLED_BABYLON_MODES.has(k), `${k} is enabled: it needs its body row`).toBe(false);
    expect(rows.length).toBe(Object.keys(MODES).length - DEV_ONLY.length);
    expect(new Set(rows.map((p) => p.key)).size).toBe(rows.length);
  });
});
