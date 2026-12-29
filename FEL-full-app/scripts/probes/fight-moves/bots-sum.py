"""bots-sum.py <file.jsonl> <today name> <other name>...: many bot fights added up, each against today, in per cent with its error (one standard error)."""
import json, math, sys
R = {}
for l in open(sys.argv[1]):
    x = json.loads(l); R.setdefault(x['name'], []).append(x)
M = dict(won=lambda x: x['won'], sec=lambda x: x['sec'], dealt=lambda x: x['dealt'] / x['sec'], taken=lambda x: x['taken'] / x['sec'])
def stat(n, g):
    v = [float(g(x)) for x in R[n]]; m = sum(v) / len(v); return m, math.sqrt(sum((a - m) ** 2 for a in v) / len(v) / len(v))
base = sys.argv[2]
for n in sys.argv[2:]:
    out = []
    for k, g in M.items():
        a, ea = stat(base, g); b, eb = stat(n, g)
        out.append(f'{k} {b:.2f}' + ('' if n == base else f' ({(b / a - 1) * 100:+.0f} ±{math.hypot(ea, eb) / a * 100:.0f} %)'))
    print(f'{n:14s} {len(R[n])} fights  ' + '   '.join(out))
