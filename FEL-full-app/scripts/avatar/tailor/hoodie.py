# hoodie.py: the Closet's hoodie on the finished bodies (lane/closet-clothes), made with the tailor (pattern, sim, mesh, maps): a close athletic cut in heavy
# fleece. Body and long sleeves are cut flat, sewn and draped; the ribbed hem and cuffs draw the cloth in; the hood lies down, a second cloth over the
# first with a lining; the pocket and the cords are laid on the simulated front. The pattern for the Closet's other garments.
from make import *; from sim import _q; from hood import run_hood
CUFF, HEM_Y, RIB, RIB_C = .668, .912, .058, .060      # |x| of the sleeve's end (the wrist joint is at .658), the hem's height, how deep the ribs are
NECK = pch([0, .2, .4, .6, .8, 1.0], [.102, .097, .087, .079, .074, .071])      # a little wider than a T-shirt's: the hood hides it
EASE['hoodie'] = dict(chest=.045, waist=.11, hem=.035, shape=.72); SLEEVE['hoodie'] = CUFF
ARM_Y = 1.396
def arm_split(p, d):
    """Front from back: the side seam on the trunk, the middle of the arm (over and under) down to the wrist."""
    x = np.abs(p[:, 0]); k = smoothstep(.155, .20, x); arm = np.interp(x, [.17, .30, .423, .55, .658, .72], [.003, -.012, -.029, -.022, -.015, -.012]); return p[:, 2] - (SEAM_Z(p[:, 1]) * (1 - k) + arm * k)
def wide_field(d, bodies=os.path.expanduser('~/fel-bodies')):
    """The body's distance field out to the hands (the tailor's own stops at the elbows), kept beside the body, outside the repo."""
    f = f'{bodies}/{d.name}.wide.npz'
    if os.path.exists(f): z = np.load(f); o = Field.__new__(Field); o.d, o.lo, o.h, o.n = z['d'].astype(float), z['lo'], float(z['h']), z['n']; return o
    o = Field(d.S, d.F, (-.66, .70, -.30), (.66, 1.56, .34), h=.0065); np.savez_compressed(f, d=o.d.astype(np.float32), lo=o.lo, h=o.h, n=o.n); return o
def cut_hoodie(d):
    neck = round_neck(NECK); hole = SET_IN; off = lambda p: .0060 + .006 * smoothstep(1.24, 1.08, p[:, 1]) * (np.abs(p[:, 0]) < .2)
    keep = lambda P: (P[:, 1] > .86) & (P[:, 1] < 1.56) & (np.abs(P[:, 0]) < .73) & ((P[:, 1] > 1.20) | (np.abs(P[:, 0]) < .27))
    F, X = d.surface(keep, off, field=wide_field(d)); x_, y_, z_ = X[:, 0], X[:, 4], X[:, 2]; c_ = (np.abs(x_) < .062) & (z_ < 0) & (y_ < 1.04); s_ = (np.abs(np.abs(x_) - .068) < .012) & (z_ < 0) & (y_ < 1.06); k_ = smoothstep(1.04, 1.00, y_[c_])
    i_ = cKDTree(y_[s_, None]).query(y_[c_, None], k=12)[1]; X[c_, 2] += (z_[s_][i_].mean(1) - z_[c_]) * k_      # straight across the seat
    F, X, _ = clip(F, X, X[:, 4] - HEM_Y); F, X, _ = clip(F, X, neck(X[:, 3:6])); armf = lambda q: hole(q[:, 1]) - np.abs(q[:, 0]); A = adjacency(F, len(X)); X = np.c_[X, smooth(arm_split(X[:, 3:6], d)[:, None], A, 25), smooth(armf(X[:, 3:6])[:, None], A, 14)]; panels = []
    Fb, Xb, _ = clip(F, X, X[:, -1]); Fb, Xb = biggest(Fb, Xb)
    for sgn, nm in ((1, 'front'), (-1, 'back')):
        f, x, _ = clip(Fb, Xb, sgn * Xb[:, -2]); f, x = biggest(f, x); q = x[:, 3:6]; p = Panel(nm, f, x, {'hem': q[:, 1] - HEM_Y, 'neck': neck(q), 'set': x[:, -1], 'seam': x[:, -2]}, ('hem', 'neck', 'set', 'seam')); p.kind = 'body'; panels.append(p)
    for sx, sn in ((1, 'L'), (-1, 'R')):
        Fs, Xs, _ = clip(F, X, -X[:, -1]); Fs, _, Xs = compact(Fs[(Xs[Fs][:, :, 3] * sx > .10).all(1)], Xs); Fs, Xs, _ = clip(Fs, Xs, CUFF - np.abs(Xs[:, 3])); Fs, Xs = biggest(Fs, Xs)
        for sgn, nm in ((1, 'front'), (-1, 'back')):
            f, x, _ = clip(Fs, Xs, sgn * Xs[:, -2]); f, x = biggest(f, x); q = x[:, 3:6]; p = Panel(f'sleeve_{nm}_{sn}', f, x, {'cuff': CUFF - np.abs(q[:, 0]), 'set': x[:, -1], 'seam': x[:, -2]}, ('cuff', 'set', 'seam')); p.kind = 'sleeve'; panels.append(p)
    return panels
def redraft_long(p, wide=((.19, .30, .42, .56, .64), (.05, .10, .13, .12, .10)), longer=.045):
    """Room round the arm, and a sleeve a little too long, so it stacks above the cuff and at the elbow."""
    x = np.abs(p.X[:, 3]); A = np.c_[p.U, np.ones(len(x))]; g = np.linalg.lstsq(A, x, rcond=None)[0][:2]; g /= np.linalg.norm(g); n = np.array([-g[1], g[0]]); c = p.U.mean(0); a, b = (p.U - c) @ g, (p.U - c) @ n; k = 1 + np.interp(x, *wide); a0 = np.median(a[np.abs(x - .30) < .01]); a = a + longer * np.maximum(a - a0, 0); mid = np.polyval(np.polyfit(a, b, 2), a); p.U0 = p.U.copy(); p.U = c + a[:, None] * g + (mid + (b - mid) * k)[:, None] * n; p.tree = None
class Worn:
    """A garment of the character's own file (the shorts), as something the next one lies on, in any pose. The skin comes with it, a little sunk: cloth on the chest must find the
    chest nearest, and not the waistband far below, whose flat plane carried on upwards held the cloth 6 to 8 cm off the breastbone like a board."""
    sk = None
    def __init__(s, d, file, node):
        g = Glb(file); q = g.prim(node); s.F, s.W, s.rig = q['idx'], dense_w(q['j'], q['w']), d.b['rig']; s.P = q['p']; w = weld_ids(s.P, 2e-5); F, u, P, W = compact(w[s.F], *[first_of(w, a) for a in (s.P, s.W)]); F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; s.P, s.F, s.W = subdivide(P, F, W); N = vnormals(s.P, s.F); c = s.P.mean(0) * [1, 0, 1]
        s.W = s.W / s.W.sum(1, keepdims=True); s.N = N; s.outer = (s.P[:, 1] > .80) & (((s.P - c) * N * [1, 0, 1]).sum(1) > 0)
    def at(s, L, key=None):
        p, n = skin(s.P, s.W, posed(s.rig, L), s.N); p, n = p[s.outer], n[s.outer]
        if s.sk is None: return p, n
        a, b = s.sk.at(L); return np.r_[p, a - b * .006], np.r_[n, b]
def use_all(d): hand = d.W[:, B['LeftHand']] + d.W[:, B['RightHand']]; return (hand < .6) & (d.P[:, 1] > .70) & (d.P[:, 1] < 1.58)
def rib(g): return np.maximum(smoothstep(RIB * 1.03, RIB * .97, edge_dist(g, ('hem',))), smoothstep(RIB_C * 1.03, RIB_C * .97, edge_dist(g, ('cuff',))))
def run_hoodie(d, ps, h, under, quick=False, poses=None):
    g = sew(ps, h); X = g['X']; y = X[:, 4]; r = rib(g); g['stiff'] = 1 + 3 * r; neck = np.flatnonzero(edge_dist(g, ('neck',)) < .012); v = np.flatnonzero((y > 1.43) & (np.abs(arm_split(X[:, 3:6], d)) < .016) & (np.abs(X[:, 3]) < .17)); v = np.setdiff1d(v, neck)
    wrist = np.setdiff1d(np.flatnonzero((edge_dist(g, ('cuff',)) < RIB_C * .9)), neck); tie = dict(v=np.r_[v, neck, wrist], k=np.r_[np.full(len(v), .05), np.full(len(neck), .10), np.full(len(wrist), .10)], off=np.r_[np.full(len(v) + len(neck), .005), np.full(len(wrist), .0040)]); cuff = np.isfinite(edge_dist(g, ('cuff',))); hem_r, cuff_r = r * ~cuff, r * cuff
    tight = lambda g, E: 1 - .10 * np.minimum(hem_r[E[:, 0]], hem_r[E[:, 1]]) - .17 * np.minimum(cuff_r[E[:, 0]], cuff_r[E[:, 1]])
    sk = Skin(d, use_all); under.sk = sk; c = Cloth(d, g, sk, under=under, sewn=tie, tight=tight, gap=.0042, over=.0040, bend=4e-3, thick=.0055); soft = np.minimum(r[c.E[:, 0]], r[c.E[:, 1]]) > .5; c.ka[soft] = .8      # a rib stretches
    K = key_poses(); idle = K['idle']; out = {}; c.go([STAND] * 60 + path_to(STAND, idle, 40, 50), 'settle', wind=stir_wind(X[:, :3]) if not quick else None); out['idle'] = c.P.copy(); P0, V0 = c.P.copy(), c.V.copy()
    for k in ([] if quick else [k for k in K if k != 'idle'] if poses is None else poses): c.P, c.V = P0.copy(), V0 * 0; out[k] = c.go(path_to(idle, K[k]), k)
    g['poses'] = out; g['runs'] = {k: v.astype(np.float32) for k, v in c.runs.items()}; g['kind'] = 'hoodie'; g['who'] = d.name; return g
def simulate_hoodie(d, h, under, poses=None):
    ps = cut_hoodie(d); redraft_top(d, ps, None, EASE['hoodie']); [redraft_long(p) for p in ps[2:]]
    for p in ps[:2]: v = p.U[:, 1]; p.U = np.stack([p.U[:, 0], v - .012 * smoothstep(1.06, .985, p.X[:, 4])], 1); p.tree = None      # a little length to sit on the rib
    for p in ps: true_edges(p, ('hem', 'cuff', 'neck'))
    for _ in range(2): g = run_hoodie(d, ps, .013, under, True); print('hem off level by', round(level(g, d) * 1000, 1), 'mm')
    return run_hoodie(d, ps, h, under, poses=poses)
FILE = lambda who, t='': f'{APP}/public/models/players/{who.replace("_", "-")}/{who.replace("_", "-")}{t}.glb'
if __name__ == '__main__':
    who = opt('--who'); h = float(opt('--h', .0065)); work = opt('--work', os.path.expanduser('~/fel-tailor')); t0 = time.time(); d = wearer(who); under = Worn(d, FILE(who), f'Kit_shorts_{who}'); poses = None if '--poses' not in A_ else opt('--poses').split(','); keep = f'{work}/{who}.hoodie.body'
    if '--hood' in A_: g = pickle.load(open(keep, 'rb'))
    else: g = simulate_hoodie(d, h, under, poses); pickle.dump(g, open(keep, 'wb'), -1)
    print(round(time.time() - t0), 's', g['n'], 'points', flush=True); hood = run_hood(d, g, h, poses); g.pop('runs'); pickle.dump((g, hood), open(f'{work}/{who}.hoodie.sim', 'wb'), -1); print(round(time.time() - t0), 's', hood['n'], 'points of the hood')
