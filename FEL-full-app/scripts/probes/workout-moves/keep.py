"""Which part of the contact pass each loop can take.  keep.py <today.json> <full.json> <variants folder> [write]
The variants folder holds <parts>.json, each read with form-read.ts --keep=<parts>. A loop that the whole pass makes no worse takes the whole pass;
the others take the variant with the fewest faults left that is worse than today on nothing, `old` (the loop as it was) at the last."""
import json, sys, glob, os, collections
from faults import *
a, full = json.load(open(sys.argv[1])), json.load(open(sys.argv[2])); var = {os.path.basename(f)[:-5]: json.load(open(f)) for f in glob.glob(sys.argv[3] + '/*.json')}
pick, stuck = {}, []
for c in sorted(full):
    if not worse(a, full, c): continue
    ok = [(score(d, c), v.count(','), v == 'old', v) for v, d in var.items() if c in d and not worse(a, d, c)]
    if ok: pick[c] = min(ok)[3]
    else: stuck.append((c, {v: worse(a, d, c) for v, d in var.items() if c in d}.get('old')))
print(len(pick), 'loops keep a part:', collections.Counter(pick.values()).most_common()); print(len(stuck), 'stuck (worse even as `old`: their clip data changed):', stuck)
if len(sys.argv) > 4:
    by = collections.defaultdict(list)
    for c, v in pick.items(): by[v].append(c)
    rows = '\n'.join(f"  ...of([{', '.join(repr(x) for x in v.split(','))}], '{' '.join(c[3:] for c in cs)}')," for v, cs in sorted(by.items()))
    open('lib/babylon/anim/authored/exerciseKeep.ts', 'w').write(f"""// Written by scripts/probes/workout-moves/keep.py (lane/workout-moves): do not edit by hand. The loops that the contact pass (exerciseContact.ts)
// would make worse than they were on some fault, and the part of it each does without: its feet, its hands or its body are left as authored, and
// `mid` keeps the straight half-way keys (exerciseBody.ts dense), `old` leaves out all of it. Everything else takes all of it. A loop comes off when its keys are repaired; the list only shrinks
// (scripts/library-clip-form-tests.ts).
export type KeepPart = 'feet' | 'hands' | 'body' | 'mid' | 'old';
const of = (parts: readonly KeepPart[], names: string) => Object.fromEntries(names.split(' ').map((n) => [`ex_${{n}}`, parts]));
export const KEEP: Record<string, readonly KeepPart[]> = {{
{rows}
}};
""")
