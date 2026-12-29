"""The one fixed set of limits (lane/workout-moves), shared by compare.py and keep.py; scripts/library-clip-form-tests.ts holds the same numbers."""
LIMIT = {'footSlide': .04, 'handSlide': .03, 'sink': .04, 'floatSec': .25, 'prop': .05, 'over': 10, 'flip': 30, 'jerk': 20, 'kick': .3}
def read(d, c, k): return max(((x['jerk'] if x['jerkX'] > 2.5 else 0) if k == 'jerk' else x[k]) for x in d[c].values())
def at(d, c, k): return max(d[c].values(), key=lambda x: x[k]).get(k + 'At', '')
def worse(a, b, c): return [k for k, t in LIMIT.items() if read(b, c, k) > t and read(b, c, k) > read(a, c, k) + t / 10]
def score(d, c): return sum(min(4, read(d, c, k) / t) for k, t in LIMIT.items() if read(d, c, k) > t)
