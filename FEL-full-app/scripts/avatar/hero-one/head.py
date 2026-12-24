# head.py: the eyes, the lashes, and the finer mesh round the eyes, nose, lips and ears.
from hlib import *
import os, math
EYE_UV = [(0.288, 0.708), (0.703, 0.298)]; EYE_R = 0.28; IRIS_R = 0.113      # the game's own eye layout (creator/eyes/eyeTexture.ts), so its gaze and lid shade work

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

def eyeballs(b, seg=28, rings=12):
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
def eye_map(size=1024):
    """The white (warm, veined toward the corners), the limbal ring, a brown iris with its fibres, the pupil."""
    y, x = np.mgrid[0:size, 0:size]; u, v = (x + .5) / size, (y + .5) / size; img = np.zeros((size, size, 3)); Z = np.zeros_like(u)
    for k, (cu, cv) in enumerate(EYE_UV):
        m = (v > u) if k == 0 else (v <= u); dx, dy = (u - cu) / EYE_R, (v - cv) / EYE_R; r = np.hypot(dx, dy); a = np.arctan2(dy, dx); q = np.stack([dx.ravel(), dy.ravel(), np.full(dx.size, 7. * k)], 1); f = fbm(q, 3.5, 5 + k, 3).reshape(r.shape)
        white = np.array([.62, .575, .535]) * (1 - .10 * smoothstep(.55, 1.0, r))[..., None] + np.array([.05, -.035, -.045]) * smoothstep(.50, 1.0, np.abs(dx))[..., None]
        w = np.abs(noise3(q * [1, 1, 1] + np.array([0, 0, 40.]), 7, 9).reshape(r.shape) - .5 + .25 * (fbm(q, 14, 21, 2).reshape(r.shape) - .5)); vein = np.exp(-(w / .012) ** 2) * smoothstep(.55, .95, np.abs(dx)) * .30; white = white * (1 - vein[..., None] * np.array([.15, .7, .7]))
        ir = IRIS_R / EYE_R; t = r / ir; fib = np.stack([np.cos(a).ravel() * 14, np.sin(a).ravel() * 14, (t * 1.3).ravel()], 1); fb = fbm(fib, 1.0, 31 + k, 3).reshape(r.shape); col = np.array([.040, .0165, .0075]) * (.55 + 1.1 * fb)[..., None]
        col = col + np.array([.050, .023, .009]) * (np.exp(-((t - .50) / .16) ** 2) * (.4 + fb))[..., None]; col = col * (1 - .78 * smoothstep(.76, 1.02, t))[..., None]; col = col * (1 - smoothstep(.44, .36, t))[..., None] + .004 * smoothstep(.44, .36, t)[..., None]
        e = smoothstep(.96, 1.07, t + .03 * (f - .5))[..., None]; c = col * (1 - e) + white * (1 - .35 * np.exp(-((t - 1.05) / .10) ** 2))[..., None] * e; img[m] = c[m]
    return (srgb(img) * 255 + .5).astype(np.uint8)

def refine(P, F, N, attrs, mask, k=.75):
    """Split the marked faces and lift the new points onto the smooth surface the normals describe (Phong tessellation)."""
    n0 = len(P); e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); ue, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.ravel(); cut = np.zeros(len(ue), bool); n = len(F)
    for r in range(3): cut[inv[r * n:(r + 1) * n][mask]] = True
    a, b = ue[cut].T; m = (P[a] + P[b]) / 2; pa = m - ((m - P[a]) * N[a]).sum(1, keepdims=True) * N[a]; pb = m - ((m - P[b]) * N[b]).sum(1, keepdims=True) * N[b]; q = m + k * ((pa + pb) / 2 - m)
    P2, F2, *A = subdivide(P, F, *attrs, mask=mask); P2[n0:] = q; return P2, F2, A
