// lane/one-look: what a frozen frame is made of, read in the page (shots.mts and check.mts run it). One pick per cell of a grid over the
// picture: the mesh there, its material, and whether that material has any surface of its own (a picture, a relief, a detail map).
// `plain` = a lit or painted surface with none of them. Bodies, the sky, sprites and see-through parts are not surfaces.
export const AUDIT_JS = `(function (scene, grid) {
  const e = scene.getEngine(), w = e.getRenderWidth(), h = e.getRenderHeight(), hw = e.getHardwareScalingLevel(), cam = scene.activeCamera;
  const HID = 0x20000000;   // thinLodBatch's THIN_HIDE_MASK: a piece a merged set draws in its place, so it is still in the picture
  const GLOW = /_contact$|light_pools|^fel_decal_(?!readout)/;   // light and shade laid over a surface: look through it
  const MARK = /(^|_)(ring|ball|gball|aim|marker|coin|hole|net_tape|line)s?(_|\\d|$)/i;   // a thing of the game, bright and plain on purpose
  const SKY = /^(nexus_sky|bk_|sky|horizon|fel_sky)/i;
  const see = (m) => m.isEnabled() && m.isVisible && m.visibility > 0.05 && ((m.layerMask & cam.layerMask) !== 0 || m.layerMask === HID) && !m.name.startsWith('__felSet_') && !GLOW.test(m.name) && (!m.material || (m.material.alpha > 0.5 && m.material.alphaMode !== 1)) && m.getTotalVertices() > 0;
  const tex = (m) => { const t = (k) => { const v = m[k]; return v ? (v.name || v.url || 'yes').toString().slice(-46) : null; };
    return { pic: t('albedoTexture') || t('diffuseTexture') || t('baseTexture') || null, em: t('emissiveTexture'), nor: t('bumpTexture'), rough: t('metallicTexture') || t('microSurfaceTexture') || null, det: m.detailMap && m.detailMap.isEnabled && m.detailMap.texture ? m.detailMap.texture.name : null, one: ((p) => p && p.isEnabled ? p.kind : null)(m.pluginManager && m.pluginManager.getPlugin('FELOneSurface')) }; };
  const thin = []; for (const m of scene.meshes) if (m.hasThinInstances && !m.thinInstanceEnablePicking) { m.thinInstanceEnablePicking = true; thin.push(m); }
  const cells = {}, [gx, gy] = grid; let n = 0, sky = 0, body = 0, none = 0;
  for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
    n++; const hit = scene.pick((i + 0.5) / gx * w * hw, (j + 0.5) / gy * h * hw, see, false, cam);
    const m = hit && hit.pickedMesh; if (!m) { none++; continue; }
    if (SKY.test(m.name)) { sky++; continue; }
    if (m.skeleton) { body++; continue; }
    let mat = m.material; if (mat && mat.subMaterials && m.subMeshes) { const sm = m.subMeshes[hit.subMeshId]; mat = (sm && mat.subMaterials[sm.materialIndex]) || mat.subMaterials[0]; }
    const k = m.name.replace(/[ _.#-]*\\d+$/, '') + ' | ' + (mat ? mat.name : '-');
    const c = cells[k] || (cells[k] = { n: 0, mat: mat ? mat.getClassName() : '-', ...(mat ? tex(mat) : {}), color: mat && (mat.albedoColor || mat.diffuseColor) ? (mat.albedoColor || mat.diffuseColor).toHexString() : '', emis: mat && mat.emissiveColor ? mat.emissiveColor.toHexString() : '', recv: !!m.receiveShadows, unlit: !!(mat && (mat.disableLighting || mat.unlit)), d: 0, vc: !!(m.useVertexColors && m.isVerticesDataPresent('color')) });
    c.n++; c.d += hit.distance;
  }
  for (const m of thin) m.thinInstanceEnablePicking = false;
  const list = Object.entries(cells).map(([k, c]) => ({ k, share: +(c.n / n).toFixed(4), dist: Math.round(c.d / c.n), mat: c.mat, pic: c.pic, em: c.em, nor: c.nor, rough: c.rough, det: c.det, one: c.one, color: c.color, emis: c.emis, recv: c.recv, unlit: c.unlit, vc: c.vc, plain: !(c.pic || c.em || c.nor || c.rough || c.det || c.one || MARK.test(k.split(' | ')[0])) })).sort((a, b) => b.share - a.share);
  const domes = scene.meshes.filter((m) => /^(nexus_sky|bk_dome)$/.test(m.name)).map((m) => ({ name: m.name, on: m.isEnabled() && m.isVisible && m.visibility > 0, tex: m.material && m.material.emissiveTexture ? (m.material.emissiveTexture.url || m.material.emissiveTexture.name || '').slice(-60) : null, bake: m.metadata ? m.metadata.felBake || null : null, drawn: !!(m.material && m.material.pluginManager && ((p) => p && p.isEnabled)(m.material.pluginManager.getPlugin('FELOneSky'))) }));
  const shadows = scene.lights.map((l) => l.getShadowGenerator && l.getShadowGenerator()).filter(Boolean).map((s) => { const map = s.getShadowMap(); return { size: map ? map.getSize().width : 0, casters: map && map.renderList ? map.renderList.length : 0, cascades: s.numCascades || 1 }; });
  const md = scene.metadata || {};
  return { modeId: md.felModeId || null, tier: md.felTier || null, oneLook: md.felOneLook ? { sky: md.felOneLook.sky, contacts: md.felOneLook.surfaces ? md.felOneLook.surfaces.contacts : 0, dressed: md.felOneLook.surfaces ? Object.fromEntries(md.felOneLook.surfaces.dressed) : {} } : null, lights: scene.lights.filter((l) => l.isEnabled()).map((l) => l.name + ':' + l.intensity.toFixed(2)).slice(0, 12), fog: [scene.fogMode, +scene.fogDensity.toFixed(4), scene.fogColor.toHexString()], domes, sky: { share: +(sky / n).toFixed(3), shown: domes.filter((d) => d.on).map((d) => d.name + ':' + (d.drawn ? 'drawn' : (d.tex || d.bake || '').split('/').pop())) }, body: +(body / n).toFixed(3), empty: +(none / n).toFixed(3), plainShare: +list.filter((x) => x.plain).reduce((s, x) => s + x.share, 0).toFixed(3), shadow: shadows, discs: scene.meshes.filter((m) => /_contact$/.test(m.name) && m.isEnabled()).length, surfaces: list };
})`;
