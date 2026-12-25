# weights.py: the kit's weights cut hard at the shoulder, so a raised arm folds over like a hinge. Same 22 joints, still at most four a
# vertex: each vertex near the shoulders gets the weights that best follow a volume-keeping shape over the poses the game really plays.
from hlib import *
import json
def soften(P, F, W, M, it):
    """Delta mush: the posed skin smoothed, then the rest pose's own detail put back in the smoothed skin's frame."""
    A = adjacency(F, len(P)); fr = lambda X: _frames(X, F); S0 = smooth(P, A, it, .5); R0 = fr(S0); d = np.einsum('nij,ni->nj', R0, P - S0); out = []
    for m in M: X = skin(P, W, m); S = smooth(X, A, it, .5); out.append(S + np.einsum('nij,nj->ni', fr(S), d))
    return np.stack(out)
def _frames(X, F):
    n = vnormals(X, F); t = np.zeros_like(X); np.add.at(t, F[:, 0], X[F[:, 1]] - X[F[:, 0]]); t -= n * (t * n).sum(1, keepdims=True); t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9); return np.stack([t, np.cross(n, t), n], 2)
def poses(f): q = json.load(open(f)); return np.stack([np.stack([np.array(v[b][:12] + [0, 0, 0, 1], float).reshape(4, 4) for b in BONES]) for v in q.values()])
def fit(P, F, W0, M, mask, pre=40, it=50, keep=2e-3, sweeps=300):
    """P, F welded. mask: 0..1 per vertex. Projected gradient on the simplex, vertex by vertex, all at once."""
    A = adjacency(F, len(P)); k = mask[:, None]; W1 = W0 * (1 - k) + smooth(W0, A, pre, .5) * k; T = soften(P, F, W1, M, it); v = np.flatnonzero(mask > .01); H = np.c_[P[v], np.ones(len(v))]; Y = np.einsum('mbij,nj->nmbi', M[:, :, :3], H)       # n, pose, bone, 3
    t = T[:, v].transpose(1, 0, 2); G = np.einsum('nmbi,nmci->nbc', Y - t[:, :, None], Y - t[:, :, None]) / len(M); use = smooth(W0, A, 40, .5)[v] > .01; w = np.where(use, W1[v], 0); w /= w.sum(1, keepdims=True); a = w.copy(); L = np.einsum('nbb->n', G * use[:, :, None]) + keep
    for _ in range(sweeps):
        g = np.einsum('nbc,nc->nb', G, w) + keep * (w - a); u = np.where(use, w - g / L[:, None], -9); s = -np.sort(-u, 1); c = (np.cumsum(s, 1) - 1) / np.arange(1, 23); r = (s > c).sum(1) - 1; w = np.maximum(u - c[np.arange(len(v)), r][:, None], 0)
    e0 = np.sqrt(np.einsum('nb,nbc,nc->n', a, G, a)).mean(); e1 = np.sqrt(np.maximum(np.einsum('nb,nbc,nc->n', w, G, w), 0)).mean(); W = W0.copy(); W[v] = W0[v] * (1 - mask[v, None]) + w * mask[v, None]; W = np.maximum(W, 0); W = W * (1 - .7 * k) + smooth(W, A, 3, .5) * .7 * k; W /= W.sum(1, keepdims=True); print('weights fitted', len(v), 'vertices; off the soft shape', round(e0 * 1000, 2), '->', round(e1 * 1000, 2), 'mm'); return W
def soft_shoulders(b, f):
    """The kit's body weights with the shoulders fitted (poses.json: 48 frames of the clips 1v1 plays, from scripts/probes/hero-one/poses.ts)."""
    w = b['weld']; n = w.max() + 1; P = np.zeros((n, 3)); W = np.zeros((n, 22)); P[w] = b['p']; W[w] = b['W']; F = w[b['idx']]; used = np.unique(F); F2, u, P, W2 = compact(F, P, W); W[used] = even_neck(P, F2, fit(P, F2, W2, poses(f), shoulders(P))); Q = np.zeros((n, 3)); Q[used] = round_shoulders(P, F2, W[used], f); keep = np.setdiff1d(np.arange(n), used); Q[keep] = Q[keep] * 0; m = np.isin(w, used); b['p'] = np.where(m[:, None], Q[w], b['p']); return W[w]
def even_neck(P, F, W, it=4):
    """The kit's shoulder weight jumps from nothing to a third between neighbours at the side of the neck; evened out a little. (The dark cracks
    above the collar were these many-jointed points cut hard to four in the file: 399 folds over the 48 poses on her. See hlib.top4: now 1.)"""
    k = (smoothstep(.115, .085, np.abs(P[:, 0])) * smoothstep(1.40, 1.43, P[:, 1]) * smoothstep(1.545, 1.515, P[:, 1]))[:, None]; return W * (1 - k) + smooth(W, adjacency(F, len(P)), it, .5) * k
DOWN = ('bball_idle_stand@0.2', 'run@0.3', 'idle_stand@0.2')      # arms hanging: how a player stands for most of a match
def even(X, A, it, lam=.5, mu=-.527):
    """Lumps out, volume kept: a smoothing step and a smaller one back (Taubin)."""
    for _ in range(it): X = smooth(X, A, 1, lam); X = X + (X - smooth(X, A, 1, 1.0)) * -mu
    return X
def round_shoulders(P, F, W, f):
    """The deltoid is sculpted with the arm held out; when the arm hangs it left a lump on top and a dip beside the strap. It is rounded where it
    is seen, arms down, and carried back into the pose the file is stored in."""
    q = json.load(open(f)); A = adjacency(F, len(P)); x = np.abs(P[:, 0]); k = smoothstep(.095, .135, x) * smoothstep(.30, .22, x) * smoothstep(1.30, 1.35, P[:, 1]); k = k[:, None]; use = [n for n in DOWN if n in q]; Q = P.copy()
    for n in use:
        M = np.stack([np.array(q[n][b][:12] + [0, 0, 0, 1], float).reshape(4, 4) for b in BONES]); X = skin(Q, W, M); Y = X + (even(X, A, 45) - X) * k; T = np.einsum('nb,bij->nij', W, M); d = np.linalg.solve(T[:, :3, :3], (Y - X)[..., None])[..., 0]; Q = Q + d
    print('shoulders rounded: most', round(float(np.linalg.norm(Q - P, axis=1).max() * 1000), 1), 'mm'); return Q
def shoulders(P, a=.08, c=.16):      # nearer the neck than this, a hanging arm crumples the skin (and the strap on it)
    x = np.abs(P[:, 0]); return smoothstep(a, c, x) * smoothstep(.42, .33, x) * smoothstep(1.14, 1.22, P[:, 1])
