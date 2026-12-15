// flick-slices / flick-devices — which of the eight ways a dribble FLICK reads as, per DEVICE, on the REAL 1v1 (lane/flick-slices,
// 2026-12-05; owner card 21:00 UTC: "Flick moves: the 95% target can't be reached by reading flicks better" → "Accept ~94% (equalise the
// slices for +0.5)"). A scenario for the hoops-gap rig's driver (../hoops-gap/drive.mjs, SCEN=ext EXT=<this file>): the dev bundle, the
// deterministic 1/60 s clock. Each flick resets the possession at the check (the mode's own offense() seam), lets it settle, then throws
// ONE right-stick flick at a set angle through one device's own path, and reads the mode's own "[1V1-STICK] flick <way> … → <move>" line:
//   touch    the stick event is sent from inside a pointer event (window.event is a PointerEvent: PressLatency.pressDevice → 'touch'),
//            as the touch deck's dribble zone sends it
//   pad      navigator.getGamepads() hands back a standard-mapping pad whose right stick (axes 2, 3) the test sets: InputBus.pollPads
//            reads it each frame → 'pad'
//   key      the keyboard's right stick (InputBus KEY_RSTICK: 8 u o h ; m , .), real KeyboardEvents on window → 'keyboard' (eight fixed
//            ways only: a key cannot aim between them)
// Angles (stick space: 0° = right, 90° = down): the eight centres, and round each axis ±22°, ±23.5°, ±25.5° — 23.5° is inside the band
// the lane changes for touch (22.5°–24.8° off an axis: the axis before, the diagonal with equal slices); 22° and 25.5° are on either
// side of it and must read the same in every build.
//   gate-run.sh 890 ../hoops-gap/run-set.sh <site> <out> "onevone ext EXT=$PWD/scripts/probes/flick-slices/flick-devices.mjs TAG=x QS=dummy=1 VIEW=195x422"
//   env: FS_DEVICES=touch,pad,key  FS_SETTLE=24 (frames after the reset)  FS_OBS=8 (frames read after the flick)  FS_FULL=1 (every angle)
//   NEVER NODRAW=1 (the RenderWatchdog freezes an undrawn run).
const PAGE_FS = String.raw`(() => {
  if (window.__fs) return 'already';
  const HG = window.__hg;
  const FS = (window.__fs = {});
  const tgt = document.createElement('div'); document.body.appendChild(tgt);
  FS.touchR = (x, y) => { const h = () => HG.emit({ t: 'stick', side: 'R', x, y }); tgt.addEventListener('pointermove', h, { once: true }); tgt.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'touch' })); };
  const pad = { id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  FS.padOn = (on) => { Object.defineProperty(navigator, 'getGamepads', { configurable: true, writable: true, value: on ? () => [pad, null, null, null] : () => [null, null, null, null] }); };
  FS.padR = (x, y) => { pad.axes[2] = x; pad.axes[3] = y; pad.timestamp++; };
  FS.key = (k, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key: k, bubbles: true }));
  FS.bus = () => ({ gamepadActive: !!(window.__bus && window.__bus.gamepadActive) });
  return 'fs ok';
})()`;

const KEYS = { right: ';', downright: '.', down: ',', downleft: 'm', left: 'h', upleft: 'u', up: '8', upright: 'o' };
const WAYS = ['right', 'downright', 'down', 'downleft', 'left', 'upleft', 'up', 'upright'];
function angles() {
  // the rig draws a frame a few times a second at best: by default the six that tell (two centres, the changed band either side of the
  // right axis and below the down axis, and 25.5° — the diagonal in every build); FS_FULL=1 = all eight centres and ±22 / ±23.5 / ±25.5
  // round every axis
  if (process.env.FS_FULL !== '1') return [{ way: 'right', deg: 0 }, { way: 'downright', deg: 45 }, { way: null, deg: 23.5 }, { way: null, deg: 336.5 }, { way: null, deg: 113.5 }, { way: null, deg: 25.5 }];
  const a = WAYS.map((w, i) => ({ way: w, deg: i * 45 }));
  for (const ax of [0, 90, 180, 270]) for (const off of [-25.5, -23.5, -22, 22, 23.5, 25.5]) a.push({ way: null, deg: (ax + off + 360) % 360 });
  return a;
}

export default async function run({ ev, runFrames, say, checkpoint, result, MODE }) {
  say('fs: ' + await ev(PAGE_FS));
  const devices = (process.env.FS_DEVICES ?? 'touch,pad,key').split(',');
  const SETTLE = Number(process.env.FS_SETTLE ?? 24), OBS = Number(process.env.FS_OBS ?? 8);
  result.fs = { flicks: [], settle: SETTLE, obs: OBS };
  const tag = MODE === 'threevthree' ? '3V3' : '1V1';
  // a WARM-UP possession, not recorded (padright: the first possession after START can read differently)
  await ev((m) => window.__FEL_DEV__.scene.metadata[m].offense(), MODE); await runFrames(SETTLE);
  for (const device of devices) {
    if (device === 'pad') { await ev(() => { window.__fs.padR(0, 0); window.__fs.padOn(true); }); await runFrames(3); }
    const list = device === 'key' ? (process.env.FS_FULL === '1' ? WAYS : ['right', 'downright']).map((w) => ({ way: w, deg: WAYS.indexOf(w) * 45 })) : angles();
    for (const { way, deg } of list) {
      await ev((m) => window.__FEL_DEV__.scene.metadata[m].offense(), MODE);
      await runFrames(SETTLE);
      const f0 = await ev(() => window.__hg.frame);
      const x = +Math.cos(deg * Math.PI / 180).toFixed(4), y = +Math.sin(deg * Math.PI / 180).toFixed(4);
      await ev((a) => { const [d, x, y, k] = a; const FS = window.__fs; if (d === 'touch') FS.touchR(x, y); else if (d === 'pad') FS.padR(x, y); else FS.key(k, true); }, [device, x, y, way ? KEYS[way] : '']);
      await runFrames(4);
      await ev((a) => { const [d, k] = a; const FS = window.__fs; if (d === 'touch') FS.touchR(0, 0); else if (d === 'pad') FS.padR(0, 0); else FS.key(k, false); }, [device, way ? KEYS[way] : '']);
      await runFrames(OBS);
      const re = new RegExp('\\[' + tag + '-STICK\\] flick (\\w+) .*?→ ([\\w ]+?) at');
      const hit = await ev((a) => { const [f, src] = a; const r = new RegExp(src); const l = (window.__LOG || []).find((e) => e.f >= f && r.test(e.m)); if (!l) return null; const m = r.exec(l.m); return { f: l.f, way: m[1], move: m[2], line: l.m.slice(0, 100) }; }, [f0, re.source]);
      const bus = await ev(() => window.__fs.bus());
      result.fs.flicks.push({ device, deg, x, y, f0, read: hit ? hit.way : null, move: hit ? hit.move : null, latFrames: hit ? hit.f - f0 : null, line: hit ? hit.line : null, pad: bus.gamepadActive });
      await runFrames(2);
    }
    if (device === 'pad') { await ev(() => window.__fs.padOn(false)); await runFrames(3); }
    await checkpoint('fs-' + device);
  }
}
