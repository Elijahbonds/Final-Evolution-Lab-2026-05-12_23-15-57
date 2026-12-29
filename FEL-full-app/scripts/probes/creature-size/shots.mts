// CREATURE-SIZE (lane/creature-size, 2026-12-23): the same picture three times: the old stand-in, the new body before this lane, the new body
// after it. Two built sites (./build.sh on the base tree and on this one); the first two sides are the base site with the art switches 0 and 1.
//   BEFORE=<site> AFTER=<site> OUT=<dir> JOB=gallery|story|coast|br [PORT=3987] [ONLY=a,b] [SIDES=old,before,after] [ORIENT=portrait,landscape] \
//     /home/user/wt/gate-run.sh 900 npx tsx scripts/probes/creature-size/shots.mts
//   gallery   one body on a stage, the phone's story camera (play) and close up; the ruler's CSS px (M.stats subjectPx) in gallery.json
//   story     /play/adventure on a phone, the game's own camera: the partner beside the player, the first camp, Stonebanner, the
//             Stillwarden, and a brute (A2's, spawned by the probe: Chapter 1 has none of its own), each held still 6-8 m ahead
//   coast     the Coast on a phone: the partner beside the player, then the Shellhopper on the shore
//   br        the Battle Royale on a phone: the player on the ground with their partner summoned
// Every in-mode shot records whether the body was drawn (an active mesh) and its height on the screen, from its vertices.
import { chromium, type Page } from 'playwright-core';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), APP = path.resolve(HERE, '../../..');
const OUT = process.env.OUT ?? '/tmp/creature-size', JOB = process.env.JOB ?? 'gallery', PORT = Number(process.env.PORT ?? 3987);
const ONLY = (process.env.ONLY ?? '').split(',').filter(Boolean);
const ORIENT = (process.env.ORIENT ?? 'portrait').split(',');
const OFF = { 'art.creatureBodyV1': 0, 'art.foeBodiesV1': 0 }, ON = { 'art.creatureBodyV1': 1, 'art.foeBodiesV1': 1 };
const ALL = [
  { name: 'old', label: 'old stand-in', site: process.env.BEFORE!, feel: OFF }, { name: 'before', label: 'new body, before', site: process.env.BEFORE!, feel: ON },
  { name: 'after', label: 'new body, after', site: process.env.AFTER!, feel: ON },
];
const SIDES = ALL.filter((s) => (process.env.SIDES ?? 'old,before,after').split(',').includes(s.name));
fs.mkdirSync(path.join(OUT, 'raw'), { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let server: ChildProcess | null = null;
const stop = () => { try { server?.kill(); } catch { /* gone */ } server = null; };
process.on('exit', stop); process.on('SIGTERM', () => { stop(); process.exit(143); });
async function serve(site: string): Promise<void> {
  stop(); await sleep(400);
  server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), site, String(PORT)], { stdio: 'ignore' });
  for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/gallery.html`)).ok) return; } catch { /* not yet */ } await sleep(250); }
  throw new Error('no server');
}
const resFile = path.join(OUT, `${JOB}.json`);
const results: Record<string, unknown>[] = fs.existsSync(resFile) ? JSON.parse(fs.readFileSync(resFile, 'utf8')) : [];
const put = (r: Record<string, unknown>) => {
  const i = results.findIndex((x) => x.id === r.id && x.side === r.side && x.shot === r.shot); if (i >= 0) results[i] = r; else results.push(r);
  fs.writeFileSync(resFile, JSON.stringify(results, null, 1)); console.log(JSON.stringify(r));
};
const raw = (id: string, side: string, shot: string) => path.join(OUT, 'raw', `${JOB}-${id}-${shot}-${side}.jpg`);
const snap = (p: Page, f: string) => p.screenshot({ path: f, type: 'jpeg', quality: 88, timeout: 120000 });
/** The three sides beside each other, labelled. */
function triptych(id: string, shot: string, geom: string): void {
  const args: string[] = [];
  for (const s of ALL) { const f = raw(id, s.name, shot); if (fs.existsSync(f)) args.push('-label', s.label, f); }
  if (args.length) execFileSync('montage', [...args, '-tile', 'x1', '-geometry', geom, '-pointsize', '18', '-background', '#222', '-fill', '#eee', '-quality', '86', path.join(OUT, `${JOB}-${id}-${shot}.jpg`)]);
}

const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const VP: Record<string, { width: number; height: number }> = { portrait: { width: 390, height: 844 }, landscape: { width: 844, height: 390 } };
async function open(url: string, orient: string): Promise<{ page: Page; errors: string[]; close(): Promise<void> }> {
  const ctx = await browser.newContext({ viewport: VP[orient], deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript('window.__name = (f) => f');
  const page = await ctx.newPage(), errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (/FEL-MODELS/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await page.goto(`http://127.0.0.1:${PORT}${url}`, { waitUntil: 'load' });
  return { page, errors, close: () => ctx.close() };
}
const q = (feel: object) => encodeURIComponent(JSON.stringify(feel));
/** A body (its root's name) as the frame drew it: is any of its meshes active, and its height on the screen from its vertices (CSS px). */
const RULER = (root: string) => `(() => { const s = window.__FEL_DEV__.scene, r = s.getTransformNodeByName(${JSON.stringify(root)}); if (!r) return null;
  const e = s.getEngine(), cam = s.activeCamera, W = e.getRenderWidth(), H = e.getRenderHeight(), t = s.getTransformMatrix().m; let mn = 1e9, mx = -1e9, active = 0, n = 0;
  const am = s.getActiveMeshes(); const set = new Set(); for (let i = 0; i < am.length; i++) set.add(am.data[i]);
  for (const m of r.getChildMeshes(false)) { if (!m.isEnabled()) continue; n++; if (set.has(m)) active++; const p = m.getVerticesData('position'); if (!p) continue; const w = m.computeWorldMatrix(true).m;
    for (let i = 0; i < p.length; i += 3) { const x = p[i] * w[0] + p[i + 1] * w[4] + p[i + 2] * w[8] + w[12], y = p[i] * w[1] + p[i + 1] * w[5] + p[i + 2] * w[9] + w[13], z = p[i] * w[2] + p[i + 1] * w[6] + p[i + 2] * w[10] + w[14];
      const cy = x * t[1] + y * t[5] + z * t[9] + t[13], cw = x * t[3] + y * t[7] + z * t[11] + t[15]; if (cw <= 0) continue; const sy = (0.5 - (cy / cw) * 0.5) * H; mn = Math.min(mn, sy); mx = Math.max(mx, sy); } }
  const c = cam.globalPosition, o = r.getAbsolutePosition(); return { meshes: n, drawn: active, px: +((mx - mn) * e.getHardwareScalingLevel()).toFixed(1), camM: +Math.hypot(c.x - o.x, c.y - o.y, c.z - o.z).toFixed(1) }; })()`;
const FREEZE = `(() => { const s = window.__FEL_DEV__.scene, e = s.getEngine(); window.__loops = e._activeRenderLoops.slice(); e.stopRenderLoop(); s.render(); s.render(); })()`;
/** One frozen frame's cost: every WebGL draw (shadow map and post passes too) and the active meshes. The rows' sweeps never call a Battle
 *  Royale partner out and never start a story fight, so this is where those bodies' own cost is read. */
const COST = `(() => { const s = window.__FEL_DEV__.scene, gl = s.getEngine()._gl, F = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'], o = {}; let n = 0;
  for (const f of F) { o[f] = gl[f]; gl[f] = function () { n++; return o[f].apply(gl, arguments); }; }
  let worst = 0; for (let i = 0; i < 3; i++) { n = 0; s.render(); worst = Math.max(worst, n); } for (const f of F) gl[f] = o[f];
  return { draws: worst, active: s.getActiveMeshes().length }; })()`;
/** WATCH=1: over every live frame, is a baked body whose drawn middle is on the screen also an active mesh? Reads cached matrices only: RULER
 *  recomputes them, which would heal a stale box just before the picture. (`doNotSyncBoundingInfo` finds the bodies of the build before the
 *  fix, the control. A RULER `drawn: 0` alone can be the engine's list emptied between frames: any mesh's dispose empties it.) */
const WATCH = `(() => { if (window.__watch) return; const s = window.__FEL_DEV__.scene, w = window.__watch = { frames: 0, seen: 0, missed: 0, first: [] };
  s.onAfterRenderObservable.add(() => { w.frames++; const am = s.getActiveMeshes(), set = new Set(); for (let i = 0; i < am.length; i++) set.add(am.data[i]); const t = s.getTransformMatrix().m;
    for (const m of s.meshes) { if (!(m.doNotSyncBoundingInfo || (m.metadata && m.metadata.felBaked)) || !m.isEnabled() || !m.isVisible) continue; const p = m.getVerticesData('position'); if (!p) continue; const k = m.getWorldMatrix().m; let on = 0, q = 0;
      for (let i = 0; i < p.length; i += 48) { q++; const x = p[i] * k[0] + p[i + 1] * k[4] + p[i + 2] * k[8] + k[12], y = p[i] * k[1] + p[i + 1] * k[5] + p[i + 2] * k[9] + k[13], z = p[i] * k[2] + p[i + 1] * k[6] + p[i + 2] * k[10] + k[14];
        const cw = x * t[3] + y * t[7] + z * t[11] + t[15]; if (cw > 0.1 && Math.abs(x * t[0] + y * t[4] + z * t[8] + t[12]) < cw && Math.abs(x * t[1] + y * t[5] + z * t[9] + t[13]) < cw) on++; }
      if (on < q / 2) continue; w.seen++; if (set.has(m)) continue; w.missed++;
      if (w.first.length < 6) { const c = m.getBoundingInfo().boundingBox.centerWorld; w.first.push({ f: w.frames, m: m.name, parent: m.parent && m.parent.name, active: am.length, world: [k[12], k[13], k[14]].map((v) => +v.toFixed(2)), box: [c.x, c.y, c.z].map((v) => +v.toFixed(2)), far: s.activeCamera.maxZ, cam: s.activeCamera.name, cams: (s.activeCameras || []).length }); } } }); })()`;
const THAW = `(() => { const e = window.__FEL_DEV__.scene.getEngine(); for (const f of window.__loops || []) e.runRenderLoop(f); })()`;

const GALLERY: [string, string, object?][] = [
  ['partner-pup-s2', 'road:cinderpup:2'], ['partner-pup-s1', 'road:cinderpup:1'], ['partner-pup-s0', 'road:cinderpup:0'],
  ['partner-strider-s2', 'road:strideraptor:2'], ['partner-sprout-s2', 'road:gardenite:2'], ['partner-sprout-s0', 'road:gardenite:0'],
  ['brute', 'mon:brute:0.9:2.6'], ['stonebanner', 'mon:brute:1.1:3.1'], ['stillwarden', 'mon:boss:1.6:4.2'],
  ['skitter', 'mon:skitter:0.45:1.2'], ['caster', 'mon:caster:0.5:1.8'], ['flyer', 'mon:flyer:0.6:1.0'], ['swarm', 'mon:swarm:0.35:0.9'], ['glint', 'mon:flyer:0.5:0.8:light'],
];
async function gallery(): Promise<void> {
  const list = GALLERY.filter(([id]) => !ONLY.length || ONLY.includes(id));
  for (const side of SIDES) {
    await serve(side.site);
    const o = await open(`/gallery.html?tier=mobile&feel=${q(side.feel)}`, 'portrait');
    await o.page.waitForFunction('!!window.__MA', null, { timeout: 120000 });
    const ma = (js: string) => o.page.evaluate(`(async () => { const M = window.__MA; return ${js}; })()`);
    for (const [id, subject] of list) {
      const info = await ma(`M.load(${JSON.stringify(subject)})`) as { width: number; height: number };
      await ma(`M.pose('idle', 0.37)`);
      for (const shot of ['play', 'close']) {
        // play: the story's follow camera. close: the whole body filling the frame, three-quarter
        await ma(`M.view(30, '${shot === 'play' ? 'play' : 'fit'}')`); await sleep(350);
        await snap(o.page, raw(id, side.name, shot));
        put({ id, side: side.name, shot, px: ((await ma('M.stats()')) as { subjectPx: number }).subjectPx, tall: info.height, wide: info.width });
      }
    }
    if (o.errors.length) console.log('errors', side.name, o.errors);
    await o.close();
  }
  for (const [id] of list) { triptych(id, 'play', '390x844+4+4'); triptych(id, 'close', '390x844+4+4'); }
}

const SEAM = 'window.__FEL_DEV__.scene.metadata.adventure';
/** id, the encounter that spawns it (or null), the foe's actor (null = the partner), where it stands, how far in front the player stands. */
const STORY: { id: string; enc?: string; spawn?: string; foe: string | null; at: [number, number]; gap: number }[] = [
  { id: 'partner', foe: null, at: [0, -330], gap: 0 }, { id: 'camp', enc: 'w1.camp1', foe: 'c1.skitter.1', at: [-1.6, -304], gap: 5 },
  { id: 'brute', spawn: 'brute', foe: 'probe.brute', at: [0, -282], gap: 5.5 }, { id: 'stonebanner', enc: 'w1.mid', foe: 'mid.champion', at: [0, -262], gap: 6 },
  { id: 'stillwarden', enc: 'w1.boss', foe: 'boss.ch1', at: [0, -140], gap: 7 },
];
async function story(): Promise<void> {
  const list = STORY.filter((s) => !ONLY.length || ONLY.includes(s.id));
  for (const orient of ORIENT) for (const side of SIDES) {
    await serve(side.site);
    const o = await open(`/play/adventure/index.html?beat=b05-rail&perf=off&feel=${q(side.feel)}`, orient);
    const pick = await o.page.waitForSelector('[data-testid="adventure-partner-picker"], [data-testid="adventure-start"]', { timeout: 180000 }).then((h) => h.getAttribute('data-testid')).catch(() => null);
    if (pick === 'adventure-partner-picker') { await o.page.locator('[data-testid^="partner-species-"]').first().tap().catch(() => {}); await sleep(300); await o.page.getByTestId('adventure-partner-confirm').tap().catch(() => {}); }
    await o.page.waitForSelector('[data-testid="adventure-start"]:not([disabled])', { timeout: 300000 });
    await o.page.getByTestId('adventure-start').tap();
    for (let k = 0; k < 40; k++) { if (await o.page.evaluate(`(() => { const a = ${SEAM}; if (!a) return null; if (a.session.paused) a.session.runner.skipScene(); return a.session.paused; })()`).catch(() => null) === false) break; await sleep(300); }
    await sleep(6000);
    for (const s of list) {
      const id = `${s.id}${orient === 'portrait' ? '' : '-wide'}`;
      const [x, z] = s.at, pz = z - s.gap;
      const foe = await o.page.evaluate(`(() => { const a = ${SEAM}, rt = a.session.runtime, h = a.host; clearInterval(window.__pin); rt.warpParty('w1', 'w1.start');
        ${s.enc ? `rt.startEncounter(${JSON.stringify(s.enc)});` : ''}
        ${s.spawn ? `if (!h.world.actors.get('probe.brute')) { rt.live.set('probe', rt.spawnEncounter({ id: 'probe', monsters: [{ id: 'probe.brute', def: 'brute', pos: { x: 0, y: 0, z: ${z} } }] })); }` : ''}
        const p = h.player, r = h.partnerActor, f = ${s.foe ? `h.world.actors.get(${JSON.stringify(s.foe)})` : 'null'};
        const hold = (q, x, z, yaw) => { if (!q) return; q.pos.x = x; q.pos.z = z; q.pos.y = 0; q.vel.x = q.vel.y = q.vel.z = 0; q.facingYaw = yaw; if (q.kind === 'player' || q.kind === 'partner') q.stats.hp.cur = q.stats.hp.max; };
        const pin = () => { hold(p, ${x}, ${pz}, 0); hold(r, ${x} - 1.35, ${pz} + (${s.foe ? 0.6 : 1.4}), ${s.foe ? 0 : 2.4}); if (f) hold(f, ${x}, ${z}, Math.PI); };
        pin(); window.__pin = setInterval(pin, 8); return f ? f.id : (r ? r.id : null); })()`);
      if (process.env.WATCH) await o.page.evaluate(WATCH);
      await sleep(4500);
      await o.page.evaluate(FREEZE);
      const partner = await o.page.evaluate(`${SEAM}.host.partnerActor.id`);
      put({ id, side: side.name, shot: 'mode', body: foe, ...(await o.page.evaluate(RULER(`adv_${foe}`)) as object), partner: await o.page.evaluate(RULER(`adv_${partner}`)), cost: await o.page.evaluate(COST) });
      await snap(o.page, raw(id, side.name, 'mode'));
      await o.page.evaluate(THAW);
      if (process.env.WATCH) console.log('watch', side.name, id, JSON.stringify(await o.page.evaluate('window.__watch')));
    }
    if (o.errors.length) console.log('errors', side.name, o.errors);
    await o.close();
  }
  for (const orient of ORIENT) for (const s of list) triptych(`${s.id}${orient === 'portrait' ? '' : '-wide'}`, 'mode', orient === 'portrait' ? '520x1125+4+4' : '844x390+4+4');
}

/** The partner's (or a creature's) root in a scene that publishes no actor: the first body root whose name matches. */
const ROOT = (re: string) => `(() => { const n = window.__FEL_DEV__.scene.transformNodes.find((t) => new RegExp(${JSON.stringify(re)}).test(t.name) && !/_(pose|foe)$/.test(t.name) && t.isEnabled()); return n ? n.name : null; })()`;
async function coast(): Promise<void> {
  for (const orient of ORIENT) for (const side of SIDES) {
    await serve(side.site);
    const o = await open(`/zone.html?perf=off&feel=${q(side.feel)}`, orient), w = orient === 'portrait' ? '' : '-wide';
    await o.page.waitForFunction('window.__phase === "playing" || window.__err', null, { timeout: 300000 });
    await sleep(5000);
    const at = await o.page.evaluate('window.__coast()') as { x: number; z: number };
    // a short run and a stop, so the partner stands in its own follow slot
    await o.page.evaluate(`window.__drive({ x: ${at.x - 6}, z: ${at.z + 6} })`); await sleep(6000); await o.page.evaluate('window.__drive(null)'); await sleep(2500);
    for (const [id, re] of [['partner', '^adv_partner'], ['shellhopper', '^adv_coast_c_shellhopper$']] as const) {
      if (ONLY.length && !ONLY.includes(id)) continue;
      if (id === 'shellhopper') {
        const h = await o.page.evaluate(`(() => { const n = window.__FEL_DEV__.scene.getTransformNodeByName('adv_coast_c_shellhopper'); return n ? { x: n.position.x, z: n.position.z } : null; })()`) as { x: number; z: number } | null;
        if (h) { await o.page.evaluate(`window.__drive({ x: ${h.x + 4}, z: ${h.z} })`); await sleep(14000); await o.page.evaluate('window.__drive(null)'); await sleep(1500); }
      }
      const root = await o.page.evaluate(ROOT(re)) as string | null;
      await o.page.evaluate(FREEZE);
      put({ id: `${id}${w}`, side: side.name, shot: 'mode', body: root, ...(root ? await o.page.evaluate(RULER(root)) as object : {}), zone: await o.page.evaluate('(() => { const c = window.__coast(); return [Math.round(c.x), Math.round(c.z), c.partner && +c.partner.gap.toFixed(1)]; })()') });
      await snap(o.page, raw(`${id}${w}`, side.name, 'mode'));
      await o.page.evaluate(THAW);
    }
    if (o.errors.length) console.log('errors', side.name, o.errors);
    await o.close();
  }
  for (const orient of ORIENT) for (const id of ['partner', 'shellhopper']) triptych(`${id}${orient === 'portrait' ? '' : '-wide'}`, 'mode', orient === 'portrait' ? '520x1125+4+4' : '844x390+4+4');
}

async function br(): Promise<void> {
  const M = 'window.__FEL_DEV__.scene.metadata.adventureBr.match';
  for (const orient of ORIENT) for (const side of SIDES) {
    await serve(side.site);
    const w = orient === 'portrait' ? '' : '-wide';
    const o = await open(`/perf.html?mode=adventure_br&perf=off&raster=1&feel=${q(side.feel)}`, orient);
    await o.page.waitForFunction('window.__phase === "playing" || window.__err', null, { timeout: 300000 });
    await sleep(3000);
    if (process.env.WATCH) await o.page.evaluate(WATCH);
    // on the ground at a quiet spot, the partner called the way the bond calls it, both held still
    const who = await o.page.evaluate(`(() => { const m = ${M}, p = m.player, f = m.fighterOf(p.id); const g = m.world.groundY(30, 30) ?? 0; p.pos.x = 30; p.pos.z = 30; p.pos.y = g; m.movement.reset(p.id); p.facingYaw = 0; p.grounded = true;
      let s = m.world.actors.get(p.id + ':summon'); if (!s) { s = m.spawnSummon(f); if (s) f.summonId = s.id; f.summonLeftSec = 600; }
      const hold = (q, x, z, yaw) => { if (!q) return; q.pos.x = x; q.pos.z = z; q.pos.y = m.world.groundY(x, z) ?? g; q.vel.x = q.vel.y = q.vel.z = 0; q.facingYaw = yaw; q.grounded = true; q.stats.hp.cur = q.stats.hp.max; };
      window.__pin = setInterval(() => { hold(p, 30, 30, 0); hold(s, 31.7, 30.9, 2.4); }, 8); return { id: s && s.id, partner: f.partner }; })()`) as { id: string | null; partner: unknown };
    await sleep(6000);
    await o.page.evaluate(FREEZE);
    put({ id: `partner${w}`, side: side.name, shot: 'mode', body: who.id, ...(who.id ? await o.page.evaluate(RULER(`adv_${who.id}`)) as object : {}), creature: (who.partner as { creature?: unknown })?.creature, cost: await o.page.evaluate(COST) });
    if (process.env.WATCH) console.log('watch', side.name, `partner${w}`, JSON.stringify(await o.page.evaluate('window.__watch')));
    await snap(o.page, raw(`partner${w}`, side.name, 'mode'));
    if (o.errors.length) console.log('errors', side.name, o.errors);
    await o.close();
  }
  for (const orient of ORIENT) triptych(`partner${orient === 'portrait' ? '' : '-wide'}`, 'mode', orient === 'portrait' ? '520x1125+4+4' : '844x390+4+4');
}

try { if (JOB === 'gallery') await gallery(); else if (JOB === 'story') await story(); else if (JOB === 'coast') await coast(); else await br(); }
finally { await browser.close(); stop(); }
process.exit(0);
