# CREDITS: models/rivals-one/ (lane/cast-24, 2026-12-25)

The opponents' new bodies, behind the knob `art.rivalsOne` (0: nothing here is loaded). Each folder is one opponent,
built with no hand steps by `scripts/avatar/hero-one/build.py` from `specs/rivals/<name>.json`, read by
`lib/babylon/core/rivalsOne.ts`. Today's bodies stay in `public/models/rivals/`, untouched, and are used when a new
one cannot be loaded.

| file | what |
|---|---|
| <name>/<name>.glb | the desktop and TV file |
| <name>/<name>.mobile.glb | the phone file: fewer triangles, three materials, KTX2 maps |

The hair is not in these files. The game puts it on from its own hair library.

**Licence: CC0 1.0** for every source used. Checked 2026-12-24. CC0 asks for no credit; it is recorded here and in
`lib/credits/credits.ts` (`makehuman`) anyway.

| what | from | author | licence | sha256 |
|---|---|---|---|---|
| the body, its weights and its 22 joints | `public/models/candidates/fel-kit-male.glb` (MakeHuman's base mesh, already in this repo) | MakeHuman Community | CC0 | see `public/models/skins/manifest.json` |
| the face's and body's shape (sculpting targets, base mesh) | https://extensions.blender.org/add-ons/mpfb/ (MPFB 2.0.18, `data/targets`, `data/3dobjs/base.obj`) | MakeHuman Community | CC0 (the data; none of the extension's code is in the game) | `c075b3e9b94b8e5556a5f03f4653602d02ea306de08126e8f55ed6dee28a2dad` |
| fine skin detail in the colour (the pack's young and middle-aged skins; their own tone is not used), and the brows' hairs | https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip | MakeHuman Community | CC0 | `b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107` |
| skin relief and shine maps, and fine skin detail for the darker-skinned men ("skin male african middleage"), repacked | https://files.makehumancommunity.org/asset_packs/skins02/skins02_cc0.zip | Mindfront | CC0 ("I set the license to CC0 for maximum usage freedom") | `1613f1ef3afca53094511d26620ed7cf1d2dedc29ed3d384d60bdebe250698ae` |
| the face shapes (blinks, brows, mouth), lashes, teeth and tongue | `public/models/players/face-cc0/` (see its CREDITS.md) | Mika Suominen; MakeHuman Community | CC0 | see that file |

Everything else is our own work, made by the script: the jersey and shorts, the socks, the shoes, the eyes, and every
pore, crease and line of age added to the skin. The lettering and numbers are drawn from our own shapes: no font.
Every face is an invented adult, mixed from MakeHuman's sliders: nobody's likeness. No club's or brand's design was used.
