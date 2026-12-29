"""Adds up the tables before-after.sh wrote:  python3 scripts/probes/open-fire/summary.py <out dir>"""
import glob, re, sys

KINDS = ['nothing', 'shut, silent', 'no button', 'no body', 'no effect', 'no sound', 'fires', 'shut, says why', 'not here']
WALK = {'venice', 'city', 'coast'}   # people walk there: the fights are shut on purpose (world.showMoves)


def load(out, side):
    total, bad, cases = {}, {}, 0
    for f in sorted(glob.glob(f'{out}/{side}-*.txt')):
        place, hand = re.search(rf'{side}-(.+)-(pad|hands)\.txt$', f).groups()
        text = open(f).read()
        n = re.search(r'^cases (\d+)', text, re.M)
        if not n:
            print('NOT FINISHED', f); continue
        cases += int(n[1])
        for k in KINDS:
            m = re.search(rf'^{re.escape(k)} +(\d+) \S+ \d+$', text, re.M)
            if m:
                key = (hand, 'walk' if place in WALK else 'fight', k)
                total[key] = total.get(key, 0) + int(m[1])
        for line in text.split('\n'):
            p = line.split(' | ')
            if len(p) == 5 and p[1] not in WALK:
                for k in KINDS[:6]:
                    if k in p[4]:
                        bad.setdefault((k, p[0]), set()).add((p[1], p[2], p[3]))
    return cases, total, bad


a, b = load(sys.argv[1], 'before'), load(sys.argv[1], 'after')
print('cases', a[0], '->', b[0])
for where in ('fight', 'walk'):
    for hand in ('pad', 'hands'):
        for k in KINDS:
            print(f'{where:5} {hand:5} {k:15} {a[1].get((hand, where, k), 0):5} -> {b[1].get((hand, where, k), 0):5}')
for name, side in (('BEFORE', a), ('AFTER', b)):
    print(f'\n{name}: the fighting places, worst first')
    for (k, move), s in sorted(side[2].items(), key=lambda x: (KINDS.index(x[0][0]), -len(x[1]))):
        if KINDS.index(k) < 3 or side is b and k == 'no sound':
            print(f'{len(s):4} {k:13} {move:42} {",".join(sorted({x[0] for x in s}))} · {",".join(sorted({x[1] for x in s}))} · {",".join(sorted({x[2] for x in s}))}')
