# lane/lock-swarm: the step's cost, the trees in turn:  bash scripts/probes/lock-swarm/cost.sh <today tree> [rounds]     (a quiet machine; the median of the rounds)
cd "$(dirname "$0")/../../.."; T="$1"; R="${2:-5}"; ALL="combat.lockAim=1 combat.lockCam=1 combat.lockFeet=1 combat.swarm=1 combat.swarmRoles=1 combat.edgeWarn=1"
cp scripts/probes/lock-swarm/{cost,crowd}.ts "$T/scripts/probes/lock-swarm/"
for n in 10 20; do for r in $(seq "$R"); do
  (cd "$T" && npx tsx scripts/probes/lock-swarm/cost.ts n=$n | sed "s/^/today   /"); npx tsx scripts/probes/lock-swarm/cost.ts n=$n | sed "s/^/repairs /"; npx tsx scripts/probes/lock-swarm/cost.ts n=$n $ALL | sed "s/^/all on  /"
done; done | grep mean | node -e '
const g={};for(const l of require("fs").readFileSync(0,"utf8").trim().split("\n")){const i=l.indexOf("{"),o=JSON.parse(l.slice(i)),k=o.n+" "+l.slice(0,i).trim();(g[k]??=[]).push(o)}
const med=a=>a.sort((x,y)=>x-y)[a.length>>1];for(const k in g)console.log(k.padEnd(12),"mean",med(g[k].map(o=>o.mean)).toFixed(4),"p50",med(g[k].map(o=>o.p50)).toFixed(4),"p95",med(g[k].map(o=>o.p95)).toFixed(4),"  rounds",g[k].map(o=>o.mean).join(" "))'
