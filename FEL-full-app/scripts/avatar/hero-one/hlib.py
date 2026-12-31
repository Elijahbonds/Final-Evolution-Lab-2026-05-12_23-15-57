# hlib.py: the shared parts of the hero-one build (glb in/out, skinning, a UV rasteriser, noise, a cloth solver).
# numpy + scipy + numba only; no Blender. Every step is deterministic (fixed seeds, no wall clock).
import json, struct, io, zipfile, gzip
import numpy as np
from numba import njit
from scipy.spatial import cKDTree
from PIL import Image

BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
         'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
         'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase']
B = {b: i for i, b in enumerate(BONES)}
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

class Glb:
    def __init__(s, path):
        b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
        s.j = json.loads(b[20:20 + n]); s.bin = b[20 + n + 8:]
    def acc(s, i):
        a = s.j['accessors'][i]; nc = NC[a['type']]; dt = np.dtype(CT[a['componentType']]); cnt = a['count']
        if 'bufferView' in a:
            v = s.j['bufferViews'][a['bufferView']]; off = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride') or dt.itemsize * nc
            raw = np.frombuffer(s.bin, np.uint8, count=st * (cnt - 1) + dt.itemsize * nc, offset=off)
            out = np.lib.stride_tricks.as_strided(raw, (cnt, dt.itemsize * nc), (st, 1)).copy().view(dt).reshape(cnt, nc)
        else: out = np.zeros((cnt, nc), dt)
        if 'sparse' in a:
            sp = a['sparse']; vi = s.j['bufferViews'][sp['indices']['bufferView']]; vv = s.j['bufferViews'][sp['values']['bufferView']]
            ix = np.frombuffer(s.bin, CT[sp['indices']['componentType']], sp['count'], vi.get('byteOffset', 0) + sp['indices'].get('byteOffset', 0))
            va = np.frombuffer(s.bin, dt, sp['count'] * nc, vv.get('byteOffset', 0) + sp['values'].get('byteOffset', 0)).reshape(-1, nc)
            out = out.copy(); out[ix] = va
        if a.get('normalized'): out = out.astype(np.float32) / np.iinfo(dt).max
        return out
    def node(s, name): return next(n for n in s.j['nodes'] if n.get('name') == name)
    def prim(s, node, k=0):
        n = s.node(node); m = s.j['meshes'][n['mesh']]; p = m['primitives'][k]; A = p['attributes']; sk = s.j['skins'][n['skin']]
        names = [s.j['nodes'][q]['name'] for q in sk['joints']]; remap = np.array([B[x] for x in names])
        d = dict(p=s.acc(A['POSITION']).astype(float), n=s.acc(A['NORMAL']).astype(float), idx=s.acc(p['indices']).reshape(-1, 3).astype(int),
                 uv=s.acc(A['TEXCOORD_0']).astype(float) if 'TEXCOORD_0' in A else None, j=remap[s.acc(A['JOINTS_0']).astype(int)], w=s.acc(A['WEIGHTS_0']).astype(float))
        ibm = s.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float); d['ibm'] = np.empty((22, 4, 4)); d['ibm'][remap] = ibm
        d['targets'] = {nm: s.acc(t['POSITION']).astype(float) for nm, t in zip(m.get('extras', {}).get('targetNames', []), p.get('targets', []))}
        d['w'] /= d['w'].sum(1, keepdims=True)
        # the kit file is quantised: its inverse binds carry the scale. Bring everything to metres: world(joint) × ibm × p
        M = s.worlds(); J = np.stack([M[b] for b in BONES]); Q = J @ d['ibm']; q = np.median(Q, axis=0); d['bindErr'] = float(np.abs(Q - q).max())
        d['p'] = d['p'] @ q[:3, :3].T + q[:3, 3]; d['targets'] = {k: v @ q[:3, :3].T for k, v in d['targets'].items()}
        n = d['n'] @ np.linalg.inv(q[:3, :3]); d['n'] = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); d['ibm'] = np.linalg.inv(J)
        return d
    def worlds(s):
        from scipy.spatial.transform import Rotation
        N = s.j['nodes']; out = {}
        def go(i, M):
            n = N[i]; L = np.eye(4)
            if 'matrix' in n: L = np.array(n['matrix'], float).reshape(4, 4).T
            else:
                L[:3, :3] = Rotation.from_quat(n.get('rotation', [0, 0, 0, 1])).as_matrix() * np.array(n.get('scale', [1, 1, 1])); L[:3, 3] = n.get('translation', [0, 0, 0])
            W = M @ L; out.setdefault(n.get('name'), W)
            for c in n.get('children', []): go(c, W)
        for r in s.j['scenes'][0]['nodes']: go(r, np.eye(4))
        return out

def game_pose(q, g):
    """A recorded pose of the game (poses.json: world × inverse bind, 3x4 a bone) for this file's body. An opponent stands taller or shorter by his armature's scale, and so do his joints."""
    M = np.stack([np.array([*q[b][:12], 0, 0, 0, 1], float).reshape(4, 4) for b in BONES]); M[:, :3, 3] *= next((n['scale'][0] for n in g.j['nodes'] if n.get('name') == 'Armature' and 'scale' in n), 1.); return M
def dense_w(j, w):
    W = np.zeros((len(j), 22)); np.add.at(W, (np.arange(len(j))[:, None], j), w); return W / W.sum(1, keepdims=True)
def top4(W):
    """Four joints a point. What the fifth would have had is taken off all of them, so a joint fades out between two points and never drops out."""
    j = np.argsort(-W, axis=1, kind='stable')[:, :5]; w = np.take_along_axis(W, j, 1); w = np.maximum(w[:, :4] - w[:, 4:5], 0); j = j[:, :4]; w[w < 1e-3] = 0; w /= w.sum(1, keepdims=True); j = np.where(w > 0, j, 0); return j, w

# ── the skeleton: local transforms from the kit file, posed by per-bone rotations ─────────────────────────────────────────────
PARENT = {'Hips': None, 'Spine': 'Hips', 'Spine1': 'Spine', 'Spine2': 'Spine1', 'Neck': 'Spine2', 'Head': 'Neck'}
for S_ in ('Left', 'Right'):
    PARENT.update({S_ + 'Shoulder': 'Spine2', S_ + 'Arm': S_ + 'Shoulder', S_ + 'ForeArm': S_ + 'Arm', S_ + 'Hand': S_ + 'ForeArm',
                   S_ + 'UpLeg': 'Hips', S_ + 'Leg': S_ + 'UpLeg', S_ + 'Foot': S_ + 'Leg', S_ + 'ToeBase': S_ + 'Foot'})
def axis_angle(ax, a):
    ax = np.asarray(ax, float); ax = ax / np.linalg.norm(ax); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]])
    return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
class Rig:
    """Bones as bind-space joints (metres, +Y up, facing +Z, the left hand on +X). pose(): world-axis rotations about each joint,
    applied child-last: enough for the build's own poses; the game's clips drive the real thing."""
    def __init__(s, ibm, names=None, parent=None): s.ibm = ibm; s.names = list(names or BONES); s.parent = dict(parent or PARENT); s.bind = np.linalg.inv(ibm); s.at = s.bind[:, :3, 3]
    def pose(s, rot):
        M = {}
        for b in BONES:
            p = s.at[B[b]]; R = rot.get(b, np.eye(3)); L = np.eye(4); L[:3, :3] = R; L[:3, 3] = p - R @ p
            M[b] = (M[PARENT[b]] if PARENT[b] else np.eye(4)) @ L
        return np.stack([M[b] for b in BONES])     # bind-space → posed (already times the inverse bind)
def skin(P, W, M, N=None):
    T = np.einsum('vb,bij->vij', W, M); out = np.einsum('vij,vj->vi', T[:, :3, :3], P) + T[:, :3, 3]
    if N is None: return out
    n = np.einsum('vij,vj->vi', T[:, :3, :3], N); return out, n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
def unskin(P, W, M):
    T = np.einsum('vb,bij->vij', W, M); return np.einsum('vij,vj->vi', np.linalg.inv(T[:, :3, :3]), P - T[:, :3, 3])

# ── meshes ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
def vnormals(P, F, weld=None):
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); n = np.zeros_like(P)
    for k in range(3): np.add.at(n, F[:, k], fn)
    if weld is not None: m = np.zeros((weld.max() + 1, 3)); np.add.at(m, weld, n); n = m[weld]
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
def weld_ids(P, tol=1e-5):
    q = np.round(P / tol).astype(np.int64); _, inv = np.unique(q, axis=0, return_inverse=True); return inv.ravel()
def edges_of(F):
    e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); return np.unique(e, axis=0)
def adjacency(F, n):
    from scipy.sparse import coo_matrix
    e = edges_of(F); A = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); return A
def smooth(X, A, it, lam=0.5, fix=None):
    from scipy.sparse import diags
    D = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)); L = D @ A; X = X.copy()
    for _ in range(it):
        Y = X + lam * (L @ X - X); X = Y if fix is None else np.where(fix.reshape(-1, *[1] * (X.ndim - 1)), X, Y)
    return X
def subdivide(P, F, *attrs, mask=None):
    """Loop-topology midpoint split (linear); mask: which faces split (their neighbours are closed without T-joints)."""
    if mask is None: mask = np.ones(len(F), bool)
    e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); ue, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.ravel(); n = len(F)
    cut = np.zeros(len(ue), bool); 
    for k in range(3): cut[inv[k * n:(k + 1) * n][mask]] = True
    if not mask.all():      # the two sides of a texture seam split together, or a crack opens along it
        w = weld_ids(P); wk = np.sort(w[ue], 1); _, g = np.unique(wk, axis=0, return_inverse=True); g = g.ravel(); hit = np.zeros(g.max() + 1, bool); hit[g[cut]] = True; cut = hit[g]
    ids = np.full(len(ue), -1); ids[cut] = len(P) + np.arange(cut.sum()); mid = lambda X: np.concatenate([X, (X[ue[cut, 0]] + X[ue[cut, 1]]) / 2])
    out = []
    m = np.stack([ids[inv[:n]], ids[inv[n:2 * n]], ids[inv[2 * n:]]], 1); c = (m >= 0).sum(1)
    a, b, d = F.T; x, y, z = m.T
    s = c == 3; out += [np.stack(t, 1)[s] for t in ((a, x, z), (x, b, y), (z, y, d), (x, y, z))]
    out.append(F[c == 0])
    for r in range(3):
        a, b, d = np.roll(F, -r, 1).T; x, y, z = np.roll(m, -r, 1).T
        s = (c == 1) & (x >= 0); out += [np.stack((a, x, d), 1)[s], np.stack((x, b, d), 1)[s]]
        s = (c == 2) & (x >= 0) & (y >= 0); out += [np.stack((x, b, y), 1)[s], np.stack((a, x, y), 1)[s], np.stack((a, y, d), 1)[s]]
    return (mid(P), np.concatenate(out), *[mid(X) for X in attrs])
def compact(F, *X):
    u, inv = np.unique(F, return_inverse=True); return (inv.reshape(F.shape), u, *[x[u] for x in X])

# ── rasterising a triangle list in UV: per texel the triangle and its barycentrics (with a gutter dilation) ─────────────────────
@njit(cache=True)
def _raster(uv, F, W, H, tri, bc):
    for f in range(len(F)):
        x0, y0 = uv[F[f, 0]] ; x1, y1 = uv[F[f, 1]]; x2, y2 = uv[F[f, 2]]
        x0 = x0 * W - .5; x1 = x1 * W - .5; x2 = x2 * W - .5; y0 = y0 * H - .5; y1 = y1 * H - .5; y2 = y2 * H - .5
        d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(d) < 1e-12: continue
        xa = max(0, int(np.floor(min(x0, x1, x2)))); xb = min(W - 1, int(np.ceil(max(x0, x1, x2))))
        ya = max(0, int(np.floor(min(y0, y1, y2)))); yb = min(H - 1, int(np.ceil(max(y0, y1, y2))))
        for y in range(ya, yb + 1):
            for x in range(xa, xb + 1):
                b1 = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / d; b2 = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / d; b0 = 1 - b1 - b2
                m = min(b0, b1, b2)
                if m >= -1e-6 or (tri[y, x] < 0 and m >= -1e-3):
                    tri[y, x] = f; bc[y, x, 0] = b0; bc[y, x, 1] = b1; bc[y, x, 2] = b2
def raster(uv, F, W, H=None):
    H = H or W; tri = np.full((H, W), -1, np.int32); bc = np.zeros((H, W, 3)); _raster(uv.astype(float), F.astype(np.int64), W, H, tri, bc); return tri, bc
def lerp(X, F, tri, bc):
    X = X if X.ndim > 1 else X[:, None]; out = np.zeros((*tri.shape, X.shape[1])); m = tri >= 0
    out[m] = np.einsum('kc,kcd->kd', bc[m], X[F[tri[m]]]); return out
def dilate(img, mask, px=24):
    """Every texel outside the islands takes its nearest island texel (mips and bilinear never read the background)."""
    from scipy.ndimage import distance_transform_edt
    i = distance_transform_edt(~mask, return_distances=False, return_indices=True); return img[i[0], i[1]]
def frames(P, uv, F, N, tri, bc):
    """The tangent frame the game's shader builds per pixel (no tangents in the file): Babylon's cotangent_frame from the triangle's
    own position and UV derivatives with the interpolated normal. T along +u, Bi along +v of the image's UP (glTF green)."""
    p = P[F]; q = uv[F]; e1 = p[:, 1] - p[:, 0]; e2 = p[:, 2] - p[:, 0]; d1 = q[:, 1] - q[:, 0]; d2 = q[:, 2] - q[:, 0]
    m = tri >= 0; f = tri[m]; n = lerp(N, F, tri, bc)[m]; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    r = np.sign(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]) + 0.0; r[r == 0] = 1
    Tf = (e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) * r[:, None]; Bf = (e2 * d1[:, 0:1] - e1 * d2[:, 0:1]) * r[:, None]
    T = Tf[f]; T = T - n * (T * n).sum(1, keepdims=True); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9)
    Bi = Bf[f]; Bi = Bi - n * (Bi * n).sum(1, keepdims=True); Bi /= np.maximum(np.linalg.norm(Bi, axis=1, keepdims=True), 1e-9)
    return m, T, -Bi, n     # image v runs down: +green is −dP/dv
def encode_n(v): 
    v = v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9); return v * 0.5 + 0.5
def height_to_n(h, texel):
    """A height field (metres) at `texel` metres a pixel → tangent-space slope normals (x right, y UP)."""
    gy, gx = np.gradient(h, texel); return np.stack([-gx, gy, np.ones_like(h)], -1)
def blend_n(a, b):
    """Reoriented blend of a detail slope b over a (both unnormalised, z up)."""
    a = a / np.linalg.norm(a, axis=-1, keepdims=True); s = b[..., :2] / b[..., 2:3]
    o = np.stack([a[..., 0] + s[..., 0] * a[..., 2], a[..., 1] + s[..., 1] * a[..., 2], a[..., 2] - (a[..., 0] * s[..., 0] + a[..., 1] * s[..., 1]) * 0.5], -1); return o / np.linalg.norm(o, axis=-1, keepdims=True)

def smoothstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
@njit(cache=True)
def _hash(ix, iy, iz, s):
    h = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + s * 1274126177) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff; return ((h ^ (h >> 16)) & 0xffffffff) / 4294967296.0
@njit(cache=True)
def noise3(P, freq, seed):
    out = np.empty(len(P))
    for i in range(len(P)):
        x, y, z = P[i, 0] * freq, P[i, 1] * freq, P[i, 2] * freq; ix, iy, iz = int(np.floor(x)), int(np.floor(y)), int(np.floor(z)); fx, fy, fz = x - ix, y - iy, z - iz
        ux, uy, uz = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy), fz * fz * (3 - 2 * fz); v = 0.0
        for a in range(2):
            for b in range(2):
                for c in range(2): v += _hash(ix + a, iy + b, iz + c, seed) * (ux if a else 1 - ux) * (uy if b else 1 - uy) * (uz if c else 1 - uz)
        out[i] = v
    return out
@njit(cache=True)
def cells3(P, freq, seed):
    """Worley: distance to the nearest and second nearest feature point (in cells)."""
    out = np.empty((len(P), 2))
    for i in range(len(P)):
        x, y, z = P[i, 0] * freq, P[i, 1] * freq, P[i, 2] * freq; ix, iy, iz = int(np.floor(x)), int(np.floor(y)), int(np.floor(z)); d1 = 9.0; d2 = 9.0
        for a in range(-1, 2):
            for b in range(-1, 2):
                for c in range(-1, 2):
                    X, Y, Z = ix + a, iy + b, iz + c
                    d = (X + _hash(X, Y, Z, seed) - x) ** 2 + (Y + _hash(X, Y, Z, seed + 7) - y) ** 2 + (Z + _hash(X, Y, Z, seed + 13) - z) ** 2
                    if d < d1: d2 = d1; d1 = d
                    elif d < d2: d2 = d
        out[i, 0] = np.sqrt(d1); out[i, 1] = np.sqrt(d2)
    return out
def fbm(P, freq, seed, oct=4):
    v = 0; a = 1; s = 0
    for o in range(oct): v = v + a * noise3(P, freq * 2 ** o, seed + o); s += a; a *= 0.5
    return v / s
def srgb(x): x = np.clip(x, 0, 1); return np.where(x <= 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055)
def linear(x): return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)

# ── writing a glb ────────────────────────────────────────────────────────────────────────────────────────────────────────────
def write_glb(path, prims, mats, images, rig, extras=None, quality=None, scale=None):
    """prims: [{name, p, n, uv, idx, W(22 dense) , mat, targets?}]; mats: glTF materials with texture names; images: name → (H,W,3|4) uint8 or bytes."""
    bufs = []; views = []; accs = []; off = 0
    def view(b, target=None):
        nonlocal off
        pad = (-off) % 4; 
        if pad: bufs.append(b'\0' * pad); off += pad
        views.append({'buffer': 0, 'byteOffset': off, 'byteLength': len(b), **({'target': target} if target else {})}); bufs.append(b); off += len(b); return len(views) - 1
    def acc(a, typ, ct, target=None, mm=False, norm=False):
        d = {'bufferView': view(a.tobytes(), target), 'componentType': ct, 'count': len(a), 'type': typ}
        if norm: d['normalized'] = True
        if ct == 5120: views[-1]['byteStride'] = 4      # a padded signed byte triple
        if mm: d['min'] = [float(x) for x in a.min(0)]; d['max'] = [float(x) for x in a.max(0)]
        accs.append(d); return len(accs) - 1
    g = {'asset': {'version': '2.0', 'generator': 'FEL scripts/avatar/hero-one'}, 'extensionsUsed': [], 'images': [], 'textures': [], 'samplers': [{'magFilter': 9729, 'minFilter': 9987}]}
    nodes = []; names, parent = rig.names, rig.parent; at_ = {k: i for i, k in enumerate(names)}
    loc = {}
    for b in names: loc[b] = (np.linalg.inv(rig.bind[at_[parent[b]]]) if parent[b] else np.eye(4)) @ rig.bind[at_[b]]
    for b in names: nodes.append({'name': b, 'matrix': None, 'children': [at_[c] for c in names if parent[c] == b]})
    from scipy.spatial.transform import Rotation
    for b in names:
        n = nodes[at_[b]]; m = loc[b]; s = np.linalg.norm(m[:3, :3], axis=0); q = Rotation.from_matrix(m[:3, :3] / s).as_quat(); del n['matrix']
        n['translation'] = [float(x) for x in m[:3, 3]]; n['rotation'] = [float(x) for x in q]
        if np.abs(s - 1).max() > 1e-4: n['scale'] = [float(x) for x in s]
        if not n['children']: del n['children']
    skinrec = {'joints': list(range(len(names))), 'skeleton': 0, 'inverseBindMatrices': acc(rig.ibm.transpose(0, 2, 1).astype(np.float32).reshape(len(names), 16), 'MAT4', 5126)}
    texid = {}
    for name, im in images.items():
        if isinstance(im, bytes): data = im
        else:
            q = (quality or {}).get(name, 90); f = io.BytesIO(); Image.fromarray(im).save(f, 'WEBP', quality=q, method=0 if q >= 100 else 6, exact=True, lossless=q >= 100); data = f.getvalue()
        g['images'].append({'name': name, 'mimeType': 'image/webp', 'bufferView': view(data)}); g['textures'].append({'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': len(g['images']) - 1}}}); texid[name] = len(g['textures']) - 1
    g['extensionsUsed'].append('KHR_mesh_quantization'); g['extensionsRequired'] = ['KHR_mesh_quantization']
    if images: g['extensionsUsed'].append('EXT_texture_webp'); g['extensionsRequired'].append('EXT_texture_webp')
    def tex(o):
        if isinstance(o, dict): return {k: tex(v) for k, v in o.items()}
        return {'index': texid[o[1:]]} if isinstance(o, str) and o.startswith('@') else o
    g['materials'] = [tex(m) for m in mats]; mid = {m['name']: i for i, m in enumerate(mats)}
    for m in mats:
        for e in m.get('extensions', {}):
            if e not in g['extensionsUsed']: g['extensionsUsed'].append(e)
    g['meshes'] = []; roots = []
    for pr in prims:
        P = pr['p'].astype(np.float32); j, w = top4(pr['W']); wq = np.round(w * 65535).astype(np.int64); wq[np.arange(len(wq)), wq.argmax(1)] += 65535 - wq.sum(1)
        A = {'POSITION': acc(P, 'VEC3', 5126, 34962, True), 'NORMAL': acc(np.c_[np.round(np.clip(pr['n'], -1, 1) * 127), np.zeros(len(P))].astype(np.int8), 'VEC3', 5120, 34962, norm=True), 'TEXCOORD_0': acc(np.round(pr['uv'] * 65535).astype(np.uint16), 'VEC2', 5123, 34962, norm=True) if 0 <= pr['uv'].min() and pr['uv'].max() <= 1 else acc(pr['uv'].astype(np.float32), 'VEC2', 5126, 34962),
             'JOINTS_0': acc(j.astype(np.uint8), 'VEC4', 5121, 34962), 'WEIGHTS_0': acc(wq.astype(np.uint16), 'VEC4', 5123, 34962, norm=True)}
        ix = pr['idx'].astype(np.uint16 if len(P) < 65535 else np.uint32).reshape(-1, 1); rec = {'attributes': A, 'indices': acc(ix, 'SCALAR', 5123 if len(P) < 65535 else 5125, 34963), 'material': mid[pr['mat']]}
        me = {'name': pr['name'], 'primitives': [rec]}
        if pr.get('targets'):
            rec['targets'] = []; me['extras'] = {'targetNames': list(pr['targets'])}; me['weights'] = [0] * len(pr['targets'])
            for dp in pr['targets'].values():
                dp = np.round(np.clip(dp, -1, 1) * 32767).astype(np.int16); hit = np.flatnonzero(np.abs(dp).max(1) > 1)
                if len(hit) == 0: hit = np.array([0])
                a = {'componentType': 5122, 'normalized': True, 'count': len(P), 'type': 'VEC3', 'min': [int(min(0, x)) for x in dp.min(0)], 'max': [int(max(0, x)) for x in dp.max(0)],
                     'sparse': {'count': len(hit), 'indices': {'bufferView': view(hit.astype(np.uint16).tobytes()), 'componentType': 5123}, 'values': {'bufferView': view(dp[hit].tobytes())}}}
                accs.append(a); rec['targets'].append({'POSITION': len(accs) - 1})
        g['meshes'].append(me); roots.append(len(nodes)); nodes.append({'name': pr['name'], 'mesh': len(g['meshes']) - 1, 'skin': 0})
    nodes.append({'name': 'Armature', 'children': [0, *roots], **({'scale': [scale] * 3} if scale else {}), **({'extras': extras} if extras else {})})
    g.update(nodes=nodes, skins=[skinrec], scenes=[{'nodes': [len(nodes) - 1]}], scene=0, accessors=accs, bufferViews=views)
    pad = (-off) % 4; bufs.append(b'\0' * pad); off += pad; g['buffers'] = [{'byteLength': off}]
    if not g['extensionsUsed']: del g['extensionsUsed']
    js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4); blob = b''.join(bufs)
    open(path, 'wb').write(b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(blob)) + b'BIN\0' + blob)
    return sum(len(p['idx']) for p in prims)
