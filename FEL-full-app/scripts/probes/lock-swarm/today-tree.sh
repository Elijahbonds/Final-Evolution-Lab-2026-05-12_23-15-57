# lane/lock-swarm: a tree as the game was before the lane, for "today" beside "new":  bash scripts/probes/lock-swarm/today-tree.sh <dir> [commit]
set -e; cd "$(dirname "$0")/../../.."; D="$1"; C="${2:-40b994c0b}"; mkdir -p "$D"
git archive "$C" lib app components messages hooks data types server tsconfig.json package.json tailwind.config.ts scripts/probes prisma public/_prisma | tar -x -C "$D"
[ -e "$D/node_modules" ] || ln -s "$PWD/node_modules" "$D/node_modules"
mkdir -p "$D/scripts/probes/lock-swarm"; cp scripts/probes/lock-swarm/* "$D/scripts/probes/lock-swarm/"
# what the rig imports that did not exist yet: the view with nothing laid over it, and the stick's basis as it was (latched, locked or not)
echo "export class LockCam { get active(): boolean { return false; } before(..._a: unknown[]): void { /* none */ } after(..._a: unknown[]): void { /* none */ } }" > "$D/lib/babylon/adventure/host/lockCam.ts"
echo "export function stickBasis(s: { latchedYaw: number | null }, live: number, held: boolean, steering: boolean, _hard: boolean): number { if (!held) { s.latchedYaw = null; return live; } if (s.latchedYaw === null || steering) s.latchedYaw = live; return s.latchedYaw; }" > "$D/lib/babylon/adventure/host/stickBasis.ts"
# the film rig's one dev read (the yard draws only its own camp's ids)
sed -i 's#^      demo: () => (demo ?#      spec: sb.spec,\n      demo: () => (demo ?#' "$D/lib/babylon/modes/AdventureMode.ts"
