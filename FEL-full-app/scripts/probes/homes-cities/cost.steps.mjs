export default async (P) => { await P.open('at=stormside'); await P.frames(20); const on = process.env.N;
  const spots = [[352, 288, 'street'], [345, 287, 'gate'], [340, 280, 'yard'], [352, 256, 'stop'], [360, 230, 'courts'], ...(process.env.ROW ? [[364, 318, 'row'], [378, 324, 'row2'], [392, 322, 'row3'], [416, 322, 'between'], [448, 320, 'second'], [468, 322, 'second2']] : [])];
  await P.page.evaluate(() => { const s = window.__SC = window.__HOME__?.scene() ?? window.__FEL_DEV__?.scene; });
  const rows = [];
  for (const [x, z, n] of spots) { let worst = [0, 0]; await P.page.evaluate(([a, b]) => { window.__CITY__.walkToPoint(a, b); }, [x, z]);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = await P.page.evaluate(async ([px, pz, yaw]) => { const s = window.__SC, e = s.getEngine(); let d = 0, m = 0, was = -1; const cam = s.onBeforeCameraRenderObservable.add(() => { const c = s.activeCamera; c.position.set(px - Math.sin(yaw) * 7.5, 3, pz - Math.cos(yaw) * 7.5); c.setTarget(new c.position.constructor(px, 1.4, pz)); c.getViewMatrix(true); }); const o = s.onAfterRenderObservable.add(() => { const c = e._drawCalls.current; if (was >= 0) d = Math.max(d, c - was); was = c; m = Math.max(m, s.getActiveMeshes().length); }); for (let k = 0; k < 5; k++) await new Promise((q) => requestAnimationFrame(q)); s.onAfterRenderObservable.remove(o); s.onBeforeCameraRenderObservable.remove(cam); return [d, m]; }, [x, z, a]); worst = [Math.max(worst[0], r[0]), Math.max(worst[1], r[1])]; }
    rows.push(`${n} ${worst.join('/')}`); }
  P.log(on, rows.join('  ')); };
