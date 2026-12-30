# hang.py: which bones each point of a built body follows. A stone follows one; the pole bends over four; water follows what it hangs from and falls with the falls.
import numpy as np
def weights(M, z):
    P = M.parts(); names = [b[0] for b in M.BONES]; ix = {n: i for i, n in enumerate(names)}; at = np.array([b[2] for b in M.BONES], float); n = len(z['V']); D = np.zeros((n, len(names)), np.float32); V, C, part, tag = z['V'], z['C'], z['part'], z['tag']
    def chain(m, x, stops):
        """`stops` [(value, bone)] in order: between two, shared."""
        v = np.array([s[0] for s in stops]); 
        for i in range(len(stops)): D[m, ix[stops[i][1]]] = np.interp(x, v, np.eye(len(stops))[i]) if v[0] < v[-1] else np.interp(-x, -v, np.eye(len(stops))[i])
    for i, p in enumerate(P):
        m = part == i
        if not m.any(): continue
        own = M.hang_part(p, V[m], ix) if hasattr(M, 'hang_part') else None
        if own is not None: D[m] = own
        elif 'along' in p.kw:
            b = [ix[a] for a in p.kw['along']]; pts = at[b]; seg = V[m]; best = np.full(m.sum(), 1e9); who = np.zeros(m.sum())
            for k in range(len(b) - 1): d = pts[k + 1] - pts[k]; t = np.clip(((seg - pts[k]) @ d) / (d @ d), 0, 1); q = np.linalg.norm(seg - pts[k] - t[:, None] * d, axis=1); w = q < best; best[w] = q[w]; who[w] = (k + t)[w]
            chain(m, np.clip(who - .5, 0, len(b) - 1), [(k, p.kw['along'][k]) for k in range(len(b))])
        elif 'blend' in p.kw: chain(m, V[m][:, p.kw['blend'][0]], p.kw['blend'][1])      # shared between bones along one axis
        elif p.name == 'core': chain(m, V[m][:, 1], [(.80, 'Hips'), (1.05, 'Chest')])
        else: D[m, ix[p.bone]] = 1
    w = part < 0
    if w.any(): M.wet_weights(D, ix, V, C, tag, w, chain, z)
    J = np.argsort(-D, axis=1, kind='stable')[:, :4]; W = np.take_along_axis(D, J, 1); W[W < 1e-3] = 0; W /= W.sum(1, keepdims=True); J = np.where(W > 0, J, 0); return J, W
def skin(rig, R, T, S, V, N, J, W):
    Q, X = rig.world(R, T); O = np.zeros_like(V); M_ = np.zeros_like(N)
    for k in range(4): q = Q[J[:, k]]; w = W[:, k:k + 1]; O += w * (np.einsum('nij,nj->ni', q, (V - rig.at[J[:, k]]) * S[J[:, k]]) + X[J[:, k]]); M_ += w * np.einsum('nij,nj->ni', q, N)
    return O, M_ / np.maximum(np.linalg.norm(M_, axis=1, keepdims=True), 1e-9)
