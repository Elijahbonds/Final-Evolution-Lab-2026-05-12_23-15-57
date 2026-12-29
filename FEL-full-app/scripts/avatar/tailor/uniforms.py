# uniforms.py: the shirts of other sports that hang like the T-shirt: football (two stripes round the sleeve, big numbers) and baseball (a button band, piping). The drape, the fit and the
# folds are the T-shirt's own (make.py first); only the picture is new. They go in a set of their own that is fetched in their modes only (clothTailored.ts), so no other mode pays.
#   <blender python> scripts/avatar/tailor/uniforms.py --who male|female   → public/models/kits/sets/fel-kit-<who>.uniforms.tailored(.mobile).glb
from make import *
def near(p, u, names): L = [resample(p.U[ids], 500, p.U[ids])[0] for nm, ids in p.curves if nm in names]; return cKDTree(np.concatenate(L)).query(u)[0] if L else np.full(len(u), 9.)
def on(g, sh, f):
    Id, U = flat_places(sh, g); t = np.ones(Id.shape); aa = 1.2 * sh.side / sh.px
    for i, p in enumerate(g['panels']): q = Id == i; t[q] = f(p, U[q], aa)
    return t
band = lambda x, a, b, aa: smoothstep(a - aa, a + aa, x) * smoothstep(b + aa, b - aa, x)
def football(p, u, aa):
    if p.kind != 'sleeve': return np.ones(len(u))
    x = near(p, u, ('cuff',)); return 1 - .72 * np.maximum(band(x, .030, .044, aa), band(x, .054, .068, aa))
def baseball(p, u, aa):
    t = 1 - .62 * band(near(p, u, ('cuff',) if p.kind == 'sleeve' else ('none',)), .020, .027, aa)
    if p.name != 'front': return t
    c = np.abs(p.X[:, 0]) < .012; y = p.U[c, 1]; mid = np.interp(u[:, 1], np.sort(y), p.U[c, 0][np.argsort(y)]); x = u[:, 0] - mid; w = .016
    t *= 1 - .55 * band(np.abs(x), w - .0012, w + .0012, aa * .6); t *= 1 - .18 * band(x, w, w + .006, .004)      # the band's two edges, and the shade it throws to one side
    v = y.max() - .030 - u[:, 1]; k = np.round(v / .088); r = np.hypot(x, v - k * .088); t = np.where((k >= 0) & (k < 7), t * (1 - .45 * smoothstep(.0066 + aa, .0066 - aa, r)) * (1 - .8 * smoothstep(.0013 + aa * .5, .0013 - aa * .5, np.abs(np.abs(x) - .002) + np.abs(v - k * .088))), t); return t
if __name__ == '__main__':
    who = opt('--who'); assert who in KIT; work = opt('--work', os.path.expanduser('~/fel-tailor')); d = wearer(who); g = pickle.load(open(f'{work}/{who}.tee.sim', 'rb')); nets_ = pickle.load(open(f'{work}/{who}.tee.nets', 'rb')); g['shape'] = nets_[0]['shape']
    done = [finished(d, g, 'tee', *nets_[:2], style=s, paint=lambda g, sh, f=f: on(g, sh, f)) for s, f in (('football', football), ('baseball', baseball))]
    for x in done[1]: x['mode'], x['on'] = 'add', x['target']      # no body carries a baseball shirt of its own
    for i, tier in enumerate(('', '.mobile')): f = f"{opt('--out', APP + '/public/models/kits/sets')}/fel-kit-{who}.uniforms.tailored{tier}.glb"; print(f, write_set(f, KIT[who], [x[i] for x in done]) // 1024, 'kB')
