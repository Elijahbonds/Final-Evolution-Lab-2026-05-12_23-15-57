# Babylon.js KTX2 decoder and Basis Universal transcoders (self-hosted)

Owner, 2026-12-04 (chat, relayed by the coordinator): *"KTX2 texture compression: Yes, add it."* That covers the encoder tooling and a
self-hosted Basis/KTX2 transcoder served from our own site, with **no third-party CDN at runtime**.

Babylon fetches these files the first time it decodes a `.ktx2` map or a glTF map under `KHR_texture_basisu` (the body LOD files made by
`scripts/art/lod-build.mts`). By default it fetches them from cdn.babylonjs.com; `lib/babylon/core/ktx2Decoder.ts` points it here instead.

## Version (pinned)

They must match the installed Babylon: **@babylonjs/core 9.23.0** (package.json `^9.23.0`, lockfile 9.23.0).

| File | From (npm, version, tarball integrity) |
|---|---|
| `babylon.ktx2Decoder.js` | `babylonjs-ktx2decoder@9.23.0` (the UMD build Babylon loads into its decoder workers), `sha512-+Jl9fRd8Vm9pkIibcvJeVOZHqxt3dMkQcBAtO56wzIt2wu73U7yFHM3bxU7Hmon2OXvuf5Lcre6fODB397u1eA==` |
| `msc_basis_transcoder.js`, `*.wasm` | `@babylonjs/ktx2decoder@9.23.0`, folder `wasm/`, `sha512-vfp33WyV6cbDpe7U7xMOBONGeOrFBgWx5xVW61sC37oGYQxID+3WZqcUQCx0R92SMcrG0cbl52ZP3W13T3/i8Q==` |

They are copied files, not a package dependency: nothing in `package.json` changes for them. To update with Babylon, take the same two
packages at the new Babylon version, copy the same files, and replace the checksums below (`scripts/art-lod-tests.ts` checks them, and
that this README names the installed `@babylonjs/core` version).

## Checksums (sha256)

```
13731ffdfe04f10f9c6822e55f494e4e9608412f886fb8929da74217a4dd4d35  babylon.ktx2Decoder.js
b8906bae7e55606aba070642eb3bce790a2b5aea774874e120e9fd41f7c7d60b  msc_basis_transcoder.js
29becbf0eef2ce9f6d72109ad217704ec3799c432da0c26e3893b793ecab6bdc  msc_basis_transcoder.wasm
6846c972b4a52d938866f43896fd2b2450052da807cdd1285e898be80614d612  uastc_astc.wasm
be442ab8c0cbf734ded98e6ad38112aaba23c83bfeecac4213ded54631fc4eef  uastc_bc7.wasm
0467c98b150a630e5a51f7810843e8b7fd9aad22e3888baf70aad255c55d02bc  uastc_r8_unorm.wasm
fb45a2c103c59cec21c3708a6534d43cd4381669f66d3292dd8a6e4e1956d773  uastc_rg8_unorm.wasm
1f4d2e8bfef4e31679b23d473e1c410c29f7e485a739e76c5b357628f4190874  uastc_rgba8_srgb_v2.wasm
b7470b26a847994cdeb9226eeba1e3711688e378ee438b7dd941e83cb598b694  uastc_rgba8_unorm_v2.wasm
67d12d34f82ef700ec3a3795a77590252858c70330908a87ed1e73efc268cb4b  zstddec.wasm
```

## Licences

- `babylon.ktx2Decoder.js`: **Apache License 2.0**, © The Babylon.js team (`LICENSE-babylon.md`).
- The transcoders (`msc_basis_transcoder.*`, `uastc_*.wasm`): **Apache License 2.0**, © The Khronos Group (KTX-Software and
  Basis-Universal-Transcoders), with components under MIT (stb, © 2017 Sean Barrett) and BSD-3-Clause (tinyexr, © 2014-2019 Syoyo Fujita);
  full text in `LICENSE-transcoders.md`.
- `zstddec.wasm`: from donmccurdy/zstddec, containing the Zstandard library, **BSD-3-Clause**, © 2016-present Yann Collet, Facebook, Inc.
- `NOTICE.md` is the package's own notice, kept as Apache-2.0 §4(d) asks.

Credited on /credits (`lib/credits/credits.ts`, entry `babylon-ktx2`).

## Hosting

Static files under `public/`, served as the Draco and Basis decoders beside them are: no header or `next.config.js` change. Babylon builds
its decoder workers from a blob and fetches these by absolute URL from this site.
