#!/usr/bin/env -S yarn tsx
/**
 * scripts/input-contract-tests.ts  (M12.5)
 * ========================================
 * ONE INPUT CONTRACT — keyboard + touch + gamepad drive EVERY mode identically.
 *
 * The M12 contract requires a single input pipeline so a player on a keyboard,
 * an on-screen touch pad, or a physical controller all get the same result in
 * any mode — and input is never silently swallowed. The architecture that
 * guarantees this:
 *
 *   1. Every playable mode is mounted through <GameShell> (the loader for each
 *      /play/<mode> route renders GameShell), so no mode can opt out of the
 *      shared input plumbing.
 *   2. GameShell mounts BOTH a PhysicalGamepadPoller (physical controller) and
 *      a VirtualController (on-screen touch pad).
 *   3. The gamepad poller and the touch pad BOTH dispatch the *same* synthetic
 *      keyboard events (pressKey/releaseKey in lib/gamepad-bridge) that the
 *      physical keyboard already produces — so all three collapse onto one
 *      keyboard-event contract every mode already understands.
 *
 * This is a STATIC source invariant: it pins the wiring so a future refactor
 * cannot quietly drop touch/gamepad support from a mode or fork the pipeline.
 */

import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert';

const ROOT = path.resolve(__dirname, '..');
const PLAY = path.join(ROOT, 'app', 'play');

let passed = 0;
function check(name: string, fn: () => void) { fn(); passed++; console.log('  \u2713 ' + name); }
const read = (p: string) => fs.readFileSync(p, 'utf8');
const relPlay = (p: string) => path.relative(PLAY, p);

const SHELL_EXEMPT_ROUTES: Record<string, string> = {
  // STUDIO-EASY (2026-10-28): /play/shared is a 404 index (its share links, /play/shared/[token], are the HELD landing, not a mode)
  shared: 'a 404 index: Nexus Studio share links live under it (app/play/shared/[token], HELD); no mode plays here, so no GameShell',
  calibrate: 'timing calibration utility; it does not record a play session',
  'map-preview': 'auth-gated map preview, not a playable mode',
  mirror: 'Train-owned pose screen; mirror-coach owns its camera/session contract',
  // MULTIPLAYER (2026-10-06): the party room hosts several games on one screen as FREE PLAY — it mounts each game's own
  // component for a couch session and records no play session, pays nothing, stakes nothing (components/party).
  party: 'party room: free-play couch host for several games; records no session, so no GameShell',
  // ADVENTURE C (2026-10-07): the unlisted offline bot Battle Royale prototype. It records no session and pays nothing until
  // the owner decides BR rewards (plan open decision 7); its own stage shows the controls, the HUD and the end screen.
  'adventure-br': 'unlisted offline bot BR prototype: records no session, pays nothing (no session-route row yet), so no GameShell',
  // ADVENTURE PHASE B (2026-10-07): the story, unlisted. Its progress is the Adventure's own save (device first); it posts
  // no account session yet because /api/sessions refuses a mode outside the catalogue, and listing it would unhide it.
  adventure: 'unlisted story mode: progress lives in the Adventure save; no account session until the owner lists it',
  // VENICE V1 (2026-11-17): the Venice hub is a place to walk, not a game. It records no session and pays nothing; each court
  // opens its own game's page, and that game's loader mounts its own GameShell (docs/VENICE-HUB-PLAN.md §8).
  venice: 'the Venice hub: a place to walk, not a game; records no session (each court opens its game, whose own GameShell records it)',
  // COAST & ISLANDS phase A (2026-11-18): the first open zone is a place to walk, like the Venice hub. It records no session and
  // pays nothing; its sports spots (phase D) will open their games' own pages, whose loaders mount their own GameShell.
  coast: 'the Coast & Islands zone: a place to walk, not a game; records no session (its sports spots will open their games, whose own GameShell records them)',
  // LANTERNSIDE C1 (lane/city-shell, 2026-12-08): the city shell is the Venice hub grown round, a place to walk like Venice.
  city: 'Lanternside, the city shell round Venice: a place to walk, not a game; records no session (each court and gate opens its own page, whose own GameShell or stage records it)',
  sanctuary: 'the Sanctuary, the partner\'s home garden: a place to walk and care for your partner, not a game; records no session, pays no XP or currency (docs/SANCTUARY-PLAN.md)',
  // PHYSICS ARENA (lane/physics-arena, owner 2026-11-23): a practice court where the sports play on real physics. It records no
  // session and pays nothing (its stage's resultSink is empty; docs/PHYSICS-ARENA-PLAN.md §2); its own stage shows the score and POV.
  // BUILD STORE V1 (PR #938, 2026-12-26): a shop room to walk, off by default (FEL_BUILD_STORE_V1_ENABLED: a 404). Each box opens its own game.
  'build-store': 'the Build Store room: a menu of boxes, not a game; records no session and pays nothing (each box opens its game\'s own page, whose own GameShell records it)',
  arena: 'the Physics Arena: a practice place on real physics; records no session and pays nothing, so no GameShell',
  // DRILLS (2026-10-07, Mirror & coaching Phase 6): the Playbook drills on the camera. Not a game: no score is posted, no
  // session recorded, nothing paid; it runs body play's space check and the drill engine (lib/drills) on its own page.
  drills: 'Train-owned camera drills (lib/drills): records no play session and pays nothing, so no GameShell',
  'gb-shelf': 'flag-gated Homebrew Shelf (BINJGB_SHELF_ENABLED, off by default): a sandboxed Game Boy emulator that records no play session and pays nothing, so no GameShell',
  // LAST FORM STANDING (lane/hoops-online, 2026-12-08): the bracket is a menu, not a game. Each of its games opens the real
  // /play/onevone or /play/threevthree page (lib/hoops/lastForm.ts matchHref, `?cup=&m=`), whose own loader mounts its GameShell.
  'last-form': 'Last Form Standing bracket: a menu, not a game; records no session (each bracket game opens /play/onevone or /play/threevthree, whose own GameShell records it)',
};

const LOADER_BYPASS_ROUTES: Record<string, string> = {
  // Prove It is the real-life camera contest. The Babylon loader stays available for /dev/mode/dunkduel, while
  // /play/dunkduel deliberately mounts the on-device pose tracker and pays only the played floor server-side.
  dunkduel: 'IRL Prove It route mounts its camera tracker instead of the legacy Babylon loader',
  // IRON-PARADISE-OUT: /play/training is a temporary redirect to /train. The loader file stays; the page does not mount it.
  training: 'Iron Paradise is parked; /play/training redirects to /train and does not mount its loader',
  // TENNIS-TIEBREAK-FOLD (2026-10-22): /play/tiebreak redirects to /play/tennis?variant=tiebreak. The old loader file
  // stays (removing it is the owner's call); the page does not mount it.
  tiebreak: 'Tiebreak is a Tennis variant now; /play/tiebreak redirects to /play/tennis?variant=tiebreak and does not mount its loader',
};

function routeUsesLoader(route: string): boolean {
  const routeDir = path.join(PLAY, route);
  const candidates = [path.join(routeDir, 'page.tsx')];
  const componentsDir = path.join(routeDir, '_components');
  if (fs.existsSync(componentsDir)) {
    for (const name of fs.readdirSync(componentsDir)) {
      if (name.endsWith('.tsx') && name !== 'loader.tsx') candidates.push(path.join(componentsDir, name));
    }
  }
  return candidates.some((file) => {
    if (!fs.existsSync(file)) return false;
    return /from ['"]\.\/(?:_components\/)?loader['"]/.test(read(file));
  });
}

// ---- 1. every /play/<mode> loader mounts GameShell ----------------------
const loaders = fs
  .readdirSync(PLAY)
  .map((d) => path.join(PLAY, d, '_components', 'loader.tsx'))
  .filter((p) => fs.existsSync(p));

check(`found play-mode loaders (${loaders.length})`, () => {
  assert.ok(loaders.length >= 20, `expected >=20 play loaders, found ${loaders.length}`);
});

check('every play-mode loader mounts <GameShell> (no mode opts out)', () => {
  const missing = loaders.filter((p) => !/GameShell/.test(read(p)));
  assert.strictEqual(missing.length, 0, `loaders without GameShell: ${missing.map(relPlay).join(', ')}`);
});

const routeDirs = fs
  .readdirSync(PLAY, { withFileTypes: true })
  .filter((d) => d.isDirectory() && fs.existsSync(path.join(PLAY, d.name, 'page.tsx')))
  .map((d) => d.name)
  .sort();

check('every top-level play route has a GameShell loader or an explicit reviewed exemption', () => {
  const withoutLoader = routeDirs.filter((route) => {
    if (route in SHELL_EXEMPT_ROUTES) return false;
    return !fs.existsSync(path.join(PLAY, route, '_components', 'loader.tsx'));
  });
  assert.strictEqual(
    withoutLoader.length,
    0,
    `routes without loader or exemption: ${withoutLoader.join(', ')}`,
  );
  for (const [route, reason] of Object.entries(SHELL_EXEMPT_ROUTES)) {
    assert.ok(routeDirs.includes(route), `loader exemption is stale; route gone: ${route}`);
    assert.ok(reason.length > 20, `loader exemption needs a real reason: ${route}`);
  }
});

check('every route with a loader actually imports it, unless the bypass is explicit', () => {
  const bypassed = loaders
    .map((loader) => path.basename(path.dirname(path.dirname(loader))))
    .filter((route) => {
      if (route in LOADER_BYPASS_ROUTES) return false;
      return !routeUsesLoader(route);
    });
  assert.strictEqual(
    bypassed.length,
    0,
    `routes with dead loaders or direct mounts: ${bypassed.join(', ')}`,
  );
  for (const [route, reason] of Object.entries(LOADER_BYPASS_ROUTES)) {
    assert.ok(fs.existsSync(path.join(PLAY, route, 'page.tsx')), `loader bypass is stale; route gone: ${route}`);
    assert.ok(reason.length > 20, `loader bypass needs a real reason: ${route}`);
  }
});

// ---- 2. GameShell mounts BOTH gamepad poller and touch controller -------
const shell = read(path.join(ROOT, 'components', 'games', 'game-shell.tsx'));
check('GameShell mounts the PhysicalGamepadPoller (physical controller)', () => {
  assert.ok(/PhysicalGamepadPoller/.test(shell), 'GameShell must poll a physical gamepad');
});
check('GameShell mounts the VirtualController (on-screen touch pad)', () => {
  assert.ok(/VirtualController/.test(shell), 'GameShell must render the touch controller');
});
check('Babylon-owned input suppresses the legacy touch deck', () => {
  assert.ok(/const babylonOwnsInput = isBabylon\(mode\) \|\| !!ownControls/.test(shell), 'GameShell must compute one input owner for Babylon hosts');
  assert.ok(/!babylonOwnsInput && !streamOn && <VirtualController/.test(shell), 'VirtualController must be gated on babylonOwnsInput, not only ownControls');
});
check('offline profile state is an error card, not error plus spinner', () => {
  assert.ok(/!\s*unreachable \? \(/.test(shell), 'GameShell loading spinner must be suppressed when the server is unreachable');
});
check('signed-in challenge links are settled from the finished GameShell run', () => {
  assert.ok(/searchParams\.get\('c'\)/.test(shell), 'GameShell must read /play/<mode>?c=<code>');
  assert.ok(/\/api\/challenge\/\$\{encodeURIComponent\(challengeCode\)\}\/attempt/.test(shell), 'GameShell must post the finished score to the challenge attempt endpoint');
});

// ---- 3. touch + gamepad collapse onto the SAME keyboard events ----------
const bridge = read(path.join(ROOT, 'lib', 'gamepad-bridge.ts'));
check('gamepad-bridge dispatches real synthetic KeyboardEvents', () => {
  assert.ok(/new KeyboardEvent\(/.test(bridge), 'bridge must build KeyboardEvents');
  assert.ok(/window\.dispatchEvent\(/.test(bridge), 'bridge must dispatch to window');
  assert.ok(/export function pressKey/.test(bridge) && /export function releaseKey/.test(bridge),
    'bridge must export pressKey/releaseKey');
});

const vc = read(path.join(ROOT, 'components', 'games', 'virtual-controller.tsx'));
check('VirtualController routes touch through the SAME pressKey/releaseKey', () => {
  assert.ok(/from '@\/lib\/gamepad-bridge'/.test(vc), 'touch pad imports the shared bridge');
  assert.ok(/pressKey\(/.test(vc) && /releaseKey\(/.test(vc), 'touch pad presses/releases via the bridge');
});

const poller = read(path.join(ROOT, 'lib', 'gamepad-bridge.ts'));
check('physical gamepad poller dispatches on rising/falling edges (no missed taps)', () => {
  assert.ok(/dispatch\('keydown'/.test(poller) && /dispatch\('keyup'/.test(poller),
    'poller must translate edges to keydown/keyup');
});

console.log(`\ninput-contract-tests: ${passed} checks passed — kb+touch+gamepad unified across ${loaders.length} modes`);
