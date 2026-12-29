# The clean-up itself, on numbers (docs/CLEAN-CLIPS.md). Same input, same output: no randomness, no hand steps. Used by clean.py inside Blender.
# Axes: the body's own, +x its left, +y up, +z front. Turns are x, y, z, w. Lengths in metres.
import json, os, re
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
FPS = 60
# THE LIMITS (the same numbers as scripts/mocap/clip-checks.mts)
POP, POP_MED, POP_NEAR = 600., 3.5, 3.          # a hard pop: this many degrees a second in one frame, over the frames round it, over 3 frames away
ELBOW_MIN, KNEE_MIN = 58., 40.                  # an elbow or knee folded tighter goes through the arm or the thigh
TOE_REST, ANKLE_REST = .022, .068               # both bodies at rest
SHOE_TIP = .055
UP = np.array([0., 1., 0.])

# ── turns ──
def mul(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw*bx + ax*bw + ay*bz - az*by, aw*by - ax*bz + ay*bw + az*bx, aw*bz + ax*by - ay*bx + az*bw, aw*bw - ax*bx - ay*by - az*bz], -1)
def inv(q): return q * np.array([-1., -1., -1., 1.])
def rot(q, v): u, w = q[..., :3], q[..., 3:]; t = 2*np.cross(u, v); return v + w*t + np.cross(u, t)
def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def axis(a, ang): ang = np.asarray(ang)[..., None]; return np.concatenate([unit(a) * np.sin(ang/2), np.cos(ang/2)], -1)
def between(a, b):
    a, b = unit(a), unit(b); return unit(np.concatenate([np.cross(a, b), 1 + (a*b).sum(-1, keepdims=True)], -1))
def slerp(a, b, t):
    t = np.asarray(t); t = t[..., None] if t.ndim else t; d = (a*b).sum(-1, keepdims=True); b = np.where(d < 0, -b, b); d = np.clip(np.abs(d), 0, 1); o = np.arccos(d); s = np.sin(o)
    small = s < 1e-5; s = np.where(small, 1, s); return unit(np.where(small, a + (b - a)*t, (np.sin((1 - t)*o)*a + np.sin(t*o)*b) / s))
def deg(a, b): return np.degrees(2*np.arccos(np.clip(np.abs((a*b).sum(-1)), 0, 1)))
def steady(q):
    q = q.copy()
    for f in range(1, len(q)): s = (q[f]*q[f - 1]).sum(-1) < 0; q[f][s] *= -1
    return q
def smooth01(x): x = np.clip(x, 0, 1); return x*x*(3 - 2*x)

class Rig:
    def __init__(s, d):
        s.names, s.par = d['bones'], d['parent']; s.p0, s.q0 = np.array(d['bindP']), unit(np.array(d['bindQ'])); s.i = {n: k for k, n in enumerate(s.names)}
        s.W0, s.P0 = s.fk(s.q0[None], s.p0[None, 0]); s.W0, s.P0 = s.W0[0], s.P0[0]
    def fk(s, L, H):
        W, P = [], []
        for k in range(len(s.names)):
            p = s.par[k]
            if p < 0: W.append(L[:, k]); P.append(H)
            else: W.append(mul(W[p], L[:, k])); P.append(P[p] + rot(W[p], np.broadcast_to(s.p0[k], H.shape)))
        return np.stack(W, 1), np.stack(P, 1)
    def local(s, W): return steady(unit(np.stack([W[:, k] if s.par[k] < 0 else mul(inv(W[:, s.par[k]]), W[:, k]) for k in range(len(s.names))], 1)))
    def bend(s, P, a, b, c): u, v = P[:, s.i[a]] - P[:, s.i[b]], P[:, s.i[c]] - P[:, s.i[b]]; return np.degrees(np.arccos(np.clip((unit(u)*unit(v)).sum(-1), -1, 1)))
    def under(s, k):  # every bone below k, k included
        out = [k]
        for j in range(k + 1, len(s.names)):
            if s.par[j] in out: out.append(j)
        return out

# ── a hard pop, as the game's own meter counts it ──
def pops(L, loop, k0=1.):
    n = len(L) - 1; v = deg(L[1:], L[:-1]) * FPS; out = np.zeros_like(v, bool); at = (lambda i: v[i % n]) if loop else (lambda i: v[i] if 0 <= i < n else None)
    for i in range(n):
        if not loop and (i < 3 or i >= n - 3): continue
        hot = v[i] >= POP*k0
        if not hot.any(): continue
        near = [x for x in (at(i + d) for d in range(-6, 7) if d) if x is not None]; med = np.maximum(1, np.sort(near, 0)[len(near)//2])
        out[i] = hot & (v[i] >= POP_MED*k0*med) & (v[i] >= POP_NEAR*k0*np.maximum(1, np.maximum(at(i - 3), at(i + 3))))
    return out, v
def ease_pops(L, loop, cap=None):
    """Only the frames round a pop move: the bone's path there is averaged with the frames either side, evenly, so nothing gets late. With `cap` (degrees a second,
    a number a bone): also the frames where a bone turns faster than that, the ends of the clip included."""
    n = len(L) - 1; L = steady(L); R = 6
    for w in (1.2, 1.8, 2.5, 3.3, 3.3, 3.3):
        hit, v = pops(L, loop, .8); hit = hit | (v > cap) if cap is not None else hit
        if not hit.any(): break
        src = L.copy()
        for b in np.where(hit.any(0))[0]:
            wt = np.zeros(n + 1)
            for p in np.where(hit[:, b])[0]:
                for d in range(-R, R + 1):
                    k = p + d + (1 if d <= 0 else 0); k = k % n if loop else k
                    if 0 <= k <= n and (loop or 0 < k < n): wt[k] = max(wt[k], min(1, (1 - abs(d)/(R + 1))*1.6))
            for k in np.where(wt > 0)[0]:
                r = int(np.ceil(w*2.5)); idx = np.arange(k - r, k + r + 1); idx = idx % n if loop else np.clip(idx, 0, n); q = src[idx, b]; q = q*np.where((q*src[k, b]).sum(-1, keepdims=True) < 0, -1, 1)
                g = np.exp(-.5*((np.arange(-r, r + 1))/w)**2)[:, None]; L[k, b] = slerp(src[k, b], unit((q*g).sum(0)), wt[k])
            if loop: L[n, b] = L[0, b]
        L = steady(L)
    return L

def close_chain(W, P, rig, a, b, c, target, open_min=0., tail=()):
    """Two-bone reach: bone `a` and `b` turn so joint `c` lands on `target`, the elbow or knee kept on its own side; everything past `c` keeps its turn."""
    ia, ib, ic = rig.i[a], rig.i[b], rig.i[c]; A, K, C = P[:, ia], P[:, ib], P[:, ic]; l1, l2 = np.linalg.norm(K - A, axis=-1), np.linalg.norm(C - K, axis=-1)
    to = target - A; D = np.linalg.norm(to, axis=-1); dr = unit(to); least = np.sqrt(l1**2 + l2**2 - 2*l1*l2*np.cos(np.radians(open_min))) if open_min else np.zeros_like(l1); D2 = np.clip(D, least, (l1 + l2)*.9990)
    side = (K - A) - dr*((K - A)*dr).sum(-1, keepdims=True); ln = np.linalg.norm(side, axis=-1)
    for f in range(1, len(side)):                       # a nearly straight limb has no side of its own: it keeps the last one
        if ln[f] < .03: side[f] = side[f]*(ln[f]/.03) + unit(side[f - 1])*(.03 - ln[f])
    if b in ('LeftLeg', 'RightLeg'):                    # a knee has one way to go: a leg that was straight, or a hair past it, bends to the front
        left = rot(mul(W[:, rig.i['Hips']], np.broadcast_to(inv(rig.W0[rig.i['Hips']]), W[:, 0].shape)), np.broadcast_to([1., 0, 0], dr.shape)); hinge = np.cross(dr, left); sure = smooth01((np.linalg.norm(hinge, axis=-1) - .4)/.3)*smooth01((.14 - ln)/.06); hinge = unit(hinge); u = unit(side)     # (not for a leg out to the side, nor for one folded well: its knee is where it is meant to be)
        w = (sure*np.maximum(smooth01((.25 - (u*hinge).sum(-1))/.5), smooth01((.03 - ln)/.03)))[:, None]; side = u*(1 - w) + hinge*w
    side = unit(side - dr*(side*dr).sum(-1, keepdims=True)); al = (l1**2 + D2**2 - l2**2)/(2*D2); out = np.sqrt(np.maximum(0, l1**2 - al**2))
    K2 = A + dr*al[:, None] + side*out[:, None]; C2 = A + dr*D2[:, None]; W = W.copy(); W[:, ia] = mul(between(K - A, K2 - A), W[:, ia]); W[:, ib] = mul(between(C - K, C2 - K2), W[:, ib]); return W

# ── the parts ──
def share_spine(W, P, rig, keyed, H):
    """One spine joint did all the bending in most clips. The chest keeps its turn; the three joints share the way there, and the shoulder blades
    rise with a raised arm. The hands stay where they were."""
    I = rig.i; hands = {s: P[:, I[s + 'Hand']].copy() for s in ('Left', 'Right')}; stretch = {s: rig.bend(P, s + 'Arm', s + 'ForeArm', s + 'Hand') for s in ('Left', 'Right')}; D = lambda b: mul(W[:, I[b]], np.broadcast_to(inv(rig.W0[I[b]]), W[:, 0].shape)); W = W.copy(); did = []
    if 'Spine' in keyed and 'Spine1' not in keyed and 'Spine2' not in keyed:
        dh, ds = D('Hips'), D('Spine')
        for b, t in (('Spine', .38), ('Spine1', .72)): W[:, I[b]] = mul(slerp(dh, ds, t), np.broadcast_to(rig.W0[I[b]], W[:, 0].shape))
        did += ['Spine1', 'Spine2']
    for s in ('Left', 'Right'):
        if s + 'Shoulder' in keyed or s + 'Arm' not in keyed: continue
        _, P = rig.fk(rig.local(W), H); arm = unit(P[:, I[s + 'Hand']] - P[:, I[s + 'Arm']]); chest = D('Spine2'); up, fr, sd = rot(chest, np.broadcast_to(UP, arm.shape)), rot(chest, np.broadcast_to([0., 0, 1], arm.shape)), rot(chest, np.broadcast_to([1. if s == 'Left' else -1., 0, 0], arm.shape))
        lift = smooth01(((arm*up).sum(-1) + .15)/1.1)*np.radians(20); fwd = smooth01((arm*fr).sum(-1))*np.radians(9)
        q = mul(axis(np.cross(sd, up), lift), axis(np.cross(sd, fr), fwd)); W[:, I[s + 'Shoulder']] = mul(q, W[:, I[s + 'Shoulder']]); did.append(s + 'Shoulder')
    if did:
        for s in ('Left', 'Right'):
            if s + 'Arm' in keyed:
                w = smooth01((stretch[s] - 145)/25)[:, None]; _, P = rig.fk(rig.local(W), H); hands[s] = hands[s]*(1 - w) + P[:, I[s + 'Hand']]*w        # an arm at full reach stays straight: the lifted shoulder takes the hand with it
                W = close_chain(W, P, rig, s + 'Arm', s + 'ForeArm', s + 'Hand', hands[s])
    return W, did

def open_elbows(W, rig, H, keyed):
    for s in ('Left', 'Right'):
        if s + 'ForeArm' not in keyed: continue
        _, P = rig.fk(rig.local(W), H); f = rig.bend(P, s + 'Arm', s + 'ForeArm', s + 'Hand')
        if f.min() >= ELBOW_MIN: continue
        # below the limit plus 25 degrees the fold is eased onto the limit, so the arm never stops dead at it
        soft = 25.; x = f; y = np.where(x < ELBOW_MIN + soft, ELBOW_MIN + soft*np.exp((x - ELBOW_MIN - soft)/soft), x); A, K, C = (P[:, rig.i[s + n]] for n in ('Arm', 'ForeArm', 'Hand')); l1, l2 = np.linalg.norm(K - A, axis=-1), np.linalg.norm(C - K, axis=-1)
        D = np.sqrt(l1**2 + l2**2 - 2*l1*l2*np.cos(np.radians(y))); W = close_chain(W, P, rig, s + 'Arm', s + 'ForeArm', s + 'Hand', A + unit(C - A)*D[:, None])
    return W

# THE TORSO, measured on both bodies with the jersey on: an upright oval round the
# chest, 15.5 cm to each side, 14.7 cm in front of the spine line and 8.7 behind. An arm bone's middle stays an arm's thickness outside it.
CHEST_A, CHEST_B, CHEST_Z, ARM_R = .155, .117, .030, .030
CHEST_Y = (.90, .96, 1.31, 1.40)                                                       # it fades in over the hips and out under the shoulder joint
def in_chest(W, P, rig, s, A=None, K=None, C=None):
    """How deep (metres) the arm's bones go into the torso, per frame: the lower half of the upper arm, the elbow, the forearm."""
    I = rig.i; A, K, C = (P[:, I[s + n]] if v is None else v for n, v in (('Arm', A), ('ForeArm', K), ('Hand', C))); q = inv(mul(W[:, I['Spine2']], np.broadcast_to(inv(rig.W0[I['Spine2']]), W[:, 0].shape))); out = np.zeros(A.shape[:-1]); o = P[:, I['Spine2']]
    if A.ndim < K.ndim: A, q, o = A[None], q[None], o[None]
    if C.ndim < K.ndim: C = C[None]
    out = np.zeros(K.shape[:-1])
    for a, b, t in ((A, K, .5), (A, K, .65), (A, K, .8), (A, K, 1.), (K, C, .15), (K, C, .35), (K, C, .6), (K, C, .85)):
        p = rot(np.broadcast_to(q, K.shape[:-1] + (4,)), a + (b - a)*t - o) + rig.P0[I['Spine2']]; y0, y1, y2, y3 = CHEST_Y; w = np.clip((p[..., 1] - y0)/(y1 - y0), 0, 1)*np.clip((y3 - p[..., 1])/(y3 - y2), 0, 1)
        r = np.hypot(p[..., 0]/(CHEST_A + ARM_R), (p[..., 2] - CHEST_Z)/(CHEST_B + ARM_R)); out = np.maximum(out, (1 - r)*(CHEST_B + ARM_R)*w)
    return out
def even(x, loop, r=5):
    """Never less than asked, and no steps: the highest value near each frame, smoothed."""
    md = 'wrap' if loop else 'edge'; X = np.pad(x[:-1] if loop else x, 2*r, mode=md); mx = np.array([X[i - r:i + r + 1].max() for i in range(r, len(X) - r)]); g = np.exp(-.5*(np.arange(-r, r + 1)/(r/2.2))**2); y = np.convolve(mx, g/g.sum(), 'valid'); return np.append(y, y[0]) if loop else y
def clear_arms(W, rig, H, keyed, loop, room=.008):
    """An arm that goes through the chest: the elbow swings out round the line from shoulder to hand, the hand where it was; what is left over opens the whole arm."""
    did = {}; _, P = rig.fk(rig.local(W), H); both = np.mean(np.linalg.norm(P[:, rig.i['LeftHand']] - P[:, rig.i['RightHand']], axis=-1) < .30) > .3; most = 80. if both else 26.   # two hands on a ball stay on it: the elbows do it all
    for s, m in (('Left', 1.), ('Right', -1.)):
        if s + 'Arm' not in keyed: continue
        I = rig.i; _, P = rig.fk(rig.local(W), H); deep = in_chest(W, P, rig, s)
        if deep.max() <= room: continue
        N = len(W); A, K, C = (P[:, I[s + n]] for n in ('Arm', 'ForeArm', 'Hand')); ax = unit(C - A); chest = mul(W[:, I['Spine2']], np.broadcast_to(inv(rig.W0[I['Spine2']]), (N, 4))); outw = rot(chest, np.broadcast_to([m, .25, 0.], (N, 3)))
        elbow = K - A - ax*((K - A)*ax).sum(-1, keepdims=True); sg = np.sign((np.cross(ax, elbow)*outw).sum(-1)); sg = np.where(sg == 0, 1, sg); G = np.radians(np.arange(0, most + 1, 2.))
        lim = np.arccos(np.clip((unit(elbow)*unit(outw - ax*(outw*ax).sum(-1, keepdims=True))).sum(-1), -1, 1)); ang = np.minimum(G[:, None], lim)*sg                        # never past straight out
        Q = axis(np.broadcast_to(ax, (len(G), N, 3)), ang); Ks = A + rot(Q, np.broadcast_to(K - A, (len(G), N, 3))); d = in_chest(W, P, rig, s, A, Ks, C); ok = d <= room; pick = np.where(ok.any(0), ok.argmax(0), d.argmin(0))
        sw = even(np.abs(ang[pick, np.arange(N)]), loop); sgn = sg.copy(); q = axis(ax, np.minimum(sw, lim)*sgn); hand = W[:, I[s + 'Hand']].copy()
        for b in ('Arm', 'ForeArm'): W[:, I[s + b]] = mul(q, W[:, I[s + b]])
        _, P = rig.fk(rig.local(W), H); left = in_chest(W, P, rig, s)
        if left.max() > room:                                                          # the hand itself is too close: open the arm from the shoulder, as little as it takes
            fr = rot(chest, np.broadcast_to([0., 0, 1.], (N, 3))); G = np.radians(np.arange(0, 41, 2.)); A, K, C = (P[:, I[s + n]] for n in ('Arm', 'ForeArm', 'Hand')); best = None
            for axs in (fr*m, rot(chest, np.broadcast_to([0., m, 0], (N, 3))), -rot(chest, np.broadcast_to([0., m, 0], (N, 3)))):
                Q = axis(np.broadcast_to(axs, (len(G), N, 3)), np.broadcast_to(G[:, None], (len(G), N))); d = in_chest(W, P, rig, s, A, A + rot(Q, np.broadcast_to(K - A, Q.shape[:-1] + (3,))), A + rot(Q, np.broadcast_to(C - A, Q.shape[:-1] + (3,)))); ok = d <= room; g = G[np.where(ok.any(0), ok.argmax(0), d.argmin(0))]; cost = g.sum() + 40*np.maximum(0, d.min(0) - room).sum()
                if best is None or cost < best[0]: best = (cost, axs, g)
            q = axis(best[1], even(best[2], loop))
            for b in ('Arm', 'ForeArm'): W[:, I[s + b]] = mul(q, W[:, I[s + b]])
        W[:, I[s + 'Hand']] = hand; did[s] = round(float(np.degrees(sw.max())))
    return W, did

# ── the shoulder's own limit (lane/motion-3v3-2) ──
SHOULDER_TWIST = 94.                            # past this many degrees about its own length, against the chest, an upper arm wrings the sleeve; a real one stops near 100
def shoulder_twist(W, rig, s):
    """The upper arm's turn about its own length against the chest, from how it hangs in the rest pose, -180 to 180, per frame."""
    I = rig.i; c, a = I['Spine2'], I[s + 'Arm']; r = mul(np.broadcast_to(inv(mul(inv(rig.W0[c]), rig.W0[a])), W[..., a, :].shape), mul(inv(W[..., c, :]), W[..., a, :])); g = np.where(r[..., 3] < 0, -1, 1)
    return (np.degrees(2*np.arctan2(g*(r[..., :3] @ unit(rig.p0[I[s + 'ForeArm']])), g*r[..., 3])) + 180) % 360 - 180
def ease_shoulder(W, rig, H, s, step=5.):
    """An upper arm wrung past what a shoulder has: the elbow goes round the line from shoulder to wrist to the side a real one has it on, in one way through the whole
    clip (the cheapest path over all frames: little wringing, no quick swing, out of the chest, today's side where today's is right). The wrist stays where it is to
    the millimetre and keeps its bend: the hand turns with the forearm, as in the clip. No other bone is touched."""
    I = rig.i; _, P = rig.fk(rig.local(W), H); N = len(W); A, K, C = (P[:, I[s + n]] for n in ('Arm', 'ForeArm', 'Hand')); ax = unit(C - A); G = np.radians(np.arange(0, 360, step)); M = len(G)
    Q = axis(np.broadcast_to(ax, (M, N, 3)), np.broadcast_to(G[:, None], (M, N))); X = np.broadcast_to(W, (M,) + W.shape).copy(); X[:, :, I[s + 'Arm']] = mul(Q, X[:, :, I[s + 'Arm']]); tw = np.abs(shoulder_twist(X, rig, s)); Ks = A + rot(Q, np.broadcast_to(K - A, (M, N, 3)))
    chest = np.broadcast_to(inv(mul(W[:, I['Spine2']], np.broadcast_to(inv(rig.W0[I['Spine2']]), (N, 4)))), (M, N, 4)); D = rot(chest, unit(np.cross(np.broadcast_to(ax, Ks.shape), np.cross(Ks - A, np.broadcast_to(ax, Ks.shape)))))    # where the elbow points, in the chest
    deep = in_chest(W, P, rig, s, A, Ks, C); back = np.minimum(G, 2*np.pi - G); cost = (np.maximum(tw - SHOULDER_TWIST, 0)/10)**2 + (np.maximum(deep - .015, 0)/.01)**2 + 2.*(back[:, None]/np.pi)
    best, came = cost[:, 0].copy(), np.zeros((N, M), int)
    for f in range(1, N): j = best[None] + (np.degrees(np.arccos(np.clip(D[:, f] @ D[:, f - 1].T, -1, 1)))/6)**2; came[f] = j.argmin(1); best = j.min(1) + cost[:, f]
    k = np.zeros(N, int); k[-1] = best.argmin()
    for f in range(N - 1, 0, -1): k[f - 1] = came[f][k[f]]
    g = np.exp(-.5*(np.arange(-4, 5)/2.)**2); g /= g.sum(); d = np.pad(D[k, np.arange(N)], ((4, 4), (0, 0)), mode='edge'); d = np.stack([np.convolve(d[:, i], g, 'valid') for i in range(3)], -1); d = rot(inv(chest[0]), d)                    # the steps of the search, smoothed
    e = K - A - ax*((K - A)*ax).sum(-1, keepdims=True); d -= ax*(d*ax).sum(-1, keepdims=True); q = axis(ax, np.arctan2((np.cross(e, d)*ax).sum(-1), (e*d).sum(-1)))
    for b in ('Arm', 'ForeArm', 'Hand'): W[:, I[s + b]] = mul(q, W[:, I[s + b]])
    return W
def shoulders(c, rig, sides):
    """A clip with nothing changed but the elbows of the named arms (clean.py --shoulder)."""
    L = steady(np.array(c['q'], float).reshape(len(c['q']), -1, 4)); H = np.array(c['h'], float); W, P = rig.fk(L, H); note = {}
    read = lambda V: {s: round(float(np.abs(shoulder_twist(V, rig, s)).max())) for s in sides}; b = read(W)
    for s in sides: W = ease_shoulder(W.copy(), rig, H, s)
    L2 = rig.local(W); _, P2 = rig.fk(L2, H); v = lambda X: round(float(deg(X[1:], X[:-1]).max()), 1); k = [rig.i[s + n] for s in sides for n in ('Arm', 'ForeArm', 'Hand')]
    note = dict(twist=(b, read(W)), hand_moved_mm=round(float(np.linalg.norm(P2 - P, axis=-1)[:, [rig.i[s + 'Hand'] for s in sides]].max()*1000), 2), most_a_frame=(v(L[:, k]), v(L2[:, k])), chest_cm=tuple(round(max(float(in_chest(V, p, rig, s).max()) for s in sides)*100, 1) for V, p in ((W, P2),)), wrist=tuple(round(float(deg(X[:, [rig.i[s + 'Hand'] for s in sides]], rig.q0[[rig.i[s + 'Hand'] for s in sides]][None]).max())) for X in (L, L2)))
    return dict(L=L2, H=H, bones=c['keyed'], loop=False, note=note)

# ── an arm drawn again (lane/motion-3v3-3) ──
def in_body(W, P, rig, s, A, K, C):
    """in_chest, and the neck and the head too."""
    I = rig.i; q = inv(mul(W[:, I['Spine2']], np.broadcast_to(inv(rig.W0[I['Spine2']]), W[:, 0].shape))); o = P[:, I['Spine2']]; nk, hd = (rot(q, P[:, I[b]] - o) for b in ('Neck', 'Head')); up = np.array([0., 1, 0]); out = in_chest(W, P, rig, s, A, K, C)
    for a, b, t in ((A, K, .6), (A, K, 1.), (K, C, .25), (K, C, .5), (K, C, .75), (K, C, 1.), (K, C, 1.3)):
        p = rot(np.broadcast_to(q, K.shape[:-1] + (4,)), a + (b - a)*t - o); r = np.hypot(p[..., 0] - nk[:, 0], p[..., 2] - nk[:, 2]); h = p[..., 1] - nk[:, 1]
        out = np.maximum(out, np.where((h > -.06) & (h < .08), .095 - r, 0)); out = np.maximum(out, .125 - np.linalg.norm(p - hd - up*.1, axis=-1))
    return out
def draw_arm(W, rig, H, s, home, hold=(), with_hand=None, until=0, apart=.17, step=10., stay=.6, palm=(-1, 0, 0)):
    """One arm drawn again where its hand was asked for a spot it cannot reach, or one behind the back: every frame the hand is somewhere on the way from the clip's own
    spot to `home` (out, up and front of the shoulder, metres, in the chest), the elbow somewhere round that line, and the cheapest way through the whole clip is
    taken: near the clip's hand, out of chest, neck and head, the elbow neither locked nor shut, the upper arm not across the body, no quick swing. `hold`: frames
    (from, to) that stay the clip's. `with_hand`: up to frame `until` the hand is asked for the other hand's ball, `apart` metres to its own side."""
    I = rig.i; m = 1. if s == 'Left' else -1.; N = len(W); _, P = rig.fk(rig.local(W), H); A, K0, C0 = (P[:, I[s + n]] for n in ('Arm', 'ForeArm', 'Hand')); l1, l2 = np.linalg.norm(rig.p0[I[s + 'ForeArm']]), np.linalg.norm(rig.p0[I[s + 'Hand']])
    ch = mul(W[:, I['Spine2']], np.broadcast_to(inv(rig.W0[I['Spine2']]), (N, 4))); ic = inv(ch); flip = np.array([m, 1., 1.]); loc = lambda X: rot(np.broadcast_to(ic, X.shape[:-1] + (4,)), X)*flip; glob = lambda X: rot(np.broadcast_to(ch, X.shape[:-1] + (4,)), X*flip)
    h0 = loc(C0 - A); e0 = loc(K0 - A)
    if with_hand:
        o = loc(P[:, I[with_hand + 'Hand']] - A) + np.array([apart, 0., 0.]); w = smooth01((until + 5 - np.arange(N))/6.)[:, None]; h0 = h0*(1 - w) + o*w
    lam = np.linspace(0, 1, 11); phi = np.radians(np.arange(0, 360, step)); far = (l1 + l2)*.985
    def pose(h, ph):          # elbow for a hand at h, ph round the line, 0 = down
        d = np.linalg.norm(h, axis=-1, keepdims=True); u = h/np.maximum(d, 1e-6); d = np.clip(d, abs(l1 - l2) + .06, far); h = u*d; r = np.array([.25, -1., -.15]); r = unit(r - u*(r*u).sum(-1, keepdims=True)); t = np.cross(u, r); al = (l1*l1 + d*d - l2*l2)/(2*d); y = np.sqrt(np.maximum(0, l1*l1 - al*al))
        return h, u*al + (r*np.cos(ph)[..., None] + t*np.sin(ph)[..., None])*y
    LA, PH = (x.ravel() for x in np.meshgrid(lam, phi, indexing='ij')); M = len(LA); held = np.zeros(N, bool)
    for a, b in hold: held[a:b + 1] = True
    h = h0[None]*(1 - LA[:, None, None]) + np.array(home)*LA[:, None, None]; h, e = pose(h, np.broadcast_to(PH[:, None], (M, N)))
    def price(h, e):
        deep = in_body(W, P, rig, s, A, A + glob(e), A + glob(h)); d = np.linalg.norm(h, axis=-1); bend = np.degrees(np.arccos(np.clip((l1*l1 + l2*l2 - d*d)/(2*l1*l2), -1, 1))); pl = np.maximum
        return (pl(deep - .008, 0)/.008)**2 + (pl(bend - 150, 0)/10)**2 + (pl(66 - bend, 0)/8)**2 + (pl(-e[..., 0] - .8*pl(e[..., 2], 0), 0)/.03)**2 + (pl(-e[..., 2] - .10, 0)/.04)**2 + (pl(e[..., 1] - .05, 0)*pl(.02 - e[..., 2], 0)/.004)**2 + (pl(e[..., 2] - h[..., 2] - .01, 0)*(h[..., 1] < .1)/.03)**2, deep, bend
    c, _, _ = price(h, e); c = c + stay*6*(LA[:, None]**2) + 4*(1 - np.cos(PH))[:, None]; c[:, held] = np.linalg.norm(e - e0, axis=-1)[:, held]**2*1e4 + 1e4*LA[:, None]**2
    best, came = c[:, 0].copy(), np.zeros((N, M), int)
    for f in range(1, N):
        de = np.linalg.norm(e[:, None, f] - e[None, :, f - 1], axis=-1); dh = np.linalg.norm(h[:, None, f] - h[None, :, f - 1], axis=-1); j = best[None] + (de/.03)**2*.6 + (dh/.05)**2*.6 + (np.maximum(de - .07, 0)/.01)**2; came[f] = j.argmin(1); best = j.min(1) + c[:, f]
    k = np.zeros(N, int); k[-1] = best.argmin()
    for f in range(N - 1, 0, -1): k[f - 1] = came[f][k[f]]
    g = np.exp(-.5*(np.arange(-5, 6)/2.)**2); g /= g.sum(); sm = lambda x: np.stack([np.convolve(np.pad(x[:, i], 5, mode='edge'), g, 'valid') for i in range(x.shape[1])], -1)
    hh, ee = sm(h[k, np.arange(N)]), sm(e[k, np.arange(N)]); gap = np.array([min([abs(f - j) for j in np.where(held)[0]] + [99]) for f in range(N)]); keep = smooth01(gap/5.)[:, None]; hh, ee = h0*(1 - keep) + hh*keep, e0*(1 - keep) + ee*keep
    # the elbow back on the line's own circle, then the bones: upper arm and forearm on the elbow's hinge as the rest pose has it, the hand as it lay on the forearm
    d = np.linalg.norm(hh, axis=-1, keepdims=True); hh = hh/d*np.minimum(d, far); u = unit(hh); d = np.minimum(d, far); al = (l1*l1 + d*d - l2*l2)/(2*d); y = np.sqrt(np.maximum(0, l1*l1 - al*al)); ee = u*al + unit(ee - u*(ee*u).sum(-1, keepdims=True))*y
    K, C = A + glob(ee), A + glob(hh); W = W.copy(); a0, f0, w0 = (W[:, I[s + b]].copy() for b in ('Arm', 'ForeArm', 'Hand'))
    x0 = unit(rig.P0[I[s + 'ForeArm']] - rig.P0[I[s + 'Arm']]); n0 = unit(np.cross(x0, [0., 0, 1.])); y0 = np.cross(n0, x0); B0 = np.stack([x0, y0, n0], -1); x, z = unit(K - A), unit(C - K); n = np.cross(x, z); ln = np.linalg.norm(n, axis=-1, keepdims=True); n = unit(n)
    def turn(dr):         # rest frame (bone line, front, hinge) onto the new one
        B = np.stack([dr, np.cross(n, dr), n], -1) @ B0.T; t = np.stack([1 + B[:, 0, 0] - B[:, 1, 1] - B[:, 2, 2], 1 - B[:, 0, 0] + B[:, 1, 1] - B[:, 2, 2], 1 - B[:, 0, 0] - B[:, 1, 1] + B[:, 2, 2], 1 + B[:, 0, 0] + B[:, 1, 1] + B[:, 2, 2]], -1); q = np.sqrt(np.maximum(t, 0))/2; r = q.argmax(-1)
        out = np.zeros((N, 4))
        for f in range(N):
            b = B[f]; full = np.array([[t[f, 0], b[0, 1] + b[1, 0], b[0, 2] + b[2, 0], b[2, 1] - b[1, 2]], [b[0, 1] + b[1, 0], t[f, 1], b[1, 2] + b[2, 1], b[0, 2] - b[2, 0]], [b[0, 2] + b[2, 0], b[1, 2] + b[2, 1], t[f, 2], b[1, 0] - b[0, 1]], [b[2, 1] - b[1, 2], b[0, 2] - b[2, 0], b[1, 0] - b[0, 1], t[f, 3]]])
            out[f] = full[r[f]]
        return unit(out)
    ka = keep[:, 0]; WA, WF = mul(turn(x), np.broadcast_to(rig.W0[I[s + 'Arm']], (N, 4))), mul(turn(z), np.broadcast_to(rig.W0[I[s + 'ForeArm']], (N, 4)))
    # the palm: to the other hand (the ball is between them), or the way `palm` says, by turning the forearm, 0 = as in the rest pose, 90 = thumb up, 170 at most
    lr = mul(inv(rig.W0[I[s + 'ForeArm']]), rig.W0[I[s + 'Hand']]); to = P[:, I[with_hand + 'Hand']] - C if with_hand else glob(np.broadcast_to(np.array(palm, float), (N, 3))); to = unit(to - z*(to*z).sum(-1, keepdims=True)); p0 = n*m; side = np.cross(z, p0)
    an = np.arctan2((to*side).sum(-1), (to*p0).sum(-1))*m; an = (an + np.pi/2) % (2*np.pi) - np.pi/2; an = np.clip(an, 0, np.radians(170)); an = np.convolve(np.pad(an, 5, mode='edge'), g, 'valid')*m; WH = mul(axis(z, an), mul(WF, np.broadcast_to(lr, (N, 4)))); WF = mul(axis(z, an*.5), WF)
    W[:, I[s + 'Arm']], W[:, I[s + 'ForeArm']], W[:, I[s + 'Hand']] = slerp(a0, WA, ka), slerp(f0, WF, ka), slerp(w0, WH, ka)
    return W, dict(hand_cm=round(float(np.linalg.norm(C - C0, axis=-1).max()*100), 1), frames=int((np.linalg.norm(C - C0, axis=-1) > .02).sum()))
def arms_again(c, rig, spec):
    """A clip with nothing changed but the arms named, drawn again in the order given (clean.py --arms)."""
    L = steady(np.array(c['q'], float).reshape(len(c['q']), -1, 4)); H = np.array(c['h'], float); W, P = rig.fk(L, H); sides = [k['arm'] for k in spec]; moved = {}
    def read(V):
        _, p = rig.fk(rig.local(V), H); J = [[p[:, rig.i[s + n]] for n in ('Arm', 'ForeArm', 'Hand')] for s in sides]
        return dict(body_cm=round(max(float(in_body(V, p, rig, s, *j).max()) for s, j in zip(sides, J))*100, 1), locked=int(sum((rig.bend(p, s + 'Arm', s + 'ForeArm', s + 'Hand') > 172).sum() for s in sides)), twist=round(max(float(np.abs(shoulder_twist(V, rig, s)).max()) for s in sides)))
    b = read(W)
    for k in spec: W, moved[k['arm']] = draw_arm(W, rig, H, k['arm'], k['home'], [tuple(x) for x in k.get('hold', [])], k.get('with'), k.get('until', 0), stay=k.get('stay', .6), palm=k.get('palm', (-1, 0, 0)))
    L2 = rig.local(W); ks = [rig.i[s + n] for s in sides for n in ('Arm', 'ForeArm', 'Hand')]; v = lambda X: round(float(deg(X[1:][:, ks], X[:-1][:, ks]).max()), 1)
    return dict(L=L2, H=H, bones=c['keyed'], loop=False, note=dict(before=b, after=read(W), most_a_frame=(v(L), v(L2)), moved=moved))

def flat_foot(ankle_y, foot, up, toe):
    """The turns that put a foot on the floor instead of through it: up at the ankle, level across, the toes bent when the heel is up."""
    L = np.linalg.norm(foot, axis=-1); steep = 1 - np.minimum(1, np.hypot(foot[:, 0], foot[:, 2])/L); hx, hz = foot[:, 0], foot[:, 2] + .5*steep**2*L; hl = np.maximum(np.hypot(hx, hz), 1e-6); ax = np.stack([-hz/hl, 0*hx, hx/hl], -1)
    def turn_up(y, pitch, ln, flat): return np.maximum(0, np.minimum(flat, np.arcsin(np.clip((TOE_REST - y)/ln, -1, 1))) - pitch)
    lift = turn_up(ankle_y, np.arctan2(foot[:, 1], (foot[:, 0]*hx + foot[:, 2]*hz)/hl), L, -np.arcsin(np.clip((ANKLE_REST - TOE_REST)/L, 0, 1))); q = axis(ax, lift)
    w = smooth01((.08 - (ankle_y + foot[:, 1] - TOE_REST))/.07); d = unit(rot(q, foot)); u = rot(q, up); u = u - d*(u*d).sum(-1, keepdims=True); v = UP - d*d[:, 1:2]
    roll = np.arctan2((np.cross(u, v)*d).sum(-1), (u*v).sum(-1)); q = mul(axis(d, np.where(np.abs(roll) < 1.2, roll*w, 0)), q); t = rot(q, toe)
    bend = np.minimum(1., turn_up(ankle_y + rot(q, foot)[:, 1], np.arctan2(t[:, 1], np.hypot(t[:, 0], t[:, 2])), SHOE_TIP, 0.)); return q, axis(ax, bend)

def runs(m, least=3, gap=2):
    out = []; a = None
    for i, x in enumerate(list(m) + [False]*(gap + 1)):
        if x: a = i if a is None else a; last = i
        elif a is not None and i - last > gap: out += [(a, last)] if last - a + 1 >= least else []; a = None
    return out

def shape(W, P, rig, H, s, n):
    """What a clip lacks and no filter can give it: an athlete's stance and a body that is alive in it. All from packs.json, in metres and degrees.
    under: the feet's middle in front of the hips; side / front: how far apart the feet are, the left foot's lead; toes: turned out; down: hips lower; lean: chest forward from the hips;
    sway: the weight going from foot to foot over one loop; breath: the chest's rise; hands: 'stay' keeps them where they were in the room."""
    I = rig.i; N = len(W); H = H.copy(); W = W.copy(); t = np.arange(N)/n*2*np.pi*s.get('rounds', 1); keep = {k: P[:, I[k + 'Hand']].copy() for k in ('Left', 'Right')}; goal = {}
    d = np.median(P[:, I['LeftFoot']] - P[:, I['RightFoot']], 0); want = np.array([s.get('side', d[0]), 0, s.get('front', d[2])]); add = (want - d)*[1, 0, 1]
    for k, m in (('Left', .5), ('Right', -.5)): goal[k] = P[:, I[k + 'Foot']] + add*m
    if 'under' in s:                                                                       # the feet's middle this far in front of the hips (a body leaning off its feet looks as if it falls)
        z = s['under'] - np.median((goal['Left'] + goal['Right'])[:, 2]/2 - H[:, 2]); goal = {k: g + [0, 0, z] for k, g in goal.items()}
    sw = s.get('sway', 0.); H[:, 0] += sw*np.sin(t); H[:, 1] += -s.get('down', 0.) - abs(sw)*.18*(1 - np.cos(2*t))/2 - s.get('bounce', 0.)*(1 - np.cos(t))/2
    def turn(names, q):                                                                    # a turn of these joints and of everything they carry, in the room
        for b in names:
            for j in rig.under(I[b]): W[:, j] = mul(q, W[:, j])
    X, Z = np.broadcast_to([1., 0, 0], (N, 3)), np.broadcast_to([0., 0, 1], (N, 3)); r = np.radians
    roll = r(s.get('roll', 160*sw))*np.sin(t); W[:, I['Hips']] = mul(axis(Z, -roll), W[:, I['Hips']])                                              # the hip over the foot that carries is the high one; the chest stays level
    turn(['Spine'], axis(X, np.full(N, r(s.get('lean', 0.)*.5)))); turn(['Spine1'], axis(X, np.full(N, r(s.get('lean', 0.)*.5)))); turn(['Neck'], axis(X, np.full(N, r(-s.get('lean', 0.)*.8))))
    b = s.get('breath', 0.); turn(['Spine2'], axis(X, r(-b)*np.sin(t + 1.1))); turn(['Neck'], axis(X, r(b)*np.sin(t + 1.1))); hd = s.get('look', 0.)
    turn(['Head'], mul(axis(np.broadcast_to(UP, (N, 3)), r(hd)*np.sin(t + .6)), axis(X, r(hd*.3)*np.sin(2*t)))); L = rig.local(W)
    if s.get('hands') == 'stay':
        for k in ('Left', 'Right'): _, P2 = rig.fk(rig.local(W), H); W = close_chain(W, P2, rig, k + 'Arm', k + 'ForeArm', k + 'Hand', keep[k])
    for k, m in (('Left', 1), ('Right', -1)):
        _, P2 = rig.fk(rig.local(W), H); F, T = W[:, I[k + 'Foot']].copy(), W[:, I[k + 'ToeBase']].copy(); y = axis(np.broadcast_to(UP, (N, 3)), np.full(N, r(s.get('toes', 0.))*m))
        W = close_chain(W, P2, rig, k + 'UpLeg', k + 'Leg', k + 'Foot', goal[k]); hip = P2[:, I[k + 'UpLeg']]; knee = r(s.get('toes', 0.)*.8)*m; ax = unit(goal[k] - hip)    # the knee goes out over the toes
        for j in ('UpLeg', 'Leg'): W[:, I[k + j]] = mul(axis(-ax, np.full(N, knee)), W[:, I[k + j]])
        W[:, I[k + 'Foot']], W[:, I[k + 'ToeBase']] = mul(y, F), mul(y, T)
    return W, H

def swing(W, P, rig, H, s):
    """A runner's arms: each one goes with the opposite leg, from the shoulder, elbow about square, hand from the hip to the chest, clear of the ribs.
    arms: which; mid / reach: where the upper arm swings about and how far each way; elbow; out: how far off the ribs (degrees)."""
    I = rig.i; W = W.copy(); N = len(W); r = np.radians; chest = mul(W[:, I['Spine2']], np.broadcast_to(inv(rig.W0[I['Spine2']]), (N, 4)))
    for k, o, m in (('Left', 'Right', 1.), ('Right', 'Left', -1.)):
        if k not in s['arms']: continue
        th = P[:, I[o + 'Leg']] - P[:, I[o + 'UpLeg']]; a = np.arctan2(th[:, 2], -th[:, 1]); u = (a - (a.max() + a.min())/2)/((a.max() - a.min())/2); u = np.sin(u*1.2)/np.sin(1.2); f = r(s.get('mid', -8.) + s.get('reach', 40.)*u); e = r(s.get('elbow', 92.) + 14*u); out = r(s.get('out', 17.)); inn = r(4 + 14*np.clip(u, 0, 1))
        up = np.stack([m*np.sin(out)*np.ones(N), -np.cos(out)*np.cos(f), np.cos(out)*np.sin(f)], -1); fo = np.stack([m*(np.sin(out)*np.cos(e) - np.sin(inn)), -np.cos(f + e), np.sin(f + e)], -1); A, K, C = (P[:, I[k + n]] for n in ('Arm', 'ForeArm', 'Hand'))
        q1 = between(K - A, rot(chest, unit(up))); q2 = between(rot(q1, C - K), rot(chest, unit(fo)))
        for b in ('Arm', 'ForeArm', 'Hand'): W[:, I[k + b]] = mul(q1, W[:, I[k + b]])
        for b in ('ForeArm', 'Hand'): W[:, I[k + b]] = mul(q2, W[:, I[k + b]])
    return W

def body(W, rig, keys, t):
    """The body's own part in a move: keys = [seconds, forward, turn, side] in degrees, on top of what the clip has. The hips take a quarter of the turn and none of the bend, the spine the rest,
    and the eyes stay on the play (the neck and the head give half of it back)."""
    I = rig.i; N = len(W); W = W.copy(); K = np.array(keys, float); T = K[:, 0]; j = np.clip(np.searchsorted(T, t, side='right') - 1, 0, len(T) - 1); nx = np.minimum(j + 1, len(T) - 1); u = smooth01((t - T[j])/np.maximum(T[nx] - T[j], 1e-6))[:, None]; v = np.radians(K[j, 1:] + (K[nx, 1:] - K[j, 1:])*u)
    X, Y, Z = (np.broadcast_to(a, (N, 3)) for a in ([1., 0, 0], [0., 1, 0], [0., 0, 1])); legs = {b: W[:, I[b]].copy() for s in ('Left', 'Right') for b in (s + 'UpLeg', s + 'Leg', s + 'Foot', s + 'ToeBase')}
    for b, f, y, r in (('Hips', 0, .25, 0), ('Spine', .35, .2, .3), ('Spine1', .35, .25, .4), ('Spine2', .3, .3, .3), ('Neck', -.25, -.25, -.3), ('Head', -.25, -.25, -.3)):
        q = mul(axis(Y, v[:, 1]*y), mul(axis(X, v[:, 0]*f), axis(Z, -v[:, 2]*r)))
        for k in rig.under(I[b]): W[:, k] = mul(q, W[:, k])
    for b, q in legs.items(): W[:, I[b]] = q                                               # (the legs stay where they were: only the pelvis turned over them)
    return W

def footwork(W, P, rig, H, keys, t):
    """The weight and the feet in a move on the ground: keys = [seconds, hips to its left, hips down, hips forward, left foot to the left, left foot forward, right foot to the left, right foot forward] in
    metres, on top of what the clip has. A foot that changes place is lifted there, never slid."""
    I = rig.i; N = len(W); K = np.array(keys, float); T = K[:, 0]; j = np.clip(np.searchsorted(T, t, side='right') - 1, 0, len(T) - 1); nx = np.minimum(j + 1, len(T) - 1); r = (t - T[j])/np.maximum(T[nx] - T[j], 1e-6); u = smooth01(r)[:, None]; v = K[j, 1:] + (K[nx, 1:] - K[j, 1:])*u
    goal = {}; foot = {k: (W[:, I[k + 'Foot']].copy(), W[:, I[k + 'ToeBase']].copy()) for k in ('Left', 'Right')}
    for i, k in enumerate(('Left', 'Right')):
        go = K[nx, 4 + 2*i:6 + 2*i] - K[j, 4 + 2*i:6 + 2*i]; far = np.linalg.norm(go, axis=1); w = smooth01(np.clip((r - .12)/.76, 0, 1))[:, None]; at = K[j, 4 + 2*i:6 + 2*i] + go*w     # (a foot waits, goes, and is down before the next key)
        up = np.where(far > .02, np.clip(.02 + far*.22, 0, .06)*np.sin(np.pi*np.clip((r - .06)/.88, 0, 1)), 0); goal[k] = P[:, I[k + 'Foot']] + np.stack([at[:, 0], up, at[:, 1]], 1)
    H = H + np.stack([v[:, 0], -v[:, 1], v[:, 2]], 1); W = W.copy()
    for k in ('Left', 'Right'):
        _, P2 = rig.fk(rig.local(W), H); W = close_chain(W, P2, rig, k + 'UpLeg', k + 'Leg', k + 'Foot', goal[k]); W[:, I[k + 'Foot']], W[:, I[k + 'ToeBase']] = foot[k]
    return W, H

# where an arm goes, against the chest: the upper arm out from the side and forward, the elbow's bend, the forearm turned in (degrees)
ARMS = dict(low=(20, 4, 42, 8), guard=(26, 30, 98, 26), balance=(56, -12, 52, -8), thrown=(40, 34, 62, 14), shield=(46, 52, 84, 40), ready=(28, 14, 72, 14), poke=(10, 48, 14, 10),
            up=(24, 158, 18, 0), wide=(88, 6, 16, 0), hips_=(44, -22, 96, 58), fist=(16, 62, 112, 14), pound=(18, 40, 128, 62), across=(8, 62, 96, 62), high=(14, 140, 40, 10))
def carry_arms(W, P, rig, keys, t):
    """Arms where the clip has none worth keeping: keys = [seconds, left, right], each a name of ARMS, or 'clip' for what the clip has."""
    I = rig.i; N = len(W); W = W.copy(); r = np.radians; chest = mul(W[:, I['Spine2']], np.broadcast_to(inv(rig.W0[I['Spine2']]), (N, 4))); T = np.array([k[0] for k in keys]); j = np.clip(np.searchsorted(T, t, side='right') - 1, 0, len(T) - 1); nx = np.minimum(j + 1, len(T) - 1); u = smooth01((t - T[j])/np.maximum(T[nx] - T[j], 1e-6))
    for si, (k, m) in enumerate((('Left', 1.), ('Right', -1.))):
        A, K, C = (P[:, I[k + n]] for n in ('Arm', 'ForeArm', 'Hand')); w0, w1 = (np.array([0. if keys[i][1 + si] == 'clip' else 1. for i in x]) for x in (j, nx))
        a0, a1 = (np.array([ARMS.get(keys[i][1 + si], (0, 0, 0, 0)) for i in x], float) for x in (j, nx)); a0 = np.where(w0[:, None] > 0, a0, a1); a1 = np.where(w1[:, None] > 0, a1, a0); a = r(a0 + (a1 - a0)*u[:, None]); w = w0 + (w1 - w0)*u; out, f, e, inn = a.T
        up = np.stack([m*np.sin(out), -np.cos(out)*np.cos(f), np.cos(out)*np.sin(f)], -1); fo = np.stack([m*(np.sin(out)*np.cos(e) - np.sin(inn)), -np.cos(f + e), np.sin(f + e)], -1)
        none = np.broadcast_to([0., 0, 0, 1], (N, 4)); q1 = slerp(none, between(K - A, rot(chest, unit(up))), w); fw = unit(rot(q1, C - K)); q2 = slerp(none, between(fw, rot(chest, unit(fo))), w)
        for b in ('Arm', 'ForeArm', 'Hand'): W[:, I[k + b]] = mul(q1, W[:, I[k + b]])
        for b in ('ForeArm', 'Hand'): W[:, I[k + b]] = mul(q2, W[:, I[k + b]])
    return W

# where a leg goes in the air, from its hip, in shares of the leg's length (down, forward), and how far the toes point down
LEGS = dict(long=(.975, -.05, 48.), knee=(.52, .37, 30.), trail=(.86, -.26, 55.), reach=(.955, .04, 12.))
def fly(W, P, rig, H, keys, t):
    """Legs for the time the game has the body in the air: keys = [seconds, left, right], each a name of LEGS, or 'clip' for what the clip has."""
    I = rig.i; N = len(W); W = W.copy(); free = {}; T = np.array([k[0] for k in keys]); j = np.clip(np.searchsorted(T, t, side='right') - 1, 0, len(T) - 1); nx = np.minimum(j + 1, len(T) - 1); u = smooth01((t - T[j])/np.maximum(T[nx] - T[j], 1e-6))
    for si, s in enumerate(('Left', 'Right')):
        hip, ank = P[:, I[s + 'UpLeg']], P[:, I[s + 'Foot']]; ln = np.linalg.norm(rig.p0[I[s + 'Leg']]) + np.linalg.norm(rig.p0[I[s + 'Foot']]); side = (ank - hip)[:, 0]*.5
        def at(k):
            nm = [keys[i][1 + si] for i in k]; w = np.array([0. if x == 'clip' else 1. for x in nm]); a = np.array([LEGS.get(x, LEGS['long']) for x in nm]); g = np.stack([side, -a[:, 0]*ln, a[:, 1]*ln], -1); return np.where(w[:, None] > 0, g, ank - hip), w, a[:, 2]
        g0, w0, p0 = at(j); g1, w1, p1 = at(nx); g = g0 + (g1 - g0)*u[:, None]; w = w0 + (w1 - w0)*u; pt = np.where(w0 == 0, p1, np.where(w1 == 0, p0, p0 + (p1 - p0)*u)); free[s] = w; F, B = W[:, I[s + 'Foot']].copy(), W[:, I[s + 'ToeBase']].copy()
        W = close_chain(W, P, rig, s + 'UpLeg', s + 'Leg', s + 'Foot', hip + g)
        for b, was, extra in (('Foot', F, 0.), ('ToeBase', B, 14.)):
            rest_ = mul(axis(np.broadcast_to([1., 0, 0], (N, 3)), np.radians(pt + extra)), np.broadcast_to(rig.W0[I[s + b]], (N, 4))); W[:, I[s + b]] = slerp(was, rest_, w)
    return W, free

def soft(q, w=1.2):
    """A foot's own turn, evened over a frame or two (solving it frame by frame leaves it a little rough)."""
    r = 3; n = len(q); q = steady(q[:, None])[:, 0]; g = np.exp(-.5*(np.arange(-r, r + 1)/w)**2); return unit(sum(g[d + r]*q[np.clip(np.arange(n) + d, 0, n - 1)] for d in range(-r, r + 1)))

def path(m, tol=.02, still=.3):
    """The path of a part that is down: straight even stretches, joined; as few as keep within `tol`. A stretch slower than `still` a second does not move."""
    n = len(m); t = np.arange(n)/FPS; cut = [0, n - 1]
    def fit(cut):
        A = np.stack([np.interp(t, t[cut], np.eye(len(cut))[j]) for j in range(len(cut))], 1) if len(cut) > 1 else np.ones((n, 1)); y = np.linalg.lstsq(A, m, rcond=None)[0]
        for j in range(len(cut) - 1):
            if np.linalg.norm(y[j + 1] - y[j])/max(1e-6, t[cut[j + 1]] - t[cut[j]]) < still: y[j] = y[j + 1] = (y[j] + y[j + 1])/2
        return A @ y
    if n < 3: return np.repeat(m.mean(0, keepdims=True), n, 0)
    f = fit(cut)
    while len(cut) < 8:
        e = np.linalg.norm(f - m, axis=-1)
        if np.percentile(e, 90) <= tol: break
        ok = np.array([min(abs(i - c) for c in cut) >= 4 for i in range(n)])
        if not ok.any(): break
        cut = sorted(cut + [int(np.argmax(np.where(ok, e, -1)))]); f = fit(cut)
    return f

def belt(P, rig):
    """How fast, and which way, the floor runs under a body on the spot: the speed of the foot that is down, frame by frame, its middle value."""
    v = []
    for f in range(1, len(P)):
        s = min(('Left', 'Right'), key=lambda s: P[f, rig.i[s + 'ToeBase'], 1] + P[f, rig.i[s + 'Foot'], 1]); b = P[f, rig.i[s + 'ToeBase']] - P[f - 1, rig.i[s + 'ToeBase']]; v.append(b[[0, 2]]*FPS)
    v = np.median(np.array(v), 0); return v if np.linalg.norm(v) > .3 else np.zeros(2)

def plant(W, rig, H, air, loop, free=None, hold_=True, step=False):
    """Feet: never through the floor, flat when they are on it, and a foot that is down stays on its spot, or on one straight even line when the
    clip runs on the spot (the game carries the body, so the foot must travel back at one speed)."""
    I = rig.i; H = H.copy(); W = W.copy(); N = len(W); note = {}
    if air: return W, H, note
    _, P = rig.fk(rig.local(W), H); low = np.minimum(P[:, I['LeftFoot'], 1], P[:, I['RightFoot'], 1]); base = np.median(np.sort(low)[:max(3, len(low)*2//3)])
    raise_ = np.clip(ANKLE_REST - base, 0, .025); H[:, 1] += raise_; note['raised_cm'] = round(raise_*100, 1); _, P = rig.fk(rig.local(W), H); goal = {}; V = belt(P, rig) if loop else np.zeros(2); note['floor_speed'] = round(float(np.linalg.norm(V)), 2)
    for s in ('Left', 'Right'):
        a, t = I[s + 'Foot'], I[s + 'ToeBase']; tgt = P[:, a].copy(); fr = free[s] if free else np.zeros(N); tgt[:, 1] += np.maximum(0, ANKLE_REST - .004 - tgt[:, 1])*(1 - fr); D = lambda b: mul(W[:, b], np.broadcast_to(inv(rig.W0[b]), W[:, 0].shape))
        foot = P[:, t] - P[:, a]; q, bend = flat_foot(tgt[:, 1], foot, rot(D(a), np.broadcast_to(UP, foot.shape)), rot(D(t), np.broadcast_to([0., 0, 1], foot.shape))); none = np.broadcast_to([0., 0, 0, 1], q.shape); q, bend = slerp(q, none, fr), slerp(bend, none, fr); F, T = mul(q, W[:, a]), mul(bend, mul(q, W[:, t])); foot = rot(q, foot)
        ball = tgt + foot; down = (ball[:, 1] < TOE_REST + .015) & (fr < .3); sp = np.linalg.norm(np.gradient(ball[:, [0, 2]], axis=0), axis=-1)*FPS; line = ball.copy(); hold = np.zeros(N); turn = np.zeros(N)
        parts = [(x, y, None) for x, y in runs(down)] if hold_ else []
        if V.any():
            # a clip that runs on the spot: a foot carries weight while it goes back with the floor; the rest of the time it is on its way forward, off the floor
            vel = np.gradient(ball[:, [0, 2]], axis=0)*FPS; vel = np.stack([np.convolve(np.pad(vel[:, j], 1, mode='edge'), [.25, .5, .25], 'valid') for j in (0, 1)], 1); Vn = np.linalg.norm(V); al = vel @ (V/Vn)
            stance = down & (al > .45*Vn); parts = [(x, y, V) for x, y in runs(stance, 4)]; st = np.zeros(N, bool)
            for x, y, _ in parts: st[x:y + 1] = True
            gap = np.array([np.abs(np.where(st)[0] - f).min() if st.any() else 9 for f in range(N)]); up_ = np.where(st, 0, .035*smooth01(gap/5.)); line[:, 1] = np.maximum(line[:, 1], TOE_REST + up_)
        for x, y, vv in parts:
            k = np.arange(x, y + 1); m = ball[k][:, [0, 2]]; fit = path(m) if vv is None else m.mean(0) + ((k - k.mean())/FPS)[:, None]*vv
            hd = np.unwrap(np.arctan2(foot[k, 0], foot[k, 2])); off = fit - m; toff = path(hd[:, None], .12, .05)[:, 0] - hd; E = 5
            for j in range(x - E, y + E + 1):
                if not 0 <= j < N: continue
                w = 1. if x <= j <= y else smooth01(1 - (x - j if j < x else j - y)/(E + 1)); e = 0 if j < x else -1 if j > y else j - x
                if w > hold[j]: hold[j] = w; line[j, [0, 2]] = ball[j, [0, 2]] + off[e]*w; turn[j] = toff[e]*w
        if step and V.any():
            # a drawn step swings forward and stops dead before it lands; a real one is already coming back when it meets the floor, and leaves it at the floor's speed
            for (_, x, _), (y, _, _) in zip(parts[:-1], parts[1:]):
                g = y - x; u = np.arange(1, g)[:, None]/g; p0, p1 = line[x, [0, 2]], line[y, [0, 2]]; m = np.asarray(V)*g/FPS
                if g > 2: line[x + 1:y, 0::2] = (2*u**3 - 3*u**2 + 1)*p0 + (u**3 - 2*u**2 + u)*m + (3*u**2 - 2*u**3)*p1 + (u**3 - u**2)*m
        F, T = soft(F), soft(T); foot = rot(mul(F, np.broadcast_to(inv(rig.W0[a]), F.shape)), np.broadcast_to(rig.P0[t] - rig.P0[a], foot.shape)); yq = axis(np.broadcast_to(UP, foot.shape), turn); F, T, foot2 = mul(yq, F), mul(yq, T), rot(yq, foot); goal[s] = (line - foot2, F, T)
    # legs that cannot reach: the hips come down just enough, and gently
    need = np.zeros(N)
    for s in ('Left', 'Right'):
        L1, L2 = np.linalg.norm(rig.p0[I[s + 'Leg']]), np.linalg.norm(rig.p0[I[s + 'Foot']]); hip = P[:, I[s + 'UpLeg']]; g = goal[s][0]; r = (L1 + L2)*.996; hz = np.hypot(hip[:, 0] - g[:, 0], hip[:, 2] - g[:, 2]); need = np.maximum(need, hip[:, 1] - g[:, 1] - np.sqrt(np.maximum(0, r*r - hz*hz)))
    need = np.clip(need, 0, .08); pad = np.pad(need, 6, mode='edge'); mx = np.array([pad[i:i + 13].max() for i in range(N)]); g = np.exp(-.5*(np.arange(-6, 7)/2.5)**2); H[:, 1] -= np.convolve(np.pad(mx, 6, mode='edge'), g/g.sum(), 'valid'); note['hips_down_cm'] = round(need.max()*100, 1)
    for s in ('Left', 'Right'):
        _, P = rig.fk(rig.local(W), H); W = close_chain(W, P, rig, s + 'UpLeg', s + 'Leg', s + 'Foot', goal[s][0], KNEE_MIN); W[:, I[s + 'Foot']] = goal[s][1]; W[:, I[s + 'ToeBase']] = goal[s][2]
    return W, H, note

# ── the numbers ──
def check(L, H, rig, loop, air, free=None):
    _, P = rig.fk(L, H); I = rig.i; hit, v = pops(L, loop); out = dict(pops=int(hit.sum()), severe=int((hit & (v >= 3000)).sum()), top=int(v.max()), elbow=int(min(rig.bend(P, s + 'Arm', s + 'ForeArm', s + 'Hand').min() for s in ('Left', 'Right'))), knee=int(min(rig.bend(P, s + 'UpLeg', s + 'Leg', s + 'Foot').min() for s in ('Left', 'Right'))))
    toes = np.stack([P[:, I[s + 'ToeBase']] + (np.outer(free[s] > .05, [0, 9., 0]) if free else 0) for s in ('Left', 'Right')], 1); out['under'] = 0. if air else round(max(0, TOE_REST - toes[..., 1].min())*100, 1)
    V = belt(P, rig) if loop else np.zeros(2); sp = np.linalg.norm(np.diff(toes[..., [0, 2]], axis=0)*FPS - V, axis=-1); low = toes[1:, :, 1] < max(TOE_REST, toes[..., 1].min()) + .02
    best = np.where(low, sp, np.inf).min(1); best = best[np.isfinite(best)]/FPS*100
    out['slide'] = 0. if air or not len(best) else round(float(np.percentile(best, 90)), 1)       # the steadier foot that is down: cm a frame against the floor, 90th of 100
    hd = np.stack([P[:, I[s + 'Hand']] for s in ('Left', 'Right')], 1) - P[:, :1]; hv = np.linalg.norm(np.diff(hd, axis=0), axis=-1).max(1)*FPS; out['hand'] = round(float(np.sort(hv)[-3:].mean()), 1); out['rise'] = round(float(H[:, 1].max())*100, 1)       # the hands' top speed off the hips (m/s), the hips' highest place (cm)
    out['chest'] = round(float(max(in_chest(rig.fk(L, H)[0], P, rig, s).max() for s in ('Left', 'Right')))*100, 1)       # the deepest an arm goes into the chest (cm)
    out['back'] = round(max(knee_back(L, H, rig, s) for s in ('Left', 'Right')), 1)       # how far a knee bends the wrong way (degrees)
    out['seam'] = int(deg(L[0], L[-1]).max()) if loop else 0; return out

def knee_back(L, H, rig, s):
    """The most a knee bends to the back, in degrees."""
    W, P = rig.fk(L, H); I = rig.i; left = rot(mul(W[:, I['Hips']], np.broadcast_to(inv(rig.W0[I['Hips']]), W[:, 0].shape)), np.broadcast_to([1., 0, 0], P[:, 0].shape)); a, k, f = (P[:, I[s + n]] for n in ('UpLeg', 'Leg', 'Foot'))
    dr = unit(f - a); off = (k - a) - dr*((k - a)*dr).sum(-1, keepdims=True); hg = np.cross(dr, left); c = (unit(off)*unit(hg)).sum(-1); return float(np.where((c < -.5) & (np.linalg.norm(hg, axis=-1) > .5) & (np.linalg.norm(off, axis=-1) < .2), 180 - rig.bend(P, s + 'UpLeg', s + 'Leg', s + 'Foot'), 0).max())

def lying(L, H, rig):
    """A body on its back, its side or its hands: the floor rules for feet do not apply to it."""
    W, P = rig.fk(L, H); up = rot(mul(W[:, rig.i['Spine2']], np.broadcast_to(inv(rig.W0[rig.i['Spine2']]), (len(L), 4))), np.broadcast_to(UP, (len(L), 3)))[:, 1]
    return bool(np.mean((up < .3) & (H[:, 1] < .6)) > .15 or np.mean(H[:, 1] < .32) > .15)
def on_hands(L, H, rig):
    """A body that carries weight on its hands for a part of the clip (a plank, a crawl, a burpee): its feet stand on their toes, not flat."""
    _, P = rig.fk(L, H); I = rig.i; mid = lambda n: (P[:, I['Left' + n]] + P[:, I['Right' + n]])/2; low = np.minimum(P[:, I['LeftHand'], 1], P[:, I['RightHand'], 1]); far = np.linalg.norm((mid('Hand') - mid('Foot'))[:, [0, 2]], axis=-1)
    return bool(np.mean((low < .18) & (far > .5)) > .05)
def worse(b, a, feet):
    """Why a cleaned clip may not replace the one it came from: worse on any count, or its snap gone."""
    w = [k for k, room in (('pops', 0), ('severe', 0), ('seam', 2), ('chest', .3), ('back', 5)) + ((('under', .3), ('slide', .4)) if feet else ()) if a[k] > max(b[k] + room, 3 if k == 'slide' else 0)]
    return w + (['snap'] if a['hand'] < (.8 if b['elbow'] < 50 else .88)*b['hand'] and b['pops'] == 0 or a['rise'] < b['rise'] - 4 else [])
def clean(c, rig, air, feet=True, elbows=True, spec=None, demo=False):
    L0 = steady(unit(np.array(c['q']).reshape(len(c['q']), -1, 4))); H0 = np.array(c['h']); keyed = set(c['keyed']); loop = bool(deg(L0[0], L0[-1]).max() < 1.5 and np.linalg.norm(H0[0] - H0[-1]) < .005); before = check(L0, H0, rig, loop, air); n = len(L0) - 1
    L, H = ease_pops(L0, loop), H0
    down = lying(L0, H0, rig) or demo and on_hands(L0, H0, rig); feet = feet and not down
    if loop: L, H = np.concatenate([L[:-1], L[:-1], L]), np.concatenate([H[:-1], H[:-1], H])              # three rounds, the middle one kept: a loop has no ends
    W, P = rig.fk(L, H)
    when = (np.arange(len(W)) % n if loop else np.arange(len(W)))/n*c['dur']                              # each frame's second in the clip (a clip that ends as it starts is worked on as three rounds)
    if spec: W, H = shape(W, P, rig, H, spec, n if loop else n*spec.get('rounds', 1)); L = rig.local(W); W, P = rig.fk(L, H); keyed |= {'Spine1', 'Spine2'} if spec.get('breath') or spec.get('lean') else set()
    if spec and 'feet' in spec: W, H = footwork(W, P, rig, H, spec['feet'], when); L = rig.local(W); W, P = rig.fk(L, H)
    if spec and 'body' in spec: W = body(W, rig, spec['body'], when); L = rig.local(W); W, P = rig.fk(L, H); keyed |= {'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'}
    if spec and 'swing' in spec: W = swing(W, P, rig, H, spec['swing']); L = rig.local(W); W, P = rig.fk(L, H)
    if spec and 'arms' in spec: W = carry_arms(W, P, rig, spec['arms'], when); L = rig.local(W); W, P = rig.fk(L, H)
    free = None
    if spec and 'legs' in spec: W, free = fly(W, P, rig, H, spec['legs'], when)
    W, did = share_spine(W, P, rig, keyed, H); W = open_elbows(W, rig, H, keyed) if elbows else W; W, arms = clear_arms(W, rig, H, keyed, loop) if elbows else (W, {}); W, H, note = plant(W, rig, H, air or not feet, loop, free, feet != 'flat', bool(spec and spec.get('step'))); note['lying'] = down; note.update({'elbow_out_' + s: v for s, v in arms.items()}); L = rig.local(W)
    if loop: L, H = L[n:2*n + 1], H[n:2*n + 1].copy(); L[-1], H[-1] = L[0], H[0]
    own = deg(L0[1:], L0[:-1]).max(0)*FPS; L = ease_pops(steady(L), loop, np.maximum(450, 1.2*own + 100) if demo else np.maximum(1300, 1.5*own + 300)); bones = [b for b in rig.names if b in keyed or deg(L[:, rig.i[b]], rig.q0[rig.i[b]]).max() > .3]      # a demo is slow: no foot may flick where it did not
    return dict(L=L, H=H, bones=bones, loop=loop, air=air, before=before, after=check(L, H, rig, loop, air, free), free=free, note=note, dur=c['dur'])
def load(p): d = json.load(open(p)); return d, Rig(d)
def packs(): return json.load(open(os.path.join(HERE, 'packs.json')))
