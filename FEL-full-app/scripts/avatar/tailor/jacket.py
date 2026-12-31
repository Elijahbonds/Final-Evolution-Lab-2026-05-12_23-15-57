# jacket.py: the Closet's jacket on the finished bodies (lane/closet-clothes): a track jacket in smooth heavy jersey, worn open. It is the hoodie's block
# (hoodie.py) with its front cut down the middle and laid open, a ribbed hem and cuffs, and a neck line that takes a standing collar (jacket_net.py builds
# the collar, the zip and the pockets on the draped cloth).
#   <blender python> -P scripts/avatar/tailor/jacket.py --who hero_one        (the drape, about four minutes)
import hoodie as block; from hoodie import *; from hood import pattern_lscm
block.NECK = NECK = pch([0, .2, .4, .6, .8, 1.0], [.098, .092, .083, .075, .067, .060])      # close round the back of the neck: the collar stands on it
OPEN = pch([.90, 1.04, 1.20, 1.36, 1.50], [.036, .034, .030, .030, .040])      # half the open front's width at each height, metres of the reference body
EASE['hoodie'] = dict(chest=.055, waist=.13, hem=.025, shape=.66)      # a touch easier than the hoodie: something is worn under it
def open_front(p):
    """The front piece, laid flat and redrafted already, cut into two."""
    A = np.c_[p.X, p.U]; neck = round_neck(NECK); out = []
    for s, n in ((1, 'L'), (-1, 'R')):
        phi = s * A[:, 3] - OPEN(np.clip(A[:, 4], .90, 1.50)); f, x, _ = clip(p.F, A, phi); f, x = biggest(f, x); q = x[:, 3:6]; o = object.__new__(Panel); back = pattern_lscm(x[:, -2:])
        try: o.__init__(f'front_{n}', f, x[:, :-2], {'hem': q[:, 1] - HEM_Y, 'neck': neck(q), 'set': x[:, 29], 'seam': x[:, 28], 'zip': s * q[:, 0] - OPEN(np.clip(q[:, 1], .90, 1.50))}, ('hem', 'neck', 'set', 'seam', 'zip'))
        finally: back()
        o.kind = 'body'; out.append(o)
    return out
def cut_jacket(d):
    ps = cut_hoodie(d); redraft_top(d, ps, None, EASE['hoodie']); [redraft_long(p, longer=.030) for p in ps[2:]]
    for p in ps[:2]: v = p.U[:, 1]; p.U = np.stack([p.U[:, 0], v - .010 * smoothstep(HEM_Y + .148, HEM_Y + .073, p.X[:, 4])], 1); p.tree = None
    for p in ps: true_edges(p, ('hem', 'cuff', 'neck'))
    ps = open_front(ps[0]) + ps[1:]; [true_edges(p, ('zip',), width=.07, reach=.05) for p in ps[:2]]; return ps
def run_jacket(d, ps, h, under, quick=False, poses=None):
    g = sew(ps, h); X = g['X']; y = X[:, 4]; r = rib(g); zip_ = edge_dist(g, ('zip',)); neck_ = edge_dist(g, ('neck',)); g['stiff'] = 1 + 3 * np.maximum(r, smoothstep(.022, .010, zip_)); neck = np.flatnonzero(neck_ < .012); v = np.flatnonzero((y > 1.43) & (np.abs(arm_split(X[:, 3:6], d)) < .016) & (np.abs(X[:, 3]) < .17)); v = np.setdiff1d(v, neck); cd = edge_dist(g, ('cuff',))
    wrist = np.setdiff1d(np.flatnonzero(cd < RIB_C * .9), neck); front = np.setdiff1d(np.flatnonzero(zip_ < .012), np.r_[neck, v])      # the open fronts hang, held a little by the zip's own weight and by the hem: without it they swing out in a run further than any skin weights can follow
    tie = dict(v=np.r_[v, neck, wrist, front], k=np.r_[np.full(len(v), .05), np.full(len(neck), .10), np.full(len(wrist), .10), np.full(len(front), .006)], off=np.r_[np.full(len(v) + len(neck), .006), np.full(len(wrist), .0040), np.full(len(front), .010)]); cuff = np.isfinite(cd); hem_r, cuff_r = r * ~cuff, r * cuff
    tight = lambda g, E: 1 - .07 * np.minimum(hem_r[E[:, 0]], hem_r[E[:, 1]]) - .17 * np.minimum(cuff_r[E[:, 0]], cuff_r[E[:, 1]])
    sk = Skin(d, use_all); c = Cloth(d, g, sk, under=under, sewn=tie, tight=tight, gap=.0058, over=.0045, bend=7e-3, thick=.0055); soft = np.minimum(r[c.E[:, 0]], r[c.E[:, 1]]) > .5; c.ka[soft] = .8
    K = key_poses(); idle = K['idle']; out = {}; c.go([STAND] * 60 + path_to(STAND, idle, 40, 50), 'settle', wind=stir_wind(X[:, :3]) if not quick else None, keep=False); out['idle'] = c.P.copy(); P0, V0 = c.P.copy(), c.V.copy()
    for k in ([] if quick else [k for k in K if k != 'idle'] if poses is None else poses): c.P, c.V = P0.copy(), V0 * 0; out[k] = c.go(path_to(idle, K[k]), k, keep=False)
    g['poses'] = out; g['kind'] = 'hoodie'; g['who'] = d.name; return g      # (the tailor's name for a long-sleeved top with ribs)
def simulate_jacket(d, h, under, poses=None):
    ps = cut_jacket(d)
    for _ in range(2): g = run_jacket(d, ps, .013, under, True); print('hem off level by', round(level(g, d) * 1000, 1), 'mm')
    return run_jacket(d, ps, h, under, poses=poses)
if __name__ == '__main__':
    who = opt('--who'); h = float(opt('--h', .0065)); work = opt('--work', os.path.expanduser('~/fel-tailor')); t0 = time.time(); d = wearer(who)
    g = simulate_jacket(d, h, Worn(d, FILE(who), f'Kit_shorts_{who}'), None if '--poses' not in A_ else opt('--poses').split(',')); pickle.dump(g, open(opt('--keep', f'{work}/{who}.jacket.sim'), 'wb'), -1); print(round(time.time() - t0), 's', g['n'], 'points')
