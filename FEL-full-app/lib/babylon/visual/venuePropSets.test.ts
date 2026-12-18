// venuePropSets — every prop stands outside its play area and every model it names ships.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import {
  VENUE_PROP_SETS, surroundSize, surroundCovers, surroundColor, SURROUND_MARGIN, SURROUND_KIND,
  DUNK_BACKBOARD_Z, HERO_PALM_M, VENICE_BOARDWALK_ROW, VENICE_ENV2_DIR, VENICE_HERO_PALMS, VENICE_PALM_LODS, VENICE_ROW_PALMS,
  heroPalmLean, heroPalmScale,
} from './venuePropSets';
import { propSetFor, tintFor } from './VenueProps';

// Play areas (x half-width, z range) the props must clear — from the modes' own venues.
//
// BOARD VENUES (2026-09-12): two of these were wrong, and the 'surf-break' one had caused a real defect.
// It claimed the play area ran to z 200, which swallowed the BEACH (the shore is at z 123…153) — so the only
// way to satisfy this guard was to put the palms, tents, shop and bus at NEGATIVE z, standing on open water
// behind the breaking wave. The guard was enforcing the bug. A surf lap never passes z ≈ 110 (the lip travels
// to z +90 and the rider sits on the face ahead of it), so that is where the play area ends and the sand
// begins. Measured with scripts/probes/_ground-audit.mts, which found a 48 m tent group floating on the sea.
//
// The board play areas are in the set's AUTHORED frame. Snow venues now bring their own corridor width
// (20 / 24 / 34 m) and mountVenueProps shifts the set outward by the difference (lateralShift), so the
// authored 17 m is the width these positions have to clear — not the widest venue's.
const PLAY: Record<string, { hx: number; z: [number, number]; fan?: boolean }> = {
  'venice-court': { hx: 8, z: [-14, 14] },       // 16×28 court
  'venice-court-meshy': { hx: 8, z: [-14, 14] }, // the same court with the owner's Meshy hoopbus and sedan behind the hoop
  'venice-dunk': { hx: 8, z: [-14, 14] },        // DUNK-VENICE-ENV-RENDER: the dunk's own Venice, same court
  'arena-court':  { hx: 12, z: [-8, 17] },       // the physics arena's half court inside its glass walls
  'arena-pitch':  { hx: 11, z: [-16, 16] },      // its soccer cage: boards, goals and the 3 m margin
  'canopy-court': { hx: 8, z: [-14, 14] },       // court locations (docs/SPEC-COURT-LOCATIONS.md): the same court
  'night-rooftop': { hx: 8, z: [-14, 14] },
  'dojo':         { hx: 7, z: [-7, 7] },         // 14×14 mat
  'links':        { hx: 12, z: [-42, 42] },      // fairway strip inside the 60×90 green
  // A DIAMOND IS A FAN, NOT A BOX. The rectangle counted everything behind home plate as field of play, which is
  // exactly where a ballpark puts its backstop, its dugouts and its bleachers (owner, 2026-09-19: "add more detail to
  // the baseball field"). The plate is the origin and the field opens toward +z between the foul lines, so `fan`
  // narrows the check to the real playing surface: inside the foul lines and inside the outfield wall.
  'ballpark':     { hx: 28, z: [-40, 40], fan: true },   // diamond + outfield
  'stadium':      { hx: 22, z: [-30, 12] },      // penalty box side of the pitch, goal line z 10.4
  'gridiron':     { hx: 22, z: [-2, 42] },       // x ±20 over z 0..40
  'skatepark':    { hx: 34, z: [-34, 34] },
  // the authored piste half-width, over the RIDDEN run: the rider spawns at z 4 and descends to the finish
  // arch 14 m past the last gate. The start-gate fence stands at z −12, behind the start and on the snow.
  // GATE-CRASHER-MAJOR: the run grew to 30 gates (world z ~584, the finish ~597) and this still said 280 — so a row of
  // trees authored ACROSS the run at z 300 passed, one of them on the racing line. The whole ridden run now.
  'slope':        { hx: 17, z: [0, 600] },
  'bigair-run':   { hx: 8, z: [-160, 20] },      // ARENA-10PHASE P9: the run line from the strides (z 0) over the kicker (z −12) to the landing (z −130)
  // the surfable water: the widest break clamps the rider at 77 m, and the lap never reaches the sand
  'surf-break':   { hx: 78, z: [-60, 110] },
  'beach-court':  { hx: 7.5, z: [-12, 12] },     // ARENA-10PHASE P5: the 18×9 court plus its 3 m free zone
  'gym':          { hx: 10, z: [-12, 12] },
  'beach-bowl':   { hx: 21, z: [-12, 42] },      // 2026-12-17: the gridiron on the sand, and the runner camera behind its start
  'beach-pitch':  { hx: 12, z: [-30, 12] },      // the penalty box side of the pitch, goal line z 10.4
};

describe('venuePropSets', () => {
  it('names only models that ship under public/models/props', () => {
    const missing: string[] = [];
    for (const set of Object.values(VENUE_PROP_SETS)) for (const p of set) {
      const f = `public/models/props/${p.kit}/${p.model}.glb`;
      if (!existsSync(f)) missing.push(f);
    }
    expect([...new Set(missing)]).toEqual([]);
  });

  it('keeps every prop outside its venue play area', () => {
    const inside: string[] = [];
    for (const [venue, set] of Object.entries(VENUE_PROP_SETS)) {
      const area = PLAY[venue]; expect(area, `play area for ${venue}`).toBeTruthy();
      for (const p of set) {
        const [x, , z] = p.at;
        const inBox = Math.abs(x) < area.hx && z > area.z[0] && z < area.z[1];
        // a fan venue is only "in play" between its foul lines, i.e. forward of the plate and inside |x| <= z
        const inPlay = area.fan ? inBox && z > 0 && Math.abs(x) <= z : inBox;
        if (inPlay) inside.push(`${venue}: ${p.model} at ${x},${z}`);
      }
    }
    expect(inside).toEqual([]);
  });

  it('keeps the chase camera\'s own corridor clear — nothing between the camera and the player at the snap', () => {
    // SHARED-PLACE-FLOOR: football's runner camera sits at (0, 3.2, −7.5) behind a runner at the origin; a gantry at
    // z −6 and a barrier line at z −4 were the white slab across the bottom of every frame, and the play-area check
    // above could not see it because the camera stands outside the play area by design.
    const CAM: Record<string, { hx: number; z: [number, number] }> = { gridiron: { hx: 6, z: [-10, 0] } };
    const blocking: string[] = [];
    for (const [venue, c] of Object.entries(CAM)) for (const p of VENUE_PROP_SETS[venue]) {
      const [x, , z] = p.at;
      if (Math.abs(x) < c.hx && z > c.z[0] && z < c.z[1]) blocking.push(`${venue}: ${p.model} at ${x},${z}`);
    }
    expect(blocking).toEqual([]);
  });

  it('covers every venue a mode mounts props for', () => {
    for (const k of ['venice-court', 'dojo', 'links', 'ballpark', 'stadium', 'gridiron', 'skatepark', 'slope', 'surf-break', 'gym']) {
      expect(VENUE_PROP_SETS[k]?.length, k).toBeGreaterThan(0);
    }
  });
});

describe('THE SURROUND — every prop stands on something', () => {
  // The ground audit (scripts/probes/_ground-audit.mts) found eighteen props standing over the VOID in
  // tennis, sixteen in derby and a handful in football and penalty: a venue's `ground` is its PLAYING
  // SURFACE (tennis is 16 × 34 m) while its props are authored in a much wider ring, and nothing checked
  // that the world reached them. The surround is derived from the props so it cannot drift; these hold the
  // derivation.
  it('the surround holds every prop in every set', () => {
    for (const [venue, set] of Object.entries(VENUE_PROP_SETS)) {
      const size = surroundSize(set, [16, 16]);
      expect(surroundCovers(set, size), `${venue} leaves a prop off its own ground`).toBe(true);
    }
  });

  it('it never shrinks below the playing surface — a surround smaller than the court is not a surround', () => {
    const [w, d] = surroundSize([], [46, 46]);
    expect(w).toBeGreaterThanOrEqual(46);
    expect(d).toBeGreaterThanOrEqual(46);
  });

  it('it reaches PAST the furthest prop, because a tree on the edge of a plane stands on a cliff', () => {
    const [w] = surroundSize([{ kit: 'k', model: 'm', at: [30, 0, 0] }], [10, 10]);
    expect(w / 2).toBeGreaterThanOrEqual(30 + SURROUND_MARGIN);
    expect(SURROUND_MARGIN).toBeGreaterThan(4);
  });

  it('tennis — the worst case — gets a surround several times its court', () => {
    // its own ground is 16 × 34 and it borrows the basketball court's set (palms at x ±16…±28, tier at z ±28)
    const [w, d] = surroundSize(VENUE_PROP_SETS['venice-court'], [16, 34]);
    expect(w).toBeGreaterThan(16 * 2);
    expect(d).toBeGreaterThan(34);
  });

  it('the surround is made of something, and it is not the court', () => {
    for (const kind of Object.keys(SURROUND_KIND)) {
      expect(surroundColor(kind)).toMatch(/^#[0-9a-f]{6}$/);
    }
    // grass around a pitch, concrete around a hardcourt, sand around a beach — getting this wrong is as
    // visible as the hole it fills
    expect(SURROUND_KIND.pitch.kind).toBe('grass');
    expect(SURROUND_KIND.hardcourt.kind).toBe('concrete');
    expect(SURROUND_KIND.sand.kind).toBe('sand');
    // an unknown ground kind falls back rather than throwing
    expect(surroundColor('no-such-kind')).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('DUNK-VENICE-ENV-RENDER — the Venice dunk dresses as Venice', () => {
  const set = VENUE_PROP_SETS['venice-dunk'];

  it('is the dunk\'s set, and 1v1 and 3v3 now use venice-dunk too, while the other Venice courts keep theirs', () => {
    expect(propSetFor('basketball_dunk')).toBe('venice-dunk');
    expect(propSetFor('basketball_h2h')).toBe('venice-dunk');
    expect(propSetFor('basketball_3v3')).toBe('venice-dunk');
  });

  it('has none of the chunky low-poly palms, and no hedge or grass-tuft planting', () => {
    const chunky = set.filter((p) => /^tree_palm(|Tall|Short|Bend)$/.test(p.model));
    const green = set.filter((p) => /^(plant_bush|plant_bushLarge|grass_large)$/.test(p.model));
    expect(chunky.map((p) => p.model)).toEqual([]);
    expect(green.map((p) => p.model)).toEqual([]);
  });

  it('stands tall Venice palms — 11 m and up, on a slender trunk (the baked palm since DUNK-VENICE-ENV-2)', () => {
    // DUNK-VENICE-ENV-2: this counted the kit's tinted detailed palms; the rows are the baked palm GLB now (textured, leaflet
    // alpha), in the same places at the same heights. The count, the height and the trunk hold as they did.
    expect(set.filter((p) => /^tree_palm/.test(p.model)).map((p) => p.model)).toEqual([]);   // no kit palm of any kind left
    expect(VENICE_ROW_PALMS.length).toBeGreaterThanOrEqual(24);
    for (const p of VENICE_ROW_PALMS) {
      const [sxz, sy] = heroPalmScale(p.h);
      expect(HERO_PALM_M * sy).toBeGreaterThanOrEqual(11);
      expect(0.56 * sxz).toBeLessThan(0.8);   // the baked trunk is 0.56 m at its foot
    }
  });

  it('stands no kit prop behind the boardwalk row inside the court\'s width', () => {
    // DUNK-VENICE-ENV-2: this was "keeps the sea open behind the hoop"; the boardwalk row (eye VE-6) is the backdrop there now,
    // and the sea shows past its ends. The assertion is unchanged. The side rows (x ±12.3 and out) are the frame's edges.
    const blocking = set.filter((p) => Math.abs(p.at[0]) < 11 && p.at[2] < -30);
    expect(blocking.map((p) => `${p.model} ${p.at}`)).toEqual([]);
  });

  it('puts the boats on the water (west of x −50 or north of z −71), not on the ground', () => {
    const boats = set.filter((p) => /^sail_billboard/.test(p.model));
    expect(boats.length).toBeGreaterThan(0);
    for (const b of boats) expect(b.at[0] < -50 || b.at[2] < -71, `${b.model} at ${b.at}`).toBe(true);
  });
});

describe('DUNK-VENICE-ENV-2 — the Venice dunk\'s baked dressing', () => {
  const set = VENUE_PROP_SETS['venice-dunk'];
  const R = VENICE_BOARDWALK_ROW;

  it('ships the five GLBs byte for byte — the asset drop, never re-exported', () => {
    const drop: Record<string, string> = {
      // PIN MOVED (FDB-4, PM 2026-10-17) from the 4beb7e90 drop's 03109df70554bc2e8c730f9c7a5df3cdfe8ff38bf46a3a499f74376204c3f99a
      // for an intended change: 3D Art's Draco LOD0 (float attributes, 464,320 → 375,460 B), images and material/node JSON
      // byte-identical to the drop's, decoded geometry within 0.1 mm (meshyProps.draco.test pins all three).
      'palm_hero_lod0.glb': '70e7e4b78b09d56445fe456080275cc1db732b982c9bc5047a87be944fabd4d8',
      // PIN MOVED (FDB-3, owner decision 2026-10-17) from the 4beb7e90 drop's d9acd04d1261461dbefbbb7ce74eb636480fa48784c056f46af88951115e3299
      // for an intended LOSSLESS change: the duplicate far-frond atlas (byte-identical to LOD2's) was removed and LOD1 now
      // shares LOD2's frond material (veniceBoardwalk.shareFarFrondMaterial); every other byte is the drop's (dunkOneMargin.test).
      'palm_hero_lod1.glb': '4868821bbb2cb2af6665d5cb4e80f775b03fbf37b1e7ce17c850a99fe002dfae',
      'palm_hero_lod2.glb': '8df995989a580b7a60d27ea0f8baa38c3e62949ac152e7f996855695da00f3d6',
      'venice_boardwalk_kit.glb': '534acabd6d0d973bbcffe60fe46c08aa8d62946851caeb53bf7bbd98debdc96f',
      'venice_crowd_cards.glb': 'de1569f028d459b79cf0cb6d78ceab727a87bf0d087b774e12a2073b0c7a88bc',
    };
    for (const [f, sha] of Object.entries(drop)) {
      expect(createHash('sha256').update(readFileSync(`public${VENICE_ENV2_DIR}${f}`)).digest('hex'), f).toBe(sha);
    }
    for (const f of VENICE_PALM_LODS.files) expect(drop[f], f).toBeTruthy();
  });

  it('switches the palm\'s LODs at 25 m and 60 m (the asset README\'s bands)', () => {
    expect([...VENICE_PALM_LODS.switchM]).toEqual([25, 60]);
  });

  it('stands the hero palm 2–4 m behind the backboard and 1.5–3 m off the rim\'s line, leaning away from the court', () => {
    const [hero] = VENICE_HERO_PALMS;
    const behind = DUNK_BACKBOARD_Z - hero.at[2];
    expect(behind).toBeGreaterThanOrEqual(2); expect(behind).toBeLessThanOrEqual(4);
    expect(Math.abs(hero.at[0])).toBeGreaterThanOrEqual(1.5); expect(Math.abs(hero.at[0])).toBeLessThanOrEqual(3);
    const [lx, lz] = heroPalmLean(hero.yaw);
    expect(Math.sign(lx)).toBe(Math.sign(hero.at[0]));   // off to its own side, not over the rim
    expect(lz).toBeLessThanOrEqual(0);                    // and away from the court (north)
  });

  it('keeps the rows where they stood, one hero palm in for the two that framed the backboard, the near rows casting', () => {
    // the two kit palms at (−9.5, −23) and (11.5, −25) were the faceted crowns in the slam cam and the replays
    const near = VENICE_ROW_PALMS.filter((p) => Math.abs(p.at[0]) < 12 && p.at[2] > -30 && p.at[2] < -14);
    expect(near.map((p) => `${p.at}`)).toEqual([]);
    // the shadows that reach the court: the near rows cast their trunks (as the kit rows did — never their leaves), the heroes whole
    for (const p of VENICE_ROW_PALMS) expect(p.casts, `${p.at}`).toBe(Math.abs(p.at[0]) < 15 ? 'trunk' : undefined);
    for (const p of VENICE_HERO_PALMS) expect(p.casts).toBe('whole');
  });

  it('puts the boardwalk row 15–35 m from the run-up camera, outside the court, unturned, the crowd between it and the court', () => {
    const origin = R.runupCamZ - R.at[2], face = R.runupCamZ - (R.at[2] + R.depth[1]);
    for (const d of [origin, face]) { expect(d).toBeGreaterThanOrEqual(15); expect(d).toBeLessThanOrEqual(35); }
    const courtEdge = -14 - 3;                              // the slab's north edge and its apron
    expect(R.at[2] + R.depth[1]).toBeLessThan(courtEdge);
    // the crowd strip stands 4 m in front of its file origin, ±1.2 m deep: between the awnings and the apron
    expect(R.crowdAt[2] + 4 - 1.2).toBeGreaterThan(R.at[2] + R.depth[1]);
    expect(R.crowdAt[2] + 4 + 1.2).toBeLessThan(courtEdge);
    expect(Math.abs(R.crowdAt[0] - R.at[0])).toBeLessThan(R.halfWidth);
  });

  it('keeps every prop and palm out of the row\'s footprint (the facades, the stalls and the crowd, plus a trunk\'s or pole\'s radius)', () => {
    const all = [...set.map((p) => ({ what: p.model, at: p.at })), ...[...VENICE_HERO_PALMS, ...VENICE_ROW_PALMS].map((p) => ({ what: 'palm', at: p.at }))];
    const inRow = all.filter((p) => Math.abs(p.at[0] - R.at[0]) < R.halfWidth + 0.5 && p.at[2] > R.at[2] + R.depth[0] - 0.5 && p.at[2] < R.crowdAt[2] + 5.5);
    expect(inRow.map((p) => `${p.what} ${p.at}`)).toEqual([]);
  });

  it('drops the boat that read as a sign on a pole right of the hoop (eye VE-8)', () => {
    expect(set.filter((p) => p.model === 'sail_billboard_2')).toEqual([]);
    // what is left of the kit's sails stands wide of the hoop's sightline from the run-up camera (x 0, z 8)
    for (const b of set.filter((p) => /^sail_billboard/.test(p.model))) {
      const deg = (Math.atan2(Math.abs(b.at[0]), 8 - b.at[2]) * 180) / Math.PI;
      expect(deg, b.model).toBeGreaterThan(25);
    }
  });
});

describe('placement tints', () => {
  it('a plain hex tints every part; a map tints a part by its material and leaves the rest', () => {
    expect(tintFor('#123456', 'woodBark')).toBe('#123456');
    expect(tintFor({ woodBark: '#111111' }, 'woodBark')).toBe('#111111');
    expect(tintFor({ woodBark: '#111111' }, 'leafsGreen')).toBeUndefined();
    expect(tintFor({ woodBark: '#111111' }, undefined)).toBeUndefined();
    expect(tintFor(undefined, 'woodBark')).toBeUndefined();
  });
});
