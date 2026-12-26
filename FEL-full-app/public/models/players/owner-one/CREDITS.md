# CREDITS: models/players/owner-one/ (lane/owner-one, 2026-12-25)

The owner's own likeness as a finished body, at his request. Behind the knob `art.ownerOne` (0: nothing here is loaded), and only for
the account the server says owns the scan: never another player, an opponent, a preset, a builder face or a townsperson
(`lib/babylon/core/ownerOne.ts` and its test). Built with no hand steps by `scripts/avatar/hero-one/build.py` from
`specs/owner_one.json`.

| file | what |
|---|---|
| owner-one.glb | the desktop and TV file |
| owner-one.mobile.glb | the phone file: fewer triangles, three materials, KTX2 maps |

**The likeness.** It comes only from the scan already in this repo (`public/models/elijah-meshy.glb`, the owner's own). The face, build,
hair and skin tone were matched to measurements of it. The face is also bent to follow the scan's surface at about 150 measured
points (`sculpt` in the spec). No picture or vertex of the scan itself is in these files, and no other picture or
video of him was used. His likeness is his own: the CC0 below is about the sources, not about him.

**Sources: CC0 1.0** for every one used. Checked 2026-12-24. CC0 asks for no credit; it is recorded here and in
`lib/credits/credits.ts` (`owner-body`) anyway.

| what | from | author | licence | sha256 |
|---|---|---|---|---|
| the body, its weights and its 22 joints | `public/models/candidates/fel-kit-male.glb` (MakeHuman's base mesh, already in this repo) | MakeHuman Community | CC0 | see `public/models/skins/manifest.json` |
| the face's and body's shape (sculpting targets, base mesh) | https://extensions.blender.org/add-ons/mpfb/ (MPFB 2.0.18, `data/targets`, `data/3dobjs/base.obj`) | MakeHuman Community | CC0 (the data; none of the extension's code is in the game) | `c075b3e9b94b8e5556a5f03f4653602d02ea306de08126e8f55ed6dee28a2dad` |
| fine skin detail, relief and shine ("skin male african middleage"), repacked; its own tone is not used | https://files.makehumancommunity.org/asset_packs/skins02/skins02_cc0.zip | Mindfront | CC0 ("I set the license to CC0 for maximum usage freedom") | `1613f1ef3afca53094511d26620ed7cf1d2dedc29ed3d384d60bdebe250698ae` |
| the brows' hairs, painted into the skin | https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip | MakeHuman Community | CC0 | `b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107` |
| the face's movements (blinks, brows, mouth), lashes, teeth and tongue | `public/models/players/face-cc0/` (see its CREDITS.md) | Mika Suominen; MakeHuman Community | CC0 | see that file |

Everything else is our own work, made by the script: the locs, the beard, the jersey, shorts, socks and shoes, the eyes, and every pore and
crease added to the skin. The lettering and the number are drawn from our own shapes: no font. No club's or brand's design was used.
