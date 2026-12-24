# CREDITS: models/players/cast-one/ (lane/cast-one, 2026-12-24)

The finished woman for 1v1, behind the knob `art.castOne` (0: nothing here is loaded). Built with no hand steps by
`scripts/avatar/hero-one/cast.sh` from `specs/cast_one.json`, read by `lib/babylon/core/castOne.ts`.

| file | what |
|---|---|
| cast-one.glb | the desktop and TV file: 2048 maps |
| cast-one.mobile.glb | the phone file: fewer triangles, three materials, KTX2 maps |
| cast-one.lod1-3.glb | the far copies (`scripts/art/lod-build.mts --finished`) |

**Licence: CC0 1.0** for every source used. Checked 2026-12-24. CC0 asks for no credit; it is recorded here and in
`lib/credits/credits.ts` (`makehuman`) anyway.

| what | from | author | licence | sha256 |
|---|---|---|---|---|
| the body, its weights and its 22 joints | `public/models/candidates/fel-kit-male.glb` (MakeHuman's base mesh, already in this repo) | MakeHuman Community | CC0 | see `public/models/skins/manifest.json` |
| the face's shape (sculpting targets, base mesh) | https://extensions.blender.org/add-ons/mpfb/ (MPFB 2.0.18, `data/targets`, `data/3dobjs/base.obj`) | MakeHuman Community | CC0 (the data; none of the extension's code is in the game) | `c075b3e9b94b8e5556a5f03f4653602d02ea306de08126e8f55ed6dee28a2dad` |
| fine skin detail in the colour (`young_african_female`; its own tone is not used) | https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip | MakeHuman Community | CC0 | `b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107` |
| skin relief and shine maps ("skin male african middleage"), repacked | https://files.makehumancommunity.org/asset_packs/skins02/skins02_cc0.zip | Mindfront | CC0 ("I set the license to CC0 for maximum usage freedom") | `1613f1ef3afca53094511d26620ed7cf1d2dedc29ed3d384d60bdebe250698ae` |
| the brow's hairs (`eyebrow012`), painted into the skin | https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip | MakeHuman Community | CC0 | `b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107` |
| the face shapes (blinks, brows, mouth), lashes, teeth and tongue | `public/models/players/face-cc0/` (see its CREDITS.md) | Mika Suominen; MakeHuman Community | CC0 | see that file |

Everything else is our own work, made by the script: the jersey and shorts (patterns, cloth simulation, weave, seams, lettering and
number), the socks, the shoes, the eyes, the hair, and every pore and crease added to the skin. The lettering is drawn from our own
shapes: no font. The face is an invented person, mixed from MakeHuman's sliders, an adult: nobody's likeness. No club's or brand's design was used.
