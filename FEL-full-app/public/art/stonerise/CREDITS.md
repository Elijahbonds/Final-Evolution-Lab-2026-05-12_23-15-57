# Stonerise (World 1): sky and ground maps

Every source here is **CC0 1.0** (public domain), from Poly Haven (https://polyhaven.com/license: "Our assets are all licensed as
CC0"). Downloaded 2026-12-05 by lane/env-world1 and converted with `scripts/art/stonerise-assets.mts` (KTX2: colour ETC1S, normals and
the sky UASTC + zstd). Only the files the game loads are committed.

| File(s) | Source | Author(s) | Licence | Date |
|---|---|---|---|---|
| `sky_2k.ktx2`, `sky_1k.ktx2` | Kloofendal 48d Partly Cloudy (Pure Sky), tonemapped JPG — https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky (file: https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/kloofendal_48d_partly_cloudy_puresky.jpg). Below the horizon our own gradient replaces the photograph | Greg Zaal (original), Jarod Guest (sky edits) | CC0 1.0 | 2026-12-05 |
| `grass_albedo.ktx2`, `grass_albedo_512.ktx2`, `grass_normal.ktx2`, `grass_orm.ktx2` | Aerial Grass Rock — https://polyhaven.com/a/aerial_grass_rock (2k JPG: diff, nor_gl, arm) | Rob Tuytel | CC0 1.0 | 2026-12-05 |
| `paving_albedo.ktx2`, `paving_albedo_512.ktx2`, `paving_normal.ktx2`, `paving_orm.ktx2` | Grassy Cobblestone — https://polyhaven.com/a/grassy_cobblestone (2k JPG: diff, nor_gl, arm) | Dario Barresi, Charlotte Baglioni | CC0 1.0 | 2026-12-05 |
| `cliff_albedo.ktx2`, `cliff_albedo_512.ktx2`, `cliff_normal.ktx2`, `cliff_orm.ktx2` | Cliff Side — https://polyhaven.com/a/cliff_side (2k JPG: diff, nor_gl, arm) | James Ray Cock, Jenelle van Heerden, Dario Barresi | CC0 1.0 | 2026-12-05 |
| `wall_albedo.ktx2`, `wall_albedo_512.ktx2`, `wall_normal.ktx2`, `wall_orm.ktx2` | Castle Wall Slates — https://polyhaven.com/a/castle_wall_slates (2k JPG: diff, nor_gl, arm) | Rob Tuytel | CC0 1.0 | 2026-12-05 |

The court lines, the banners' cloth, the cloud sea, the light motes and the grass's large variation are painted in code at load
(`lib/babylon/adventure/world/art/stonerise.ts`): no file. The floating rocks are the Kenney nature kit already credited
(`public/models/props/nature/`).
