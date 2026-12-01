// DEPTH-SETS: a debug camera looking straight down (for checking where footprints land under props). EVAL for sets-rig.mts.
// window.__TOP = [x, height, z] (default over the near boardwalk). Experiments only: never a shipped before/after.
(() => {
  const s = window.__FEL_DEV__.scene, src = s.activeCamera;
  const [x, h, z] = window.__TOP || [8, 48, -12];
  const V = src.position.constructor;
  const cam = src.clone('dbg_top');
  cam.maxZ = 1000; cam.fov = 0.9;
  if ('alpha' in cam) {
    cam.lowerRadiusLimit = cam.upperRadiusLimit = null; cam.lowerBetaLimit = 0.001; cam.upperBetaLimit = null;
    cam.setTarget(new V(x, 0, z)); cam.setPosition(new V(x, h, z + 0.05));
  } else { cam.position = new V(x, h, z + 0.05); cam.setTarget(new V(x, 0, z)); }
  s.activeCamera = cam;
  s.onBeforeRenderObservable.add(() => { if (s.activeCamera !== cam) s.activeCamera = cam; });
  return new Promise((r) => setTimeout(r, 2500));
})()
