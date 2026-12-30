# jacket_net.py: the jacket the game wears, from the cloth jacket.py simulated: one net for computers and one for phones, with a ribbed standing collar, an open
# zip down both fronts with its facing inside, two welt pockets and FEL's crescent moon on the chest, in a file of its own (lib/babylon/core/finishedClothes.ts).
#   <blender python> -P scripts/avatar/tailor/jacket.py --who hero_one        (the drape, about four minutes)
#   <blender python> -P scripts/avatar/tailor/jacket_net.py --who hero_one --out public/models/players/clothes
from hoodie_net import *; from sim import _q; import jacket as cut; from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator; from scipy.ndimage import gaussian_filter1d as gf
COLLAR = .050      # how high it stands behind the neck
TALL = pch([0, .15, .5, 1.0], [.036, .034, .032, .056])      # from the zip (0) round to the nape (1), with the lean outwards that an open collar has:
LEAN = pch([0, .15, .5, 1.0], [.34, .24, -.10, .02])
WELT = ((.150, .990), (.114, 1.106)); MOON = (.086, 1.312); LOW = 1.10
def gl(v, w):
    """A line made even, its two ends left where they are."""
    k = min(int(w * 4) + 1, len(v) - 1); return gf(np.pad(v, ((k, k), (0, 0)), mode='reflect', reflect_type='odd'), w, axis=0)[k:-k]
class Trim: """The collar's, the zip's and the pockets' own place on the sheet."""; name = 'trim'; kind = 'cord'; curves = []; U = np.array([[0., 0], [.66, .28]]); X = np.zeros((2, 28))
BAY = dict(collar=.004, zip=(.124, .174), welt=.224, moon=(.40, .240), slide=(.46, .228))      # where each lies there (metres)
def grid(G, Wg, Ug, zone, out, skip=()):
    """A net of rows by columns: points (r, c, 3), shares, chart places, a zone a column; `out`: which way it faces at each point."""
    r, c = G.shape[:2]; id_ = np.arange(r * c).reshape(r, c); q = np.concatenate([np.stack([id_[:-1, k], id_[:-1, k + 1], id_[1:, k + 1], id_[1:, k]], -1) for k in range(c - 1) if k not in skip]); F = np.r_[q[:, [0, 1, 2]], q[:, [0, 2, 3]]]; P = G.reshape(-1, 3); n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    if (n * out.reshape(-1, 3)[F[:, 0]]).sum() < 0: F = F[:, ::-1]
    N = vnormals(P, F, weld_ids(P, 2e-6)); return dict(P=P, W=Wg.reshape(-1, Wg.shape[-1]), F=F, N=N, UC=Ug.reshape(-1, 2), zone=np.tile(np.asarray(zone), r))
def edge_line(g, m, pi, nm, n, flip, x=(0,)):
    """n places along an open edge of a piece, and the same x metres into the cloth: points, normals, shares."""
    p = g['panels'][pi]; ids = next(i for q, i in p.curves if q == nm); L = p.U[ids]; L = L[::-1] if flip(p.X[ids]) else L; l = arc(L); u = resample(L, 400, L)[0]; u = gl(u, 6); t = np.gradient(u, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); nr = np.stack([-t[:, 1], t[:, 0]], 1); c = p.U.mean(0)
    if ((c - u) * nr).sum() < 0: nr = -nr
    k = np.linspace(0, len(u) - 1, n); at = lambda v: np.stack([np.interp(k, np.arange(len(u)), v[:, i]) for i in range(v.shape[1])], 1); rd = OnNet(m, pi); return l, [rd(at(u) + at(nr) * q) for q in x]
def neck_ring(g, m, n):
    """The neck's edge from the left zip round the back to the right one: points, normals, shares, and the cloth 7 mm in from it."""
    B3 = []; x0 = lambda X: abs(X[0, 3]) > abs(X[-1, 3])      # start at the zip
    for pi, flip in ((0, x0), (2, lambda X: X[0, 3] < X[-1, 3]), (1, lambda X: not x0(X))): B3.append(edge_line(g, m, pi, 'neck', 60, flip, (0, .0075)))
    take_ = lambda k, j: np.concatenate([b[1][k][j] for b in B3]); P = take_(0, 0); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; t = np.linspace(0, s[-1], n); o = lambda v, w: np.stack([np.interp(t, s, q) for q in gl(v, w).T], 1); return s[-1], [o(take_(0, j), 4) for j in range(3)] + [o(take_(1, j), 4) for j in range(3)]
def collar(g, m, fine):
    n = 47 if fine else 19; L, (P, N, W, P1, N1, W1) = neck_ring(g, m, n); s = np.linspace(0, 1, n); f = 1 - np.abs(2 * s - 1); axis = np.array([0, .985, .17]); axis /= np.linalg.norm(axis); c = P.mean(0); rad = P - c; rad -= axis * (rad @ axis)[:, None]; rad /= np.linalg.norm(rad, axis=1, keepdims=True)
    up = axis + rad * LEAN(f)[:, None]; up /= np.linalg.norm(up, axis=1, keepdims=True); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); out = np.cross(T, up); out /= np.linalg.norm(out, axis=1, keepdims=True); out *= np.sign((out * rad).sum(1))[:, None]; H = TALL(f)[:, None]
    N1 = N1 / np.linalg.norm(N1, axis=1, keepdims=True); Nm = out + N1; Nm /= np.linalg.norm(Nm, axis=1, keepdims=True); k = 1. if fine else 1.5
    at = [(P1 - N1 * .0008, 0), (P1 * .85 + P * .15 + N1 * .0040 * k, .0015), (P + Nm * .0034 * k, .008)] + [(P + up * H * h + out * (.0022 * k + .0016 * math.sin(math.pi * h)), .008 + COLLAR * h) for h in ((.30, .65, .93) if fine else (.55, .95))] + ([(P + up * H + out * .0002, .059)] if fine else []) + [(P + up * H * h - out * .0020 * k, .061 + COLLAR * (.95 - h)) for h in ((.93, .5) if fine else (.92,))] + [(P - up * H * (.16 * smoothstep(0, .05, np.minimum(s, 1 - s)))[:, None] - out * (.0030 * k * smoothstep(-.03, .04, np.minimum(s, 1 - s)))[:, None], .114)]
    G = np.stack([a for a, _ in at], 1); v = np.array([b for _, b in at]); u = np.stack(np.broadcast_arrays((s * L)[:, None] + .003, v[None] + BAY['collar']), -1); Wg = np.repeat(W[:, None], G.shape[1], 1); Wg[:, :2] = W1[:, None]; O = np.stack([N1, N1, Nm] + [out if j < (3 if fine else 2) else -out for j in range(len(at) - 3)], 1); O[:, -len([1, 2]) if fine else -2:] = -out[:, None]
    m_ = grid(G, Wg, u, [RIBS] * G.shape[1], O); m_['out'] = out; ends = [(P[i], up[i], out[i], float(H[i, 0]), W[i], T[i] * (1 if i == 0 else -1)) for i in (0, -1)]; return m_, ends
def stand_off(d, c, other, gap=.0030, most=.007):
    """In every pose the collar stands clear of the neck, each upright of it moved as one, both faces together, and not at the zip, which it is sewn to. (Let out point by point along its own
    normals the inside went towards the neck and the outside away from it, and the end by the zip came apart.)"""
    out = c.pop('out'); n = len(out); P, W = c['P'], c['W']; need = np.zeros(len(P)); P2, F2, W2 = other
    for L in [clip_pose(k) for k in _q] + list(key_poses().values()):
        M = posed(d.b['rig'], L); q = skin(P2, W2, M); nq = vnormals(q, F2); p = skin(P, W, M); dd, i = cKDTree(q).query(p); h = ((p - q[i]) * nq[i]).sum(1); need = np.maximum(need, np.where((dd < .035) & (np.abs(h) > dd * .6), gap - h, 0))
    o = np.clip(need.reshape(n, -1)[:, 2:].max(1), 0, most); s = np.linspace(0, 1, n); o = gf(o, n / 16, mode='nearest') * smoothstep(0, .10, np.minimum(s, 1 - s)); print(f'  the collar let out, most {o.max() * 1000:.0f} mm'); k = np.ones(len(P) // n); k[0] = .5; k[1] = .7; c['P'] = (P.reshape(n, -1, 3) + out[:, None] * (o[:, None] * k)[..., None]).reshape(-1, 3); c['N'] = vnormals(c['P'], c['F'], weld_ids(c['P'], 2e-6)); return o
def under_the_collar(g, m, o):
    """The cloth's own edge ends under the collar's foot. The collar is set on an evened line, and where the cut turns a corner (at the zip, at the shoulder seam) the cloth stood out past it: a blue
    corner inside a white collar."""
    _, (P, N, _, P1, _, _) = neck_ring(g, m, len(o)); dd, i = cKDTree(P).query(m['P']); inn = P1[i] - P[i]; inn /= np.linalg.norm(inn, axis=1, keepdims=True); past = -((m['P'] - P[i]) * inn).sum(1); near = smoothstep(.022, .012, dd); s = np.linspace(0, 1, len(o))[i]; far = smoothstep(.02, .10, np.minimum(s, 1 - s)); m['P'] = m['P'] + inn * (np.clip(past + .0025 + o[i] * .5, 0, .02) * near)[:, None] - N[i] * (.0016 * far * smoothstep(.012, .006, dd))[:, None]
def zips(g, m, ends, fine):
    """Both halves of the open zip: the tape sewn on, the teeth beyond the cloth's edge, and the facing inside; on up the collar's own edge."""
    n, nc = (50, 5) if fine else (15, 3); out = []
    X = [(.0108, -.0006, RIBS), (.0100, .0030, RIBS), (.0040, .0036, RIBS), (.0008, .0036, RIBS), (.0008, .0036, METAL), (-.0010, .0040, METAL), (-.0044, .0030, METAL), (-.0052, .0006, METAL), (-.0044, -.0016, METAL), (.0008, -.0026, METAL), (.0008, -.0026, LINING), (.012, -.0030, LINING), (.034, -.0030, LINING)] if fine else [(.0105, -.0006, RIBS), (.0095, .0030, RIBS), (.0004, .0036, RIBS), (.0004, .0036, METAL), (-.0048, .0030, METAL), (-.0044, -.0020, METAL), (.0008, -.0034, METAL), (.0008, -.0034, LINING), (.030, -.0036, LINING)]
    skip = [i for i in range(len(X) - 1) if X[i][:2] == X[i + 1][:2]]; seam = .008 + .040 + .010
    for pi, end, v0 in ((0, ends[0], BAY['zip'][0]), (1, ends[1], BAY['zip'][1])):
        low = lambda q: q[0, 4] > q[-1, 4]; L, rows = edge_line(g, m, pi, 'zip', n, low, (0, .006, .012, .032)); s = np.linspace(0, L, n); P0, N0, W0 = rows[0]; I = rows[1][0] - P0; I = gl(I, 2); I /= np.linalg.norm(I, axis=1, keepdims=True); N0 = gl(N0, 1.5); N0 /= np.linalg.norm(N0, axis=1, keepdims=True); P0 = gl(P0, 1.); rib_ = smoothstep(RIB + .006, RIB - .004, s)[:, None]
        deep = [np.zeros_like(P0) + P0] + [r[0] for r in rows[1:]]; xs = np.array([0, .006, .012, .032])
        T0 = (P0[min(3, n - 1)] - P0[0]) / np.linalg.norm(P0[min(3, n - 1)] - P0[0]); i0 = int(np.argmin(np.abs(s - .014))) if s[1] < .014 else 1
        for j in (2, 3): k_ = s < s[i0]; deep[j][k_] = deep[j][i0] - T0 * (s[i0] - s[k_])[:, None] * .45      # (at the hem's corner there is no cloth to read that far in)
        def place(x):      # on the cloth itself where there is cloth, straight on past its edge
            if x <= 0: return P0 + I * x
            j = min(np.searchsorted(xs, x), 3); a, b = xs[j - 1], xs[j]; return deep[j - 1] * (1 - (x - a) / (b - a)) + deep[j] * ((x - a) / (b - a))
        cols = [place(x) + N0 * (l - (.0024 * rib_ if l < -.001 else 0)) for x, l, _ in X]; G = np.stack(cols, 1); Wg = np.repeat(W0[:, None], len(X), 1); Wg[:, -1] = rows[3][2]; O = np.stack([N0 * (1 if l > 0 or i == 0 else -1) for i, (_, l, _) in enumerate(X)], 1)
        G[0] = G[0] - (P0[1] - P0[0]) / np.linalg.norm(P0[1] - P0[0]) * .0012      # to the rib's very end
        base, up, no, H, We, In = end; In = In - up * (In @ up); In /= np.linalg.norm(In); cg = []
        for h in np.linspace(.18, 1, nc) * H: k = .35 if h > H * .99 else 1.; cg.append(np.stack([base + up * h + In * min(x, .012 if l < 0 else 9) + no * (l * k + (.0016 if l > 0 else -.0014) * k) for x, l, _ in X]))
        G = np.r_[G[:-1], np.array(cg)]; O = np.r_[O[:-1], np.repeat(np.stack([no * (1 if l > 0 or i == 0 else -1) for i, (_, l, _) in enumerate(X)])[None], nc, 0)]; Wg = np.r_[Wg[:-1], np.tile(We, (nc, len(X), 1))]; run_ = np.r_[s[:-1], L + np.linspace(.18, 1, nc) * H]
        if fine: G[:, :10] = gl(G[:, :10].reshape(len(G), -1), .7).reshape(len(G), 10, 3)
        u = np.stack(np.broadcast_arrays(run_[:, None] + .003, v0 + .008 + np.array([x if i < len(X) - (2 if fine else 1) or l > 0 else x for i, (x, l, _) in enumerate(X)])[None]), -1); out.append(grid(G, Wg, u, [z for _, _, z in X], O, skip))
        if pi == 1:      # the slider rests at the bottom of the left side (the game draws every body mirrored left to right: here that is the right), its puller hanging
            i = 2 if fine else 1; T = P0[i + 1] - P0[i]; T /= np.linalg.norm(T); q = P0[i] - I[i] * .0022
            for c, e, z in ((q + N0[i] * .0012, (.0052, .0068, .0044), METAL), (q + N0[i] * .0064 - T * .0100, (.0028, .0100, .0009), METAL)): out.append(box(c, np.stack([I[i], T, N0[i]]), e, W0[i], z, BAY['slide']))
    return out
def box(c, A, e, W, zone, at):
    P, N, F = [], [], []
    for k in range(3):
        for s in (1, -1): a, b = (k + 1) % 3, (k + 2) % 3; o = len(P) * 1; P += [c + A[k] * e[k] * s + A[a] * e[a] * x + A[b] * e[b] * y * s for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; N += [A[k] * s] * 4; F += [(o, o + 1, o + 2), (o, o + 2, o + 3)]
    P, N, F = np.array(P), np.array(N), np.array(F); n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); bad = (n * N[F[:, 0]]).sum(1) < 0; F[bad] = F[bad][:, ::-1]; return dict(P=P, N=N, F=F, W=np.tile(W, (len(P), 1)), UC=np.tile(np.array(at) + [.006, .006], (len(P), 1)) + np.tile([[0, 0], [.004, 0], [.004, .004], [0, .004]], (6, 1)), zone=np.full(len(P), zone))
def flat_of(p): x = p.X[:, 3:5] * [1 if p.X[:, 3].mean() > 0 else -1, 1]; return LinearNDInterpolator(x, p.U)
def welts(g, m, fine):
    out = []; L = np.linalg.norm(np.subtract(*WELT)); n = 9 if fine else 5; e = .0015
    for pi in (0, 1):
        a, b = flat_of(g['panels'][pi])(np.array(WELT)); t = (b - a) / np.linalg.norm(b - a); q = np.array([-t[1], t[0]]); mid = g['panels'][pi].U.mean(0); L = np.linalg.norm(b - a); rd = OnNet(m, pi); s = np.r_[0, np.linspace(e, L - e, n), L]; w = np.array([-.0075, -.0065, 0, .0065, .0075]) if fine else np.array([-.0075, -.0060, .0060, .0075]); U = a + s[:, None, None] * t + w[None, :, None] * q; P, N, W = (v.reshape(len(s), len(w), -1) for v in rd(U.reshape(-1, 2))); l = np.full((len(s), len(w)), .0026 if fine else .0040); l[[0, -1]] = -.0008; l[:, [0, -1]] = -.0008
        out.append(grid(P + N * l[..., None], W, np.stack(np.broadcast_arrays(s[:, None] + .004 + pi * .16, w[None] + BAY['welt'] + .010), -1), [RIBS] * len(w), N))
    return out
def moon(g, m, fine):
    """FEL's crescent, stitched on over the heart (which the game's mirrored bodies have on the other side)."""
    c = flat_of(g['panels'][1])(np.array([MOON]))[0]; rd = OnNet(m, 1); n = 15 if fine else 8; a = np.linspace(-1, 1, n) * deg(118) + deg(205); R = .0135; q = np.linspace(-1, 1, n); wide = .0088 * np.cos(q * math.pi / 2) ** .8 + .0002; d_ = np.stack([-np.cos(a), np.sin(a)], 1)
    cols = [(R, -.0004), (R - .0005, .0014)] + [(None, .0014), (None, -.0004)]; r = np.stack([np.full(n, R), R - np.minimum(.0006, wide * .3), R - np.maximum(wide - .0006, wide * .7), R - wide], 1); U = c + d_[:, None] * r[..., None]; P, N, W = (v.reshape(n, 4, -1) for v in rd(U.reshape(-1, 2))); l = np.array([-.0006, .0014, .0014, -.0006]) * (1 if fine else 1.6); return grid(P + N * l[None, :, None], W, d_[:, None] * r[..., None] + BAY['moon'], [CORD] * 4, N)
def worn_trousers(d, who):
    """The tailored trousers, when they are made: the hem hangs outside their waistband."""
    f = f'{APP}/public/models/players/clothes/trousers.{ {"hero_one": "him", "cast_one": "her"}[who]}.glb'; return Worn(d, f, 'Cloth_trousers') if os.path.exists(f) else None
def even_rib(m, was):
    """Let out, a rib is still a straight band: what it was let out by is the same from its seam to its edge, and changes slowly round the hips."""
    y = m['P'][:, 1]; body = np.abs(m['P'][:, 0]) < .27; lo = y[body].min(); D = m['P'] - was; c = was[body & (y < lo + RIB)].mean(0); v = (was - c) * [1, 0, 1]; r = np.linalg.norm(v, axis=1); n = v / r[:, None]; a = np.arctan2(v[:, 0], v[:, 2]); band = body & (y < lo + RIB + .012); out = (D * n).sum(1); bins = np.linspace(-math.pi, math.pi, 49); mid = (bins[1:] + bins[:-1]) / 2
    q = np.array([np.quantile(out[band & (np.abs((a - t + math.pi) % (2 * math.pi) - math.pi) < .12)], .7) if (band & (np.abs((a - t + math.pi) % (2 * math.pi) - math.pi) < .12)).any() else np.nan for t in mid]); q = np.interp(mid, mid[np.isfinite(q)], q[np.isfinite(q)]); q = gf(q, 1.6, mode='wrap'); k = (smoothstep(lo + RIB + .060, lo + RIB + .004, y) * body)[:, None]; m['P'] = was + D * (1 - k) + n * np.interp(a, mid, q, period=2 * math.pi)[:, None] * k
def hold_front(d, g):
    """An open front moves as one with the chest beside it: its shares of the bones are evened along the zip, or an arm raised bends the edge into steps."""
    A = adjacency(g['Fw'], g['n']); W = smooth(g['Wl'], A, 70, .5); near = smoothstep(.11, .03, edge_dist(g, ('zip',)))[:, None]; g['Wl'] = dense_w(*top4(g['Wl'] * (1 - near) + W * near)); g['Pl'] = unskin(g['poses']['idle'], g['Wl'], posed(d.b['rig'], key_poses()['idle']))
def dress_jacket(d, g, who, tier):
    S = SIZE[tier]; fine = tier == 'desk'; k = len(g['panels']); a = net(g, S['top'], dict(S['edge'], seam=S['top']), S['rows']); wear(d, g, a, 2 if fine else 5); a['lift_ok'] = np.array([ch >= 0 for ch in a['chart']]); a['zone'] = np.array([SLEEVE_ if g['panels'][i].kind == 'sleeve' else BODY for i in a['Id']]); rows = np.array([r if nm in S['rows'] else -1 for nm, r in a['row']]); a['rib'] = rows >= (2 if fine else 1)
    was = a['P'].copy(); sk_ = subdivide(d.R, d.F, d.W); off_the_skin(d, a, gap=.0040, most=.010); clear_of(d, a, sk_, .0045 if fine else .0070, .012 if fine else .016, own=True)
    zd = np.full(a['w'].max() + 1, 9.); [np.minimum.at(zd, a['w'][a['Id'] == i], cKDTree(resample(L_, 300, L_)[0]).query(a['UC'][a['Id'] == i])[0]) for i in (0, 1) for L_ in [g['panels'][i].U[next(q for nm, q in g['panels'][i].curves if nm == 'zip')]]]
    for _ in range(2): clear_of(d, a, sk_, .0060 if fine else .0080, .016, where=lambda P, f: smoothstep(.10, .06, zd) * smoothstep(1.10, 1.16, P[:, 1]))      # bent over, the chest comes forward past an open edge
    for u, gap_ in ((Worn(d, FILE(who), f'Kit_shorts_{who}'), (.0034, .007)), (worn_trousers(d, who), (.0030, .012))):
        if u: clear_of(d, a, (u.P, u.F, u.W), *gap_, where=lambda P, f: smoothstep(LOW, LOW - .03, P[:, 1]))
    even_rib(a, was); shaded(d, a); c, ends = collar(g, a, fine); trim = zips(g, a, ends, fine) + welts(g, a, fine) + [moon(g, a, fine)]; under_the_collar(g, a, stand_off(d, c, sk_)); shaded(d, a); fr = a['rib'][a['F']].all(1); used = np.unique(a['F'][fr]); new = np.arange(len(a['P'])); new[used] = len(a['P']) + np.arange(len(used)); F = a['F'].copy(); F[fr] = new[F[fr]]; src = np.r_[np.arange(len(a['P'])), used]; q = {x: a[x][src] for x in COLS}; q['zone'][len(a['P']):] = RIBS; q['F'] = F
    left = np.flatnonzero(np.bincount(F.ravel(), minlength=len(src)) > 0); back = np.full(len(src), -1); back[left] = np.arange(len(left)); q = dict({x: q[x][left] for x in COLS}, F=back[F])
    c['w'] = weld_ids(c['P'], 2e-6); parts = [c] + trim
    for p in parts: p['Id'] = np.full(len(p['P']), k)
    m = merged([q] + parts); m['w'] = weld_ids(m['P'], 2e-6); q['w'] = weld_ids(q['P'], 2e-6); return m, q
def with_trim(g): return dict(g, panels=g['panels'] + [Trim()])
def details(g, sh, H, S):
    """The trim's own place on the sheet, the pockets' shade and the stitching beside the zip, at their true size."""
    px = sh.px; Id, U = flat_places(sh, g); Id, U = Id.ravel(), U.reshape(-1, 2); H, S = H.ravel(), S.ravel(); texel = sh.side / px; soft = max(texel * .6, .0004); fine = texel < .0011; bump = lambda x, c, r: np.exp(-((x - c) / max(r, soft)) ** 2); sew_ = lambda x, c, at: .0004 * bump(x, c, .0006) * (.35 + .65 * (np.mod(at, .0036) < .0026) if fine else .7)
    m = np.flatnonzero(Id == len(g['panels']) - 1); u, v = U[m].T; h, s = np.zeros(len(m)), np.ones(len(m)); q = v - BAY['collar']; k = (q > -.004) & (q < .116); r = np.cos(u * 2 * math.pi / .0050); h += k * .0005 * r; s *= 1 - k * (.12 - .12 * r); s *= 1 - k * (.30 * bump(q, .003, .0016) + .10 * bump(q, .059, .003))
    for v0 in BAY['zip']:
        x = v - v0 - .008; k = (v > v0 - .002) & (v < v0 + .046); teeth = k & (x < .0008); t = np.mod(u, .0034) < .0019; h += np.where(teeth, .0007 * t, 0); s *= np.where(teeth, np.where(t, 1.25, .35), 1); w = k & ~teeth; h += w * (sew_(x, .0080, u) + sew_(x, .0300, u) + .00012 * np.cos(u * 2 * math.pi / .0016) * (x < .0105)); s *= 1 - w * (.45 * bump(x, .0008, .0012) + .10 * bump(x, .0080, .0012))
    x = v - BAY['welt'] - .010; k = (np.abs(x) < .009) & (u < .33) & (v > BAY['welt'] - .001); h += k * (sew_(x, -.0050, u) + sew_(x, .0050, u)); s *= 1 - k * .12 * bump(np.abs(x), .0065, .0012); H[m], S[m] = h, s
    for i in (0, 1):
        p = g['panels'][i]; m = np.flatnonzero(Id == i); u = U[m]; a, b = flat_of(p)(np.array(WELT)); t = (b - a) / np.linalg.norm(b - a); L = np.linalg.norm(b - a); q = u - a; along = q @ t; x = np.abs(q @ [-t[1], t[0]]); far = np.maximum(np.maximum(-along, along - L), 0); S[m] *= 1 - .50 * np.exp(-(np.maximum(np.hypot(np.maximum(x - .0070, 0), far), 0) / .0045)) * (np.hypot(np.maximum(x - .0070, 0), far) < .03)
        ids = next(j for nm, j in p.curves if nm == 'zip'); z = resample(p.U[ids], 900, p.U[ids])[0]; dd, j = cKDTree(z).query(u, distance_upper_bound=.03); k = np.isfinite(dd); H[m[k]] += sew_(dd[k], .0145, j[k] / 900 * arc(p.U[ids])); S[m[k]] *= 1 - .20 * bump(dd[k], .0112, .0016)
        ids = next(j for nm, j in p.curves if nm == 'neck'); z = resample(p.U[ids], 300, p.U[ids])[0]; dd, _ = cKDTree(z).query(u, distance_upper_bound=.04); k = np.isfinite(dd); S[m[k]] *= 1 - .28 * np.exp(-np.maximum(dd[k] - .0075, 0) / .004)
    return H.reshape(px, px), S.reshape(px, px)
def picture_jacket(d, g, full, cloth, tier):
    px = 2048; al = with_trim(g); sh = Sheet(al, [full], px); n, shade, hit, _ = bake(d, al, cloth, sh, ('idle',)); tri, _ = raster(sh.uv(al['Id'], al['U']), al['F'], px); H, S = details(al, sh, *sewing(al, sh, 1.)); nn = finish(n['idle'], H, sh); nn = nn / np.maximum(np.linalg.norm(nn, axis=2, keepdims=True), 1e-9); base = np.clip(shade * S, 0, 1); hit = hit | (raster(sh.uv(full['Id'], full['UC']), full['F'], px)[0] >= 0) | (tri >= 0)
    if tier == 'phone': nn, base, hit = shrink(np.where(hit[..., None], nn, [0, 0, 1.]), 2), shrink(np.where(hit, base, 1.), 2), shrink(hit.astype(float), 2) > .5
    pn, pb = pictures(nn, base, hit, (90, 88) if tier == 'desk' else (84, 82)); return sh, pn, pb, (fold_picture_bytes(fold_sheet(d, al, full, cloth)) if tier == 'desk' else None)
if __name__ == '__main__':
    who = opt('--who'); work = opt('--work', os.path.expanduser('~/fel-tailor')); out = opt('--out'); os.makedirs(out, exist_ok=True); d = wearer(who); g = pickle.load(open(opt('--sim', f'{work}/{who}.jacket.sim'), 'rb')); learn(d, g); about_the_shoulder(d, g); on_the_seat(d, g, who); hold_front(d, g); name = {'hero_one': 'him', 'cast_one': 'her'}[who]
    for tier, tag in (('desk', ''), ('phone', '.mobile')):
        if opt('--tier', tier) != tier: continue
        full, cloth = dress_jacket(d, g, who, tier); pickle.dump((full, cloth), open(f'{work}/{who}.jacket.{tier}.net', 'wb'), -1); sh, *pics = picture_jacket(d, g, full, cloth, tier); write(f'{out}/jacket.{name}{tag}.glb', full, sh, pics, d.b['rig'], 'jacket', rough=.74)
