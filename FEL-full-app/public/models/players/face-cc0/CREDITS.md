# CREDITS — models/players/face-cc0/ (lane/players-cc0, 2026-12-07)

The CC0 face rig every MakeHuman body in the game can wear (knob `art.faceRig`): 51 face shapes, eyeballs, a cornea shell, a lid
occlusion / tear-line strip, teeth, gums, tongue and lashes. Built by `scripts/art/face-cc0-build.mts` from MakeHuman's CC0 assets on
2026-12-07; read by `lib/babylon/core/faceRig.ts`. Interim: the owner's art agent's console-grade players (docs/ART-BRIEF-CONSOLE-GRADE.md
§1.7) replace it when they arrive.

| file | what |
|---|---|
| face-rig.json, face-rig.bin | the rig: the shapes (sparse, per vertex row), the parts' geometry and their placement, the sources below with their sha256 |
| teeth.webp | the teeth and gums (left half) and tongue (right half) maps, 1024×512, resized from the sources below |
| lashes.webp | the lash card's map, 256², resized from eyelashes01.png |

**Licence: CC0 1.0** for every source. Checked 2026-12-07:
- MakeHuman's assets: `LICENSE.ASSETS.md` in github.com/makehumancommunity/makehuman ("Creative Commons CC0 1.0 Universal"), and
  static.makehumancommunity.org/about/license.html: "All core assets are shared under Creative Commons, CC0".
- The system assets pack (teeth_base, tongue01, eyelashes01): static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html
  lists each as "makehuman_system … CC0"; the files' own headers: "This asset was explicitly released as CC0 in september 2020".
- The face shapes: faceunits01 ("ARKit style faceunits contributed by Mika Suominen"),
  static.makehumancommunity.org/assets/assetpacks/faceunits01.html; its `packs/faceunits01.json` gives every target `"license": "CC0"`.
- Authors: MakeHuman Community (Data Collection AB, Joel Palmius, Jonas Hauquier); the face shapes Mika Suominen.
  CC0 asks for no credit; it is recorded here and in lib/credits/credits.ts (`makehuman`) anyway.

| source file | from | licence | sha256 |
|---|---|---|---|
| `mh/makehuman/data/3dobjs/base.obj` | https://github.com/makehumancommunity/makehuman | CC0 1.0 | `8e761e6624b8f545…` |
| `fu/targets/faceunits/eyeBlinkLeft.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `53d35e0a8357140d…` |
| `fu/targets/faceunits/eyeBlinkRight.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `00d159a70fad650b…` |
| `fu/targets/faceunits/eyeSquintLeft.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `4f7298dec327d91f…` |
| `fu/targets/faceunits/eyeSquintRight.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `f8563d6a34269f97…` |
| `fu/targets/faceunits/eyeWideLeft.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `40c1f1ba32e51160…` |
| `fu/targets/faceunits/eyeWideRight.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `be06515fd73d0786…` |
| `fu/targets/faceunits/eyeLookUpLeft.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `3c8b3e2ac2bb8256…` |
| `fu/targets/faceunits/eyeLookUpRight.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `4b91cf96e42c5271…` |
| `fu/targets/faceunits/eyeLookDownLeft.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `df824a8a46447e95…` |
| `fu/targets/faceunits/eyeLookDownRight.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `568da82dd1a31eb5…` |
| `fu/targets/faceunits/eyeLookInLeft.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `d0774cb36def532a…` |
| `fu/targets/faceunits/eyeLookInRight.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `de9123797cbca735…` |
| `fu/targets/faceunits/eyeLookOutLeft.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `9dd01ff6424676eb…` |
| `fu/targets/faceunits/eyeLookOutRight.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `c25852238d3833d9…` |
| `fu/targets/faceunits/browDownLeft.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `095b8e45fc918aa1…` |
| `fu/targets/faceunits/browDownRight.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `f092d3c8446b9e1b…` |
| `fu/targets/faceunits/browInnerUp.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `84c8be8c1cade46a…` |
| `fu/targets/faceunits/browOuterUpLeft.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `9821d5a8279c0ba8…` |
| `fu/targets/faceunits/browOuterUpRight.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `770fd5cb608adbeb…` |
| `fu/targets/faceunits/jawForward.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `c87b4893f82e6908…` |
| `fu/targets/faceunits/mouthClose.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `965135637c90019c…` |
| `fu/targets/faceunits/mouthFunnel.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `b273e870938c7983…` |
| `fu/targets/faceunits/mouthPucker.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `3d90b495088fac29…` |
| `fu/targets/faceunits/mouthSmileLeft.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `11cabf2fa6f9664c…` |
| `fu/targets/faceunits/mouthSmileRight.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `70578981892db13c…` |
| `fu/targets/faceunits/mouthFrownLeft.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `39d0c7cc1305ac62…` |
| `fu/targets/faceunits/mouthFrownRight.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `a14b45427d3f78dd…` |
| `fu/targets/faceunits/mouthStretchLeft.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `0b3622bfc1d922c9…` |
| `fu/targets/faceunits/mouthStretchRight.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `b866286fc0b607b0…` |
| `fu/targets/faceunits/mouthPressLeft.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `00613a25981f172d…` |
| `fu/targets/faceunits/mouthPressRight.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `27d1cf1610d2565b…` |
| `fu/targets/faceunits/cheekPuff.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `fb99e2ab7e923be8…` |
| `fu/targets/faceunits/noseSneerLeft.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `c205f9972e41f514…` |
| `fu/targets/faceunits/noseSneerRight.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `51039beca77f3cca…` |
| `fu/targets/faceunits/jawOpen.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `2439e703e434f999…` |
| `fu/targets/faceunits/jawLeft.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `21cf8350d2310e23…` |
| `fu/targets/faceunits/jawRight.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `8473c887d979b98b…` |
| `fu/targets/faceunits/mouthLeft.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `0a90cd34d70f1b85…` |
| `fu/targets/faceunits/mouthRight.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `170b71c2fe038248…` |
| `fu/targets/faceunits/mouthRollLower.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `69cff9c045c3c461…` |
| `fu/targets/faceunits/mouthRollUpper.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `c5965de076f01d5b…` |
| `fu/targets/faceunits/mouthShrugLower.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `0948e2b311179b56…` |
| `fu/targets/faceunits/mouthShrugUpper.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `2991fcd27cf7ca21…` |
| `fu/targets/faceunits/mouthDimpleLeft.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `8d36c4877b39adff…` |
| `fu/targets/faceunits/mouthDimpleRight.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `3aa3934cc294b9c6…` |
| `fu/targets/faceunits/mouthUpperUpLeft.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `db4e4f0d22b5488c…` |
| `fu/targets/faceunits/mouthUpperUpRight.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `5919a0772f665cb2…` |
| `fu/targets/faceunits/mouthLowerDownLeft.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `493600ee77f3c8f0…` |
| `fu/targets/faceunits/mouthLowerDownRight.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `08be0c2158339981…` |
| `fu/targets/faceunits/cheekSquintLeft.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `2ec68e1aca9ecd24…` |
| `fu/targets/faceunits/cheekSquintRight.target` | faceunits01.zip | CC0 (Mika Suominen, faceunits01) | `7daf855b7d23d2b9…` |
| `fu/packs/faceunits01.json` | faceunits01.zip | CC0 | `fd647a088691ddd9…` |
| `mh/LICENSE.ASSETS.md` | https://github.com/makehumancommunity/makehuman | CC0 1.0 | `f6089cba01cb570a…` |
| `mh/makehuman/data/eyes/high-poly/high-poly.mhclo` | https://github.com/makehumancommunity/makehuman | CC0 1.0 | `b183cfe37120ab72…` |
| `mh/makehuman/data/eyes/high-poly/high-poly.obj` | https://github.com/makehumancommunity/makehuman | CC0 1.0 | `da2493215b708a34…` |
| `mh/makehuman/data/eyes/low-poly/low-poly.mhclo` | https://github.com/makehumancommunity/makehuman | CC0 1.0 | `68582e28e9176cba…` |
| `mh/makehuman/data/eyes/low-poly/low-poly.obj` | https://github.com/makehumancommunity/makehuman | CC0 1.0 | `783fe1e6331162c8…` |
| `sys/teeth/teeth_base/teeth_base.mhclo` | makehuman_system_assets_cc0.zip | CC0 | `9edc3deff3bb97a9…` |
| `sys/teeth/teeth_base/teeth_base.obj` | makehuman_system_assets_cc0.zip | CC0 | `f55198069e55d360…` |
| `sys/tongue/tongue01/tongue01.mhclo` | makehuman_system_assets_cc0.zip | CC0 | `61d825899cd78ff3…` |
| `sys/tongue/tongue01/tongue01.obj` | makehuman_system_assets_cc0.zip | CC0 | `12f4a6a9f85abae2…` |
| `sys/eyelashes/eyelashes01/eyelashes01.mhclo` | makehuman_system_assets_cc0.zip | CC0 | `5a86b29c15649273…` |
| `sys/eyelashes/eyelashes01/eyelashes01.obj` | makehuman_system_assets_cc0.zip | CC0 | `f78f5b93fea1946f…` |
| `sys/teeth/teeth_base/teeth.png` | makehuman_system_assets_cc0.zip | CC0 | `d0afb57869c6fbb5…` |
| `sys/tongue/tongue01/tongue01_diffuse.png` | makehuman_system_assets_cc0.zip | CC0 | `3150be398e48e8ba…` |
| `sys/eyelashes/eyelashes01/eyelashes01.png` | makehuman_system_assets_cc0.zip | CC0 | `4b69c0fff2648874…` |

Made here (no source): the cornea shells, the occlusion strip and its colours, the teeth simplification (meshoptimizer), the atlas.
