# head.py: the eyes, the lashes, and the finer mesh round the eyes, nose, lips and ears.
from hlib import *
import os, math
EYE_UV = [(0.288, 0.708), (0.703, 0.298)]; EYE_R = 0.28; IRIS_R = 0.118      # the game's own eye layout (creator/eyes/eyeTexture.ts), so its gaze and lid shade work

def base_places(b):
    """MakeHuman's base vertices, moved the way the kit's vertices moved (for the parts that are fitted to it)."""
    n = len(b['base'].V); P = np.full((n, 3), np.nan); P[b['k2b']] = b['p']; return P
def mhclo(path, P):
    """A MakeHuman fitted asset on this head: (places, faces, uv, the base vertices it hangs on)."""
    d = os.path.dirname(path); T = open(path, encoding='utf8').read().split('\n'); obj = next(l.split()[1] for l in T if l.startswith('obj_file')); sc = {}
    for l in T:
        if l[:8] in ('x_scale ', 'y_scale ', 'z_scale '): t = l.split(); sc[l[0]] = (int(t[1]), int(t[2]), float(t[3]))
    i = next(k for k, l in enumerate(T) if l.startswith('verts')); rows = []
    for l in T[i + 1:]:
        t = l.split()
        if len(t) == 9: rows.append([float(x) for x in t])
        elif len(t) == 1 and t[0].isdigit(): rows.append([float(t[0]), 0, 0, 1, 0, 0, 0, 0, 0])
        elif rows: break
    R = np.array(rows); I = R[:, :3].astype(int); W = R[:, 3:6]; S = np.array([abs(P[sc[a][0], k] - P[sc[a][1], k]) / sc[a][2] for k, a in enumerate('xyz')]); Q = np.einsum('nk,nkd->nd', W, np.nan_to_num(P[I])) + R[:, 6:] * S
    VT, F, FT = [], [], []
    for l in open(os.path.join(d, obj)):
        t = l.split()
        if not t: continue
        if t[0] == 'vt': VT.append([float(x) for x in t[1:3]])
        elif t[0] == 'f':
            q = [x.split('/') for x in t[1:]]
            for k in range(1, len(q) - 1): F.append([int(q[a][0]) - 1 for a in (0, k, k + 1)]); FT.append([int(q[a][1]) - 1 for a in (0, k, k + 1)])
    VT = np.array(VT); key = np.array(F).ravel() * 100000 + np.array(FT).ravel(); u, inv = np.unique(key, return_inverse=True); v, vt = u // 100000, u % 100000
    return Q[v], inv.reshape(-1, 3), np.stack([VT[vt, 0], 1 - VT[vt, 1]], 1), I[v], W[v]

def eyeballs(b, seg=26, rings=10):
    out = []
    for (c, R), (cu, cv), s in zip(b['eyes'], EYE_UV, (-1, 1)):
        R = R * .985; th = np.r_[0, np.linspace(.12, 1, rings) ** .9 * math.radians(98)]; P = [[0, 0, 1.]]; 
        for t in th[1:]: a = np.arange(seg) / seg * 2 * math.pi; P += np.stack([np.sin(t) * np.cos(a), np.sin(t) * np.sin(a), np.full(seg, np.cos(t))], 1).tolist()
        P = np.array(P); rr = np.hypot(P[:, 0], P[:, 1]); q = c + P * R * (1 + .045 * (smoothstep(.46, .0, rr) * (P[:, 2] > 0)))[:, None]; F = [[0, 1 + k, 1 + (k + 1) % seg] for k in range(seg)]
        for r in range(rings - 1):
            for k in range(seg): a0, a1, b0, b1 = 1 + r * seg + k, 1 + r * seg + (k + 1) % seg, 1 + (r + 1) * seg + k, 1 + (r + 1) * seg + (k + 1) % seg; F += [[a0, b0, b1], [a0, b1, a1]]
        F = np.array(F); g = np.where(P[:, 2] > 0, 1, 1); uv = np.stack([cu + s * P[:, 0] * EYE_R * g, cv - P[:, 1] * EYE_R], 1); W = np.zeros((len(q), 22)); W[:, B['Head']] = 1
        out.append(dict(p=q, n=(q - c) / np.linalg.norm(q - c, axis=1, keepdims=True), uv=uv, idx=F, W=W))
    return join(out)
def join(ms):
    o = 0; r = dict(p=[], n=[], uv=[], idx=[], W=[])
    for m in ms:
        for k in ('p', 'n', 'uv', 'W'): r[k].append(m[k])
        r['idx'].append(m['idx'] + o); o += len(m['p'])
    return {k: np.concatenate(v) for k, v in r.items()}
IRIS = (.066, .0230, .0078)      # a warm dark brown; .046 read as the colour of the sky it reflected
def IRIS_MEAN(iris): return np.array(iris or IRIS) * .75
def eye_map(size=1024, iris=None, white_=1.):
    """The white (warm, veined toward the corners, dark under the upper lid), the limbal ring, an iris that is dished: its fibres, the
    lighter ring round the pupil, and the light gathered on the side away from the lamp; the pupil."""
    y, x = np.mgrid[0:size, 0:size]; u, v = (x + .5) / size, (y + .5) / size; img = np.zeros((size, size, 3)); Z = np.zeros_like(u); iris = np.array(iris or IRIS)
    for k, (cu, cv) in enumerate(EYE_UV):
        m = (v > u) if k == 0 else (v <= u); dx, dy = (u - cu) / EYE_R, (v - cv) / EYE_R; r = np.hypot(dx, dy); a = np.arctan2(dy, dx); q = np.stack([dx.ravel(), dy.ravel(), np.full(dx.size, 7. * k)], 1); f = fbm(q, 3.5, 5 + k, 3).reshape(r.shape)
        white = white_ * np.array([.60, .545, .50]) * (1 - .16 * smoothstep(.50, 1.0, r))[..., None] + np.array([.05, -.045, -.055]) * smoothstep(.50, 1.0, np.abs(dx))[..., None]
        w = np.abs(noise3(q + np.array([0, 0, 40.]), 7, 9).reshape(r.shape) - .5 + .25 * (fbm(q, 14, 21, 2).reshape(r.shape) - .5)); vein = np.exp(-(w / .012) ** 2) * smoothstep(.55, .95, np.abs(dx)) * .30; white = white * (1 - vein[..., None] * np.array([.15, .7, .7]))
        ir = IRIS_R / EYE_R; t = r / ir; fib = np.stack([np.cos(a).ravel() * 20, np.sin(a).ravel() * 20, (t * 1.1).ravel()], 1); fb = fbm(fib, 1.0, 31 + k, 3).reshape(r.shape); fine = np.abs(noise3(fib * 2.6, 1.0, 77 + k).reshape(r.shape) - .5) * 2; col = iris * (.40 + .95 * fb)[..., None] * (1 - .45 * fine)[..., None]
        ring = np.exp(-((t - .52 - .05 * (fb - .5)) / .11) ** 2); col = col + iris * np.array([1.25, 1.35, 1.2]) * (ring * (.5 + .8 * fb))[..., None]; gather = smoothstep(-.2, .9, np.sin(a)) * smoothstep(.40, .75, t) * smoothstep(1.0, .82, t); col = col * (1 + 1.25 * gather)[..., None]
        col = col * (1 - .86 * smoothstep(.78, 1.0, t))[..., None]; pu = smoothstep(.41, .36, t)[..., None]; col = col * (1 - pu) + .0025 * pu; lid = 1 - .72 * smoothstep(.06, -.44, dy) * smoothstep(-1.1, -.3, -np.abs(dx))
        e = smoothstep(.95, 1.09, t + .03 * (f - .5))[..., None]; c = (col * (1 - e) + white * (1 - .40 * np.exp(-((t - 1.06) / .12) ** 2))[..., None] * e) * lid[..., None]; img[m] = c[m]
    return (srgb(np.clip(img, 0, 1)) * 255 + .5).astype(np.uint8)
def lid_shade(b, Pf, Ff, tf, lash, lasht, pic, C, Cf):
    """The soft shadow the upper lid and its lashes throw on the eyeball, and the dark line where the lower lid meets it: thin strips that
    follow the lids, drawn with the lashes. → the lashes with the strips joined on, and the lashes' picture with the shade's own rows."""
    from cloth import boundary_loop
    W_, H_ = pic.size; h2 = H_ + 64; im = np.zeros((h2, W_, 4), np.uint8); im[:H_] = np.asarray(pic); g = np.linspace(1, 0, 60); fall = (g ** 1.6 * 255 * .80).astype(np.uint8); im[H_ + 2:H_ + 62, :, :3] = [14, 7, 6]; im[H_ + 2:H_ + 62, :, 3] = fall[:, None]
    lash = {**lash, 'uv': lash['uv'] * [1, H_ / h2]}; P, N, U, F, T = [lash['p']], [lash['n']], [lash['uv']], [lash['idx']], {k: [v] for k, v in lasht.items()}; o = len(lash['p']); names = set(lasht) | {k for k in tf if k.startswith(('eye', 'face', 'browRaise', 'cheek'))}
    for k in names: T.setdefault(k, [np.zeros((o, 3))])
    for L in boundary_loop(Ff):
        L = np.array(L); m = Cf[L].mean(0)
        if not (1.57 < m[1] < 1.64 and abs(m[0]) > .012 and len(L) > 10): continue
        c, R = min(b['eyes'], key=lambda e: abs(e[0][0] - Pf[L].mean(0)[0])); q = Pf[L]; n = len(L); mid = q.mean(0); up = smoothstep(-.0015, .0025, q[:, 1] - mid[1]); depth = .0010 + .0046 * up; d = q - c; d /= np.linalg.norm(d, axis=1, keepdims=True); a = c + d * (R * 1.012); a = np.where((np.linalg.norm(q - c, axis=1) > R)[:, None], a, q); inn = q + np.stack([0 * depth, np.where(up > .5, -1, 1) * depth, 0 * depth], 1); inn = c + (inn - c) / np.linalg.norm(inn - c, axis=1, keepdims=True) * R * 1.014
        X = np.stack([a, inn], 1).reshape(-1, 3); nn = (X - c) / np.linalg.norm(X - c, axis=1, keepdims=True); uv = np.stack([np.full(2 * n, .5), np.tile([(H_ + 4) / h2, (H_ + 60) / h2], n)], 1); i = np.arange(n); j = (i + 1) % n; fc = np.concatenate([np.stack([2 * i, 2 * j, 2 * j + 1], 1), np.stack([2 * i, 2 * j + 1, 2 * i + 1], 1)]); fn = np.cross(X[fc[:, 1]] - X[fc[:, 0]], X[fc[:, 2]] - X[fc[:, 0]]); flip = (fn * nn[fc[:, 0]]).sum(1) < 0; fc[flip] = fc[flip][:, ::-1]
        P.append(X); N.append(nn); U.append(uv); F.append(fc + o)
        for k in names: D = tf[k][L] if k in tf else np.zeros((n, 3)); T[k].append(np.stack([D, D * (.8 if 'Blink' in k else 1)], 1).reshape(-1, 3))
        for k in T:
            if k not in names: T[k].append(np.zeros((2 * n, 3)))
        o += 2 * n
    p = np.concatenate(P); W = np.zeros((len(p), 22)); W[:, B['Head']] = 1; print('lid shade', len(P) - 1, 'eyes'); return (dict(p=p, n=np.concatenate(N), uv=np.concatenate(U), idx=np.concatenate(F), W=W), {k: np.concatenate(v) for k, v in T.items()}), im

def refine(P, F, N, attrs, mask, k=.75):
    """Split the marked faces and lift the new points onto the smooth surface the normals describe (Phong tessellation)."""
    n0 = len(P); e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); ue, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.ravel(); cut = np.zeros(len(ue), bool); n = len(F)
    for r in range(3): cut[inv[r * n:(r + 1) * n][mask]] = True
    w = weld_ids(P); wk = np.sort(w[ue], 1); _, g = np.unique(wk, axis=0, return_inverse=True); g = g.ravel()
    if not mask.all():      # the two sides of a texture seam split together, or a crack opens along it
        hit = np.zeros(g.max() + 1, bool); hit[g[cut]] = True; cut = hit[g]
    a, b = ue[cut].T; m = (P[a] + P[b]) / 2; pa = m - ((m - P[a]) * N[a]).sum(1, keepdims=True) * N[a]; pb = m - ((m - P[b]) * N[b]).sum(1, keepdims=True) * N[b]; q = m + k * ((pa + pb) / 2 - m); rim = (np.bincount(g, np.bincount(inv, minlength=len(ue)))[g] < 2)[cut]; q[rim] = m[rim]      # where this piece meets another the new points stay on the edge, or slits open there
    P2, F2, *A = subdivide(P, F, *attrs, mask=mask); P2[n0:] = q; return P2, F2, A
