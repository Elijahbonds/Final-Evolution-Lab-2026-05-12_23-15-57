# move.py: how the storm's bodies move. A clip is a few tracks of keys (degrees, metres) in the body's own words; this turns them into bones:
# feet are planted by inverse kinematics (a stone leg may open its joints a little: the storm holds them, not sinew), hands may be sent to a place,
# and what hangs (the pole's bend, the net, the ball, the falling water) is a spring driven by what it hangs from. 30 frames a second, no root motion.
import numpy as np
from sdf import rot
FPS = 30
EASE = {'s': lambda t: t * t * (3 - 2 * t), 'i': lambda t: t ** 2.6, 'o': lambda t: 1 - (1 - t) ** 2.6, 'l': lambda t: t, 'b': lambda t: 1 - (1 - t) ** 3 * np.cos(t * 7.5)}      # b: arrives and settles
def track(keys, t):
    """keys: [(time, value, ease into it)]"""
    if not isinstance(keys, (list, tuple)): return np.full(len(t), float(keys))
    k = [(a[0], a[1], a[2] if len(a) > 2 else 's') for a in keys]; o = np.full(len(t), float(k[0][1]))
    for (a, va, _), (b, vb, e) in zip(k[:-1], k[1:]): m = t >= a; o[m] = va + (vb - va) * EASE[e](np.clip((t[m] - a) / max(b - a, 1e-6), 0, 1))
    return o
def quat(R):
    from scipy.spatial.transform import Rotation
    q = Rotation.from_matrix(R).as_quat()
    for i in range(1, len(q)):
        if (q[i] * q[i - 1]).sum() < 0: q[i] = -q[i]
    return q
def aim(a, b):
    """The least turn that takes direction a to direction b."""
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b; K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c) if c > -.9999 else rot(180)
class Rig:
    def __init__(s, bones): s.names = [b[0] for b in bones]; s.ix = {n: i for i, n in enumerate(s.names)}; s.par = [s.ix[b[1]] if b[1] else -1 for b in bones]; s.at = np.array([b[2] for b in bones], float); s.off = np.array([s.at[i] - (s.at[p] if p >= 0 else 0) for i, p in enumerate(s.par)])
    def world(s, R, T):
        W = np.empty((len(s.names), 3, 3)); X = np.empty((len(s.names), 3))
        for i, p in enumerate(s.par):
            if p < 0: W[i] = R[i]; X[i] = T[i]
            else: W[i] = W[p] @ R[i]; X[i] = X[p] + W[p] @ T[i]
        return W, X
def limb(rig, R, T, W, X, up, lo, end, goal, Rend, pole, stretch, w=1.0):
    """Two bones reach for `goal`; past their length the joints open, up to `stretch`."""
    u, l, e = rig.ix[up], rig.ix[lo], rig.ix[end]; p = rig.par[u]; a, b = rig.off[l], rig.off[e]; la, lb = np.linalg.norm(a), np.linalg.norm(b); o = X[p] + W[p] @ T[u]; d = goal - o; D = np.linalg.norm(d); k = min(max(D / ((la + lb) * .995), 1.), stretch); la2, lb2 = la * k, lb * k; D = min(D, (la2 + lb2) * .9999); n = d / np.linalg.norm(d)
    pl = pole - n * (pole @ n); pl /= max(np.linalg.norm(pl), 1e-9); ca = np.clip((la2 ** 2 + D ** 2 - lb2 ** 2) / (2 * la2 * D), -1, 1); sa = np.sqrt(1 - ca * ca); knee = o + (n * ca + pl * sa) * la2; tip = o + n * D
    base = W[p] @ R[u]; Wu = aim(base @ a, knee - o) @ base; Wl = aim(Wu @ b, tip - knee) @ Wu
    if w < 1:
        from scipy.spatial.transform import Rotation as Q, Slerp
        f = Slerp([0, 1], Q.from_matrix(np.stack([W[p] @ R[u], Wu])))(w).as_matrix(); g = Slerp([0, 1], Q.from_matrix(np.stack([W[p] @ R[u] @ R[l], Wl])))(w).as_matrix(); Wu, Wl = f, g; k = 1 + (k - 1) * w
    R[u] = W[p].T @ Wu; T[l] = a * k; R[l] = Wu.T @ Wl; T[e] = b * k
    if Rend is not None: R[e] = Wl.T @ Rend
def spring(drive, hz, damp, dt, cycles=1):
    """A point on a spring chasing `drive` (n x k). cycles > 1: a loop, run until it repeats."""
    w = 2 * np.pi * hz; x = drive[0].copy(); v = np.zeros_like(x); o = np.empty_like(drive); sub = 4
    for c in range(cycles):
        for i in range(len(drive)):
            a = drive[i - 1] if i or cycles > 1 else drive[0]
            for q in range(sub): tgt = a + (drive[i] - a) * (q + 1) / sub; v += (w * w * (tgt - x) - 2 * damp * w * v) * dt / sub; x = x + v * dt / sub
            o[i] = x
    return o
