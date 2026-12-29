# hands.py: the last pass on the fingers, on the finished body. The sculpt's fingers pinch between the joints and run out in a point; here each
# finger's girth is evened along its length and the tip made round and full. Also where the bent joints ended up, for the nails and knuckles.
from hlib import *
from body import CURL
from scipy.ndimage import gaussian_filter1d
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def bent(h, k):
    """The joints as body.py curl() left them: (5, 4, 3) places, and which way the back of each bone faces, (5, 3, 3)."""
    J = h['J']; palm = unit(np.cross(J[1, 0] - J[4, 0], J[2, 1] - J[2, 0])); palm = palm * np.sign(-palm[1]); at = J.copy(); back = np.zeros((5, 3, 3))
    for f in range(5):
        j = J[f].copy(); want = palm if f else unit(J[2, 0] - J[0, 0])
        for q in range(3): ax = unit(j[q + 1] - j[q]); hinge = unit(np.cross(ax, want)); j[q + 1:] = (j[q + 1:] - j[q]) @ axis_angle(hinge, np.radians(CURL[f, q] * k)).T + j[q]
        at[f] = j
        for q in range(3): ax = unit(j[q + 1] - j[q]); up = np.cross(ax, [0, 0, 1.]); up = -palm if f else up * np.sign(up[1]); back[f, q] = unit(up - (up @ ax) * ax)
    return at, back
OPEN = np.array([[-3, 4, 6], [10, 18, 11], [13, 23, 13], [16, 26, 15], [19, 28, 17]])      # the hand at rest: the thumb clear of the first finger. assumption: by eye
def reopen(b):
    """From the curl the body was made with (body.CURL) to OPEN, bone by bone. body.CURL is then set to OPEN, for whoever works the joints out from it."""
    import body as body_; k = b['who']['body'].get('curl', 1.0); old = body_.CURL.copy(); P = b['p'].copy(); gap = 0
    for h in b['hands']:
        body_.CURL[:] = old; at0, _ = bent(h, k); J = h['J']; palm = unit(np.cross(J[1, 0] - J[4, 0], J[2, 1] - J[2, 0])); palm = palm * np.sign(-palm[1]); body_.CURL[:] = OPEN; at1, _ = bent(h, k); q = P[h['ids']]
        for f in range(5):
            m = h['who'] == f; j = at0[f].copy(); x = q[m]; want = palm if f else unit(J[2, 0] - J[0, 0])
            for i in range(3): ax = unit(j[i + 1] - j[i]); M = axis_angle(unit(np.cross(ax, want)), np.radians((OPEN - old)[f, i] * k)).T; w = smoothstep(-.007, .007, (x - j[i]) @ ax)[:, None]; x = x * (1 - w) + ((x - j[i]) @ M + j[i]) * w; j[i + 1:] = (j[i + 1:] - j[i]) @ M + j[i]
            q[m] = x; gap = max(gap, np.linalg.norm(j - at1[f], axis=1).max())
        P[h['ids']] = q
    assert gap < .001, f'the finger joints and the fingers part by {gap * 1000:.1f} mm'; b['p'] = P; print('hands opened; joints agree to', round(gap * 1000, 3), 'mm'); return b
def fuller(b, even=.68, tip=.77, most=1.40, thumb=.92):
    """even: how much of the pinch between joints goes. tip: the last bone's girth against the middle's (.86 until 2026-12-26: all
    ten ended as thick as they began). thumb: its girth against the sculpt's, which was a third thicker than the first finger. assumption: by eye, a grown hand."""
    b = reopen(b); w = b['weld']; P = b['p'].copy(); said = []; A = adjacency(w[b['idx']], w.max() + 1)
    for h in b['hands']:
        h['at'], h['back'] = bent(h, b['who']['body'].get('curl', 1.0)); q = P[h['ids']]
        for f in range(5):
            m = np.flatnonzero(h['who'] == f); j = h['at'][f]; x = q[m]; seg = j[1:] - j[:-1]; L = np.linalg.norm(seg, axis=1); T = np.clip(np.einsum('nqd,qd->nq', x[:, None] - j[None, :3], seg) / L ** 2, 0, 1); D = np.linalg.norm(x[:, None] - (j[None, :3] + T[..., None] * seg), axis=2); k = D.argmin(1); u = seg[k] / L[k, None]
            t = ((x - j[k]) * u).sum(1); t = np.where(k == 2, t, np.minimum(t, L[k])); t = np.where(k == 0, t, np.maximum(t, 0)); base = np.r_[0, np.cumsum(L)][k]; s = base + t; ax = j[k] + t[:, None] * u; v = x - ax; r = np.linalg.norm(v, axis=1); end = s.max(); grid = np.linspace(0, end, 120); W = np.exp(-((grid[:, None] - s) / .0022) ** 2) + 1e-12; R = (W * r).sum(1) / W.sum(1)
            step = grid[1]; mid = L[0] + .5 * L[1]; Rm = np.interp(mid, grid, gaussian_filter1d(R, .006 / step)); last = L[0] + L[1] + .3 * L[2]; body = gaussian_filter1d(np.where(grid > last, np.interp(last, grid, R), R), 0.015 / step, mode='nearest'); taper = np.interp(grid, [mid, end], [Rm, Rm * tip]); goal = np.where(grid > mid, np.maximum(body, taper), body); cap_ = goal * .95; goal = goal * np.sqrt(np.clip(1 - np.clip((grid - (end - cap_)) / cap_, 0, 1) ** 2, .10, 1))
            far = smoothstep(L[0] + .6 * L[1], L[0] + L[1] + .2 * L[2], grid); g = np.clip(1 + (goal / R - 1) * (even + (1 - even) * far), .88, most); g = 1 + (g - 1) * smoothstep(.45 * L[0], .85 * L[0], grid); g = g * (1 - (1 - thumb) * smoothstep(.5 * L[0], L[0], grid)) if f == 0 else g; g = gaussian_filter1d(g, .0012 / step)
            here = w[h['ids'][m]]; rough = np.ones((w.max() + 1, 1)); rough[here, 0] = r / np.interp(s, grid, R); flat_ = smooth(rough, A, 10, .6)[here, 0] / rough[here, 0]; on = smoothstep(.55 * L[0], .95 * L[0], s); x = ax + v * (np.interp(s, grid, g) * (1 + (np.clip(flat_, .75, 1.3) - 1) * on))[:, None]; q[m] = x; said.append(f'{Rm * 2000:.0f}>{np.interp(end - .008, grid, R * g) * 2000:.0f}')      # the ridge of tight mesh loops at each joint goes too
        P[h['ids']] = q
    S = np.zeros((w.max() + 1, 3)); n = np.bincount(w)[:, None]; np.add.at(S, w, P); b['p'] = (S / n)[w]; print('fingers, mm across the middle > near the tip:', ' '.join(said)); return b
