// Is a mode's scene ever READY on a phone, and what waits on it? (lane/magic-fx) A signed-in player with a look, the real /play page (grade-rig's site).
//   node scripts/probes/grade-rig/build.mjs <site>;  SITE=<site> MODES=karatevs,duel TAG=x npx tsx scripts/probes/magic-fx/ready.mts
// Prints: does scene.executeWhenReady fire and when, meshes that are never ready, blank painted textures, the skin map asked for and worn, the worst frame's draws.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';
const E = process.env, APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), PORT = Number(E.PORT ?? 4004);
const sv = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), E.SITE!, String(PORT)], { stdio: 'ignore' }); process.on('exit', () => sv.kill()); await new Promise((r) => setTimeout(r, 900));
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const INIT = `window.__name=(f)=>f;(()=>{let real=window.fetch;Object.defineProperty(window,'fetch',{configurable:true,get:()=>real,set:(f)=>{real=(i,o)=>{const u=typeof i==='string'?i:(i.href||i.url);return /hero-body/.test(u)?Promise.resolve(Response.json({body:'kit-male',guest:false,frame:{heightScale:100,buildScale:100}})):f(i,o)}}})})()`;
for (const m of E.MODES!.split(',')) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await c.addInitScript(INIT); const p = await c.newPage(), asked = new Set<string>(), errs = new Set<string>();
  p.on('request', (r) => { if (/models\/skins\//.test(r.url())) asked.add(r.url().split('/').pop()!); }); p.on('console', (q) => { if (/Unable to compile/.test(q.text())) errs.add('shader error'); });
  try {
    await p.goto(`http://127.0.0.1:${PORT}/index.html?mode=${m}&playtest=1&perf=off`); await p.waitForFunction('!!(window.__FEL_DEV__&&window.__FEL_DEV__.scene)', undefined, { timeout: 45000 }); await p.locator('text=/tap to start/i').first().click({ timeout: 30000 }).catch(() => console.log(m, 'no start button')); await p.waitForTimeout(8000);
    const r = await p.evaluate(`(async()=>{const s=window.__FEL_DEV__.scene,now=()=>Performance.prototype.now.call(performance),t0=now();let ready=null;s.executeWhenReady(()=>{ready=Math.round(now()-t0)});const gl=s.getEngine()._gl;let n=0,most=0,act=0;const own={};for(const f of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){own[f]=gl[f];gl[f]=function(...a){n++;return own[f].apply(gl,a)}}const a=s.onBeforeRenderObservable.add(()=>{most=Math.max(most,n);n=0;act=Math.max(act,s.getActiveMeshes().length)});await new Promise(r=>setTimeout(r,10000));s.onBeforeRenderObservable.remove(a);for(const f in own)gl[f]=own[f];
      return {readyMs:ready,neverReady:[...new Set(s.meshes.filter(x=>x.subMeshes&&x.subMeshes.length&&!x.isReady(true)).map(x=>x.name))].slice(0,8),blank:[...new Set(s.textures.filter(t=>t.getClassName()==='DynamicTexture'&&!t.isReady()).map(t=>t.name))],draws:most,meshes:act,worn:[...new Set(s.materials.map(x=>x.albedoTexture&&(x.albedoTexture.url||x.albedoTexture.name)).filter(u=>u&&/skins/.test(u)).map(u=>u.split('/').pop()))]}})()`);
    console.log(E.TAG ?? '', m, JSON.stringify(r), 'asked:', [...asked].join(' ') || 'none', [...errs].join());
  } catch (e) { console.log(E.TAG ?? '', m, String(e).slice(0, 160)); } await c.close();
}
await b.close(); process.exit(0);
