# The Sanctuary's textures — credits (lane/env-sanctuary, 2026-12-05)

Every file in this folder is made from a **Poly Haven** asset under **CC0 1.0** (public domain dedication; Poly Haven's licence page,
https://polyhaven.com/license, read 2026-12-05: "CC0 means absolute freedom"). Downloaded 2026-12-05 from the Poly Haven API
(`api.polyhaven.com/files/<asset>`), 1K JPG (the sky: the HDRI's tonemapped JPG), and converted here to KTX2 (Basis Universal) by
`scripts/art/sanctuary-textures.mts`: colour maps ETC1S sRGB, normal maps UASTC, with mips; the sky is the upper half of the
equirectangular image (horizon to zenith) at 2048 × 512, UASTC. No other change. Used by `lib/sanctuary/art/gardenArt.ts`.

| File | Poly Haven asset (source URL) | Author(s) | Licence | Downloaded |
|---|---|---|---|---|
| `lawn_diff.ktx2`, `lawn_nor.ktx2` | Leafy Grass, https://polyhaven.com/a/leafy_grass | Charlotte Baglioni | CC0 1.0 | 2026-12-05 |
| `path_diff.ktx2`, `path_nor.ktx2` | Grass Path 2, https://polyhaven.com/a/grass_path_2 | Rob Tuytel | CC0 1.0 | 2026-12-05 |
| `plaza_diff.ktx2`, `plaza_nor.ktx2` | Cobblestone Floor 04, https://polyhaven.com/a/cobblestone_floor_04 | Rob Tuytel | CC0 1.0 | 2026-12-05 |
| `rock_diff.ktx2`, `rock_nor.ktx2` | Mossy Rock, https://polyhaven.com/a/mossy_rock | Rob Tuytel | CC0 1.0 | 2026-12-05 |
| `wood_diff.ktx2`, `wood_nor.ktx2` | Brown Planks 05, https://polyhaven.com/a/brown_planks_05 | Rob Tuytel | CC0 1.0 | 2026-12-05 |
| `bark_diff.ktx2`, `bark_nor.ktx2` | Bark Willow, https://polyhaven.com/a/bark_willow | Dimitrios Savva (photography), Dario Barresi (processing) | CC0 1.0 | 2026-12-05 |
| `sky.ktx2` | Kloofendal 48d Partly Cloudy (Pure Sky), https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky | Greg Zaal (original), Jarod Guest (sky edits) | CC0 1.0 | 2026-12-05 |

Poly Haven asks for no attribution under CC0; it is recorded here and on /credits all the same.
