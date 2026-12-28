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
# The Hundred's dev reads: start at a wave, top the hero up, where each body is
python3 - "$D/lib/babylon/modes/KarateEndlessMode.ts" <<'PY'
import sys
p = sys.argv[1]; s = open(p).read()
s = s.replace("      wave = 0; totalKos = 0; chi = 0; enemies = [];", "      wave = Math.max(0, Number(new URLSearchParams(window.location.search).get('wave') ?? 1) - 1) || 0; totalKos = 0; chi = 0; enemies = [];", 1)
s = s.replace("player.root.position.add(new Vector3(1.2, 0, 1.6))) };", "player.root.position.add(new Vector3(1.2, 0, 1.6))), heal: () => { vitals.hp = vitals.maxHp; } };", 1)
s = s.replace("      nearestM: (() => {", "      turns: enemies.map((e) => ({ id: e.mob.char.root.uniqueId, x: +e.mob.char.root.position.x.toFixed(2), z: +e.mob.char.root.position.z.toFixed(2), ph: e.stunUntil > 0 ? 'stun' : e.carried ? 'carried' : e.orbitUntil > 0 ? 'wait' : e.brain.phase, in: false, off: false, ally: e.onAlly })),\n      nearestM: (() => {", 1)
assert "get('wave')" in s and "turns: enemies" in s and "heal:" in s; open(p, 'w').write(s)
PY
