#!/bin/bash
# Every part of the contact pass left out in turn, read by both guards, for a few loops: which variants are worse than today on nothing.
#   pick.sh <today.json> <clips…>        run from FEL-full-app; then setkeep.py
export T=$1; shift; export S=$(mktemp -d); mkdir -p $S/pick; export Q="$*"
printf '%s\n' "" feet hands body feet,hands feet,body hands,body mid mid,feet mid,hands old | xargs -d '\n' -P 4 -I{} sh -c 'npx tsx scripts/probes/workout-moves/quality.ts --keep={} $Q 2>/dev/null | grep -E "\[" > "$S/pick/q_{}.txt"; npx tsx scripts/probes/library-audit/form-read.ts "$S/pick/{}.json" --keep={} $Q >/dev/null 2>&1'
python3 - <<'P'
import json,re,os,glob,sys
sys.path.insert(0,'scripts/probes/workout-moves'); from faults import *
S=os.environ['S']; a=json.load(open(os.environ['T'])); known=dict(re.findall(r"^\s+(ex_\w+): \{ fails: \[(.*?)\]",open('scripts/library-clip-quality-allowlist.ts').read(),re.M))
for c in os.environ['Q'].split():
    out=[]
    for v in ['','feet','hands','body','feet,hands','feet,body','hands,body','mid','mid,feet','mid,hands','old']:
        d=json.load(open(f'{S}/pick/{v}.json')); q=set(x for l in open(f'{S}/pick/q_{v}.txt') if f' {c} ' in l for x in re.search(r'\[(.*?)\]',l).group(1).split(',') if x)-set(re.findall(r"'(\w+)'",known.get(c,'')))
        w=worse(a,d,c); out.append(f"{v or 'all'}:{'OK %.1f'%score(d,c) if not w and not q else ','.join(sorted(q))+'|'+','.join(w)}")
    print(c,'  '.join(out))
P
