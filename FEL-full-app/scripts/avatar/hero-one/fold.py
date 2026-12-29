# fold.py: skin seen through a sleeve that folded open. A loose sleeve on an arm turned half round lies in a fold no place at rest shows; the builder leaves out the skin
# behind it (in_a_fold) and check.py measures what is left (sleeved).
import numpy as np; from scipy.spatial import cKDTree
from hlib import B, skin
def sleeved(X, cuffs):
    """How far each point (standing still) lies up a sleeve from its cuff, m; under 0 = below the cuff, or not on that side of him at all."""
    out = np.full(len(X), -1.); wide = np.abs(cuffs[:, 0]).min() * .45
    for side in (1, -1):
        q = cuffs[cuffs[:, 0] * side > 0]
        if len(q) < 6: continue
        c = q.mean(0); a = np.linalg.svd(q - c)[2][2]; a = a * np.sign(a[0] * side); mine = X[:, 0] * side > wide; out[mine] = -(X[mine] - c) @ a
    return out
def in_a_fold(P, W, F, nets, sides=8):
    """An arm turned half round at the shoulder folds the sleeve open along its back (the hook shot, the post up), and one looks through the fold at the arm in it.
    F: the skin that is drawn; only what lies 12 mm or more inside the cuff is asked, so one still looks up a sleeve at an arm. In every pose of the game he is looked at from all round: a patch
    of skin with cloth all about it, and that cloth not the rim of an opening, is seen through a fold. → the faces to leave out: what shows there then is cloth."""
    from check import views; from rival_cloth import GAME; from scipy.ndimage import label, binary_dilation; gone = np.zeros(len(F), bool); m = nets[0]; cuffs = m['P'][[i for i, (nm, _) in enumerate(m['row']) if nm == 'cuff']]
    if not len(cuffs): return gone      # a tank has no sleeve to fold
    arm = sum(W[:, B[s + b]] for s in ('Left', 'Right') for b in ('Arm', 'ForeArm')); deep = (sleeved(P[F].mean(1), cuffs) > .012) & (arm[F].min(1) > .1)
    hot = [set(range(len(GAME))) for _ in nets]      # (gone over again where something was found: what one round leaves out opens on to skin behind it)
    for k_, m in [(k, m) for r_ in range(6) for k, m in enumerate(nets)]:
        if not hot[k_]: continue
        w = m['w']; G = w[m['F']]; e = np.sort(np.r_[G[:, :2], G[:, 1:], G[:, ::2]], 1); e = e[e[:, 0] != e[:, 1]]; u, c = np.unique(e, axis=0, return_counts=True); at = np.zeros((w.max() + 1, 3)); at[w] = m['P']; rim = cKDTree(at[np.unique(u[c == 1])]).query(m['P'])[0][m['F']].min(1) < .018
        n = len(F); FF = np.r_[F, m['F'] + len(P)]; lip = np.r_[np.zeros(n, bool), rim]
        todo, hot[k_] = sorted(hot[k_]), set()
        for i_ in todo:
            M = GAME[i_]; was = gone.sum()
            X = np.r_[skin(P, W, M), skin(m['P'], m['W'], M)]
            for ib, _ in views(X, np.where(np.r_[gone, np.zeros(len(rim), bool)][:, None], FF[-1:], FF), sides):
                t = np.maximum(ib, 0); mine = (ib >= 0) & (t < n); lb, k = label(mine, np.ones((3, 3)))
                if not k: continue
                big = binary_dilation(mine, np.ones((3, 3))) & (ib >= 0) & ~mine; near = np.zeros((k + 1, 2))
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1): q = np.roll(lb, (dy, dx), (0, 1)); z = big & (q > 0); near[:, 0] += np.bincount(q[z], minlength=k + 1); near[:, 1] += np.bincount(q[z], lip[t[z]], minlength=k + 1)
                size = np.bincount(lb.ravel(), minlength=k + 1); edge = binary_dilation(ib < 0, np.ones((3, 3))) & mine; bare_ = np.bincount(lb[edge], minlength=k + 1)
                fold = (size >= 6) & (near[:, 0] > 0) & (near[:, 1] < .30 * near[:, 0]) & (bare_ == 0); fold[0] = False      # (no open air at its side either: that is an arm, not a hole)
                gone[np.unique(t[fold[lb]])] = True; gone &= deep
            if gone.sum() > was: hot[k_].add(i_)
    _, at_ = np.unique(P.round(6), axis=0, return_inverse=True); at_ = at_.ravel()[F]; near_ = np.zeros(at_.max() + 1, bool); near_[at_[gone]] = True; gone |= deep & near_[at_].any(1)      # and the faces round them: the body is rounded off afterwards, and what was hidden by a hair came out again
    print(f'  skin seen through a fold: {gone.sum()} faces left out'); return gone
