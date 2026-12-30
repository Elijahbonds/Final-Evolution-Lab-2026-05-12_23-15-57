// lane/one-look-b: the bodies in the frozen frame shots.mts took, at several shares of the soft fill (look.bodyFormLight) (docs/ONE-LOOK.md).
// CLOSE=play,face,waist   the pictures: the play camera, and hero and rival from 28 degrees off their front
//                         a kind may say from where and who: waist@-60 is 60 degrees off to his other side, full!@100 the hero with nobody else drawn
//                         match@28: everyone who plays for the other side, as he plays and with the others left in: match0, match1, ... in the order they were spawned.
//                         (the 'hero' of a rival's page stands beside the court: a fault only the match makes was missed there, 2026-12-29)
// SHARES=0.3,0.6,0.6+sun  the bodies' share, set as bodyFill.ts sets it (the copy's strength and each body material's image light), so the two
//                         pictures are one moment to the pixel; +sun turns the sun onto his chest, +old turns the added jerseys inside out as they
//                         were until 2026-12-24 (kitGarmentSet.ts)
//                         SHARES=game leaves the light as the game has it (../clothes-check)
// COST=1  how long the same frame takes to draw at each share (the drawing runs on this box's CPU, so the time is the shader's work)
export const CLOSE_JS = `((cfg) => {
  const dev = window.__FEL_DEV__, sc = dev.scene, e = sc.getEngine(), cam = sc.activeCamera, V = cam.position.constructor, out = { pics: {}, info: {} };
  const L = (n) => sc.getLightByName(n), fill = L('fel_body_hemi'), sky = L('fel_hemi'), sun = L('fel_sun'), share0 = fill && sky ? fill.intensity / sky.intensity : 0;
  const top = (n) => { while (n.parent) n = n.parent; return n; }, bodies = new Map();
  for (const m of sc.meshes) if (m.skeleton && m.isEnabled() && m.isVisible) { const nodes = {}; for (const b of m.skeleton.bones) { const t = b.getTransformNode(); if (t) nodes[b.name.replace(/^.*:/, '')] = t; } if (nodes.Head && nodes.LeftUpLeg) { const r = nodes.Hips ? nodes.Hips.uniqueId : top(m).uniqueId; if (!bodies.has(r)) bodies.set(r, { nodes, root: top(m) }); } }
  const list = [...bodies.values()], hr = dev.hero && dev.hero(), at = (b, n) => b.nodes[n].getAbsolutePosition();
  const under = (n, r) => { for (; n; n = n.parent) if (n === r) return true; return false; };
  // (a mode whose camera follows no body, Brain Brawl: the one in the player's own clothes, which no rival wears)
  const own = (b) => sc.meshes.some((m) => m.isVisible && /^Kit_tops_top_(lab|bonds|basketball|gi|football|baseball)/.test(m.name) && under(m, b.root));
  const me = list.find((b) => hr && under(b.nodes.Head, hr)) || list.find(own) || list[0], rest = list.filter((b) => me && b !== me).sort((a, b) => V.Distance(at(a, 'Head'), at(me, 'Head')) - V.Distance(at(b, 'Head'), at(me, 'Head')));
  const pink = (m) => { if (!m || !m.albedoColor) return false; const p = m.pluginManager && m.pluginManager.getPlugin('FELHeroPaint'); return m.albedoColor.toHexString() === '#FF2D78' || !!(p && p.dyes && p.dyes.some((q) => q.w > 0.5 && q.x > 0.9 && q.y < 0.3)); };
  const theirs = list.filter((b) => sc.meshes.some((m) => m.skeleton && m.isEnabled() && pink(m.material) && under(m, b.root))).sort((a, b) => a.nodes.Head.uniqueId - b.nodes.Head.uniqueId);
  const facing = (b) => { const f = b.nodes.Head.getDirection(new V(0, 0, 1)), n = Math.hypot(f.x, f.z) || 1; return { x: f.x / n, z: f.z / n }; };
  const was = { p: cam.position.clone(), t: cam.getTarget().clone(), fov: cam.fov, minZ: cam.minZ, sun: sun.direction.clone() };
  const mats = new Map(), take = (m) => { if (!m) return; if (m.subMaterials) { m.subMaterials.forEach(take); return; } if (typeof m.environmentIntensity === 'number' && !mats.has(m)) mats.set(m, m.environmentIntensity); }; for (const m of sc.meshes) if (m.skeleton) take(m.material);
  let share = share0; sc.onBeforeRenderObservable.add(() => { if (fill && share0 > 0) fill.intensity = sky.intensity * share; });
  const tops = sc.meshes.filter((m) => /^Kit_tops_top_(basketball|football)/.test(m.name)).map((m) => [m, m.sideOrientation]);
  for (const m of sc.meshes) if (m.skeleton) m.alwaysSelectAsActiveMesh = true;   // (a skinned mesh's box stays where it was at rest: today's opponents stood without their shoes in every close picture)
  const setShare = (n) => { share = n; for (const [m, k] of mats) m.environmentIntensity = share0 > 0 ? k * n / share0 : k; };
  const pipe = (sc.postProcessRenderPipelineManager.supportedPipelines || []).filter((q) => q.depthOfFieldEnabled); 
  // a hand is looked at from its own side of the body, so the body is never in the way
  const outward = (b, n) => { const h = at(b, 'Hips'), p = at(b, n), g = facing(b), x = p.x - h.x + g.x * 0.25, z = p.z - h.z + g.z * 0.25, l = Math.hypot(x, z) || 1; return { x: x / l, z: z / l }; };
  // the fan standing nearest the game's camera: the crowd is drawn as copies of a few baked bodies, so a place is read from a copy's own matrix
  const fan = (() => { let best = null; for (const m of sc.meshes) { const n = m.thinInstanceCount | 0; if (!/crowd_body/.test(m.name) || !n || !m.isEnabled()) continue; const w = m.getWorldMatrix(), inv = w.clone().invert(); m.thinInstanceGetWorldMatrices().slice(0, n).forEach((M) => { const p = inv.multiply(M).multiply(w).getTranslation(), d = Math.hypot(p.x - was.p.x, p.y - was.p.y, p.z - was.p.z); if (!best || d < best.d) best = { p, d }; }); } return best; })();
  const atFan = (kind) => { const l = Math.hypot(fan.p.x, fan.p.z) || 1, x = -fan.p.x / l, z = -fan.p.z / l, up = kind === 'face' ? 1.55 : 0.95, r = kind === 'face' ? 1.1 : 3.4; cam.minZ = 0.05; cam.fov = 0.7; cam.position.copyFrom(new V(fan.p.x + x * r, fan.p.y + up + 0.05 * r, fan.p.z + z * r)); cam.setTarget(new V(fan.p.x, fan.p.y + up, fan.p.z)); };
  // a mode's own film camera is laid over the frame just before it is drawn (Karate VS's walk-in): the picture's comes after it
  let pose = null; sc.onBeforeRenderObservable.add(() => { if (pose) { cam.position.copyFrom(pose.p); cam.rotation.copyFrom(pose.r); if (pose.q) cam.rotationQuaternion.copyFrom(pose.q); cam.fov = pose.fov; cam.minZ = pose.minZ; } });
  const hid = []; const look = (kind, b) => { look0(kind, b); pose = kind === 'play' ? null : { p: cam.position.clone(), r: cam.rotation.clone(), q: cam.rotationQuaternion && cam.rotationQuaternion.clone(), fov: cam.fov, minZ: cam.minZ }; }, look0 = (kind, b) => { for (const m of hid.splice(0)) m.isVisible = true; if (kind.includes('!')) for (const o of list) if (o !== b) for (const m of sc.meshes) if (m.isVisible && under(m, o.root)) { m.isVisible = false; hid.push(m); }
    if (b === fan && fan) return atFan(kind.replace(/[@!].*$/, ''));
    if (kind === 'play') { cam.position.copyFrom(was.p); cam.setTarget(was.t); cam.fov = was.fov; cam.minZ = was.minZ; return; }
    const [kd, deg] = kind.split('@'), S = { face: ['Head', 0.085, 0.75], waist: ['Spine2', 0.06, 1.8], full: ['Hips', -0.05, 3.4], rhand: ['RightHand', 0, 0.7], lhand: ['LeftHand', 0, 0.7], feet: ['LeftFoot', 0.05, 1.3], match: ['Hips', 0.05, 3.0] }[kd.replace('!', '')], f = kd.replace('!', '').endsWith('hand') ? outward(b, S[0]) : facing(b), a = Number(deg ?? 28) * Math.PI / 180, p = at(b, S[0]), x = f.x * Math.cos(a) + f.z * Math.sin(a), z = -f.x * Math.sin(a) + f.z * Math.cos(a);
    cam.minZ = 0.05; cam.fov = 0.7; const c = new V(p.x + x * S[2], p.y + S[1] + 0.04 * S[2], p.z + z * S[2]); cam.position.copyFrom(c); cam.setTarget(new V(p.x, p.y + S[1], p.z)); };
  const light = (spec, b) => { sun.direction.copyFrom(was.sun); const [n, extra] = spec.split('+'); setShare(Number.isFinite(parseFloat(n)) ? parseFloat(n) : share0); for (const [m, o] of tops) m.sideOrientation = extra === 'old' ? 1 - o : o;
    if (extra === 'sun' && b !== fan) { const f = facing(b), h = Math.hypot(was.sun.x, was.sun.z); sun.direction = new V(-f.x * h, was.sun.y, -f.z * h); } };
  const draw = (n) => { for (let i = 0; i < n; i++) { e.beginFrame(); sc.render(); e.endFrame(); } };
  const c = e.getRenderingCanvas(), gl = e._gl, px = new Uint8Array(4), finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  return (async () => {
    for (const q of pipe) q.depthOfFieldEnabled = false;
    const settle = async () => { for (let i = 0; i < 40; i++) { draw(1); await new Promise((r) => window.__st(r, 30)); if (sc.isReady() && i > 2) break; } draw(2); };
    out.info = { hero: sc.meshes.filter((m) => me && under(m, me.root) && m.isVisible).map((m) => [m.name, m.material && m.material.name, m.isEnabled(), m.isVisible, m.visibility, m.getTotalVertices()].join(' ')), cloth: [...new Set(sc.meshes.filter((m) => m.skeleton && m.isEnabled() && m.isVisible && m.material && /^jersey|hair/i.test(m.material.name)).map((m) => { const c = m.material.albedoColor; return m.name + ' ' + (c ? c.toHexString() : '') + ' tex ' + ((m.material.albedoTexture || {}).name || '-').slice(-40) + ' env ' + (+m.material.environmentIntensity).toFixed(2) + ' rough ' + m.material.roughness; }))].slice(0, 12), bodies: list.length, facing: me && facing(me), sun: was.sun.asArray(), share0, mats: mats.size, lights: sc.lights.map((l) => [l.name, l.isEnabled(), +l.intensity.toFixed(3), l.includedOnlyMeshes.length]) };
    for (const kind of cfg.close) for (const [who, b] of kind.startsWith('match') ? theirs.map((b, i) => [String(i), b]) : [['hero', me], ['rival', rest.find((b) => !/crowd/i.test(b.root.name))], ...(/^(full|face)/.test(kind) ? [['crowd', fan]] : [])]) { if (kind === 'play' || kind.includes('!') ? who === 'rival' || who === 'crowd' || (kind !== 'play' && !b) : !b) continue; for (const spec of cfg.shares) { if (kind === 'play' && /sun/.test(spec)) continue; look(kind, b); light(spec, b); await settle(); out.pics[kind.replace('!', 'alone').replace('@', '_') + '-' + who + '-' + spec.replace(/[^a-z0-9.+]/gi, '_')] = c.toDataURL('image/jpeg', 0.93); } }
    if (cfg.cost) { out.cost = {}; for (const kind of me ? ['play', 'waist'] : ['play']) for (let round = 0; round < cfg.cost; round++) for (const spec of cfg.shares.filter((x) => !/[+]/.test(x))) { look(kind, me); light(spec, me); await settle(); const T = []; for (let i = 0; i < 9; i++) { const t0 = window.__rn(); draw(1); finish(); T.push(window.__rn() - t0); } T.sort((a, b) => a - b); (out.cost[kind + ' ' + spec] = out.cost[kind + ' ' + spec] || []).push(+T[4].toFixed(1)); } }
    light(String(share0), me); look('play'); for (const q of pipe) q.depthOfFieldEnabled = true;
    return out;
  })();
})`;
