'use client';

// THE LIVE PREVIEW (2026-09-14). Spec §10 step 6: "the preview is a CONSUMER of the resolved build."
//
// It spawns the forged hero once and re-applies the draft through `applyIdentity` — the same pipe the
// Closet preview and every game mode use — so a colour that looks right here cannot look different in a
// mode. The mapping from rows to that pipe's shape is `previewBinding`, which is pure and tested; this
// file is only the canvas and the lifetime.
//
// WHAT THIS HERO CAN AND CANNOT SHOW — MEASURED, 2026-09-14, and it is an OWNER DECISION, not a bug here.
//
// It asks for the forge hero and gets the owner's scan body: `normalizeHeroUrl` maps FORGE_HERO_URL to
// DEFAULT_HERO_URL ("the forge hero means the hero"), which is Ship Pass 6's decision that the scan is the
// body every mode spawns. Measured on the running page: the GLB fetched is /models/elijah-meshy.glb, the
// spawn is ONE mesh called Body on a 22-bone rig, and `applyKit` returns 0 immediately because the body
// carries no `Kit_*` meshes at all. It is not naked — it is a scan of a DRESSED person, jacket, shorts,
// shoes and hair baked into that one mesh, which is precisely why none of it can be swapped.
//
// So on today's hero the preview shows skin tone and the proportions, and CANNOT show garments,
// hair or the kit tints — there is nothing in the scene for `applyKit`, `applyHairStyle` or the palette
// tints to act on. The forge body on disk (fel-hero.glb) does carry all of them: Kit_tops_top_lab,
// Kit_shoes_shoes_evo, six Hair_* meshes. The Closet's preview has exactly the same gap, for the same
// reason, and predates this file.
//
// It is deliberately NOT worked around by spawning the forge body here. That would make the creator show
// a player a body the game will not give them, which is a worse lie than "your jersey choice is saved but
// not previewable yet". Which body the creator previews is the owner's call, and it is one line.
//
// THE OWNER MADE THAT CALL (EVERYONE-BODY-MOCAP-OPPONENTS, 2026-09-14): the scan is his body only; every other
// player plays the kit body their Body Type row picks (lib/babylon/core/heroBody.ts). So the preview now spawns
// exactly what the game will: the scan when the server says this account is the owner, otherwise the draft's kit
// body — and it RESPAWNS when Body Type changes, because male and female are different meshes, not a slider.
//
// WHY IT APPLIES THE THREE SCALES ITSELF INSTEAD OF HANDING THEM TO applyIdentity.
//
// `applyIdentity` scales the root with `scaleInPlace` — CUMULATIVE. That is correct where it is called:
// once, on a hero that has just spawned. A creator re-applies on every keypress, and the Closet never hit
// this only because its preview passes `proportions: null`. Ten presses of ▶ on Height would have
// multiplied the hero by 1.01 ten times instead of showing 110%, and the bug would have looked like a
// runaway animation rather than an arithmetic one. So the root is set ABSOLUTELY here, from the scale the
// spawn arrived with. (2026-09-14: that is now playerIdentity.applyProportions itself — absolute from the base, girth on
// the root — so the preview and the game share one implementation, not two lists. REACH-FREEZE, 2026-09-29: the same pipe
// clamps height and build to the cosmetic range and keeps the arms at their bind length, so the preview can show nothing a
// spawn would not.)

import { useEffect, useRef, useState } from 'react';
import type { PreviewBinding } from '@/lib/creator/editor/previewBinding';
import { poseLoops } from '@/lib/creator/editor/previewPose';
import { PreviewControls } from '@/components/creator/editor/preview-controls';
import { accessoriesForEquipped, wornPartsForEquipped } from '@/lib/closet/wearableAccessories';
import type { PlayerIdentity } from '@/lib/babylon/core/playerIdentity';
import { emptyCreatorDoc } from '@/lib/creator/look/doc';
import { pickedOver } from '@/lib/creator/look/hair';
import { quietCanvas } from '@/lib/babylon/core/canvasA11y';

export interface CreatorPreviewProps {
  binding: PreviewBinding;
  /** A clip to play when an animation package changes. Null keeps the current pose. */
  poseClip?: string | null;
  /** Rendered height in px. The editor pane is narrow, so this is not the Closet's number. */
  height?: number;
}

export default function CreatorPreview({ binding, poseClip = null, height = 420 }: CreatorPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const applyRef = useRef<((b: PreviewBinding) => void) | null>(null);
  const playRef = useRef<(clip: string | null) => void>(() => {});
  const spinRef = useRef(true);
  const poseRef = useRef<string | null>(poseClip);
  const [spinning, setSpinning] = useState(true);
  const pending = useRef<PreviewBinding>(binding);
  pending.current = binding;
  poseRef.current = poseClip;

  useEffect(() => {
    let disposed = false;
    let cleanup: (() => void) | null = null;
    (async () => {
      const { Engine, Scene, ArcRotateCamera, HemisphericLight, DirectionalLight, Vector3, Color4, Color3 } = await import('@babylonjs/core');
      const { applyCanvasFit, fitCanvas } = await import('@/lib/babylon/core/canvasFit');
      const { detectQualityTier } = await import('@/lib/babylon/scene/QualityTier');
      const { CharacterLibrary } = await import('@/lib/babylon/core/CharacterLibrary');
      const { applyProportions } = await import('@/lib/babylon/core/playerIdentity');
      const { DEFAULT_HERO_URL } = await import('@/lib/babylon/core/athleteRoster');
      const { bareScale } = await import('@/lib/babylon/core/heroOneDress');
      if (disposed || !canvasRef.current) return;

      const box = canvasRef.current;
      const fit0 = fitCanvas({ cssWidth: box.clientWidth || 320, cssHeight: box.clientHeight || height, dpr: window.devicePixelRatio || 1 });
      const tier = detectQualityTier(box, fit0);
      const engine = new Engine(box, tier === 'desktop', { alpha: true, adaptToDeviceRatio: false });
      // SCREEN-FIXES (2026-11-10): named, and out of the Tab order (Babylon makes it 1): lib/babylon/core/canvasA11y.ts
      quietCanvas(engine, box);
      applyCanvasFit(engine, box);
      const scene = new Scene(engine);
      (scene.metadata ??= {}).felPlace = 'creator';   // lane/hero-closet: which body stands here is playerBody.ts's answer, as everywhere
      scene.metadata.felHeroTier = (await import('@/lib/babylon/scene/tierRule')).deviceTierDecision().tier;   // the finished body's file by the screen (today's body here: as before)
      scene.clearColor = new Color4(0.02, 0.02, 0.03, 1);
      const cam = new ArcRotateCamera('creatorCam', -Math.PI / 2, 1.2, 3.4, new Vector3(0, 1, 0), scene);
      cam.attachControl(canvasRef.current, true);
      cam.lowerRadiusLimit = 1.6;
      cam.upperRadiusLimit = 6;
      const fill = new HemisphericLight('fill', new Vector3(0, 1, 0), scene);
      fill.intensity = 0.85;
      const key = new DirectionalLight('key', new Vector3(-0.4, -0.8, 0.5), scene);
      key.intensity = 1.15;
      key.diffuse = new Color3(1, 0.93, 0.84);

      const { resolveIdentity } = await import('@/lib/babylon/core/playerIdentity');
      const account = await resolveIdentity().catch(() => null);
      const ownerScan = account?.body === 'scan';
      // the draft, as the look a body wears
      const draft = (b: PreviewBinding): PlayerIdentity => ({
        proportions: null,          // applied below, absolutely — see the header
        face: b.face, palette: b.palette, jersey: b.jersey, wardrobe: b.wardrobe, custom: true,
        body: ownerScan ? 'scan' : b.bodyType === 'female' ? 'kit-female' : 'kit-male',
        // IMPROVE (2026-10-06), research item 2: the draft's headwear and accessory, as the game hangs them (the
        // library no longer deals this player body a seeded set).
        accessories: accessoriesForEquipped(b.wardrobe),
        wornParts: wornPartsForEquipped(b.wardrobe),   // CREATOR-PLAN phase 2: the Nexus Visor, as a part
      });
      // which body: the draft with its height and build, and the Studio work the account wears over it (a match sees that too)
      const ask = (b: PreviewBinding): PlayerIdentity => ({ ...draft(b), proportions: b.proportions, creator: account || b.hairPicked ? pickedOver(account?.creator ?? emptyCreatorDoc(), account?.face.hairStyle, b.face.hairStyle, b.hairPicked) : null, card: account?.card ?? null });
      const urlFor = (b: PreviewBinding) => CharacterLibrary.bodyFor(scene, ask(b)).url;

      type Spawned = Awaited<ReturnType<typeof CharacterLibrary.spawn>>;
      let spawned: Spawned | null = null;
      let spawnedUrl = '';
      let baseScale = new Vector3(1, 1, 1);
      let spawning: Promise<void> | null = null;
      const paint = (s: Spawned, b: PreviewBinding) => {
        // (a look the finished body turns down once dressed: `bodyFor` now answers today's body, so ask again)
        if (!CharacterLibrary.wear(scene, s, { ...draft(b), card: account?.card ?? null })) { applyRef.current?.(b); return; }
        applyProportions(s, b.proportions, baseScale);   // the SAME absolute pipe every mode spawns with
      };
      const ensureBody = async (b: PreviewBinding) => {
        const url = urlFor(b);
        if (spawned && spawnedUrl === url) return;
        const yaw = spawned?.root.rotation.y ?? 0;
        // role: 'player' — the next body spawns BEFORE the last is disposed, and the library would read it as an opponent
        const next = await CharacterLibrary.spawn(scene, DEFAULT_HERO_URL, { identity: false, yawRad: yaw, role: 'player', wears: ask(b) });
        if (disposed) { next.dispose(); return; }
        spawned?.dispose();
        spawned = next; spawnedUrl = url;
        // The scale the hero arrived with. Every later apply is measured from THIS, never from the last one.
        baseScale = bareScale(next.root);
      };
      applyRef.current = (b: PreviewBinding) => {
        if (spawned && spawnedUrl === urlFor(b)) { paint(spawned, b); return; }
        // a body swap is async; the latest draft is painted once the new body is in (pending.current)
        spawning ??= ensureBody(b).then(() => { spawning = null; if (spawned) paint(spawned, pending.current); if (spawnedUrl !== urlFor(pending.current)) applyRef.current?.(pending.current); });
      };
      await ensureBody(pending.current);
      if (disposed || !spawned) { engine.dispose(); return; }
      paint(spawned, pending.current);

      playRef.current = (clip: string | null) => {
        if (!spawned || !clip) return;
        spawned.animator.play(clip, { loop: poseLoops(clip), restart: true });
      };
      if (poseRef.current) playRef.current(poseRef.current);
      const onResize = () => { if (canvasRef.current) applyCanvasFit(engine, canvasRef.current); };
      window.addEventListener('resize', onResize);
      scene.registerBeforeRender(() => { if (spawned && spinRef.current) spawned.root.rotation.y += engine.getDeltaTime() * 0.0004; });
      engine.runRenderLoop(() => scene.render());
      // dev-only hook, the same one the Closet preview exposes: this is where the schema and the rig meet
      // without a login, which is the only place a probe can check they agree.
      if (process.env.NODE_ENV === 'development') {
        (window as unknown as { __FEL_CREATOR_PREVIEW__?: unknown }).__FEL_CREATOR_PREVIEW__ = {
          scene, get spawned() { return spawned; }, get spawnedUrl() { return spawnedUrl; }, get baseScale() { return baseScale; }, get binding() { return pending.current; },
        };
      }
      cleanup = () => {
        window.removeEventListener('resize', onResize);
        engine.stopRenderLoop();
        spawned?.dispose();
        scene.dispose();
        engine.dispose();
      };
    })().catch((e) => console.error('[creator] preview failed', e));
    return () => { disposed = true; cleanup?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { applyRef.current?.(binding); }, [binding]);
  useEffect(() => { playRef.current(poseClip); }, [poseClip]);

  return (
    <div className="flex h-full flex-col">
      <canvas ref={canvasRef} className="block min-h-0 w-full flex-1 rounded-xl" style={{ height, touchAction: 'none' }}
        aria-label="Live athlete preview" />
      <PreviewControls spinning={spinning} onToggleSpin={() => { spinRef.current = !spinRef.current; setSpinning(spinRef.current); }} onPose={(clip) => playRef.current(clip)} />
    </div>
  );
}
