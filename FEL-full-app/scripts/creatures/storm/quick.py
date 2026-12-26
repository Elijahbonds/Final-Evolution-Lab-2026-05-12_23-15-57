# quick.py: a drawing-table look at a body in a second or two, one core, no Blender: z-buffer, storm light, a shadow, darkened creases.
import numpy as np
from numba import njit
from look import MAT, lin
from water import wetness
@njit(fastmath=True)
def raster(S, F, Z, I, B, Q, now):
    H, Wd = Z.shape
    for f in range(len(F)):
        a, b, c = S[F[f, 0]], S[F[f, 1]], S[F[f, 2]]; ar = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(ar) < 1e-12: continue
        for y in range(max(int(min(a[1], b[1], c[1])), 0), min(int(max(a[1], b[1], c[1])) + 2, H)):
            for x in range(max(int(min(a[0], b[0], c[0])), 0), min(int(max(a[0], b[0], c[0])) + 2, Wd)):
                u = ((b[0] - x) * (c[1] - y) - (c[0] - x) * (b[1] - y)) / ar; v = ((c[0] - x) * (a[1] - y) - (a[0] - x) * (c[1] - y)) / ar; w = 1 - u - v
                if u < -1e-6 or v < -1e-6 or w < -1e-6: continue
                z = u * a[2] + v * b[2] + w * c[2]
                if z < Z[y, x]:
                    if len(Q):
                        q = u * Q[F[f, 0]] + v * Q[F[f, 1]] + w * Q[F[f, 2]]
                        if Q[F[f, 0], 2] >= 0 and wetness(q[0], q[1], q[2], now)[0] < 0: continue
                    Z[y, x] = z; I[y, x] = f; B[y, x, 0] = u; B[y, x, 1] = v; B[y, x, 2] = w
def normals(V, F):
    n = np.zeros_like(V); g = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    for k in range(3): np.add.at(n, F[:, k], g)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
def view_m(eye, to):
    f = np.array(to, float) - eye; f /= np.linalg.norm(f); r = np.cross(f, (0, 1., 0)); r /= np.linalg.norm(r); return np.array([r, np.cross(r, f), f])
def tris(F): F = np.asarray(F); return np.concatenate([F[:, :3], F[:, [0, 2, 3]]]) if F.shape[1] == 4 else F
def pack(M):
    """[(material, V, F)] to one mesh with a colour, gloss and glow a point."""
    V = []; F = []; C = []; X = []; o = 0; N = []
    for mat, v, f in M:
        f = tris(f); c, r, me, g = MAT[mat]; V.append(v); F.append(f + o); o += len(v); C.append(np.tile(lin(c), (len(v), 1))); X.append(np.tile([r, g, me], (len(v), 1))); N.append(normals(v, f))
    return np.vstack(V), np.vstack(F), np.vstack(N), np.vstack(C), np.vstack(X)
def sculpt(mod, h):
    """The whole high sculpt, painted, as one mesh for shot(): what the bake will read."""
    import stuff, water
    P = mod.parts(); pk = stuff.packed(P); V = []; F = []; W = []; o = 0
    for i, p in enumerate(P): v, f = stuff.high(p, h * (.5 if p.mat in ('rim', 'eye', 'iron', 'leaf', 'flower') else 1)); f = tris(f); V.append(v); F.append(f + o); W.append(np.full(len(v), i)); o += len(v)
    V, F, W = np.vstack(V), np.vstack(F), np.concatenate(W); K = np.array([stuff.KIND[p.mat] for p in P]); S = np.array([stuff.seed_of(p) for p in P]); T = np.array([p.kw.get('tint', 0.) for p in P]); N = stuff.grads(V, W, K, S, *pk[:4], .003)
    O, A = stuff.shade(V, N, W, K, S, T, *pk, np.array([*mod.BALLC, .3]) if hasattr(mod, 'BALLC') else np.zeros(4), np.array(getattr(mod, 'EYES', np.zeros((0, 3))), float)); v, f, q, c, k = mod.flows(P); o2 = water.wet(q); print('water', len(f))
    return np.vstack([V, v]), np.vstack([F, f + len(V)]), np.vstack([N, normals(v, f)]), np.vstack([O[:, :3], o2[:, :3]]), np.vstack([np.c_[O[:, 3], np.zeros(len(O)), O[:, 4]], np.c_[o2[:, 3], np.zeros(len(o2)), o2[:, 4]]]), np.vstack([O[:, 5:], o2[:, 5:]]), np.r_[A, np.ones(len(o2))], np.vstack([np.full((len(V), 3), -1.), q])
def baked(stem, V=None, N=None):
    """A built body (build.py's .npz and maps) for shot(): the maps are read a pixel at a time."""
    from PIL import Image
    z = np.load(stem + '.npz'); V = z['V'] if V is None else V; N = z['N'] if N is None else N; Q = np.where(z['wet'][:, None] > 0, z['Q'], -1.); im = {n: np.asarray(Image.open(f'{stem}.{n}.png').convert('RGB')).astype(float) / 255 for n in ('color', 'normal', 'orm', 'glow')}; o = np.zeros((len(V), 3))
    return V, z['F'], N, o, o, o.copy(), np.ones(len(V)), Q, z['U'], im
def shot(P, eye, to=(0, 1.6, 0), w=420, h=520, fov=24, bg=(.16, .18, .21), key=(.45, .8, .5), mask=False, ss=2, now=0.):
    V, F, N, C, X = P[:5]; Q = P[7] if len(P) > 7 else np.zeros((0, 3)); E, A = (P[5], P[6]) if len(P) > 5 else (None, None); w *= ss; h *= ss; eye = np.array(eye, float); M = view_m(eye, to); q = (V - eye) @ M.T; s = h / 2 / np.tan(np.radians(fov / 2))
    S = np.c_[w / 2 + s * q[:, 0] / q[:, 2], h / 2 - s * q[:, 1] / q[:, 2], q[:, 2]]; Z = np.full((h, w), 1e9); I = np.full((h, w), -1, np.int64); B = np.zeros((h, w, 3)); raster(S, F, Z, I, B, Q, now)
    hit = I >= 0
    if mask: return hit
    # the shadow: the same drawing from the light
    L = np.array(key, float); L /= np.linalg.norm(L); ML = view_m(L * 20, (0, 0, 0)); qs = V @ ML.T; sc = 512 / 4.4; T = np.c_[256 + qs[:, 0] * sc, 256 - (qs[:, 1] - ML[1] @ np.array((0, 1.6, 0))) * sc, qs[:, 2]]; ZL = np.full((512, 512), 1e9); raster(T, F, ZL, np.full((512, 512), -1, np.int64), np.zeros((512, 512, 3)), Q, now)
    fi = F[I[hit]]; b = B[hit][:, :, None]; mix = lambda A: (A[fi] * b).sum(1); p = mix(V); n = mix(N); n /= np.linalg.norm(n, axis=1, keepdims=True); c = mix(C); x = mix(X); em = None if E is None else mix(E)
    if len(P) > 8:
        U, im = P[8], P[9]; uv = mix(U); sz = im['color'].shape[0]; px = np.clip((uv * sz).astype(int), 0, sz - 1); T = lambda k: im[k][px[:, 1], px[:, 0]]; un = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); c = un(T('color')); r = T('orm'); x = np.c_[r[:, 1], np.zeros(len(r)), r[:, 2]]; em = un(T('glow')); bao = r[:, 0]
        a, e1, e2 = V[fi[:, 0]], V[fi[:, 1]] - V[fi[:, 0]], V[fi[:, 2]] - V[fi[:, 0]]; d1, d2 = U[fi[:, 1]] - U[fi[:, 0]], U[fi[:, 2]] - U[fi[:, 0]]; det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; fn = np.cross(e1, e2); fn /= np.maximum((fn ** 2).sum(1, keepdims=True), 1e-18); g1, g2 = np.cross(e2, fn), np.cross(fn, e1); s3 = 1.
        gu, gv = g1 * d1[:, :1] + g2 * d2[:, :1], -(g1 * d1[:, 1:] + g2 * d2[:, 1:]); Tn = gu - n * (gu * n).sum(1, keepdims=True); Bn = gv - n * (gv * n).sum(1, keepdims=True); k = 1 / np.maximum(np.maximum(np.linalg.norm(Tn, axis=1), np.linalg.norm(Bn, axis=1)), 1e-12)[:, None]; t = T('normal') * 2 - 1; n = Tn * k * t[:, :1] + Bn * k * t[:, 1:2] + n * t[:, 2:]; n /= np.linalg.norm(n, axis=1, keepdims=True)
    if len(Q):
        import water
        iw = Q[fi[:, 0], 2] >= 0; o = water.wet(mix(Q)[iw], now); c[iw] = o[:, :3]; x[iw, 0] = o[:, 3]; em[iw] = o[:, 5:]; bk = (n * (eye - p)).sum(1) < 0; n[bk & iw] *= -1
    v = eye - p; v /= np.linalg.norm(v, axis=1, keepdims=True)
    t = p @ ML.T; ty = np.clip((256 - (t[:, 1] - ML[1] @ np.array((0, 1.6, 0))) * sc).astype(int), 0, 511); tx = np.clip((256 + t[:, 0] * sc).astype(int), 0, 511); lit = np.mean([(t[:, 2] < ZL[np.clip(ty + a, 0, 511), np.clip(tx + e, 0, 511)] + .06) for a in (-1, 0, 1) for e in (-1, 0, 1)], axis=0)
    ao = np.ones((h, w)); Zf = np.where(hit, Z, 1e3); rng = np.random.default_rng(1)
    for rr in (6, 14, 28):
        for a in np.linspace(0, 2 * np.pi, 8, endpoint=False) + rr:
            dy, dx = int(np.sin(a) * rr * ss / 2), int(np.cos(a) * rr * ss / 2); d = Zf - np.roll(np.roll(Zf, dy, 0), dx, 1); m = rr * ss / 2 / s * 9.5; ao -= np.clip(d / m - .15, 0, 1) * np.clip(3 - d / m, 0, 1) / 34
    ao = np.clip(ao[hit], .15, 1)[:, None]; ao = ao if A is None else np.minimum(ao * 1.15, 1) * (mix(A[:, None]) if len(P) <= 8 else bao[:, None]); nl = np.clip(n @ L, 0, 1) * lit; hv = L + v; hv /= np.linalg.norm(hv, axis=1, keepdims=True); gl = 2 ** (10 * (1 - x[:, 0]) + 1); spec = np.clip((n * hv).sum(1), 0, 1) ** gl * lit * (gl + 8) / 40 * .25; fr = (1 - np.clip((n * v).sum(1), 0, 1)) ** 4
    sky = np.array([.34, .40, .48]) * (.55 + .45 * n[:, 1:2]) + np.array([.12, .11, .10]) * (.5 - .5 * n[:, 1:2]); refl = np.where((2 * (n * v).sum(1) * n[:, 1] - v[:, 1])[:, None] > 0, .55, .12) * np.array([.8, .9, 1.])
    col = c * (sky * ao + np.array([1.5, 1.45, 1.35]) * nl[:, None]) + (spec + 0)[:, None] + refl * (.04 + fr * .5)[:, None] * (1 - x[:, 0:1]) * ao; col += c * np.minimum(x[:, 1:2], 1.2) if E is None else em * 1.15
    out = np.tile(np.array(bg), (h, w, 1)); out[hit] = col; out = np.clip(out, 0, 1); out = np.where(out <= .0031308, out * 12.92, 1.055 * out ** (1 / 2.4) - .055); return (out.reshape(h // ss, ss, w // ss, ss, 3).mean((1, 3)) * 255).astype(np.uint8)
