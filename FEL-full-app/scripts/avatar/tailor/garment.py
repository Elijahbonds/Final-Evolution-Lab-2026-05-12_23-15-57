# garment.py: one garment from cut to every pose. Shorts first (a waistband that grips), then the top that hangs over them.
from sim import *
EASE = {'gi': dict(chest=.13, waist=.24, hem=.13, shape=.30), 'sweat': dict(chest=.09, waist=.20, hem=.05, shape=.45), 'jersey': dict(chest=.04, waist=.10, hem=.045, shape=.8), 'tee': dict(chest=.035, waist=.11, hem=.04, shape=.75)}
GI_LEG, OBI = .145, (.985, .055)      # where a gi's trouser leg ends (over the ankle), and the belt: its middle and how wide it presses, metres of the kit male
def use_top(d, sleeves=True, long=False): arm = d.W[:, B['LeftArm']] + d.W[:, B['RightArm']]; w = sum(d.W[:, B[s + b]] for s in ('Left', 'Right') for b in (('Hand',) if long else ('ForeArm', 'Hand'))); return (w < .5) & ((arm < .6) | sleeves) & (d.P[:, 1] > .70) & (d.P[:, 1] < 1.58)
def use_legs(d, low=.30): w = sum(d.W[:, B[s + b]] for s in ('Left', 'Right') for b in ('Arm', 'ForeArm', 'Hand')); return (w < .2) & (d.P[:, 1] > low) & (d.P[:, 1] < 1.25)
def edge_dist(g, names):
    """Flat distance of every cloth point from the nearest edge of these names (metres), inf where its piece has none."""
    out = np.full(g['n'], np.inf)
    for pi, p in enumerate(g['panels']):
        m = np.flatnonzero(g['Id'] == pi); L = [p.U[ids] for nm, ids in p.curves if nm in names]
        if not L: continue
        pts = np.concatenate([resample(q, max(2, int(arc(q) / .0015)), q)[0] for q in L]); dd, _ = cKDTree(pts).query(g['U'][m]); np.minimum.at(out, g['w'][m], dd)
    return out
def draw_in(g, E, amount, names, deep=.014): q = edge_dist(g, names); k = smoothstep(deep * 1.4, deep * .8, q); return 1 - amount * np.minimum(k[E[:, 0]], k[E[:, 1]])
def cut(d, kind):
    if kind in LEGS: ps = cut_shorts(d, {'joggers': ANKLE, 'gipants': GI_LEG}.get(kind, HEM)); redraft_shorts(d, ps, wide=kind == 'gipants')
    else: ps = cut_top(d, kind); redraft_top(d, ps, None, EASE[kind]); [redraft_sleeve(p, (.14, .42) if kind == 'gi' else (.05, .10)) for p in ps[2:]]
    for p in ps: true_edges(p, ('waist', 'hem', 'cuff', 'neck', 'arm'))
    return ps
def stir_wind(P0, seed=41):
    n = np.stack([fbm(P0 + s, 7, seed + s, 2) - .5 for s in range(3)], 1) * 2; low = smoothstep(1.36, 1.10, P0[:, 1])[:, None]
    def f(P, it): a = min(1, it / 20) * max(0, 1 - it / 90); t = it / 14; r = np.stack([P[:, 2], 0 * P[:, 0], -P[:, 0]], 1); return a * low * (10 * r * math.sin(t) / .15 + 4 * n * [1, .4, 1])
    return f
def level(g, d, reach=.30, back=.004):
    """The hem marked level on the wearer, as a tailor pins it, and the pattern lengthened or shortened by that much."""
    P = g['poses']['idle']; hem = np.array([i for i, o in enumerate(g['on_w']) if 'hem' in o]); groups = [hem] if g['kind'] not in LEGS else [hem[g['X'][hem, 3] > 0], hem[g['X'][hem, 3] < 0]]; off = 0
    for pi, p in enumerate(g['panels']):
        if p.kind == 'sleeve': continue
        m = (g['Id'] == pi); on = np.array(['hem' in o for o in g['on']]) & m; x = g['U'][on][:, 0]; y = P[g['w'][on]][:, 1]; grp = next(q for q in groups if np.isin(g['w'][on], q).mean() > .6); want = np.median(P[grp][:, 1]); o = np.argsort(x); x, dy = x[o], (y - want)[o]
        if len(dy) > 9: dy = np.convolve(np.pad(dy, 4, 'edge'), np.ones(9) / 9, 'valid')
        off = max(off, np.abs(dy).max()); v = p.U[:, 1]; low = p.U[[i for nm, ids in p.curves if nm == 'hem' for i in ids]][:, 1].min(); k = smoothstep(low + reach, low + .02, v); p.U = np.stack([p.U[:, 0], v - np.interp(p.U[:, 0], x, dy) * k], 1); p.tree = None
    return off
def simulate(d, kind, h=.008, under=None, poses=None, log=''):
    ps = cut(d, kind)
    for _ in range(0 if kind in LONG_LEGS else 2): g = _run(d, ps, kind, .013, under, [], quick=True); print(kind, 'hem off level by', round(level(g, d) * 1000, 1), 'mm')
    return _run(d, ps, kind, h, under, poses)
def _run(d, ps, kind, h, under, poses, quick=False):
    g = sew(ps, h); X = g['X']; y = X[:, 4]; band = edge_dist(g, ('neck', 'arm', 'cuff', 'hem', 'waist')); g['stiff'] = 1 + 5 * smoothstep(.022, .014, band)
    if kind in LEGS:
        v = np.flatnonzero(y > BELT_LOW); tie = dict(v=v, k=np.full(len(v), .5), off=np.full(len(v), .0045)); rib = kind in RIBBED; ankle = np.flatnonzero(edge_dist(g, ('hem',)) < RIB * .9) if rib else v[:0]; tie = dict(v=np.r_[v, ankle], k=np.r_[tie['k'], np.full(len(ankle), .25)], off=np.r_[tie['off'], np.full(len(ankle), .004)]); draw = lambda g, E: draw_in(g, E, .18, ('hem', 'cuff'), RIB) if rib else 1.; tight = lambda g, E: draw(g, E) * np.where((y[E[:, 0]] > BELT_LOW) & (y[E[:, 1]] > BELT_LOW), .96, 1.); sk = Skin(d, use_legs if kind == 'shorts' else lambda d: use_legs(d, .06))
    else:
        neck = np.flatnonzero(edge_dist(g, ('neck',)) < .012)      # the rib collar grips: it lies on the skin all round
        v = np.flatnonzero((y > 1.43) & (np.abs(split(X[:, 3:6], d)) < .016) & (np.abs(X[:, 3]) < .17)); v = np.setdiff1d(v, neck); rib = kind in RIBBED; wrist = np.setdiff1d(np.flatnonzero(edge_dist(g, ('cuff',)) < RIB * .9), neck) if rib else neck[:0]; tie = dict(v=np.r_[v, neck, wrist], k=np.r_[np.full(len(v), .06), np.full(len(neck), .10), np.full(len(wrist), .12)], off=np.full(len(v) + len(neck) + len(wrist), .0035)); 
        if kind == 'gi': obi = np.setdiff1d(np.flatnonzero(np.abs(y - OBI[0]) < OBI[1] / 2), tie['v']); tie = dict(v=np.r_[tie['v'], obi], k=np.r_[tie['k'], np.full(len(obi), .30)], off=np.r_[tie['off'], np.full(len(obi), .013)])      # the belt holds the jacket to the waist, over the trousers
        tight = lambda g, E: draw_in(g, E, .06, ('neck', 'arm')) * (draw_in(g, E, .14, ('hem', 'cuff'), RIB) if rib else 1.); sk = Skin(d, lambda d: use_top(d, kind != 'jersey', SLEEVE.get(kind, 0) > .42))
    c = Cloth(d, g, sk, under=under, sewn=tie, tight=tight); K = key_poses(); poses = [k for k in K if k != 'idle'] if poses is None else poses; idle = K['idle']; out = {}
    c.go([STAND] * 60 + path_to(STAND, idle, 40, 50), 'settle', wind=stir_wind(X[:, :3]) if not quick else None); out['idle'] = c.P.copy(); P0, V0 = c.P.copy(), c.V.copy()
    for k in poses: c.P, c.V = P0.copy(), V0 * 0; out[k] = c.go(path_to(idle, K[k]), k)
    g['poses'] = out; g['runs'] = c.runs; g['kind'] = kind; g['who'] = d.name; return g
