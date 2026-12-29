// courts-three (2026-12-29): the three set courts on the game's OWN signed-in /play page, photographed while the game plays. Read-only: nothing here ships.
// The page is `next dev` on the every-screen rig's local throwaway database (../phone-cloth/real.sh shows the hold; ./live.sh is this probe's), signed in as
// the rig's adult "solo", started by TAP TO START like a player. A fake pad plays (the circle and the A taps of _perf-sweep), game time steps 1/60 s a drawn
// frame, and the play runs on a small raster between pictures so software GL gets through the seconds. The dev build's frame-time readout is hidden.
// At each of SHOTS game seconds the raster goes back to the page's own, two frames are drawn, and the PAGE is photographed (the canvas and the HUD over
// it, as a player has it): <OUT>/<TAG>-<mode>-<court>-<profile>-t<second>.png. Then the game goes on.
// Beside the pictures, <OUT>/<TAG>-<mode>-<court>-<profile>.json: what the scene itself says at the last stop:
//   ringTop  the hoop's ring: the highest point of the 30 cm of the hoop furthest out over the court, above the floor's top (core/courtDims RIM_HEIGHT_M is 3.05)
//   set      the set's meshes (`__court_*`), each with its lowest and highest point
//   people   every crowd body drawn (`__crowd_*`: the set's people and the sideline watchers): its feet's height, and whether it stands inside the painted ground's rectangle (it must not)
//   floor    the ground's texture name and size, and how many meshes lie within 2 cm of its top across more than half of it (a second floor)
//   street   the street-set pieces (cage, graffiti, lamps) still visible (none on these three)
//   name     whether the car park's vehicle wears a name (`__court_lot_name`: it must not)
//   draws    the draws and active meshes of the last frame at full size
//   PAGE=http://127.0.0.1:3961 OUT=<dir> MODES=onevone,threevthree LOCATIONS=recgym,lot,nightrun PROFILES=portrait,landscape,wide SHOTS=1.5,4,7 npx tsx scripts/probes/courts-three/live.mts
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { chromiumExe } from '../_chromium.mts';
const E = process.env, OUT = E.OUT ?? '/tmp/courts-live', TAG = E.TAG ?? 'live', CUT = Number(E.CUT ?? 6);
const list = (s: string | undefined, d: string): string[] => (s ?? d).split(',').filter(Boolean);
const SHOTS = list(E.SHOTS, '1.5,4,7').map(Number);
const VIEW: Record<string, { width: number; height: number; dpr: number; phone: boolean }> = {
  portrait: { width: 390, height: 844, dpr: 3, phone: true }, landscape: { width: 844, height: 390, dpr: 3, phone: true }, wide: { width: 1440, height: 900, dpr: 1, phone: false },
};
fs.mkdirSync(OUT, { recursive: true });
const INIT = `(() => { window.__name = (f) => f; let t = 7 >>> 0; Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; })()`;
// the clock steps 1/60 s a drawn frame once the game is on; __stopAt is the next picture's game second, __held is true while the page waits to be photographed
const PLAY = `((CUT) => { const dev = window.__FEL_DEV__, e = dev.scene.getEngine(); window.__hw = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__hw * CUT);
  let vt = performance.now(); performance.now = () => vt; let n = 0, full = 0; window.__g = 0; window.__stopAt = 1e9; window.__held = false;
  const pad = { index: 0, id: 'fake-pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0, buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  navigator.getGamepads = () => [pad]; const ev = new Event('gamepadconnected'); Object.defineProperty(ev, 'gamepad', { value: pad }); window.dispatchEvent(ev);
  window.__resume = (at) => { window.__stopAt = at; window.__held = false; full = 0; e.setHardwareScalingLevel(window.__hw * CUT); };
  e.onEndFrameObservable.add(() => { if (window.__held) return; vt += 1000 / 60; const g = ++n / 60; window.__g = g;
    pad.axes[0] = Math.sin(g * 0.7) * 0.8; pad.axes[1] = -0.6 + Math.cos(g * 0.5) * 0.3; const a = (g % 1.5) < 0.12; pad.buttons[0].pressed = a; pad.buttons[0].value = a ? 1 : 0; pad.timestamp = vt;
    if (g >= window.__stopAt) { if (full === 0) e.setHardwareScalingLevel(window.__hw); if (++full >= 3) window.__held = true; } }); })`;
// what the scene says about itself (the last stop)
const FACTS = `(() => { const sc = window.__FEL_DEV__.scene, e = sc.getEngine(), out = {};
  const box = (m) => { m.computeWorldMatrix(true); const b = m.getBoundingInfo().boundingBox; return [b.minimumWorld, b.maximumWorld]; };
  const ground = sc.meshes.find((m) => m.name === 'venue_ground'); if (!ground) return { err: 'no venue_ground' };
  const [g0, g1] = box(ground), top = g1.y; out.ground = { x: [+g0.x.toFixed(2), +g1.x.toFixed(2)], z: [+g0.z.toFixed(2), +g1.z.toFixed(2)], top: +top.toFixed(3), tex: ground.material && ground.material.albedoTexture ? ground.material.albedoTexture.name + ' ' + ground.material.albedoTexture.getSize().width : null };
  const seen = (m) => m.isEnabled() && m.isVisible && m.getTotalVertices() > 0;
  out.rim = sc.meshes.filter((m) => seen(m) && /rim|ring|hoop/i.test(m.name) && !/^__|player|team|foot/i.test(m.name)).map((m) => { const [a, b] = box(m); return { name: m.name, y: [+(a.y - top).toFixed(3), +(b.y - top).toFixed(3)], w: +(b.x - a.x).toFixed(2), d: +(b.z - a.z).toFixed(2) }; }).slice(0, 12);
  // the ring is what the hoop holds furthest out over the court (+z): the highest point of the hoop's outermost 30 cm is the ring's top
  { const h = sc.meshes.find((m) => seen(m) && /hoop/i.test(m.name) && !/^__/.test(m.name)); if (h) { const p = h.getVerticesData('position'), w = h.computeWorldMatrix(true), V = g1.constructor; let zMax = -1e9; const pts = []; for (let i = 0; i < p.length; i += 3) { const q = V.TransformCoordinates(new V(p[i], p[i + 1], p[i + 2]), w); pts.push(q); if (q.z > zMax) zMax = q.z; } let y = -1e9; for (const q of pts) if (q.z > zMax - 0.3 && q.y > y) y = q.y; out.ringTop = +(y - top).toFixed(3); out.ringOut = +zMax.toFixed(2); } }
  out.set = sc.meshes.filter((m) => /^__court_/.test(m.name)).map((m) => { const [a, b] = box(m); return { name: m.name, seen: seen(m), n: m.thinInstanceCount || 1, y: [+a.y.toFixed(2), +b.y.toFixed(2)] }; });
  out.name = sc.meshes.some((m) => /^__court_lot_name/.test(m.name));
  out.street = sc.meshes.filter((m) => seen(m) && /^(court_cage_|court_graffiti_|pole_stb_|lhead_stb)/.test(m.name)).map((m) => m.name);
  // a second floor: a mesh whose top lies within 2 cm of the ground's top and covers more than half of it
  out.floors = sc.meshes.filter((m) => m !== ground && seen(m)).map((m) => { const [a, b] = box(m); const ox = Math.max(0, Math.min(b.x, g1.x) - Math.max(a.x, g0.x)), oz = Math.max(0, Math.min(b.z, g1.z) - Math.max(a.z, g0.z)); return { name: m.name, top: b.y, thick: b.y - a.y, share: ox * oz / ((g1.x - g0.x) * (g1.z - g0.z)) }; }).filter((f) => f.share > 0.5 && f.thick < 0.2 && Math.abs(f.top - top) < 0.02).map((f) => f.name + ' ' + (f.top - top).toFixed(3));
  // the people: the crowd's bodies are thin instances; each instance's world position is its feet
  const ppl = []; for (const m of sc.meshes) { if (!seen(m) || !m.thinInstanceCount || !/^__crowd_/.test(m.name)) continue; const mats = m.thinInstanceGetWorldMatrices ? m.thinInstanceGetWorldMatrices() : []; for (const w of mats) { const t = w.getTranslation(); ppl.push({ mesh: m.name, x: +t.x.toFixed(2), y: +(t.y - top).toFixed(3), z: +t.z.toFixed(2), on: t.x > g0.x && t.x < g1.x && t.z > g0.z && t.z < g1.z }); } }
  out.people = { n: ppl.length, meshes: [...new Set(ppl.map((p) => p.mesh))], onCourt: ppl.filter((p) => p.on), feet: [Math.min(...ppl.map((p) => p.y)), Math.max(...ppl.map((p) => p.y))], all: ppl };
  const d0 = e._drawCalls ? e._drawCalls.current : 0; out.draws = { draws: d0, active: sc.getActiveMeshes().length, tier: sc.metadata && sc.metadata.felTier, size: e.getRenderWidth() + 'x' + e.getRenderHeight() };
  return out; })()`;
const rig = await import('../../every-screen/rig.mts') as unknown as { people: () => Promise<unknown>; storageState: (p: unknown, who: string) => unknown };
const state = rig.storageState(await rig.people(), 'solo');
const b = await chromium.launch({ executablePath: chromiumExe(), headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const mode of list(E.MODES, 'onevone')) for (const place of list(E.LOCATIONS, 'recgym,lot,nightrun')) for (const prof of list(E.PROFILES, 'portrait,landscape,wide')) {
  const name = `${TAG}-${mode}-${place}-${prof}`; if (E.SKIP_DONE === '1' && fs.existsSync(`${OUT}/${name}.json`)) continue;
  const v = VIEW[prof], t0 = Date.now(), sec = (): string => ((Date.now() - t0) / 1000).toFixed(0) + 's';
  const ctx = await b.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.dpr, isMobile: v.phone, hasTouch: v.phone, storageState: state as never });
  try {
    await ctx.addInitScript({ content: INIT }); const p = await ctx.newPage(); p.setDefaultTimeout(600_000);
    const errs: string[] = [], said: string[] = []; p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    p.on('console', (m) => { const t = m.text(); if (/FEL-COURT\]/.test(t)) said.push(t.slice(0, 200)); });
    await p.goto(`${E.PAGE}/play/${mode}?perf=off&location=${place}${E.QUERY ? '&' + E.QUERY : ''}`, { waitUntil: 'domcontentloaded' });
    const go = p.getByText(/^TAP TO START$/).first(); await go.waitFor({ state: 'visible' }); await p.waitForTimeout(1500);
    const bx = await go.boundingBox(); if (!bx) throw new Error('no start button');
    if (v.phone) await p.touchscreen.tap(bx.x + bx.width / 2, bx.y + bx.height / 2); else await go.click(); await go.waitFor({ state: 'hidden' });
    await p.waitForFunction('!!(window.__FEL_DEV__ && window.__FEL_DEV__.scene)', undefined, { polling: 500 });
    await p.evaluate(`${PLAY}(${CUT})`);
    // the dev build's frame-time readout (core/PerfMonitor, never in production) sits on the score: hidden, so the picture is a player's
    if (E.KEEP_PERF !== '1') await p.evaluate(`(() => { const is = (el) => { const t = el.textContent || ''; return /fps/.test(t) && /vram/.test(t) && /draws/.test(t); }; for (const el of document.querySelectorAll('div,pre')) if (is(el) && ![...el.children].some(is)) el.style.display = 'none'; })()`);
    for (const at of SHOTS) {
      await p.evaluate(`window.__resume(${at})`); await p.waitForFunction('window.__held === true', undefined, { polling: 300 });
      await p.screenshot({ path: `${OUT}/${name}-t${at}.png` }); console.log(name, 't' + at, sec());
    }
    const facts = await p.evaluate(FACTS) as Record<string, unknown>;
    fs.writeFileSync(`${OUT}/${name}.json`, JSON.stringify({ name, url: p.url(), shots: SHOTS, said, errs, ...facts }, null, 1));
    const f = facts as { rim?: unknown; people?: { n: number; onCourt: unknown[]; feet: number[] }; floors?: unknown; street?: unknown[]; name?: boolean; draws?: unknown };
    console.log(name, sec(), 'people', f.people?.n, 'on court', f.people?.onCourt.length, 'feet', JSON.stringify(f.people?.feet), 'floors', JSON.stringify(f.floors), 'street', f.street?.length, 'name', f.name, JSON.stringify(f.draws), said.join(' | '), errs.length ? JSON.stringify(errs.slice(0, 3)) : '');
  } catch (e) { console.log(name, 'FAILED', sec(), String((e as Error).message).slice(0, 300)); }
  await ctx.close();
}
await b.close(); process.exit(0);
