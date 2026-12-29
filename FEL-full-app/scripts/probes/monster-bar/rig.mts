// MONSTER-BAR rig (lane/monster-bar, 2026-12-26): the storm-born's sculpted bodies in the REAL fight, today's body beside them. The page is
// ch2-rig's (JOB=bundle there builds SITE). The game's own loop is taken over and stepped a thirtieth of a second at a time, so both sides
// see the same fight and a film has no dropped frame.
//   gate-run.sh 880 env SITE=<site> OUT=<dir> SIDES='new={"art.monsterOne":1};today={}' VIEWS=desktop,portrait npx tsx scripts/probes/monster-bar/rig.mts
// JOB=shots (every attack at its wind-up and its blow, hurt, open, beaten; the play camera and a close one), JOB=film (FRAMES frames as JPGs), JOB=facts.
import { chromium, type Page } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const E = process.env, OUT = E.OUT ?? '/tmp/monster-bar', SITE = E.SITE ?? path.join(OUT, 'site'), PORT = Number(E.PORT ?? 3988), JOB = E.JOB ?? 'shots', WHO = E.WHO ?? 'mid.downpour', BEAT = E.BEAT ?? 'b10-downpour';
const SIDES = (E.SIDES ?? 'new={"art.monsterOne":1};today={}').split(';').filter(Boolean).map((s) => { const i = s.indexOf('='); return { name: s.slice(0, i), feel: JSON.parse(s.slice(i + 1)) as Record<string, number> }; });
const VIEW: Record<string, { w: number; h: number; dpr: number; touch: boolean }> = { desktop: { w: 1280, h: 720, dpr: 1, touch: false }, portrait: { w: 390, h: 844, dpr: 2, touch: true }, landscape: { w: 844, h: 390, dpr: 2, touch: true } };
fs.mkdirSync(OUT, { recursive: true });
const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' }); process.on('exit', () => server.kill());
for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/`)).status < 500) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }
const TAKE = `(() => { const s = window.__FEL_DEV__.scene, e = s.getEngine(), A = s.metadata.adventure, h = A.host; const loops = e._activeRenderLoops.slice(); e.stopRenderLoop(); let ms = 1000 / 30; e.getDeltaTime = () => ms; let clock = performance.now(); if (${JOB !== 'cost'}) performance.now = () => clock;   // one stepped clock for the step, the players' clips and everything timed
  const M = window.__M = { s, e, A, h, foe: () => h.world.actors.get(${JSON.stringify(WHO)}), tell: () => h.combat.telegraphOf(${JSON.stringify(WHO)}), scale: e.getHardwareScalingLevel(), safe: true, demo: ${!!E.DEMO},
    frame() { const p = h.player; if (M.safe && !M.demo) { p.stats.hp.cur = p.stats.hp.max; } if (A.session.paused && !M.demo) A.session.runner.skipScene(); clock += ms; for (const f of loops) f(); },
    fast(n, until) { e.setHardwareScalingLevel(12); let i = 0; for (; i < n; i++) { M.frame(); if (until && until(M)) break; } e.setHardwareScalingLevel(M.scale); return i; },
    brain() { const g = Map.prototype.get; let b = null; Map.prototype.get = function (k) { const v = g.call(this, k); if (v && v.brain) b = v.brain; return v; }; try { M.tell(); } finally { Map.prototype.get = g; } return b; },
    next(id) { const b = M.brain(); if (b) b.forced = b.attacks.find((x) => x.id === id) || null; },
    /** The player's body as it is drawn: his state, how high his root is, which clips play on him, and how high his hips, head and feet are. */
    me() { const p = M.h.player, near = (v) => Math.hypot(v.x - p.pos.x, v.z - p.pos.z); let best = null;
      for (const k of s.skeletons) { const m = s.meshes.find((x) => x.skeleton === k && x.isEnabled()), hips = k.bones.find((b) => /hips/i.test(b.name)); if (!m || !hips || /^(downpour|gust|drizzle|skitter|pack)_/.test(hips.name)) continue; const at = (b) => { const n = b.getTransformNode(); return n ? n.computeWorldMatrix(true).getTranslation() : b.getAbsolutePosition(m); }, w = at(hips); if (near(w) < 1.5 && (!best || near(w) < best.d)) best = { d: near(w), k, m, w, at }; }
      if (!best) return { none: s.skeletons.map((k) => k.name + ' ' + k.bones.length + ' ' + (k.bones.find((b) => /hips/i.test(b.name)) || {}).name) };
      const y = (re) => { const k = best.k.bones.filter((b) => re.test(b.name)).map((b) => best.at(b).y); return k.length ? +Math.min(...k).toFixed(2) : null; }, mine = new Set([...best.k.bones, ...best.k.bones.map((b) => b.getTransformNode()).filter(Boolean)]);
      return { state: p.state, sec: +(p.stateSec || 0).toFixed(2), stun: +(p.stunSec || 0).toFixed(2), y: +p.pos.y.toFixed(2), ground: p.grounded, hips: +best.w.y.toFixed(2), head: y(/head$/i), foot: y(/foot/i), clips: s.animationGroups.filter((g) => g.animatables.length && g.targetedAnimations.some((t) => mine.has(t.target))).map((g) => { const a = g.animatables[0]; return g.name + (g.isPlaying ? '' : ' (held)') + ' ' + a.masterFrame.toFixed(0) + '/' + g.to.toFixed(0) + ' w' + (a.weight ?? 1).toFixed(2); }) }; },
    still() { ms = 0.01; clock += ms; s.render(); ms = 1000 / 30; },
    near(ex, ey, ez, ty) { const f = M.foe() || M.last; if (!f) return () => {}; M.last = f; const c = s.activeCamera, y = f.facingYaw, X = new c.position.constructor(f.pos.x + Math.cos(y) * ex + Math.sin(y) * ez, f.pos.y + ey, f.pos.z - Math.sin(y) * ex + Math.cos(y) * ez), keep = [c.position.clone(), c.fov, c.rotationQuaternion && c.rotationQuaternion.clone(), c.rotation.clone()]; c.position.copyFrom(X); c.setTarget(new X.constructor(f.pos.x, f.pos.y + ty, f.pos.z)); c.fov = 0.62; M.still(); return () => { c.position.copyFrom(keep[0]); c.fov = keep[1]; c.rotation.copyFrom(keep[3]); if (keep[2]) c.rotationQuaternion = keep[2]; }; } };
  return A.state(); })()`;
const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const ATTACKS = (E.ATTACKS ?? '4-overhead=brute.overhead,5-sweep=brute.sweep').split(',').filter(Boolean).map((x) => x.split('=')), FAR = Number(E.FAR ?? 14), CLOSE = Number(E.STAND ?? 2.6);
const NEAR = E.NEAR ?? '1.3, 1.9, 5.6, 1.6';   // where the close camera stands, from the foe: inside the storm's wall (7 m at its smallest)
/** Processor time used so far by the browser and everything it started (ms): what a frame costs whatever else the machine is doing. */
const cpuMs = () => { const st = new Map<number, [number, number]>(); for (const d of fs.readdirSync('/proc')) if (/^\d+$/.test(d)) { try { const f = fs.readFileSync(`/proc/${d}/stat`, 'utf8').split(') ').pop()!.split(' '); st.set(Number(d), [Number(f[1]), Number(f[11]) + Number(f[12])]); } catch { /* gone */ } } const mine = (p: number): boolean => { for (let q = p, i = 0; q > 1 && i < 20; i++) { if (q === process.pid) return true; q = st.get(q)?.[0] ?? 0; } return false; }; let t = 0; for (const [p, [, c]] of st) if (p !== process.pid && mine(p)) t += c; return t * 10; };
const facts: Record<string, unknown>[] = [];
async function boot(v: string, feel: Record<string, number>): Promise<{ page: Page; done: () => Promise<void>; errs: string[] }> {
  const V = VIEW[v], ctx = await browser.newContext({ viewport: { width: V.w, height: V.h }, deviceScaleFactor: V.dpr, isMobile: V.touch, hasTouch: V.touch }); await ctx.addInitScript('window.__name = (f) => f');
  const page = await ctx.newPage(), errs: string[] = []; let props = false;
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 300))); page.on('console', (m) => { const t = m.text(); if (/story dress: \d+ props/.test(t)) props = true; if (/FEL-MONSTER|FEL-CH2|shader|Shader|GLSL/i.test(t)) { errs.push(t.slice(0, 600)); console.log('   page:', t.slice(0, 600)); } });
  await page.goto(`http://127.0.0.1:${PORT}/play/adventure/index.html?beat=${BEAT}&perf=off${E.DEMO ? '&demo=1' : ''}&feel=${encodeURIComponent(JSON.stringify(feel))}`, { waitUntil: 'load' });
  const press = (sel: string) => (V.touch ? page.locator(sel).first().tap() : page.locator(sel).first().click()).catch(() => {});
  const first = await page.waitForSelector('[data-testid="adventure-partner-picker"], [data-testid="adventure-start"]', { timeout: 180000 }).then((x) => x.getAttribute('data-testid'));
  if (first === 'adventure-partner-picker') { await press('[data-testid^="partner-species-"]'); await page.waitForTimeout(300); await press('[data-testid="adventure-partner-confirm"]'); }
  await page.waitForSelector('[data-testid="adventure-start"]:not([disabled])', { timeout: 300000 }); await press('[data-testid="adventure-start"]');
  await page.waitForFunction('!!(window.__FEL_DEV__ && window.__FEL_DEV__.scene.metadata && window.__FEL_DEV__.scene.metadata.adventure)', undefined, { timeout: 60000 });
  await page.waitForTimeout(4000); for (let i = 0; i < 120 && !props; i++) await page.waitForTimeout(500);
  if (feel['art.monsterOne']) await page.waitForFunction(`window.__FEL_DEV__.scene.meshes.some((m) => m.name === '${WHO.split('.').pop()}' || (m.metadata && m.metadata.felCreature))`, undefined, { timeout: 60000 }).catch(() => errs.push('no sculpted body arrived'));
  await page.waitForTimeout(1500); console.log('boot', v, JSON.stringify(await page.evaluate(TAKE)));
  return { page, errs, done: () => ctx.close() };
}
const shot = (page: Page, name: string) => page.screenshot({ path: path.join(OUT, `${name}.jpg`), type: 'jpeg', quality: 88, timeout: 120000 });
/** The player walks up to it and stands off `m` metres in front, the camera behind him. */
const stand = (m: number) => `(() => { const M = window.__M, f = M.foe(), p = M.h.player; const y = Math.atan2(p.pos.x - f.pos.x, p.pos.z - f.pos.z); p.pos.x = f.pos.x + Math.sin(y) * ${m}; p.pos.z = f.pos.z + Math.cos(y) * ${m}; p.facingYaw = y + Math.PI; })()`;
const SEE = `(() => { const M = window.__M, f = M.foe(), t = M.tell(), p = M.h.player; return { beat: M.A.state().beat, foe: f && { hp: f.stats.hp.cur, x: +f.pos.x.toFixed(2), z: +f.pos.z.toFixed(2), v: +Math.hypot(f.vel.x, f.vel.z).toFixed(2), stun: f.stunSec }, tell: t && [t.attackId, t.phase, +t.t01.toFixed(2)], p: [+p.pos.x.toFixed(1), +p.pos.z.toFixed(1)], me: window.__M.me(), paused: M.A.session.paused }; })()`;
try {
  for (const v of (E.VIEWS ?? 'desktop').split(',')) for (const side of SIDES) {
    const t0 = Date.now(), { page, errs, done } = await boot(v, side.feel), tag = `${v}-${side.name}`; page.setDefaultTimeout(600000);
    if (E.AT) await page.evaluate(`(() => { const p = window.__M.h.player; [p.pos.x, p.pos.z] = [${E.AT}]; })()`);   // AT=x,z: he starts here, near enough for a foe that lives further on
    const both = async (n: string) => {
      await page.evaluate('window.__M.still()'); await shot(page, `${tag}-${n}`);
      if (E.CLOSE !== '0') { await page.evaluate(`window.__back = window.__M.near(${NEAR})`); await shot(page, `${tag}-${n}-close`); await page.evaluate('window.__back()'); }
      console.log(tag, n, JSON.stringify(await page.evaluate(SEE)), `${Math.round((Date.now() - t0) / 1000)}s`);
    };
    const found = await page.evaluate('window.__M.fast(900, (M) => !!M.foe())'); console.log(tag, 'the foe after', found, 'frames', JSON.stringify(await page.evaluate(SEE)));
    if (JOB === 'why') {   // what darkens the floor: the play camera at a wind-up, one suspect switched off at a time
      await page.evaluate(stand(FAR)); await page.evaluate('window.__M.fast(90)'); await page.evaluate(stand(CLOSE)); await page.evaluate('window.__M.fast(20)');
      const lum = async (n: string) => { await page.evaluate('window.__M.still()'); await shot(page, `${tag}-why-${n}`); };
      console.log(tag, JSON.stringify(await page.evaluate(`(() => { const s = window.__M.s, c = s.activeCamera, f = window.__M.foe().pos, near = (m) => { const b = m.getBoundingInfo().boundingBox; return b.minimumWorld.x < f.x + 2 && b.maximumWorld.x > f.x - 2 && b.minimumWorld.z < f.z + 2 && b.maximumWorld.z > f.z - 2; };
        return { fog: [s.fogMode, s.fogDensity, s.fogStart, s.fogEnd], env: s.environmentIntensity, eye: [c.position.x, c.position.y, c.position.z, c.fov], exposure: s.imageProcessingConfiguration.exposure, contrast: s.imageProcessingConfiguration.contrast,
          lights: s.lights.map((l) => [l.name, l.getClassName(), l.intensity, l.isEnabled(), l.range, l.position && [l.position.x, l.position.y, l.position.z].map(Math.round), l.getShadowGenerator && l.getShadowGenerator() ? [l.getShadowGenerator().getClassName(), l.getShadowGenerator().darkness, (l.getShadowGenerator().getShadowMap().renderList || []).map((m) => m.name)] : null]),
          posts: (c._postProcesses || []).filter(Boolean).map((p) => p.name), pipes: Object.keys(s.postProcessRenderPipelineManager._renderPipelines || {}),
          under: s.meshes.filter((m) => m.isEnabled() && m.isVisible && m.getTotalVertices() && near(m)).map((m) => [m.name, m.material && m.material.name, m.material && m.material.getClassName(), m.material && m.material.alpha, m.visibility, +m.getBoundingInfo().boundingBox.minimumWorld.y.toFixed(2), +m.getBoundingInfo().boundingBox.maximumWorld.y.toFixed(2), m.renderingGroupId]) }; })()`)));
      await lum('0-as-it-is');
      const off: [string, string, string][] = [
        ['1-no-storm', "s.getMeshByName('ch2_storm').visibility = 0", "s.getMeshByName('ch2_storm').visibility = 1"],
        ['2-storm-casts-nothing', "window.__g = s.lights.map((l) => l.getShadowGenerator && l.getShadowGenerator()).find(Boolean); if (window.__g) { const l = window.__g.getShadowMap().renderList; window.__k = l.slice(); for (let i = l.length; i--;) if (/^ch2_storm/.test(l[i].name)) l.splice(i, 1); }", "if (window.__g) { const l = window.__g.getShadowMap().renderList; l.length = 0; l.push(...window.__k); }"],
        ['3-no-shadows', 's.shadowsEnabled = false', 's.shadowsEnabled = true'],
        ['4-no-posts', 's.postProcessesEnabled = false', 's.postProcessesEnabled = true'],
        ['5-no-pipes', "window.__p = c._postProcesses.slice(); c._postProcesses.forEach((p, i) => { if (p && /ssao|SSAO|depth|dof|ao/i.test(p.name)) c._postProcesses[i] = null; })", 'c._postProcesses = window.__p'],
        ['6-no-ao', "window.__a = c._postProcesses.slice(); s.postProcessRenderPipelineManager.detachCamerasFromRenderPipeline('felSsao', c)", "s.postProcessRenderPipelineManager.attachCamerasToRenderPipeline('felSsao', c)"],
        ['7-no-glow', 's.effectLayers.forEach((l) => { l.isEnabled = false; })', 's.effectLayers.forEach((l) => { l.isEnabled = true; })'],
        ['8-no-image', 'window.__i = s.imageProcessingConfiguration.isEnabled; s.imageProcessingConfiguration.isEnabled = false', 's.imageProcessingConfiguration.isEnabled = window.__i'],
      ];
      for (const [n, go, back] of off) { await page.evaluate(`(() => { const s = window.__M.s, c = s.activeCamera; ${go}; s.render(); s.render(); })()`); await lum(n); await page.evaluate(`(() => { const s = window.__M.s, c = s.activeCamera; ${back}; s.render(); })()`); }
      await done(); continue;
    }
    if (JOB === 'down') {   // the player knocked down: which clip, and where it puts him, frame after frame
      for (const [n, go] of [['stunned', 'p.stunSec = 1.6'], ['ko', 'p.stats.hp.cur = 0; M.safe = false']]) { await page.evaluate(`(() => { const M = window.__M, p = M.h.player; ${go}; })()`); for (let i = 0; i < 12; i++) { await page.evaluate('window.__M.fast(3)'); console.log(tag, n, i, JSON.stringify(await page.evaluate('window.__M.me()'))); if (i % 4 === 3) { await page.evaluate('window.__M.still()'); await shot(page, `${tag}-down-${n}-${i}`); } } await page.evaluate('window.__M.fast(60)'); }
      await done(); continue;
    }
    if (JOB === 'disc') {   // the danger disc under a wind-up: out of the shadow map as it ships, then put back in as it was, the same frozen frame
      await page.evaluate(stand(FAR)); await page.evaluate('window.__M.fast(90)'); await page.evaluate(stand(CLOSE)); await page.evaluate('window.__M.fast(150, (M) => { const t = M.tell(); return !!t && t.t01 > 0.6; })');
      await page.evaluate(`(() => { const M = window.__M; for (let i = 0; i < 3; i++) { M.h.player.lock = { actorId: ${JSON.stringify(WHO)}, part: null, hard: true }; M.frame(); } })()`);   // and locked on, so the ring is up
      await page.evaluate('window.__M.still(); window.__M.still()'); await shot(page, `${tag}-disc-out`);
      console.log(tag, 'discs shown', JSON.stringify(await page.evaluate(`(() => { const s = window.__M.s, d = s.meshes.filter((m) => /^adv_(tell_|lock_reticle)/.test(m.name)), g = s.lights.map((l) => l.getShadowGenerator && l.getShadowGenerator()).find(Boolean), was = g.getShadowMap().renderList.filter((m) => d.includes(m)).length; d.forEach((m) => g.addShadowCaster(m, false)); return { shown: d.filter((m) => m.isEnabled()).map((m) => m.name), castBefore: was, tell: window.__M.tell() && window.__M.tell().attackId }; })()`)));
      await page.evaluate('window.__M.still(); window.__M.still()'); await shot(page, `${tag}-disc-in`); await done(); continue;
    }
    if (JOB === 'part') {   // what of the body costs: one frozen frame of the fight drawn over and over, one part of the body left out at a time, the ways taken in turns
      await page.evaluate(stand(FAR)); await page.evaluate('window.__M.fast(90)'); await page.evaluate(stand(CLOSE)); await page.evaluate('window.__M.fast(20)');
      console.log(tag, 'PART', JSON.stringify(await page.evaluate(`(async () => { const M = window.__M, s = M.s, e = s.getEngine(), gl = e._gl, px = new Uint8Array(4), now = Performance.prototype.now.bind(performance), sculpt = s.getMeshByName('${E.MESH ?? 'downpour'}'), own = sculpt ? [sculpt] : s.getTransformNodeByName('adv_${WHO}').getChildMeshes(false).filter((m) => m.isVisible && m.isEnabled() && m.getTotalVertices() && !/_contact$/.test(m.name)), b = own[0], t = b.material, g = s.lights.map((l) => l.getShadowGenerator && l.getShadowGenerator()).find(Boolean);
        e.setHardwareScalingLevel(M.scale * ${Number(E.RASTER ?? 2)}); const tex = (k) => { const v = t[k]; return v ? [() => { t[k] = null; }, () => { t[k] = v; }] : null; }, plug = t.pluginManager && t.pluginManager.getPlugin('FELStormWater'), rec = b.receiveShadows, ml = t.maxSimultaneousLights, env = s.environmentTexture;
        const W = { asIs: [() => {}, () => {}], hidden: [() => own.forEach((m) => { m.isVisible = false; }), () => own.forEach((m) => { m.isVisible = true; })], noShadowCast: [() => g.removeShadowCaster(b, false), () => g.addShadowCaster(b, false)], takesNoShadow: [() => { b.receiveShadows = false; }, () => { b.receiveShadows = rec; }], noNormal: tex('bumpTexture'), noOrm: tex('metallicTexture'), noGlow: tex('emissiveTexture'), noEnv: t.reflectionTexture ? tex('reflectionTexture') : [() => { s.environmentTexture = null; }, () => { s.environmentTexture = env; }],
          noStorm: plug && [() => { plug.isEnabled = false; }, () => { plug.isEnabled = true; }], oneLight: [() => { t.maxSimultaneousLights = 1; }, () => { t.maxSimultaneousLights = ml; }], unlit: [() => { t.unlit = true; }, () => { t.unlit = false; }], noBones: b.skeleton && [() => { b.__k = b.skeleton; b.skeleton = null; }, () => { b.skeleton = b.__k; }] };
        const place = (first) => { const l = s.meshes, i = l.indexOf(b), k = first ? 0 : l.length - 1; if (i !== k) { l[i] = l[k]; l[k] = b; } }, was = s.meshes.indexOf(b) === 0;
        const Std = s.getMaterialByName('ch2_storm_mat').constructor, bare = new Std('bare', s); bare.disableLighting = true; bare.emissiveColor.set(0.4, 0.4, 0.4);
        const gone = (re) => { const l = s.meshes.filter((m) => re.test(m.name) && m.isVisible); return [() => l.forEach((m) => { m.isVisible = false; }), () => l.forEach((m) => { m.isVisible = true; })]; }, court = s.materials.map((m) => m.pluginManager && m.pluginManager.getPlugin('FELStormCourt')).find((p) => p && p.isEnabled);
        Object.assign(W, { noFootDark: gone(/^adv_.*_contact$/), noStormWall: gone(/^ch2_storm$/), noCourtLight: court && [() => { court.isEnabled = false; }, () => { court.isEnabled = true; }], drawnLast: [() => place(false), () => place(was)], bare: [() => { b.material = bare; }, () => { b.material = t; }] });
        for (const k of ['noShadowCast', 'takesNoShadow', 'noStorm', 'oneLight', 'noOrm', 'noGlow', 'noNormal', 'noEnv', 'unlit']) delete W[k];
        const T = {}, names = Object.keys(W).filter((k) => W[k]); const one = () => { const a = now(); s.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return now() - a; };
        for (let r = 0; r < 6; r++) for (const k of names) { W[k][0](); for (let i = 0; i < 60 && !(b.isVisible === false || b.material.isReadyForSubMesh(b, b.subMeshes[0], false)); i++) { one(); await new Promise((q) => setTimeout(q, 20)); } one(); one(); for (let i = 0; i < 10; i++) (T[k] = T[k] || []).push(one()); W[k][1](); one(); await new Promise((q) => setTimeout(q, 5)); }
        const f = M.foe(); return { mesh: b.name, meshes: own.length, mat: t.getClassName(), tris: b.getTotalIndices() / 3, lights: t.maxSimultaneousLights, mid: Object.fromEntries(names.map((k) => [k, +T[k].sort((x, y) => x - y)[Math.floor(T[k].length / 2)].toFixed(1)])), posts: (s.activeCamera._postProcesses || []).filter(Boolean).map((p) => p.name), foe: [f.pos.z, M.h.player.pos.z] }; })()`))); await done(); continue;
    }
    if (JOB === 'amp') {   // what the foe's body costs to draw, to a tenth of a ms: one frozen frame, its own draw call made 1 or 31 times, ways taken in turns
      await page.evaluate(stand(FAR)); await page.evaluate('window.__M.fast(90)'); await page.evaluate(stand(CLOSE)); await page.evaluate('window.__M.fast(20)');
      console.log(tag, 'AMP', JSON.stringify(await page.evaluate(`(async () => { const M = window.__M, s = M.s, e = s.getEngine(), gl = e._gl, px = new Uint8Array(4), now = Performance.prototype.now.bind(performance), sculpt = s.getMeshByName('${E.MESH ?? 'downpour'}'), own = sculpt ? [sculpt] : s.getTransformNodeByName('adv_${WHO}').getChildMeshes(false).filter((m) => m.isVisible && m.isEnabled() && m.getTotalVertices() && !/_contact$/.test(m.name));
        e.setHardwareScalingLevel(M.scale * ${Number(E.RASTER ?? 2)}); let times = 1, pass = 0, mine = false; const real = gl.drawElements; const NO = 30;
        gl.drawElements = function (m, n, t, o) { real.call(gl, m, n, t, o); if (mine && times > 1 && gl.getParameter(gl.VIEWPORT)[2] !== 512) { if (pass) gl.enable(gl.RASTERIZER_DISCARD); for (let i = 0; i < NO; i++) real.call(gl, m, n, t, o); if (pass) gl.disable(gl.RASTERIZER_DISCARD); } if (gl.getParameter(gl.VIEWPORT)[2] !== 512) mine = false; };
        for (const m of own) { m.onBeforeDrawObservable.add(() => { mine = true; }); m.onAfterRenderObservable.add(() => { mine = false; }); }
        const sub = own.flatMap((m) => m.subMeshes), idx = sub.map((q) => q.indexCount), b = own[0], bones = b.numBoneInfluencers, sk = b.skeleton;
        const W = { all: [() => {}, () => {}], points: [() => { pass = 1; }, () => { pass = 0; }], half: [() => sub.forEach((q) => { q.indexCount = Math.floor(q.indexCount / 6) * 3; }), () => sub.forEach((q, i) => { q.indexCount = idx[i]; })] };
        if (sk) { for (const k of [2, 1]) { W['bones' + k] = [() => { b.numBoneInfluencers = k; }, () => { b.numBoneInfluencers = bones; }]; W['points_bones' + k] = [() => { b.numBoneInfluencers = k; pass = 1; }, () => { b.numBoneInfluencers = bones; pass = 0; }]; } W.rigid = [() => { b.skeleton = null; }, () => { b.skeleton = sk; }]; }
        const one = () => { const a = now(); s.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return now() - a; }, T = {}, mid = (l) => l.sort((x, y) => x - y)[Math.floor(l.length / 2)];
        for (let r = 0; r < 8; r++) for (const k in W) { W[k][0](); times = 1; for (let i = 0; i < 80 && !b.material.isReadyForSubMesh(b, b.subMeshes[0], false); i++) { one(); await new Promise((q) => setTimeout(q, 20)); } one(); one(); const t = T[k] = T[k] || []; for (let i = 0; i < 3; i++) { times = 1; const x = one(); times = 2; const y = one(); times = 1; const z = one(); t.push((y - (x + z) / 2) / NO); } W[k][1](); one(); await new Promise((q) => setTimeout(q, 5)); }
        gl.drawElements = real; return { mesh: b.name, meshes: own.length, tris: idx.reduce((a, n) => a + n / 3, 0), points: own.reduce((a, m) => a + m.getTotalVertices(), 0), bones, ms: Object.fromEntries(Object.keys(T).map((k) => [k, +mid(T[k]).toFixed(2)])), frame: +mid(Array.from({ length: 15 }, one)).toFixed(1) }; })()`))); await done(); continue;
    }
    if (JOB === 'along') {   // the same played path as `cost`, and at every fourth frame the frozen picture drawn again with one thing left out: what costs, when
      await page.evaluate(`window.__M.fast(2400, (M) => { const f = M.foe(), p = M.h.player; return !!f && Math.hypot(f.pos.x - p.pos.x, f.pos.z - p.pos.z) < ${Number(E.FROM ?? 20)}; })`);
      const r = await page.evaluate(`(async () => { const M = window.__M, s = M.s, e = s.getEngine(), gl = e._gl, px = new Uint8Array(4), now = Performance.prototype.now.bind(performance); e.setHardwareScalingLevel(M.scale * ${Number(E.RASTER ?? 2)});
        const draw = () => { const t = now(); s.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return now() - t; }, root = () => s.getTransformNodeByName('adv_${WHO}'), kids = () => { const r = root(); return r ? r.getChildMeshes(false) : []; };
        const off = (pick) => { const l = pick().filter((m) => m.isVisible); l.forEach((m) => { m.isVisible = false; }); return () => l.forEach((m) => { m.isVisible = true; }); }, wall = s.materials.map((m) => m.pluginManager && m.pluginManager.getPlugin('FELStormCourt')).find((p) => p && p.isEnabled);
        const W = { asIs: () => () => {}, noBody: () => off(() => kids().filter((m) => !/_contact$/.test(m.name))), noFootDark: () => off(() => kids().filter((m) => /_contact$/.test(m.name))), noWall: () => off(() => s.meshes.filter((m) => m.name === 'ch2_storm')), noDust: () => { const l = s.particleSystems.slice(); s.particleSystems.length = 0; return () => s.particleSystems.push(...l); }, noCourtLight: () => { if (!wall) return () => {}; const z = wall.zone[3]; wall.zone[3] = 0; return () => { wall.zone[3] = z; }; } };
        const rows = []; for (let i = 0; i < ${Number(E.FRAMES ?? 200)}; i++) { M.frame(); if (i % 4) continue; const f = M.foe(), p = M.h.player, row = { i, d: f ? +Math.hypot(f.pos.x - p.pos.x, f.pos.z - p.pos.z).toFixed(1) : -1, hp: f ? Math.round(f.stats.hp.cur) : 0, t: {} };
          for (const k of Object.keys(W)) row.t[k] = []; for (let r = 0; r < 3; r++) for (const k of Object.keys(W)) { const back = W[k](); row.t[k].push(draw()); back(); } for (const k of Object.keys(W)) row.t[k] = +Math.min(...row.t[k]).toFixed(1); row.draws = s.getActiveMeshes().length; rows.push(row); await new Promise((q) => setTimeout(q, 2)); }
        return rows; })()`) as { d: number; hp: number; t: Record<string, number> }[];
      fs.writeFileSync(path.join(OUT, `along-${tag}.json`), JSON.stringify(r)); const ks = Object.keys(r[0].t); console.log(tag, 'ALONG', JSON.stringify(Object.fromEntries(ks.map((k) => [k, +(r.reduce((a, x) => a + x.t[k], 0) / r.length).toFixed(1)])))); await done(); continue;
    }
    if (JOB === 'dark') {   // does see-through scenery black out the picture? The driver plays on; every so often one frozen frame is drawn with it counted as solid by the corner-darkening pass (as shipped) and with it left out
      const r = await page.evaluate(`(async () => { const M = window.__M, s = M.s, e = s.getEngine(), gl = e._gl, g = s.geometryBufferRenderer, out = {}; if (!g) return 'no corner-darkening here';
        const look = (on) => { g.renderTransparentMeshes = on; s.render(); s.render(); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
        for (let k = 0; k < ${Number(E.FRAMES ?? 36)}; k++) { M.fast(${Number(E.STEP ?? 25)}); e.setHardwareScalingLevel(M.scale * 2); const was = g.renderTransparentMeshes, a = look(true), b = look(false); g.renderTransparentMeshes = was; let n = 0, black = 0; for (let i = 0; i < a.length; i += 4) { const p = Math.max(a[i], a[i + 1], a[i + 2]), q = Math.max(b[i], b[i + 1], b[i + 2]); if (q - p > 20) n++; if (p < 12 && q >= 24) black++; } const t = a.length / 4, st = M.A.state(), o = out[st.beat] = out[st.beat] || { looks: 0, darker: 0, black: 0, seeThrough: [] }; o.looks++; o.darker = Math.max(o.darker, Math.round(100 * n / t)); o.black = Math.max(o.black, Math.round(100 * black / t)); for (const m of s.getActiveMeshes().data.slice(0, s.getActiveMeshes().length)) if (m.material && m.material.needAlphaBlendingForMesh(m) && !o.seeThrough.includes(m.name) && o.seeThrough.length < 14) o.seeThrough.push(m.name); e.setHardwareScalingLevel(M.scale); await new Promise((q) => setTimeout(q, 2)); }
        return out; })()`); console.log(tag, BEAT, 'DARK', JSON.stringify(r)); await done(); continue;
    }
    if (JOB === 'ab') {   // today's body and the sculpted one in ONE running fight, shown by turns, BLOCK frames each: neighbours share the machine's load, which two runs do not. A side named nil*: the turns are counted but nothing is swapped (the noise). Needs a page built with ENTRY=scripts/probes/monster-bar/ab-entry.tsx
      const nil = side.name.startsWith('nil'), B = Number(E.BLOCK ?? 6), N = Number(E.FRAMES ?? 432), ids = (E.IDS ?? WHO).split(',');
      console.log(tag, 'knob', await page.evaluate(`(() => { const M = window.__M, s = M.s, k = window.__AB.setFeelOverride('art.monsterOne', 1), sh = s.lights.map((l) => l.getShadowGenerator && l.getShadowGenerator()).find(Boolean); M.one = window.__AB.mountMonsterOne(s, { phone: true, shadow: (m, on) => { if (!on && sh) sh.removeShadowCaster(m, false); } }); M.one && M.one.want(); return k; })()`));
      await page.waitForFunction(`${JSON.stringify(ids)}.every((id) => window.__M.one.state[id] === 'ready' || window.__M.one.state[id] === 'failed')`, undefined, { timeout: 120000 });
      const walked = await page.evaluate(`window.__M.fast(2400, (M) => { M.h.player.stats.hp.cur = M.h.player.stats.hp.max; for (const a of M.h.world.actors.values()) if (a.kind === 'monster' && a.stats.hp.cur > 0 && a.stats.hp.max < 1e4) a.stats.hp.cur = a.stats.hp.max = 1e4;
        const f = M.foe(), p = M.h.player; return !!f && Math.hypot(f.pos.x - p.pos.x, f.pos.z - p.pos.z) < ${Number(E.FROM ?? 9)}; })`);
      const r = await page.evaluate(`(async () => { const M = window.__M, s = M.s, e = s.getEngine(), gl = e._gl, px = new Uint8Array(4), ids = ${JSON.stringify(ids)}, pairs = []; e.setHardwareScalingLevel(M.scale * ${Number(E.RASTER ?? 2)});
        for (const id of ids) { const a = M.h.world.actors.get(id), old = s.getTransformNodeByName('adv_' + id); if (!a || !old) return { lost: id }; const b = M.one.take(a, (i) => M.h.combat.telegraphOf(i), () => M.h.player.pos); if (!b) return { untaken: id, state: M.one.state[id] }; pairs.push({ a, old, b, parts: old.getChildren() }); }
        const show = (on) => { for (const q of pairs) { for (const k of q.parts) k.setEnabled(!on); q.b.root.setEnabled(on); } }, tick = () => { M.h.player.stats.hp.cur = M.h.player.stats.hp.max; for (const q of pairs) { q.b.root.position.copyFrom(q.old.position); q.b.root.rotation.y = q.old.rotation.y; } };
        const one = () => { tick(); const t = performance.now(); M.frame(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
        const real = { drawElements: gl.drawElements, drawArrays: gl.drawArrays, drawElementsInstanced: gl.drawElementsInstanced, drawArraysInstanced: gl.drawArraysInstanced }, draws = {};
        for (const on of [false, true]) { show(on && ${!nil}); for (let i = 0; i < 12; i++) one(); const c = { screen: 0, shadow: 0, tris: 0 }; for (const n in real) gl[n] = function (...a) { const w = gl.getParameter(gl.VIEWPORT)[2]; c[w === 512 ? 'shadow' : 'screen']++; if (w !== 512) c.tris += a[n.startsWith('drawElements') ? 1 : 2] / 3; return real[n].apply(gl, a); }; for (let i = 0; i < 10; i++) one(); for (const n in real) delete gl[n]; for (const k in c) c[k] = Math.round(c[k]) / 10; draws[on ? 'on' : 'off'] = c; }
        const blocks = [], up = []; for (let b = 0; b * ${B} < ${N}; b++) { const on = b % 2 === 1, t = []; show(on && ${!nil}); for (let i = 0; i < ${B}; i++) t.push(+one().toFixed(1)); blocks.push(t); if (b % 12 === 0) up.push(pairs.filter((q) => q.a.stats.hp.cur > 0).length); if (b % 2) await new Promise((r) => setTimeout(r, 5)); }
        return { draws, blocks, up, seen: pairs.map((q) => +Math.hypot(q.a.pos.x - M.h.player.pos.x, q.a.pos.z - M.h.player.pos.z).toFixed(1)) }; })()`);
      if (E.PIC) for (const on of [false, true]) { await page.evaluate(`(() => { const M = window.__M, s = M.s; for (const id of ${JSON.stringify(ids)}) { const all = s.transformNodes.filter((n) => n.name === 'adv_' + id); all.forEach((n, i) => { if (i === 0) n.getChildren().forEach((k) => k.setEnabled(${!on})); else n.setEnabled(${on}); }); } M.s.getEngine().setHardwareScalingLevel(M.scale); M.still(); M.still(); })()`); await shot(page, `${tag}-ab-${on ? 'on' : 'off'}`); }
      console.log(tag, 'AB', JSON.stringify({ walked, ...(r as object) })); if (errs.length) console.log(tag, 'errs', errs.slice(0, 3)); await done(); continue;
    }
    if (JOB === 'cost') {   // what a played frame costs (its step, its draw, and a pixel read back so the draw is waited for), ms. DEMO=1: the story's driver walks the same path every time; `end` shows it did
      await page.evaluate(`window.__M.fast(2400, (M) => { M.hold = ${E.HOLD ? 1 : 0}; if (M.hold) for (const a of M.h.world.actors.values()) if (a.kind === 'monster' && a.stats.hp.cur > 0 && a.stats.hp.max < 1e4) a.stats.hp.cur = a.stats.hp.max = 1e4;   /* HOLD: nobody falls, so the whole fight is what is timed */
        const f = M.foe(), p = M.h.player; return !!f && Math.hypot(f.pos.x - p.pos.x, f.pos.z - p.pos.z) < ${Number(E.FROM ?? 20)}; })`);
      const c0 = cpuMs();
      const ms = await page.evaluate(`(async () => { const M = window.__M, e = M.s.getEngine(), gl = e._gl, px = new Uint8Array(4), out = [], step = []; e.setHardwareScalingLevel(M.scale * ${Number(E.RASTER ?? 2)});
        // a side named on_hide / off_hide / on_half / on_rigid: the same fight with the foe's body not drawn, half its triangles, or not bent by its bones
        const trim = '${tag}'.split('_')[1], sculpt = M.s.getMeshByName('${E.MESH ?? 'downpour'}'), body = sculpt ? [sculpt] : M.s.getTransformNodeByName('adv_${WHO}').getChildMeshes(false).filter((m) => m.getTotalVertices() && !/_contact$/.test(m.name));
        if (trim === 'hide') body.forEach((m) => { m.visibility = 0; }); if (trim === 'half') body.forEach((m) => m.subMeshes.forEach((q) => { q.indexCount = Math.floor(q.indexCount / 6) * 3; })); if (trim === 'rigid') body.forEach((m) => { m.skeleton = null; }); if (trim === 'one') body.forEach((m) => { m.numBoneInfluencers = 1; }); if (trim === 'plain') body.forEach((m) => { const w = m.material, q = new w.constructor('plain', M.s); q.diffuseTexture = w.diffuseTexture; q.disableLighting = true; m.material = q; });   // one: every point on one bone; plain: its map alone, no light or water
        const alive = () => [...M.h.world.actors.values()].filter((a) => (a.kind === 'monster' || a.kind === 'boss') && a.stats.hp.cur > 0 && Math.hypot(a.pos.x - M.h.player.pos.x, a.pos.z - M.h.player.pos.z) < 40).map((a) => a.id), foes = [alive()], drawn = () => { const a = M.s.getActiveMeshes(), on = new Set(); for (let i = 0; i < a.length; i++) for (let u = a.data[i]; u; u = u.parent) if (/^adv_(storm|mid|debris)/.test(u.name)) { on.add(u.name.replace(/_b$/, '')); break; } return [...on]; };
        const one = () => { const t = performance.now(); M.frame(); step.push(performance.now() - t); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; }; for (let i = 0; i < 10; i++) one();
        for (let i = 0; i < ${Number(E.FRAMES ?? 200)}; i++) { out.push(one()); if (i % 5 === 4) await new Promise((r) => setTimeout(r, 5)); } const S = [...out].sort((a, b) => a - b), at = (k) => +S[Math.min(S.length - 1, Math.floor(S.length * k))].toFixed(1), f = M.foe(), p = M.h.player; foes.push(alive());   // who was still up when the timing began and when it ended: a fight that is over is not a fight measured
        // after the timing: 40 more frames, every draw counted by the size of what it is drawn into; and who is in the shadow map
        const by = {}, who = {}, real = {}, tally = (n) => { const v = gl.getParameter(gl.VIEWPORT), k = v[2] + 'x' + v[3], t = Math.round(n / 3); const o = by[k] = by[k] || [0, 0]; o[0]++; o[1] += t; if (v[2] === 512) who[t] = (who[t] || 0) + 1; };
        for (const [n, at] of [['drawElements', 1], ['drawArrays', 2], ['drawElementsInstanced', 1], ['drawArraysInstanced', 2]]) { real[n] = gl[n]; gl[n] = function (...a) { tally(a[at]); return real[n].apply(gl, a); }; } for (let i = 0; i < 40; i++) one(); for (const n in real) delete gl[n];
        for (const k in by) by[k] = [+(by[k][0] / 40).toFixed(1), Math.round(by[k][1] / 40)];
        const sh = M.s.lights.map((l) => l.getShadowGenerator && l.getShadowGenerator()).find(Boolean), casters = (sh ? sh.getShadowMap().renderList : []).filter((m) => m.isEnabled() && m.isVisible).map((m) => m.name + ':' + m.getTotalIndices() / 3 + (m.skeleton ? 's' : ''));
        return { foes, drawn: drawn(), slow: out.map((v, i) => [i, Math.round(v)]).filter((q) => q[1] > 1.2 * at(0.5)), trim, verts: body.map((m) => m.getTotalVertices()), by, who, casters: casters.slice(0, 40), n2: casters.length, js: +step.slice(10).sort((a, b) => a - b)[Math.floor(out.length / 2)].toFixed(1), mid: at(0.5), p95: at(0.95), low: at(0.1), n: S.length, end: [f && +f.stats.hp.cur.toFixed(1), +p.stats.hp.cur.toFixed(1), +p.pos.x.toFixed(2), +p.pos.z.toFixed(2)] }; })()`);
      console.log(tag, 'COST', JSON.stringify({ cpu: +((cpuMs() - c0) / (Number(E.FRAMES ?? 200) + 50)).toFixed(1), ...(ms as object) })); await done(); continue;
    }
    if (JOB === 'film') {   // DEMO=1: the story's own driver plays, through the real inputs (AdventureMode ?demo=1); nothing is placed, forced or healed. STEP game frames (30 a second) to a picture
      const n = Number(E.FRAMES ?? 420), step = Number(E.STEP ?? 2), from = Number(E.FROM ?? 20), dir = path.join(OUT, `${tag}-film`); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
      console.log(tag, 'walked for', await page.evaluate(`window.__M.fast(2400, (M) => { const f = M.foe(), p = M.h.player; return !!f && Math.hypot(f.pos.x - p.pos.x, f.pos.z - p.pos.z) < ${from}; })`), 'frames');
      let after = 0; const log: unknown[] = [];
      for (let i = 0; i < n && after < Number(E.AFTER ?? 45); i++) {
        const st = await page.evaluate(`(() => { const M = window.__M; for (let i = 0; i < ${step}; i++) M.frame(); const f = M.foe(), t = M.tell(); return { hp: f ? f.stats.hp.cur : 0, tell: t && t.attackId + ' ' + t.phase, me: Math.round(M.h.player.stats.hp.cur), stun: f ? f.stunSec > 0 : false, beat: M.A.state().beat, paused: M.A.state().paused }; })()`) as { hp: number };
        log.push(st); if (st.hp <= 0) after++;
        await page.screenshot({ path: path.join(dir, `${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 84, timeout: 120000 }); if (i % 60 === 0) console.log(tag, 'film', i, JSON.stringify(st), `${Math.round((Date.now() - t0) / 1000)}s`);
      }
      for (let i = 0; i < Number(E.CUT ?? 0); i++) {   // CUT more pictures from the close camera (NEAR), the same game going on
        await page.evaluate(`(() => { const M = window.__M; for (let i = 0; i < 2; i++) M.frame(); window.__back = M.near(${NEAR}); })()`); await page.screenshot({ path: path.join(dir, `c${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 84, timeout: 120000 }); await page.evaluate('window.__back()');
      }
      fs.writeFileSync(path.join(dir, 'log.json'), JSON.stringify(log)); await done(); continue;
    }
    await page.evaluate('window.__M.fast(6)'); await both('1-heap');
    if (E.PLACE !== '0') await page.evaluate(stand(FAR)); await page.evaluate('window.__M.fast(42)'); await both('2-rise');
    await page.evaluate('window.__M.fast(60, (M) => { const f = M.foe(); return Math.hypot(f.vel.x, f.vel.z) > 1.5; })'); await page.evaluate('window.__M.fast(9)'); await both('3-walk');
    for (const [n, id] of ATTACKS) {
      await page.evaluate(stand(CLOSE)); const got = await page.evaluate(`(() => { const M = window.__M; M.fast(120, (M) => !M.tell()); M.next(${JSON.stringify(id)}); M.fast(150, (M) => !!M.tell()); const t = M.tell(); return t && t.attackId; })()`); if (got !== id) console.log(tag, 'wanted', id, 'got', got);
      await page.evaluate('window.__M.fast(40, (M) => { const t = M.tell(); return !t || t.phase === "strike" || t.t01 > 0.9; })'); await both(`${n}-windup`);
      await page.evaluate(`window.__M.fast(40, (M) => { const t = M.tell(); return !t || t.phase === "strike"; })`); await page.evaluate(`window.__M.fast(${n === '4-overhead' ? 5 : 6})`); await both(`${n}-blow`);
      await page.evaluate('window.__M.fast(60, (M) => !M.tell())');
    }
    await page.evaluate('window.__M.fast(24, (M) => !!M.tell())'); await page.evaluate('window.__M.foe().stats.hp.cur -= 12'); await page.evaluate('window.__M.fast(3)');   // its last recovery first, so the flinch is seen on its own
    await both('6-hurt');
    await page.evaluate('window.__M.foe().stunSec = 2'); await page.evaluate('window.__M.fast(16)'); await both('7-open');
    if (E.UP) {   // thrown up as the fight's own launch does it, seen going up, at the top, and as it comes down
      await page.evaluate('window.__M.fast(90, (M) => !(M.foe().stunSec > 0))'); await page.evaluate(stand(4)); await page.evaluate(`(() => { const f = window.__M.foe(); f.vel.y = ${Number(E.UP)}; f.grounded = false; f.stunSec = 1.2; })()`);
      await page.evaluate('window.__M.fast(5)'); await both('A-up'); await page.evaluate('window.__M.fast(60, (M) => M.foe().vel.y <= 0)'); await both('B-top'); await page.evaluate('window.__M.fast(90, (M) => M.foe().grounded)'); await page.evaluate('window.__M.fast(3)'); await both('C-land'); await page.evaluate('window.__M.fast(9)'); await both('D-after');
      await page.evaluate('window.__M.fast(60)'); await page.evaluate(stand(2)); await page.evaluate('window.__M.next("brute.overhead")'); await page.evaluate('window.__M.fast(150, (M) => !!M.tell())'); await page.evaluate('window.__M.fast(40, (M) => { const t = M.tell(); return !t || t.t01 > 0.9; })'); await both('E-over-you');
      await page.evaluate('window.__M.fast(60, (M) => !M.tell())'); await page.evaluate('window.__M.foe().stats.hp.cur = 0'); for (const [n, k] of [['F-beaten', 4], ['G', 5], ['H', 6], ['I', 8]] as const) { await page.evaluate(`window.__M.fast(${k})`); await both(n); }
      await done(); continue;
    }
    await page.evaluate('window.__M.foe().stats.hp.cur = 0'); await page.evaluate('window.__M.fast(26)'); await both('8-beaten'); await page.evaluate('window.__M.fast(40)').catch(() => {}); await both('9-out');
    facts.push({ tag, errs, sec: Math.round((Date.now() - t0) / 1000) }); fs.writeFileSync(path.join(OUT, 'facts.json'), JSON.stringify(facts, null, 1)); await done();
  }
} catch (e) { console.log('rig:', String(e).slice(0, 800)); } finally { await browser.close(); }
process.exit(0);
