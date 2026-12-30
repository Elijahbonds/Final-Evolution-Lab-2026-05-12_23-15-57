# sdf.py: the sculpting kernel of the storm's bodies. Every form is a signed distance field (metres, +Y up, facing +Z), so the same
# numbers make the blockout, the high sculpt and the bake. numpy + numba only; every noise is seeded (same input, same bytes).
#
# A PRIM is one row of floats: kind, op, k, centre 3, world->local 9, size 3, round, plane offset, plane count, bound, seed, chip, warp, spare.
# A PART is a list of prims joined with smooth minimum (op 0), cut away (op 1) or kept inside (op 2).
import numpy as np
from numba import njit, prange

ELL, BOX, CAP, TOR, CYL, ROCK, PATH, NET, SHEET, CLOTH = range(10)
W = 28

# ── noise ─────────────────────────────────────────────────────────────────────────────────────────────────
@njit(inline='always')
def _h(x, y, z, s):
    n = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    n = ((n ^ (n >> 16)) * 2654435761) & 0xffffffff
    return (n ^ (n >> 15)) & 0xffffffff
@njit(inline='always')
def _g(h, x, y, z):
    h &= 15; u = x if h < 8 else y; v = y if h < 4 else (x if h == 12 or h == 14 else z)
    return (u if h & 1 == 0 else -u) + (v if h & 2 == 0 else -v)
@njit(fastmath=True)
def noise(x, y, z, s):
    """Gradient noise, about -1..1."""
    X, Y, Z = np.floor(x), np.floor(y), np.floor(z); i, j, k = int(X), int(Y), int(Z); x -= X; y -= Y; z -= Z
    u = x * x * x * (x * (x * 6 - 15) + 10); v = y * y * y * (y * (y * 6 - 15) + 10); w = z * z * z * (z * (z * 6 - 15) + 10); r = 0.0
    for a in range(2):
        for b in range(2):
            for c in range(2):
                r += (u if a else 1 - u) * (v if b else 1 - v) * (w if c else 1 - w) * _g(_h(i + a, j + b, k + c, s), x - a, y - b, z - c)
    return r
@njit(fastmath=True)
def fbm(x, y, z, s, o):
    a = 0.5; r = 0.0
    for q in range(o): r += a * noise(x, y, z, s + q); x = x * 2.03 + 1.7; y = y * 2.03 - 3.1; z = z * 2.03 + 5.3; a *= 0.5
    return r
@njit(fastmath=True)
def cell(x, y, z, s):
    """Cellular noise: nearest and second nearest feature point, and the nearest one's id."""
    i, j, k = int(np.floor(x)), int(np.floor(y)), int(np.floor(z)); a = 9.0; b = 9.0; who = 0
    for p in range(i - 1, i + 2):
        for q in range(j - 1, j + 2):
            for r in range(k - 1, k + 2):
                h = _h(p, q, r, s); dx = p + (h & 1023) / 1023 - x; dy = q + ((h >> 10) & 1023) / 1023 - y; dz = r + ((h >> 20) & 1023) / 1023 - z
                d = dx * dx + dy * dy + dz * dz
                if d < a: b = a; a = d; who = h
                elif d < b: b = d
    return np.sqrt(a), np.sqrt(b), who

@njit(inline='always')
def smin(a, b, k):
    if k <= 0: return min(a, b)
    h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25
@njit(inline='always')
def sstep(a, b, x):
    t = min(max((x - a) / (b - a), 0.0), 1.0); return t * t * (3 - 2 * t)

# ── one prim's distance ───────────────────────────────────────────────────────────────────────────────────
@njit(fastmath=True)
def canopy(t, lift):
    """An open umbrella's height along a rib, t 0 the hub, 1 the tip."""
    return .30 * np.sin(min(t, 1.3) * 2.4) + lift * t * t - .40 * t * t * t
@njit(fastmath=True)
def prim(r, T, px, py, pz):
    k = int(r[0]); dx = px - r[3]; dy = py - r[4]; dz = pz - r[5]; sd = int(r[21])
    x = r[6] * dx + r[7] * dy + r[8] * dz; y = r[9] * dx + r[10] * dy + r[11] * dz; z = r[12] * dx + r[13] * dy + r[14] * dz
    sx, sy, sz, rd = r[15], r[16], r[17], r[18]; o, n = int(r[19]), int(r[20]); warp = r[23]
    if warp > 0:                       # a slow warp: no face of a stone is a true plane
        f = 2.3; x += warp * noise(px * f, py * f, pz * f, sd + 11); y += warp * noise(px * f + 9, py * f, pz * f, sd + 12); z += warp * noise(px * f, py * f + 7, pz * f, sd + 13)
    if k == 0:
        q = np.sqrt((x / sx) ** 2 + (y / sy) ** 2 + (z / sz) ** 2); g = np.sqrt((x / sx ** 2) ** 2 + (y / sy ** 2) ** 2 + (z / sz ** 2) ** 2)
        return q * (q - 1) / max(g, 1e-9) if q > 1e-6 else -min(sx, sy, sz)
    if k == 1:
        a = abs(x) - sx + rd; b = abs(y) - sy + rd; c = abs(z) - sz + rd
        return np.sqrt(max(a, 0.) ** 2 + max(b, 0.) ** 2 + max(c, 0.) ** 2) + min(max(a, b, c), 0.0) - rd
    if k == 2:                         # a tapered capsule up its own y: sx the radius at 0, sz at sy
        h = min(max(y / sy, 0.0), 1.0); return np.sqrt(x * x + (y - h * sy) ** 2 + z * z) - (sx + (sz - sx) * h)
    if k == 3:
        q = np.sqrt(x * x + z * z) - sx; return np.sqrt(q * q + y * y) - sy
    if k == 4:
        a = np.sqrt(x * x + z * z) - sx + rd; b = abs(y) - sy + rd
        return min(max(a, b), 0.0) + np.sqrt(max(a, 0.) ** 2 + max(b, 0.) ** 2) - rd
    if k == 5:                         # a cut stone: the smooth greatest of its planes; edges chipped where two faces meet
        d = -9.0; t1 = -9.0; t2 = -9.0
        for i in range(o, o + n):
            v = T[i, 0] * x + T[i, 1] * y + T[i, 2] * z - T[i, 3]
            d = -smin(-d, -v, rd)
            if v > t1: t2 = t1; t1 = v
            elif v > t2: t2 = v
        if r[22] > 0 and d < 0.25:
            e = 1 - sstep(0.0, 0.09, t1 - t2); m = noise(px * 9, py * 9, pz * 9, sd) + 0.6 * noise(px * 21, py * 21, pz * 21, sd + 3)
            d += r[22] * e * sstep(-0.1, 0.75, m)
        return d
    if k == 6:                         # a run along points (x, y, z, radius) in the part's own space
        d = 9.0
        for i in range(o, o + n - 1):
            ax, ay, az, ar = T[i]; bx = T[i + 1, 0] - ax; by = T[i + 1, 1] - ay; bz = T[i + 1, 2] - az; br = T[i + 1, 3] - ar
            h = ((x - ax) * bx + (y - ay) * by + (z - az) * bz) / max(bx * bx + by * by + bz * bz, 1e-9); h = min(max(h, 0.0), 1.0)
            d = min(d, np.sqrt((x - ax - h * bx) ** 2 + (y - ay - h * by) ** 2 + (z - az - h * bz) ** 2) - (ar + h * br))
        return d
    if k == 7:                         # a net of falling water: two crossing sets of ropes on a tapering tube. sx the top radius, sy its length, sz the bottom radius, rd the rope, n the ropes
        h = -y / sy; q = np.sqrt(x * x + z * z); hh = min(max(h, 0.0), 1.0); R = sx + (sz - sx) * hh ** 0.7; th = np.arctan2(x, z) / (2 * np.pi)
        w = rd * (1 - 0.25 * hh); d = 9.0
        for s in (-1.0, 1.0):
            a = n * th + s * hh * r[24]; a -= np.floor(a + 0.5); lat = a * 2 * np.pi * R / n
            sl = r[24] * 2 * np.pi * R / (n * sy); d = smin(d, np.sqrt((q - R) ** 2 + (lat / np.sqrt(1 + sl * sl)) ** 2) - w, 0.02)
        return max(d, y - 0.02, -sy - y)
    if k == 8:                         # a hanging sheet: a box whose thickness runs in strands down its y, frayed at the foot
        st = noise(x * 13, y * 1.1, z * 3, sd) + 0.5 * noise(x * 31, y * 2.0, z * 5, sd + 1); fr = sstep(-sy, -sy * 0.1, -abs(y + sy) + sy * 0.0 + 0) if False else min(max((y + sy) / (2 * sy), 0.0), 1.0)
        t = sz * (0.75 + 0.55 * st) - (1 - fr) ** 3 * sz * (1.1 - 1.6 * st)
        a = abs(x) - sx * (1 + 0.06 * noise(y * 3, 1., 2., sd + 5)); b = abs(y) - sy; c = abs(z) - t
        return max(a, b, c * 0.7)
    if k == 9:                         # a panel of cloth stretched between two ribs that meet at the middle: T two rows (angle, reach, lift, how much of it is left). sy its thickness, sz its sag
        a0, r0, l0, k0 = T[o]; a1, r1, l1, k1 = T[o + 1]; an = np.arctan2(x, z); u = (an - a0 + 3 * np.pi) % (2 * np.pi) - np.pi; u /= (a1 - a0); q = np.sqrt(x * x + z * z); v = min(max(u, 0.0), 1.0); arc = 4 * v * (1 - v); R = r0 + (r1 - r0) * v; t = q / R; left = k0 + (k1 - k0) * v
        lim = R * (1 - .20 * arc) * left + (.10 + .16 * (1 - left)) * noise(an * 6, 1.0, 2.0, sd) + (1 - left) * .35 * noise(an * 15, 3.0, 2.0, sd + 1)
        h = canopy(t, l0 + (l1 - l0) * v) - sz * arc * t * (1 + .25 * np.sin(t * 9 + sd)); return max((abs(y - h) - sy * (1 - .35 * min(t, 1.0))) * .62, q - lim, (abs(u - .5) - .5) * abs(a1 - a0) * max(q, .02))
    return 9.0

@njit(fastmath=True)
def part_d(R, T, x, y, z):
    d = 9.0
    for i in range(len(R)):
        r = R[i]; op = int(r[1])
        if op == 0:
            far = np.sqrt((x - r[3]) ** 2 + (y - r[4]) ** 2 + (z - r[5]) ** 2) - r[25]
            if far > d + r[2]: continue
            if far > 0.6: d = min(d, far); continue
        v = prim(r, T, x, y, z)
        if op == 0: d = smin(d, v, r[2])
        elif op == 1: d = -smin(-d, v, r[2])
        else: d = -smin(-d, -v, r[2])
    return d
@njit(parallel=True, fastmath=True)
def grid(R, T, lo, h, n):
    G = np.empty((n[0], n[1], n[2]), np.float32)
    for i in prange(n[0]):
        for j in range(n[1]):
            for k in range(n[2]): G[i, j, k] = part_d(R, T, lo[0] + i * h, lo[1] + j * h, lo[2] + k * h)
    return G
@njit(parallel=True, fastmath=True)
def at(R, T, P):
    o = np.empty(len(P))
    for i in prange(len(P)): o[i] = part_d(R, T, P[i, 0], P[i, 1], P[i, 2])
    return o

# ── a field to a mesh (surface nets: even quads, no slivers) ──────────────────────────────────────────────
@njit
def nets(G):
    nx, ny, nz = G.shape; ids = np.full((nx, ny, nz), -1, np.int32); V = []; F = []
    for i in range(nx - 1):
        for j in range(ny - 1):
            for k in range(nz - 1):
                m = 0; a = 0.0; b = 0.0; c = 0.0
                for e in range(12):
                    ax = e >> 2; u = e & 1; v = (e >> 1) & 1
                    p0 = (i, j + u, k + v) if ax == 0 else ((i + u, j, k + v) if ax == 1 else (i + u, j + v, k))
                    p1 = (p0[0] + (ax == 0), p0[1] + (ax == 1), p0[2] + (ax == 2)); g0 = G[p0]; g1 = G[p1]
                    if (g0 < 0) != (g1 < 0):
                        t = g0 / (g0 - g1); a += p0[0] + t * (ax == 0); b += p0[1] + t * (ax == 1); c += p0[2] + t * (ax == 2); m += 1
                if m: ids[i, j, k] = len(V); V.append((a / m, b / m, c / m))
    for i in range(1, nx - 1):
        for j in range(1, ny - 1):
            for k in range(1, nz - 1):
                s = G[i, j, k] < 0
                if s != (G[i + 1, j, k] < 0):
                    q = (ids[i, j - 1, k - 1], ids[i, j, k - 1], ids[i, j, k], ids[i, j - 1, k]); F.append(q if s else (q[3], q[2], q[1], q[0]))
                if s != (G[i, j + 1, k] < 0):
                    q = (ids[i - 1, j, k - 1], ids[i - 1, j, k], ids[i, j, k], ids[i, j, k - 1]); F.append(q if s else (q[3], q[2], q[1], q[0]))
                if s != (G[i, j, k + 1] < 0):
                    q = (ids[i - 1, j - 1, k], ids[i, j - 1, k], ids[i, j, k], ids[i - 1, j, k]); F.append(q if s else (q[3], q[2], q[1], q[0]))
    return V, F

# ── the sculptor's side ───────────────────────────────────────────────────────────────────────────────────
def rot(x=0, y=0, z=0):
    """Degrees, applied z then x then y (roll, pitch, yaw)."""
    x, y, z = np.radians([x, y, z]); cx, sx, cy, sy, cz, sz = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z)
    return np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
class Part:
    def __init__(s, name, mat, bone=None, **kw): s.name = name; s.mat = mat; s.bone = bone or name; s.R = []; s.T = []; s.kw = kw
    def add(s, kind, c, size, R=None, k=0.05, op=0, rd=0.03, T=None, seed=1, chip=0.0, warp=0.0, ex=0.0, count=None):
        R = np.eye(3) if R is None else np.asarray(R, float); r = np.zeros(W); size = np.broadcast_to(np.asarray(size, float), 3)
        r[0] = kind; r[1] = op; r[2] = k; r[3:6] = c; r[6:15] = R.T.ravel(); r[15:18] = size; r[18] = rd; r[21] = seed; r[22] = chip; r[23] = warp; r[24] = ex
        r[19] = len(s.T); r[20] = 0 if T is None else len(T)
        if T is not None: s.T.extend(np.asarray(T, float).tolist())
        if count: r[20] = count
        b = {CAP: size[1] + max(size[0], size[2]), TOR: size[0] + size[1], NET: size[1] + size[0]}.get(kind, float(np.linalg.norm(size)))
        if kind == CLOTH: b = float(np.array(T)[:, 1].max()) * 1.15
        if kind == PATH: b = max(np.linalg.norm(np.array(T)[:, :3], axis=1) + np.array(T)[:, 3])
        r[25] = b * 1.1 + warp + 0.02; s.R.append(r); return s
    def rock(s, c, half, R=None, seed=1, cuts=14, soft=0.035, chip=0.02, warp=0.02, square=0.75, k=0.03, op=0, planes=()):
        """A cut stone: six leaning faces and `cuts` more knocked off its corners. square 1 = a block, 0 = a boulder."""
        g = np.random.default_rng(seed); half = np.asarray(half, float); T = []
        for ax in range(3):
            for sg in (-1, 1):
                n = np.zeros(3); n[ax] = sg; n += g.normal(0, 0.09, 3); n /= np.linalg.norm(n); T.append([*n, half[ax] * g.uniform(0.94, 1.0)])
        for _ in range(cuts):
            n = g.normal(size=3); n /= np.linalg.norm(n); box = np.abs(n) @ half; ell = np.linalg.norm(n * half); T.append([*n, (square * box + (1 - square) * ell) * g.uniform(0.84, 0.99)])
        for p in planes: n = np.array(p[:3], float); T.append([*(n / np.linalg.norm(n)), p[3]])
        return s.add(ROCK, c, half * 1.15, R, k, op, soft, T, seed, chip, warp)
    def path(s, pts, k=0.05, seed=1, warp=0.0, op=0):
        pts = np.asarray(pts, float); c = pts[:, :3].mean(0); q = pts.copy(); q[:, :3] -= c; return s.add(PATH, c, 1, None, k, op, 0, q, seed, 0, warp)
    def grow(s, k, about, shift=(0, 0, 0)):
        """The part `k` times the size about a point, then moved."""
        for r in s.R:
            r[3:6] = about + k * (r[3:6] - about) + shift; r[15:19] *= k; r[25] *= k
            for j in range(int(r[19]), int(r[19]) + int(r[20]) if r[0] in (ROCK, PATH) else 0): s.T[j] = [v * k for v in s.T[j]] if r[0] == PATH else [*s.T[j][:3], s.T[j][3] * k]
        return s
    def arr(s): return np.array(s.R), np.array(s.T if s.T else [[0, 1, 0, 0]], float)
    def bounds(s):
        R = np.array([r for r in s.R if r[1] == 0]); return (R[:, 3:6] - R[:, 25:26]).min(0), (R[:, 3:6] + R[:, 25:26]).max(0)
    def d(s, P): R, T = s.arr(); return at(R, T, np.asarray(P, float))
    def mesh(s, h=0.02):
        R, T = s.arr(); lo, hi = s.bounds(); lo = lo - 2 * h; n = np.ceil((hi - lo) / h).astype(np.int64) + 3
        H = h * 4; m = np.ceil((hi - lo) / H).astype(np.int64) + 3; G = grid(R, T, lo, H, m); near = np.argwhere(np.abs(G) < H * 2.2)      # a coarse look first: the empty half of the box is not worth a fine grid
        if len(near): a = lo + (near.min(0) - 1) * H; b = lo + (near.max(0) + 1) * H; lo = a; n = np.ceil((b - a) / h).astype(np.int64) + 1
        V, F = nets(grid(R, T, lo, h, n))
        if not len(V): return np.zeros((0, 3)), np.zeros((0, 4), int)
        return np.array(V) * h + lo, np.array(F)
def smooth_path(pts, n=8):
    """Catmull-Rom through (x, y, z, r) points."""
    p = np.asarray(pts, float); p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); o = []
    for i in range(1, len(p) - 2):
        for t in np.linspace(0, 1, n, endpoint=False):
            a, b, c, d = p[i - 1:i + 3]; o.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.vstack([o, p[-2]])
