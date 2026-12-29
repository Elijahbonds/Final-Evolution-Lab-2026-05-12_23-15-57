"""Before and after, loop by loop, one fixed set of limits (lane/workout-moves).  compare.py <today.json> <new.json> <usage.json> [show]
A loop is WORSE on a fault when the new reading is over the limit and over today's by more than the slack (a tenth of the limit)."""
import json, sys, collections
from faults import LIMIT, read, at
a, b, u = (json.load(open(p)) for p in sys.argv[1:4]); u = u['use']; show = int(sys.argv[4]) if len(sys.argv) > 4 else 12
def seen(c): v = u.get(c); return 0 if not v else 5 * len(v['plans']) + 5 * len(v['screens']) + 3 * len(v['approved']) + .3 * len(v['drafts'])
worse = collections.defaultdict(list); both = sorted(set(a) & set(b))
print(f"{'fault':10}{'today':>7}{'new':>6}{'worse':>7}")
for k, t in LIMIT.items():
    for c in both:
        x, y = read(a, c, k), read(b, c, k)
        if y > t and y > x + t / 10: worse[c].append((k, x, y, at(b, c, k)))
    print(f"{k:10}{sum(read(a, c, k) > t for c in both):7}{sum(read(b, c, k) > t for c in both):6}{sum(any(w[0] == k for w in v) for v in worse.values()):7}")
bad = lambda d: sum(any(read(d, c, k) > t for k, t in LIMIT.items()) for c in both)
print(f"{'any':10}{bad(a):7}{bad(b):6}{len(worse):7}   of {len(both)} loops; missing {sorted(set(a) ^ set(b))[:5]}")
for c in sorted(worse, key=lambda c: -seen(c))[:show]: print(f"{seen(c):6.0f} {c[3:]:30}", '; '.join(f"{k} {x:.2f}>{y:.2f} {w}" for k, x, y, w in worse[c]))
