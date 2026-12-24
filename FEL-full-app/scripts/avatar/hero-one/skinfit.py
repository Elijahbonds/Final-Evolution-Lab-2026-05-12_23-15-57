# skinfit.py: the skin under the clothes is taken out for good; what is left runs a little way in under each edge and dips below it.
from garments import *
class Skin:
    """The bind-pose skin as a surface to stand on: nearest place, normal and weights."""
    def __init__(s, b):
        w = b['weld']; n = w.max() + 1; P = np.zeros((n, 3)); W = np.zeros((n, 22)); P[w] = b['p']; W[w] = b['W']; F = w[b['idx']]; P, F, W = subdivide(P, F, W); P, F, W = subdivide(P, F, W); s.P, s.W = P, W; s.N = vnormals(P, F); s.t = cKDTree(P); s.leg = [(np.flatnonzero(m), cKDTree(P[m])) for m in ((P[:, 0] > .004) & (P[:, 1] < .9), (P[:, 0] < -.004) & (P[:, 1] < .9))]
    def on(s, Q, depth, side=None):
        """The skin's own point under Q, sunk by depth: (place, weights)."""
        if side is None: d, i = s.t.query(Q, k=6)
        else:
            d = np.zeros((len(Q), 6)); i = np.zeros((len(Q), 6), int)
            for (ix, t), m in zip(s.leg, (side > 0, side <= 0)): d[m], j = t.query(Q[m], k=6); i[m] = ix[j]
        k = 1 / (d + 1e-4) ** 2; k /= k.sum(1, keepdims=True); p = np.einsum('nk,nkd->nd', k, s.P[i]); n = np.einsum('nk,nkd->nd', k, s.N[i]); n /= np.linalg.norm(n, axis=1, keepdims=True); return p - n * depth, np.einsum('nk,nkd->nd', k, s.W[i])
def covered(d, garments, b):
    """Per body vertex: how far (m) it lies under cloth from that cloth's nearest open edge (0 = bare)."""
    w = b['weld']; n = w.max() + 1; W = np.zeros((n, 22)); P = np.zeros((n, 3)); W[w] = b['W']; P[w] = b['p']; S = skin(P, W, d.M); out = np.zeros(n); N = vnormals(S, w[b['idx']])
    for g in garments:
        Q = g['P']; tg = [set() for _ in Q]; 
        for i, o in enumerate(g['on']): tg[g['w'][i]] |= o
        ed = np.array([bool(t & {'neck', 'arm', 'hem'}) for t in tg]); dist = cKDTree(Q[ed]).query(Q)[0]; dd, i = cKDTree(Q).query(S, k=4); out_ = ((Q[i] - S[:, None]) * N[:, None]).sum(-1).mean(1)
        ok = (dd[:, 0] < .06) & ((out_ > -.004) | (dist[i[:, 0]] > .03)) & (dist[i[:, 0]] > .003); out = np.maximum(out, np.where(ok, dist[i].mean(1), 0))
    return out[w]
