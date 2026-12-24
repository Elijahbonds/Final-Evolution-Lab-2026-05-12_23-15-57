# cloth.py: a garment from the body it is worn on. The panels are cut out of a taut surface over the body along smooth curves, laid flat
# (so the pattern IS the UV map: a printed number is never bent), triangulated evenly at any spacing, sewn, draped by a small position-based
# cloth solver over the body's own distance field, and put back into the bind pose through the skin weights of the body under it.
from hlib import *
from scipy.sparse import coo_matrix, csr_matrix
from scipy.sparse.linalg import spsolve
from scipy.spatial import Delaunay
@njit(cache=True)
def _pip(P, Q, out):
    n = len(Q)
    for i in range(len(P)):
        x, y = P[i, 0], P[i, 1]; c = False; j = n - 1
        for k in range(n):
            if (Q[k, 1] > y) != (Q[j, 1] > y) and x < (Q[j, 0] - Q[k, 0]) * (y - Q[k, 1]) / (Q[j, 1] - Q[k, 1]) + Q[k, 0]: c = not c
            j = k
        out[i] = c
def points_in_poly(P, Q): o = np.zeros(len(P), np.bool_); _pip(np.ascontiguousarray(P, dtype=float), np.ascontiguousarray(Q, dtype=float), o); return o


# ── the body's distance field ──────────────────────────────────────────────────────────────────────────────────────────────────
class Field:
    def __init__(s, P, F, lo, hi, h=0.005):
        Q, G = P, F
        for _ in range(2): Q, G = subdivide(Q, G)
        N = vnormals(Q, G, weld_ids(Q)); s.lo = np.array(lo); s.h = h; n = np.ceil((np.array(hi) - s.lo) / h).astype(int) + 1; s.n = n
        ax = [s.lo[k] + h * np.arange(n[k]) for k in range(3)]; X = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
        d, i = cKDTree(Q).query(X, k=3, workers=4); v = X[:, None] - Q[i]; sg = np.sign((v * N[i]).sum(-1).mean(1)); s.d = (np.sqrt(np.maximum((d[:, 0]) ** 2, 0)) * sg).reshape(n).astype(np.float64)
        from scipy.ndimage import gaussian_filter
        s.d = gaussian_filter(s.d, 0.7)
@njit(cache=True)
def _field(d, lo, h, P, sd, g):
    nx, ny, nz = d.shape
    for i in range(len(P)):
        x = (P[i, 0] - lo[0]) / h; y = (P[i, 1] - lo[1]) / h; z = (P[i, 2] - lo[2]) / h
        x = min(max(x, 0.0), nx - 1.001); y = min(max(y, 0.0), ny - 1.001); z = min(max(z, 0.0), nz - 1.001)
        a = int(x); b = int(y); c = int(z); u = x - a; v = y - b; w = z - c
        c000 = d[a, b, c]; c100 = d[a + 1, b, c]; c010 = d[a, b + 1, c]; c110 = d[a + 1, b + 1, c]; c001 = d[a, b, c + 1]; c101 = d[a + 1, b, c + 1]; c011 = d[a, b + 1, c + 1]; c111 = d[a + 1, b + 1, c + 1]
        x00 = c000 + (c100 - c000) * u; x10 = c010 + (c110 - c010) * u; x01 = c001 + (c101 - c001) * u; x11 = c011 + (c111 - c011) * u
        y0 = x00 + (x10 - x00) * v; y1 = x01 + (x11 - x01) * v; sd[i] = y0 + (y1 - y0) * w
        gx = ((c100 - c000) * (1 - v) + (c110 - c010) * v) * (1 - w) + ((c101 - c001) * (1 - v) + (c111 - c011) * v) * w
        gy = (x10 - x00) * (1 - w) + (x11 - x01) * w; gz = y1 - y0; q = np.sqrt(gx * gx + gy * gy + gz * gz) + 1e-12
        g[i, 0] = gx / q; g[i, 1] = gy / q; g[i, 2] = gz / q
def query(f, P): sd = np.empty(len(P)); g = np.empty((len(P), 3)); _field(f.d, f.lo, f.h, P, sd, g); return sd, g
def push_out(f, P, m, it=3):
    for _ in range(it):
        sd, g = query(f, P); P = P + g * np.maximum(m - sd, 0)[:, None]
    return P

# ── cutting ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
def clip(F, X, phi, snap=0.12):
    """Keep phi ≥ 0; X: attributes per vertex (n, k). New vertices land exactly on phi = 0. Returns F, X, phi."""
    phi = phi.copy(); e = edges_of(F); a, b = phi[e[:, 0]], phi[e[:, 1]]; c = (a * b) < 0; t = a[c] / (a[c] - b[c]); ec = e[c]
    phi[ec[t < snap, 0]] = 0; phi[ec[t > 1 - snap, 1]] = 0
    a, b = phi[e[:, 0]], phi[e[:, 1]]; c = (a * b) < 0; ec = e[c]; t = (a[c] / (a[c] - b[c]))[:, None]; n = len(X)
    ids = csr_matrix((np.arange(len(ec)) + 1, (ec[:, 0], ec[:, 1])), (n, n)); X = np.concatenate([X, X[ec[:, 0]] * (1 - t) + X[ec[:, 1]] * t]); phi2 = np.concatenate([phi, np.zeros(len(ec))])
    out = []
    eid = lambda i, j: n + int(ids[min(i, j), max(i, j)]) - 1
    for f in F:
        s = np.sign(phi[f])
        if (s >= 0).all():
            if (s > 0).any(): out.append(tuple(f))
            continue
        if (s <= 0).all(): continue
        poly = []
        for k in range(3):
            i, j = f[k], f[(k + 1) % 3]
            if s[k] >= 0: poly.append(i)
            if s[k] * s[(k + 1) % 3] < 0: poly.append(eid(i, j))
        for k in range(1, len(poly) - 1): out.append((poly[0], poly[k], poly[k + 1]))
    F, u, X, phi2 = compact(np.array(out), X, phi2); return F, X, phi2
def components(F, n):
    from scipy.sparse.csgraph import connected_components
    return connected_components(adjacency(F, n), directed=False)[1]
def boundary_loop(F):
    d = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); s = set(map(tuple, d)); nx = {a: b for a, b in d if (b, a) not in s}
    loops = []; left = set(nx)
    while left:
        a = min(left); L = [a]; left.discard(a); b = nx[a]
        while b != a and b in left: L.append(b); left.discard(b); b = nx[b]
        loops.append(L)
    return sorted(loops, key=len, reverse=True)

def lscm(P, F):
    """Least-squares conformal flattening, then a few ARAP steps so lengths are kept (cloth does not stretch). Metres in, metres out."""
    n = len(P); e1 = P[F[:, 1]] - P[F[:, 0]]; e2 = P[F[:, 2]] - P[F[:, 0]]; x1 = np.linalg.norm(e1, axis=1); ux = e1 / x1[:, None]; nn = np.cross(e1, e2); A2 = np.linalg.norm(nn, axis=1); uy = np.cross(nn / A2[:, None], ux)
    q = np.stack([np.zeros((len(F), 2)), np.stack([x1, 0 * x1], 1), np.stack([(e2 * ux).sum(1), (e2 * uy).sum(1)], 1)], 1)      # local 2d triangles
    # cotan laplacian
    I = []; J = []; V = []; C = np.zeros((len(F), 3))
    for k in range(3):
        a, b, c = q[:, k], q[:, (k + 1) % 3], q[:, (k + 2) % 3]; u, v = b - a, c - a; C[:, k] = (u * v).sum(1) / np.maximum(np.abs(u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]), 1e-12)
    for k in range(3):
        i, j, w = F[:, (k + 1) % 3], F[:, (k + 2) % 3], np.maximum(C[:, k], 0.02) / 2; I += [i, j, i, j]; J += [j, i, i, j]; V += [-w, -w, w, w]
    L = csr_matrix((np.concatenate(V), (np.concatenate(I), np.concatenate(J))), (n, n))
    # start: a cylinder-free projection on the panel's own plane
    c = P.mean(0); up = np.array([0, 1., 0]); nm = nn.sum(0); nm[1] = 0; nm /= np.linalg.norm(nm); rt = np.cross(up, nm); U = np.stack([(P - c) @ rt, (P - c) @ up], 1)
    from scipy.sparse.linalg import splu
    Lr = (L + csr_matrix(([1e-6], ([0], [0])), (n, n))).tocsc(); lu = splu(Lr)
    for _ in range(60):
        S = np.zeros((len(F), 2, 2))
        for k in range(3):
            i, j = (k + 1) % 3, (k + 2) % 3; w = np.maximum(C[:, k], 0.02) / 2; du = U[F[:, i]] - U[F[:, j]]; dq = q[:, i] - q[:, j]; S += w[:, None, None] * np.einsum('fa,fb->fab', du, dq)
        a, b = S[:, 0, 0] + S[:, 1, 1], S[:, 1, 0] - S[:, 0, 1]; r = np.maximum(np.hypot(a, b), 1e-15); co, si = a / r, b / r; R = np.stack([np.stack([co, -si], 1), np.stack([si, co], 1)], 1)
        rhs = np.zeros((n, 2))
        for k in range(3):
            i, j = (k + 1) % 3, (k + 2) % 3; w = np.maximum(C[:, k], 0.02) / 2; t = np.einsum('fab,fb->fa', R, q[:, i] - q[:, j]) * w[:, None]; np.add.at(rhs, F[:, i], t); np.add.at(rhs, F[:, j], -t)
        U = np.stack([lu.solve(rhs[:, 0]), lu.solve(rhs[:, 1])], 1)
    U -= U.mean(0); H = np.stack([(P - P.mean(0)) @ rt, P[:, 1] - P[:, 1].mean()], 1); s = U.T @ H; th = np.arctan2(s[0, 1] - s[1, 0], s[0, 0] + s[1, 1]); co, si = np.cos(th), np.sin(th); U = U @ np.array([[co, si], [-si, co]])
    return U

# ── a panel: its flat outline (curves by name), and an even triangulation of it at any spacing ─────────────────────────────────────
class Panel:
    def __init__(s, name, F, X, fields, order):
        """X: (P 3, extra…); fields: {curve name: phi per vertex}: 0 on that curve."""
        s.name, s.F, s.X = name, F, X; s.U = lscm(X[:, :3], F); loops = boundary_loop(F); L = np.array(loops[0]); s.loop = L; assert len(loops) == 1, (name, [len(l) for l in loops])
        names = list(order); Z = np.stack([np.abs(fields[k][L]) for k in names]); E = np.maximum(Z, np.roll(Z, -1, 1)); tag = E.argmin(0); s.bad = float(E.min(0).max())
        st = np.flatnonzero(tag != np.roll(tag, 1)); s.curves = []
        for a, b in zip(st, np.r_[st[1:], st[0] + len(L)]): s.curves.append((names[tag[a]], L[np.arange(a, b + 1) % len(L)]))
        s.tree = None
    def locate(s, u):
        """flat points → (triangle, barycentrics) in the panel's cut mesh."""
        if s.tree is None: s.tree = cKDTree(s.U[s.F].mean(1))
        k = min(24, len(s.F)); _, c = s.tree.query(u, k=k); a, b, d = (s.U[s.F[c][..., i]] for i in range(3)); q = u[:, None]
        den = (b[..., 0] - a[..., 0]) * (d[..., 1] - a[..., 1]) - (d[..., 0] - a[..., 0]) * (b[..., 1] - a[..., 1]); den = np.where(np.abs(den) < 1e-16, 1e-16, den)
        w1 = ((q[..., 0] - a[..., 0]) * (d[..., 1] - a[..., 1]) - (d[..., 0] - a[..., 0]) * (q[..., 1] - a[..., 1])) / den; w2 = ((b[..., 0] - a[..., 0]) * (q[..., 1] - a[..., 1]) - (q[..., 0] - a[..., 0]) * (b[..., 1] - a[..., 1])) / den
        W = np.stack([1 - w1 - w2, w1, w2], -1); i = W.min(-1).argmax(1); r = np.arange(len(u)); W = np.clip(W[r, i], 0, 1); return s.F[c[r, i]], W / W.sum(1, keepdims=True)
    def at(s, u, X): f, w = s.locate(u); return np.einsum('nk,nkd->nd', w, X[f])
def resample(P3, n, *A):
    """A polyline at n even steps of arc length (ends kept); A: attributes carried along."""
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P3, axis=0), axis=1))]; t = np.linspace(0, d[-1], n + 1)
    return [np.stack([np.interp(t, d, a[:, k]) for k in range(a.shape[1])], 1) for a in A]
arc = lambda P: float(np.linalg.norm(np.diff(P, axis=0), axis=1).sum())
def mates(panels):
    """Which outline curves are sewn to each other: the same ends, run the other way."""
    C = [(pi, ci, p.X[ids, :3]) for pi, p in enumerate(panels) for ci, (nm, ids) in enumerate(p.curves) if nm in ('seam', 'centre')]; M = {}
    for i, (pi, ci, a) in enumerate(C):
        best = min(((max(np.linalg.norm(a[0] - b[-1]), np.linalg.norm(a[-1] - b[0])) + np.linalg.norm(a[len(a) // 2] - b[len(b) // 2]), pj, cj) for j, (pj, cj, b) in enumerate(C) if j != i), default=None)
        if best and best[0] < .06: M[(pi, ci)] = best[1:]
    for k, v in M.items(): assert M.get(v) == k, (k, v)
    return M
def triangulate(panels, h, hb=None):
    """Every panel at spacing h (hb along its outline), the sewn curves sampled alike on both sides and welded. Returns verts X, uv (flat
    metres), panel id, faces, weld ids, and per vertex the names of the curves it lies on."""
    hb = hb or h; Xs, Us, Id, Fs, on = [], [], [], [], []; off = 0; M = mates(panels); steps = {}; at = {}
    for pi, p in enumerate(panels):
        for ci, (nm, ids) in enumerate(p.curves): steps[(pi, ci)] = arc(p.X[ids, :3])
    n_of = lambda k: max(1, int(round((steps[k] + steps[M[k]]) / 2 / hb if k in M else steps[k] / hb)))
    for pi, p in enumerate(panels):
        bu, bx, tg = [], [], []; k0 = 0
        for ci, (nm, ids) in enumerate(p.curves):
            n = n_of((pi, ci)); x, u = resample(p.X[ids, :3], n, p.X[ids], p.U[ids]); bx.append(x[:-1]); bu.append(u[:-1]); tg += [{nm} for _ in range(n)]; at[(pi, ci)] = off + np.arange(k0, k0 + n + 1); k0 += n
        for ci in range(len(p.curves)): i = at[(pi, ci)]; i[i == off + k0] = off
        k = 0
        for bi in range(len(bx)): tg[k].add(p.curves[bi - 1][0]); k += len(bx[bi])
        bu = np.concatenate(bu); bx = np.concatenate(bx); lo, hi = bu.min(0) - h, bu.max(0) + h; r3 = np.sqrt(3) / 2
        gy = np.arange(lo[1], hi[1], h * r3); G = []
        for i, y in enumerate(gy): gx = np.arange(lo[0] + (i % 2) * h / 2, hi[0], h); G.append(np.stack([gx, np.full(len(gx), y)], 1))
        G = np.concatenate(G); G = G[points_in_poly(G, bu)]; ring = np.r_[bu, bu[:1]]; d, _ = cKDTree(resample(ring, int(arc(ring) / hb * 3), ring)[0]).query(G); G = G[d > 0.62 * h]
        u = np.concatenate([bu, G]); T = Delaunay(u).simplices; T = T[points_in_poly(u[T].mean(1), bu)]
        a, b, d_ = u[T[:, 0]], u[T[:, 1]], u[T[:, 2]]; ar = (b[:, 0] - a[:, 0]) * (d_[:, 1] - a[:, 1]) - (d_[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1]); ok = np.abs(ar) > 0.02 * hb * h; T, ar = T[ok], ar[ok]; T[ar < 0] = T[ar < 0][:, ::-1]
        x = np.concatenate([bx, p.at(G, p.X)]); q = p.U[p.F]; sg = ((q[:, 1, 0] - q[:, 0, 0]) * (q[:, 2, 1] - q[:, 0, 1]) - (q[:, 2, 0] - q[:, 0, 0]) * (q[:, 1, 1] - q[:, 0, 1])).sum()
        if sg < 0: T = T[:, ::-1]      # the panel's own winding: the body's outside
        Xs.append(x); Us.append(u); Id.append(np.full(len(u), pi)); Fs.append(T + off); on += tg + [set() for _ in G]; off += len(u)
    X = np.concatenate(Xs); U = np.concatenate(Us); Id = np.concatenate(Id); F = np.concatenate(Fs)
    from scipy.sparse.csgraph import connected_components
    pr = np.concatenate([np.stack([at[k], at[v][::-1]], 1) for k, v in M.items()]); w = connected_components(coo_matrix((np.ones(len(pr)), (pr[:, 0], pr[:, 1])), (len(X), len(X))), directed=False)[1]
    m = np.zeros((w.max() + 1, X.shape[1])); np.add.at(m, w, X); X = (m / np.bincount(w)[:, None])[w]; return X, U, Id, F, w, on

# ── the solver ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
@njit(cache=True)
def _project(P, inv, E, L, K, lam):
    for k in range(len(E)):
        a, b = E[k, 0], E[k, 1]; wa, wb = inv[a], inv[b]; s = wa + wb
        if s == 0: continue
        dx = P[a, 0] - P[b, 0]; dy = P[a, 1] - P[b, 1]; dz = P[a, 2] - P[b, 2]; l = np.sqrt(dx * dx + dy * dy + dz * dz) + 1e-12
        c = l - L[k]; d = (-c - K[k] * lam[k]) / (s + K[k]); lam[k] += d; q = d / l
        P[a, 0] += wa * q * dx; P[a, 1] += wa * q * dy; P[a, 2] += wa * q * dz; P[b, 0] -= wb * q * dx; P[b, 1] -= wb * q * dy; P[b, 2] -= wb * q * dz
@njit(cache=True)
def _repel(P, inv, pairs, r):
    for k in range(len(pairs)):
        a, b = pairs[k, 0], pairs[k, 1]; dx = P[a, 0] - P[b, 0]; dy = P[a, 1] - P[b, 1]; dz = P[a, 2] - P[b, 2]; l = np.sqrt(dx * dx + dy * dy + dz * dz) + 1e-12
        if l < r:
            s = inv[a] + inv[b]
            if s == 0: continue
            q = (r - l) / l / s * 0.5; P[a, 0] += inv[a] * q * dx; P[a, 1] += inv[a] * q * dy; P[a, 2] += inv[a] * q * dz; P[b, 0] -= inv[b] * q * dx; P[b, 1] -= inv[b] * q * dy; P[b, 2] -= inv[b] * q * dz
def drape(P, F, rest, field, steps=240, sub=12, dt=1 / 60, gap=0.004, pin=None, bend=2e-3, stretch=1e-7, compress=None, g=-9.81, damp=0.02, friction=0.35, wind=None, self_r=0.0035, seed=3, log=''):
    """rest: function(edges) → rest lengths. pin: (mask, target). Distances in metres, unit masses."""
    P = P.copy(); V = np.zeros_like(P); n = len(P); inv = np.ones(n); e = edges_of(F); L = rest(e)
    # bending: the two far corners of each edge's two triangles
    d = {}; bp = []
    for f in F:
        for k in range(3):
            a, b, c = f[k], f[(k + 1) % 3], f[(k + 2) % 3]; key = (a, b) if a < b else (b, a)
            if key in d: bp.append((d.pop(key), c))
            else: d[key] = c
    bp = np.array(bp); bp = bp[bp[:, 0] != bp[:, 1]]; Lb = rest(bp)
    if pin is not None: inv[pin[0]] = 0
    h = dt / sub; E = np.concatenate([e, bp]); LL = np.r_[L, Lb]; K = np.r_[np.full(len(e), stretch), np.full(len(bp), bend)] / (h * h) * 1e-3
    rng = np.random.default_rng(seed); o = rng.permutation(len(E)); E, LL, K = E[o].astype(np.int64), LL[o], K[o]
    A = adjacency(F, n); A2 = (A + A @ A).tocsr()
    P0 = P.copy()
    for it in range(steps):
        k = min(1, it / max(1, steps * 0.15))
        if pin is not None: tgt = P0[pin[0]] * (1 - k) + pin[1] * k
        if self_r and it % 2 == 0:
            pr = cKDTree(P).query_pairs(self_r * 1.6, output_type='ndarray')
            if len(pr): far = np.asarray(A2[pr[:, 0], pr[:, 1]]).ravel() == 0; pr = pr[far]
            pr = pr.astype(np.int64)
        for s in range(sub):
            V[:, 1] += g * h
            if wind is not None: V += wind(P, it) * h
            X = P + V * h * (inv[:, None] > 0)
            if pin is not None: X[pin[0]] = tgt
            lam = np.zeros(len(E)); _project(X, inv, E, LL, K, lam)
            if self_r and len(pr): _repel(X, inv, pr, self_r)
            sd, gr = query(field, X); c = np.maximum((gap(X) if callable(gap) else gap) - sd, 0) * (inv > 0); X += gr * c[:, None]; hit = c > 0
            dX = X - P; tn = dX[hit] - gr[hit] * (dX[hit] * gr[hit]).sum(1, keepdims=True); X[hit] -= tn * friction * 0.5
            V = (X - P) / h * (1 - damp); sp = np.linalg.norm(V, axis=1); V *= np.minimum(1, 2.5 / np.maximum(sp, 1e-9))[:, None]; P = X
        if log and it % 60 == 0: sl = np.linalg.norm(P[e[:, 0]] - P[e[:, 1]], axis=1) / L; print(f'  {log} {it} v {np.linalg.norm(V, axis=1).mean():.3f} stretch {sl.mean():.3f} p99 {np.quantile(sl, .99):.3f}')
    return P
