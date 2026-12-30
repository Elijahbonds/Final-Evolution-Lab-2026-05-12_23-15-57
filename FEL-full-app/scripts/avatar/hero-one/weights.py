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
    w = b['weld']; n = w.max() + 1; P = np.zeros((n, 3)); W = np.zeros((n, 22)); P[w] = b['p']; W[w] = b['W']; F = w[b['idx']]; used = np.unique(F); F2, u, P, W2 = compact(F, P, W); W[used] = even_neck(P, F2, fit(P, F2, W2, poses(f), shoulders(P))); Q = np.zeros((n, 3)); Q[used] = round_shoulders(plain_chest(P, F2) if b['who'].get('sex') in ('woman', 'female') else P, F2, W[used], f); keep = np.setdiff1d(np.arange(n), used); Q[keep] = Q[keep] * 0; m = np.isin(w, used); b['p'] = np.where(m[:, None], Q[w], b['p']); b['p'] = arm_in_line(b['p'], W[w], b['rig'].at, w, b['idx']) if b['who'].get('role') == 'opponent' else b['p']; b['p'] = bones_under(b['p'], W[w], b['rig'].at, w, b['idx'], b['who'].get('sex') in ('woman', 'female')); return bend_where_it_bends(b['p'], W[w], b['rig'].at)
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
def plain_chest(P, F):
    """Under a match shirt a woman wears a sports top: one even form, no two points with a dent below them. The hollow under the chest is bridged, then
    the whole front is evened out, and the skin itself is given that form, so shirt and skin agree and nothing shows through."""
    y, x = P[:, 1], np.abs(P[:, 0]); k = smoothstep(1.04, 1.17, y) * smoothstep(1.37, 1.29, y) * smoothstep(.165, .125, x) * smoothstep(-.01, .035, P[:, 2]); tri = P[F]; c = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); area = np.linalg.norm(c, axis=1); mid = tri.mean(1); m = (c[:, 2] > .25 * area) & (mid[:, 2] > 0) & (mid[:, 1] > .92) & (mid[:, 1] < 1.48) & (np.abs(mid[:, 0]) < .24); q, a = mid[m], area[m]; Q = P.copy()
    for i in np.nonzero(k > 0)[0]:      # depth as a plane fitted round each point (by area: the kit's mesh is much finer at the tips)
        d = q[:, :2] - P[i, :2]; w = a * np.exp(-((d[:, 0] / .040) ** 2 + (d[:, 1] / .034) ** 2)); G = np.c_[np.ones(len(d)), d]; z = np.linalg.solve(G.T @ (G * w[:, None]) + np.eye(3) * 1e-12, G.T @ (q[:, 2] * w))[0]; Q[i, 2] += (z - P[i, 2]) * k[i]
    return Q
def shoulders(P, a=.08, c=.16):      # nearer the neck than this, a hanging arm crumples the skin (and the strap on it)
    x = np.abs(P[:, 0]); return smoothstep(a, c, x) * smoothstep(.42, .33, x) * smoothstep(1.14, 1.22, P[:, 1])
def bend_where_it_bends(P, W, at):
    """lane/cast-face-arms: the kit gives the hand a fifth of the skin at the wrist's thinnest and takes over 6 to 8 cm further on, so a bent wrist folded in
    the middle of the palm (its girth there 1.32 at 60 degrees, the hand hung limp), and its elbow gives way 2 to 3 cm past the joint. Each turns at its
    own joint now, and the point of the elbow goes with the forearm, as the bone does (shared between the two, a folded arm swallowed it and ended in a stump): the hand is one piece from 4 cm on, and what the two bones of a joint held between them they still hold. metres along the limb."""
    W = W.copy()
    for S, k in (('Left', 1), ('Right', -1)):
        A, F, H = (B[S + x] for x in ('Arm', 'ForeArm', 'Hand')); t = (P[:, 0] - at[H][0]) * k; s = W[:, H] + W[:, F]; g = .12 * smoothstep(-.12, -.02, t) + .88 * smoothstep(-.045, .036, t); m = (t > -.13) & (s > 0); W[m, H] = (s * g)[m]; W[m, F] = (s * (1 - g))[m]
        t = (P[:, 0] - at[F][0]) * k; s = W[:, A] + W[:, F]; back = smoothstep(.036, -.022, P[:, 2] - at[F][2]); g = smoothstep(-.042 - .058 * back, .038 - .050 * back, t); m = (np.abs(t) < .125) & (s > .5); e = (smoothstep(.125, .095, np.abs(t)))[m]; new = (s * g)[m]; old = W[m, F]; W[m, F] = old + (new - old) * e; W[m, A] = s[m] - W[m, F]
    return W
def arm_in_line(P, W, at, weld, F):
    """lane/cast-24: on some of the kit's bodies the forearm sits up to 5 cm behind the upper arm in the rest pose, a step at the elbow, and the next step made a ledge of it.
    Each slice of the arm is moved so that the middle runs straight from 13 cm above the elbow to 15 cm below, and its depth is evened. assumption: the spans and the 28 mm, by eye."""
    P = P.copy(); bins = np.arange(-.15, .171, .01)
    for S, k in (('Left', 1), ('Right', -1)):
        arm = sum(W[:, B[S + x]] for x in ('Arm', 'ForeArm', 'Hand')) > .5; t = (P[:, 0] - at[B[S + 'ForeArm']][0]) * k; near = [P[arm & (np.abs(t - v) < .012)][:, 2] for v in bins]; ok = np.array([len(z) > 5 for z in near]); rim = lambda q: np.interp(bins, bins[ok], [np.percentile(z, q) for z in near if len(z) > 5]); lo, hi = rim(2), rim(98)
        c, h = (lo + hi) / 2, (hi - lo) / 2; g = np.exp(-((bins[:, None] - bins[None]) / .028) ** 2 / 2); g /= g.sum(1, keepdims=True); e = smoothstep(-.14, -.09, bins) * smoothstep(.16, .11, bins); c1 = c + (g @ np.interp(bins, [-.13, .15], np.interp([-.13, .15], bins, c)) - c) * e; h1 = h + (g @ h - h) * e
        if np.abs(c1 - c).max() < .012: continue      # (an arm that runs in one line already stays as it is)
        m = arm & (t > -.14) & (t < .16); at_ = lambda a: np.interp(t[m], bins, a); P[m, 2] = at_(c1) + (P[m, 2] - at_(c)) * at_(h1) / at_(h); print(S, 'arm in line: most', round(np.abs(c1 - c).max() * 1000, 1), 'mm')
        n = weld.max() + 1; V = np.zeros((n, 3)); V[weld] = P; u = np.zeros(n); u[weld] = smoothstep(-.06, -.02, t) * smoothstep(.13, .08, t) * arm; Q = even(V, adjacency(weld[F], n), 12); P = (V + (Q - V) * u[:, None])[weld]      # (the old step's slope is still in the points of the crease)
    return P
def bones_under(P, W, at, weld, F, woman):
    """lane/cast-face-arms: the arm was one smooth tube from the biceps to the hand. The point of the elbow stands out behind the joint, the arm is a little
    narrower just above it, and the wrist is as thick as a grown wrist (his was 15 cm round). assumption: the amounts, by eye and from common body sizes."""
    P = P.copy(); girth = .148 if woman else .168; r = .8 if woman else 1.0
    for S, k in (('Left', 1), ('Right', -1)):
        e, h = at[B[S + 'ForeArm']], at[B[S + 'Hand']]; arm = sum(W[:, B[S + x]] for x in ('Arm', 'ForeArm', 'Hand')) > .5; middle = lambda z: np.array([0, (z[:, 1].max() + z[:, 1].min()) / 2, (z[:, 2].max() + z[:, 2].min()) / 2])
        t = (P[:, 0] - e[0]) * k; m = arm & (np.abs(t) < .14); mid = middle(P[m & (np.abs(t) < .008)])
        # folded, the arm ended as wide and as flat as the upper arm, a stump. The kit's own bump sat 3 cm down the forearm: the back of the arm runs in one line to the
        # point and from there straight down the bone, and across the hinge the back draws in towards the point (a wedge when folded, the hollow beside it when straight)
        # (the kit's sculpted folds at the back go first: a smooth surface through that stretch of arm, radius by angle and length)
        q = P[m][:, 1:] - mid[1:]; ph, rad = np.arctan2(q[:, 0], -q[:, 1]), np.linalg.norm(q, axis=1); u = t[m] / .14; A_ = np.stack([f(j * ph) * u ** i for i in range(5) for j in range(4) for f in ((np.cos, np.sin) if j else (np.cos,))], 1); fit_ = A_ @ np.linalg.lstsq(A_, rad, rcond=None)[0]
        g = smoothstep(.0, -.020, q[:, 1]) * smoothstep(.10, .065, np.abs(t[m])); new = P[m]; new[:, 1:] = mid[1:] + q * (1 + (fit_ / np.maximum(rad, 1e-6) - 1) * g)[:, None]; P[m] = new
        bins = np.arange(-.12, .141, .01); full = np.array([(arm & (np.abs(t - v) < .009)).any() for v in bins]); rim = lambda q_: np.interp(bins, bins[full], [np.percentile(P[arm & (np.abs(t - v) < .009)][:, 2], q_) for v in bins[full]]); deep = mid[2] - rim(1); far, tip = (.090, .013) if woman else (.065, .007); line = np.where((bins > -.07) & (bins < far), np.interp(bins, [-.07, -.014, far], [deep[5], np.interp(-.014, bins, deep) + tip, np.interp(far, bins, deep)]), deep); line = np.convolve(np.pad(line, 1, 'edge'), [.2, .6, .2], 'valid')
        near = arm & (t > -.12) & (t < .14); k_ = np.interp(t, bins, line / np.maximum(deep, 1e-3)); z = P[:, 2] - mid[2]; back = smoothstep(.006, -.030, z); P[near, 2] += (np.minimum(z, 0) * (k_ - 1) * back)[near]
        # in front the forearm's own muscle starts right under the crease: it fell away 3 cm in 5, so a bent elbow seen from the front was a wide lip over a thin stick
        fr = rim(98) - mid[2]; own_ = lambda v: np.interp(v, bins, fr); want = np.interp(bins, [-.06, -.02, .02, .06, .12], [own_(-.06), own_(-.02) - .003 * r, own_(.02) - .001, max(own_(.06), own_(.02) - .007), own_(.12)]); want = np.where((bins > -.06) & (bins < .12), want, fr); want = np.convolve(np.pad(want, 1, 'edge'), [.2, .6, .2], 'valid')
        z = P[:, 2] - mid[2]; P[near, 2] += (np.interp(t, bins, want - fr) * np.clip(z / np.maximum(np.interp(t, bins, fr), .006), 0, 1) ** 1.3)[near]
        side = np.where(t < -.014, .034, .060); w = .10 * np.exp(-(t / .038) ** 2) + .36 * np.exp(-((t + .014) / side) ** 2) * back; P[near, 1] -= ((P[:, 1] - mid[1]) * w)[near]
        q = P - mid; q[:, 0] = 0; w = np.exp(-((t + .045) / .022) ** 2) * .045 * smoothstep(.02, -.02, P[:, 2] - mid[2]); P[m] -= (q * w[:, None])[m]      # above it, at the back
        t = (P[:, 0] - h[0]) * k; m = arm & (t > -.09) & (t < .10); z = P[m & (np.abs(t - .01) < .008)]; mid = middle(z); a_, b_ = np.ptp(z[:, 1]) / 2, np.ptp(z[:, 2]) / 2; now = np.pi * (3 * (a_ + b_) - np.sqrt((3 * a_ + b_) * (a_ + 3 * b_)))
        g = np.clip(girth / now, 1, 1.14) - 1; q = P - mid; q[:, 0] = 0; w = g * smoothstep(-.085, -.02, t) * smoothstep(.085, .035, t); P[m] += (q * w[:, None])[m]; print(S, 'wrist', round(now * 100, 1), '->', round(now * (1 + g) * 100, 1), 'cm round')
    return P
