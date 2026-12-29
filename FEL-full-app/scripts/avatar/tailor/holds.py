# holds.py: does a sewn garment hold in the poses of every sport? In every pose of a dump (probes/cloth-bar/wear.mts DUMP=, or walk.mts DUMP=) the net is put on the body as the game draws it,
# the skin that lies well under the cloth left out (bodyMask.ts), and looked at from eight sides. Of what is seen of the garment, how much is its INSIDE, or skin that has come through it? A torn
# sleeve shows both; a whole one shows its inside only at the cuffs, the neck and the hem, and those five centimetres are not counted. Counting skin alone misses a hole, for the skin behind it is not drawn.
#   <blender python> scripts/avatar/tailor/holds.py <dump> --who male [--kinds tee,jersey,shorts] [--tier 0,1] [--n 400] [--nets <file>] [--out <json>]
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make import *; from game_locals import locals_of; from shot import _z; from sim import _q
TORN, EDGE = .01, .025      # a pose is torn when more than this share of the garment is seen wrong (calibrated on the batting stance, by eye); how far in from an edge the skin is still drawn
def weld(m): w = m['w']; f = np.unique(w, return_index=True)[1]; F = w[m['F']]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; return m['P'][f], m['W'][f], F
class Test:
    """One garment on one body."""
    def __init__(s, d, m, px=150):
        s.d, s.px = d, px; s.P, s.W, s.F = weld(m); w = m['w']; f = np.unique(w, return_index=True)[1]; rim = np.unique([w[i] for i, (nm, r) in enumerate(m['row']) if nm in BAND and r > 1]); Mb = np.repeat(np.eye(4)[None], 22, 0)
        dd, i = cKDTree(s.P).query(d.R); n = vnormals(s.P, s.F)[i]; e, _ = cKDTree(s.P[rim]).query(d.R); L = Rig(Glb(KIT['male']).prim('Body')['ibm']); hid = ((d.R - s.P[i]) * n).sum(1) < .004; hid &= (dd < .07) & (e > EDGE); s.hid = hid; s.B = d.F[~hid[d.F].all(1)]
        t = np.zeros(len(d.R), bool); t[(dd < .05) & (cKDTree(s.P[rim]).query(s.P[i])[0] > .02)] = True; s.deep = cKDTree(s.P[rim]).query(s.P[s.F].mean(1))[0] > .05; s.on = t & (e > EDGE) & ((d.W[:, B['LeftUpLeg']] + d.W[:, B['RightUpLeg']] + d.W[:, B['Hips']] < .3) if m['P'][:, 1].max() > 1.2 else True)      # skin that belongs under it: seen there it has come through (a thigh drawn up over a shirt's tail has not)
    def at(s, L):
        M = posed(s.d.b['rig'], L); q, p = skin(s.d.R, s.d.W, M), skin(s.P, s.W, M); c = p.mean(0); half = np.abs(p - c).max() * 1.05; bad = al = 0
        for yaw in range(0, 360, 45):
            for pit in ((3, 35) if yaw % 90 == 0 else (8,)):
                y, r_ = np.radians(yaw), np.radians(pit); f = np.array([np.sin(y) * np.cos(r_), np.sin(r_), np.cos(y) * np.cos(r_)]); r = np.cross([0, 1, 0], f); r /= np.linalg.norm(r); u = np.cross(f, r); H = s.px; k = H / 2 / half; to = lambda x: np.stack([H / 2 + ((x - c) @ r) * k, H / 2 - ((x - c) @ u) * k, -((x - c) @ f)], 1); zb = np.full((H, H), 1e9); nb = np.zeros((H, H, 3)); cb = np.zeros((H, H, 3))
                back = (np.cross(p[s.F[:, 1]] - p[s.F[:, 0]], p[s.F[:, 2]] - p[s.F[:, 0]]) @ f) < 0; Q, Z = to(p), np.zeros_like(p); one = lambda n, v: np.tile(np.array(v, float), (n, 1))
                _z(Q, s.F[~back].astype(np.int64), Z, one(len(p), (1, 0, 0)), H, H, zb, nb, cb, True); _z(Q, s.F[back & ~s.deep].astype(np.int64), Z, one(len(p), (0, .7, 0)), H, H, zb, nb, cb, True); _z(Q, s.F[back & s.deep].astype(np.int64), Z, one(len(p), (0, 1, 0)), H, H, zb, nb, cb, True); _z(to(q), s.B.astype(np.int64), np.zeros_like(q), np.stack([0 * s.on, 0 * s.on, s.on], 1).astype(float), H, H, zb, nb, cb, True)
                bad += (cb[..., 1] > .9).sum() + (cb[..., 2] > .9).sum(); al += (cb.max(2) > .5).sum()
        return bad / max(al, 1)
def spread(L, n):
    K = list(L); return {k: L[k] for k in K[::max(1, len(K) // n)]} if n else L
def report(name, r):
    h = np.array(list(r.values())); o = sorted(r, key=lambda q: -r[q]); clips = {}; [clips.setdefault(q.split('@')[0], q) for q in o]
    print(f"{name}: {len(r)} poses, seen wrong mean {h.mean() * 100:.2f} %, torn (over {TORN * 100:.0f} %) {(h > TORN).sum()} poses, {len({q.split('@')[0] for q in r if r[q] > TORN})} of {len(clips)} clips | " + ', '.join(f'{q} {r[q] * 100:.1f}%' for q in list(clips.values())[:9]), flush=True)
if __name__ == '__main__':
    who = opt('--who', 'male'); d = wearer(who); work = opt('--work', os.path.expanduser('~/fel-tailor')); res = {}; L = spread(locals_of(sys.argv[1]), int(opt('--n', 0)))
    if '--hoops' in A_: L = {k: clip_pose(k) for k in list(_q)[:112]}      # the poses it was first sewn for, to compare
    for k in opt('--kinds', 'tee').split(','):
        N = pickle.load(open(opt('--nets') or f'{work}/{who}.{k}.nets', 'rb')); N = N[k] if isinstance(N, dict) else N
        for i in map(int, opt('--tier', '0,1').split(',')): T = Test(d, N[i]); r = {q: T.at(L[q]) for q in L}; res[f'{k}.{i}'] = r; report(f"{who} {k} {'computer' if i == 0 else 'phone'}", r)
    if opt('--out'): json.dump(res, open(opt('--out'), 'w'))
