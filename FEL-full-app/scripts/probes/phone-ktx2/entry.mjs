// PHONE-KTX2 (lane/phone-ktx2): the hoops-gap rig's entry (the REAL mode through runMode) plus Babylon's scene loader on the window, so
// closeup.mjs can load another phone file of the kit body into a container and put its maps on the player in the SAME frozen frame.
// Bundled by scripts/probes/hoops-gap/build.mjs (ENTRY=../phone-ktx2/entry.mjs, --dev).
import { SceneLoader } from '@babylonjs/core';
import '../hoops-gap/entry.mjs';

window.__KTX2_PROBE = { SceneLoader };
