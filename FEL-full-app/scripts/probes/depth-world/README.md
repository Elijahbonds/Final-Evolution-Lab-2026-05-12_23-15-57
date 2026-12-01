# depth-world probes (lane W of docs/DEPTH-PASS-AUDIT.md: phase 7 the arena, phase 8 the hub and the Coast)

All on the esbuild static page (no Next build): `scripts/probes/hoops-gap/build.mjs` with `ENTRY=../physics-arena/entry.mjs`, served
on the lane's port 3989, one hold of the shared gate lock per run (`hold.sh` builds, serves, runs the lines, stops the server by PID).

- `shots.mjs <out> <run>` — before / after pictures: the same mode, size, seed and game-clock moment on every side, `?perf=off`.
  `SIDES` is a JSON map of side name → feel knobs.
- `perf.sh <out> <round>` — the phone-tier cost (`_perf-sweep.mts`): tennis (the control) and each mode with the knobs off and on.
- `gates.sh <logDir>` — tsc, the CI suite and vitest, one after another, in one hold.

```
SC=<scratch>; cd FEL-full-app
/home/user/wt/gate-run.sh 1700 scripts/probes/depth-world/hold.sh $SC/site \
  "MODES=physics_arena SIZES=390x844 SIDES='{\"before\":{},\"after\":{\"arena.horizonV1\":3,\"arena.materialsV1\":1}}' node scripts/probes/depth-world/shots.mjs $SC/p7 r1" \
  "MODES=physics_arena,physics_arena_soccer ON='{\"arena.horizonV1\":3,\"arena.materialsV1\":1}' scripts/probes/depth-world/perf.sh $SC/p7perf 1"
```
