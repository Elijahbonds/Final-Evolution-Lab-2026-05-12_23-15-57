// QUALITY WAVE 11 (ledger pass 25, the finding "the place counts 87 draws of 87: no room for coast.events' marker"): the
// dock's and the bridge's posts drawn inside the decks' one mesh (coast.postsInDeck) frees a draw. Headless (NullEngine): meshes,
// materials, triangles and where the posts are. Nothing here says how the tinted posts LOOK.
// zoneView paints DynamicTextures, which reach for OffscreenCanvas — a no-op 2D surface lets it build under node.
if (typeof (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas === 'undefined') {
  const ctx2d = new Proxy({}, {
    get: (_t, k) => (k === 'measureText' ? () => ({ width: 0 })
      : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop: () => undefined })
      : k === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
      : () => undefined),
    set: () => true,
  });
  (globalThis as unknown as { OffscreenCanvas: unknown }).OffscreenCanvas = class {
    width: number; height: number;
    constructor(w: number, h: number) { this.width = w; this.height = h; }
    getContext(): unknown { return ctx2d; }
  };
}
import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { NullEngine, Scene, VertexBuffer, type Mesh } from '@babylonjs/core';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import { COAST_EVENTS_ADDS } from './coastEventsView';
import { deckPosts } from './zoneAssets';
import { COAST_POSTS_IN_DECK, mountZoneView } from './zoneView';

function build(postsInDeck: boolean) {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);   // the prop models do not load under node
  const engine = new NullEngine(), scene = new Scene(engine);
  const view = mountZoneView(scene, { streamOn: true, postsInDeck });
  const decks = scene.getMeshByName('coast_decks') as Mesh, posts = scene.getMeshByName('coast_posts') as Mesh | null;
  const out = {
    meshes: scene.meshes.length,
    names: scene.meshes.map((m) => m.name).filter((n) => n === 'coast_decks' || n === 'coast_posts'),
    deckTris: decks.getTotalIndices() / 3,
    postTris: posts ? (posts.getTotalIndices() / 3) * posts.thinInstanceCount : 0,
    postCount: posts ? posts.thinInstanceCount : 0,
    deckMat: decks.material!.name,
    colours: decks.getVerticesData(VertexBuffer.ColorKind),
    positions: decks.getVerticesData(VertexBuffer.PositionKind)!,
    usedMats: new Set(scene.meshes.filter((m) => m.material).map((m) => m.material!.name)),
  };
  view.dispose(); scene.dispose(); engine.dispose();
  return out;
}

describe('coast.postsInDeck', () => {
  it('ships ON (the owner\'s pick, 2026-12-30), as a row in the Coast\'s group', () => {
    expect(COAST_POSTS_IN_DECK).toBe(1);
    const k = FEEL_KNOBS.find((x) => x.id === 'coast.postsInDeck')!;
    expect([k.def, k.min, k.max, k.group, k.source]).toEqual([1, 0, 1, 'Coast · zone', 'lib/adventure/coast/zoneView.ts COAST_POSTS_IN_DECK']);
    expect(fs.readFileSync(path.resolve(__dirname, '../../babylon/modes/CoastZoneMode.ts'), 'utf8')).toMatch(/postsInDeck: feel\('coast\.postsInDeck', COAST_POSTS_IN_DECK\) >= 0\.5/);
  });

  const off = build(false), on = build(true);

  it('off: the posts are their own thin-instanced draw with their own material, as shipped', () => {
    expect(off.names.sort()).toEqual(['coast_decks', 'coast_posts']);
    expect(off.postCount).toBe(deckPosts().length);
    expect(off.usedMats.has('coast_post_mat')).toBe(true);
    expect(off.colours).toBeNull();   // the decks' mesh carries no vertex colours as shipped: nothing of it changed
  });

  it('on: one mesh fewer and one material fewer in use; the same triangles in all', () => {
    expect(on.names).toEqual(['coast_decks']);
    expect(on.meshes).toBe(off.meshes - 1);
    expect(on.usedMats.has('coast_post_mat')).toBe(false);
    expect([...off.usedMats].filter((m) => !on.usedMats.has(m))).toEqual(['coast_post_mat']);
    expect([...on.usedMats].filter((m) => !off.usedMats.has(m))).toEqual([]);
    expect(on.deckMat).toBe(off.deckMat);
    expect(on.deckTris).toBe(off.deckTris + off.postTris);
    expect(off.postTris).toBe(deckPosts().length * 12);
  });

  it('on: every post is in the decks\' mesh where it stood: its top at the post\'s top, at the post\'s place', () => {
    const p = on.positions;
    for (const post of deckPosts()) {
      let found = false;
      for (let i = 0; i < p.length && !found; i += 3) found = Math.abs(p[i] - (post.x - 0.11)) < 1e-4 && Math.abs(p[i + 2] - (post.z - 0.11)) < 1e-4 && Math.abs(p[i + 1] - post.top) < 1e-4;
      expect(found, `${post.deck} post at ${post.x.toFixed(1)}, ${post.z.toFixed(2)}`).toBe(true);
    }
  });

  it('on: the boards stay untinted (white) and the posts are tinted darker, through the vertices', () => {
    const c = on.colours!;
    expect(c).not.toBeNull();
    let white = 0, dark = 0;
    for (let i = 0; i < c.length; i += 4) { if (c[i] === 1 && c[i + 1] === 1 && c[i + 2] === 1) white++; else if (c[i] < 0.7 && c[i + 2] < 0.5) dark++; expect(c[i + 3]).toBe(1); }
    expect(dark).toBe(deckPosts().length * 24);        // 24 vertices a box
    expect(white + dark).toBe(c.length / 4);
    expect(white).toBeGreaterThan(dark);
  });

  it('the draw it frees is the one coast.events\' marker needs: 87 of 87 becomes 86, and 87 with the marker', () => {
    // the place guard's own count today (docs/COAST-AND-ISLANDS.md: "87 draws of 87 ... with coast.events on it is 88: one over")
    const PLACE_DRAWS = 87, today = 87;
    const freed = off.meshes - on.meshes;
    expect(freed).toBe(1);
    expect(today - freed + COAST_EVENTS_ADDS.draws).toBeLessThanOrEqual(PLACE_DRAWS);
    expect(today + COAST_EVENTS_ADDS.draws).toBeGreaterThan(PLACE_DRAWS);   // CONTROL: without it there is no room
  });
});
