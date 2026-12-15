// padright / right-runs-right — "right runs right" per DEVICE on the REAL 1v1 (lane/padright, 2026-12-05; owner card 02:39 UTC: "'Right
// runs right' on controllers too?" → "Yes, every device"). A scenario for the hoops-gap rig's driver (../hoops-gap/drive.mjs, SCEN=ext
// EXT=<this file>): the dev bundle, the deterministic 1/60 s clock, seed 7. Each test resets the possession at the check (the mode's own
// offense() seam), lets it settle, then holds the move stick through ONE device's own path and records every drawn frame:
//   touch    the stick event is sent from inside a pointer event (window.event is a PointerEvent: PressLatency.pressDevice → 'touch'),
//            as the touch deck's pointer handlers send it
//   key      real KeyboardEvents on window (D / A / S, Shift = TURBO): InputBus.onKey turns them into the stick → 'keyboard'
//   pad      navigator.getGamepads() hands back a standard-mapping pad whose axes / R2 the test sets: InputBus.pollPads reads it each
//            frame (adoption, the profile, the deadzone, the merged stream) → 'pad'
// Per test: the hero's root, yaw and the camera's flat forward per frame. ./analyze.mjs turns them into the screen direction and speed
// over the first 0.5 s, how far the body turned, and the frames from the input to the first frame the body moved (the input latency).
//   gate-run.sh 890 ../hoops-gap/run-set.sh <site> <out> "onevone ext EXT=$PWD/scripts/probes/padright/right-runs-right.mjs TAG=x QS=dummy=1 VIEW=195x422"
//   env: RR_DEVICES=touch,key,pad  RR_TESTS=jogR,jogL,turboR,down  RR_REC=45 (frames recorded after the input)  STRIPS=1 (pad jogR strip)
//   NEVER NODRAW=1 (feel-ext.mjs: the RenderWatchdog freezes an undrawn run).
const PAGE_REC = String.raw`(() => {
  if (window.__rr) return 'already';
  const dev = window.__FEL_DEV__; const scene = dev.scene; const HG = window.__hg;
  const RR = (window.__rr = { rec: false, rows: [] });
  const topOf = (n) => { while (n && n.parent) n = n.parent; return n; };
  const root = topOf(dev.hero());
  const V3 = scene.activeCamera.position.constructor;
  scene.onAfterRenderObservable.add(() => {
    if (!RR.rec) return;
    const r = root.getAbsolutePosition(); const m = root.getWorldMatrix().m; const cam = scene.activeCamera; const fw = cam.getDirection(new V3(0, 0, 1));
    RR.rows.push([HG.frame, r.x, r.z, Math.atan2(m[8], m[10]), fw.x, fw.z].map((v, i) => (i === 0 ? v : Math.round(v * 1e5) / 1e5)));
  });
  // touch: the stick sent inside a pointer event's dispatch (pressDevice reads window.event)
  const tgt = document.createElement('div'); document.body.appendChild(tgt);
  RR.touchStick = (x, y) => { const h = () => HG.emit({ t: 'stick', side: 'L', x, y }); tgt.addEventListener('pointermove', h, { once: true }); tgt.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'touch' })); };
  RR.touchTurbo = (on) => { const h = () => HG.turbo(!!on); tgt.addEventListener('pointerdown', h, { once: true }); tgt.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch' })); };
  // key: real key events on window
  const KEY = { d: 'KeyD', a: 'KeyA', s: 'KeyS', w: 'KeyW', Shift: 'ShiftLeft' };
  RR.key = (k, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key: k, code: KEY[k], bubbles: true }));
  // pad: a standard-mapping pad the bus polls every frame
  const pad = { id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  RR.pad = pad;
  RR.padOn = (on) => { Object.defineProperty(navigator, 'getGamepads', { configurable: true, writable: true, value: on ? () => [pad, null, null, null] : () => [null, null, null, null] }); };
  RR.padSet = (x, y, r2) => { pad.axes[0] = x; pad.axes[1] = y; pad.buttons[7] = { pressed: r2 > 0.5, touched: r2 > 0, value: r2 }; pad.timestamp++; };
  RR.bus = () => ({ gamepadActive: !!(window.__bus && window.__bus.gamepadActive) });
  return 'rr ok';
})()`;

const TESTS = { jogR: [1, 0, 0], jogL: [-1, 0, 0], turboR: [1, 0, 1], down: [0, 1, 0] };   // stick x, y (+y = screen-down), turbo

export default async function run({ ev, runFrames, saveStrip, say, checkpoint, result, MODE }) {
  say('rr: ' + await ev(PAGE_REC));
  const devices = (process.env.RR_DEVICES ?? 'touch,key,pad').split(',');
  const tests = (process.env.RR_TESTS ?? Object.keys(TESTS).join(',')).split(',');
  const REC = Number(process.env.RR_REC ?? 45);
  result.rr = { tests: [], rec: REC };
  // a WARM-UP possession, not recorded: the first possession after START measured differently from every later one on any device (a key
  // jogR first in the run: 166° on screen, latency 2 f; the same key jogR later, and touch / pad: 90°, 1 f) — so every test follows one
  await ev((m) => { window.__hg.turbo(false); window.__FEL_DEV__.scene.metadata[m].offense(); }, MODE);
  await runFrames(50); await ev(() => window.__hg.emit({ t: 'stick', side: 'L', x: 1, y: 0 })); await runFrames(20);
  await ev(() => window.__hg.emit({ t: 'stick', side: 'L', x: 0, y: 0 })); await runFrames(12);
  for (const device of devices) {
    if (device === 'pad') { await ev(() => { window.__rr.padSet(0, 0, 0); window.__rr.padOn(true); }); await runFrames(3); }
    for (const tn of tests) {
      const [x, y, tb] = TESTS[tn];
      // neutral on this device (a trigger reported, so a full-tilt key is not taken for the turbo: PlayerSlot's fallback)
      await ev((d) => { const RR = window.__rr; if (d === 'touch') { RR.touchStick(0, 0); RR.touchTurbo(false); } else if (d === 'key') { window.__hg.turbo(false); for (const k of ['d', 'a', 's', 'w', 'Shift']) RR.key(k, false); } else RR.padSet(0, 0, 0); }, device);
      await ev((m) => window.__FEL_DEV__.scene.metadata[m].offense(), MODE);
      await runFrames(50);
      await ev(() => { const RR = window.__rr; RR.rows = []; RR.rec = true; });
      await runFrames(2);
      const f0 = await ev(() => window.__hg.frame);
      await ev((a) => {
        const [d, x, y, tb] = a; const RR = window.__rr;
        if (d === 'touch') { if (tb) RR.touchTurbo(true); RR.touchStick(x, y); }
        else if (d === 'key') { if (tb) RR.key('Shift', true); if (x > 0) RR.key('d', true); if (x < 0) RR.key('a', true); if (y > 0) RR.key('s', true); if (y < 0) RR.key('w', true); }
        else RR.padSet(x, y, tb);
      }, [device, x, y, tb]);
      const strip = process.env.STRIPS === '1' && device === 'pad' && tn === 'jogR';
      if (strip) await ev(() => { window.__hg.strip('rr-pad-jogR', 10, 3); });
      await runFrames(REC);
      const bus = await ev(() => window.__rr.bus());
      const rows = await ev(() => { const RR = window.__rr; RR.rec = false; return RR.rows; });
      await ev((d) => { const RR = window.__rr; if (d === 'touch') { RR.touchStick(0, 0); RR.touchTurbo(false); } else if (d === 'key') { for (const k of ['d', 'a', 's', 'w', 'Shift']) RR.key(k, false); } else RR.padSet(0, 0, 0); }, device);
      await runFrames(12);
      result.rr.tests.push({ device, test: tn, stick: [x, y, tb], f0, bus, rows });
      say(`rr ${device} ${tn}: ${rows.length} frames, pad active ${bus.gamepadActive}`);
      if (strip) say(`strip: ${await saveStrip('rr-pad-jogR')}`);
    }
    if (device === 'pad') { await ev(() => window.__rr.padOn(false)); await runFrames(3); }
    await checkpoint('rr ' + device);
  }
}
