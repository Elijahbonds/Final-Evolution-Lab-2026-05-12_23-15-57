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
        s.names, s.par = d['bones'], d['parent']; s.p0, s.q0 = np.array(d['bindP']), np.array(d['bindQ']); s.i = {n: k for k, n in enumerate(s.names)}
        s.W0, s.P0 = s.fk(s.q0[None], s.p0[None, 0]); s.W0, s.P0 = s.W0[0], s.P0[0]
    def fk(s, L, H):
        W, P = [], []
        for k in range(len(s.names)):
            p = s.par[k]
            if p < 0: W.append(L[:, k]); P.append(H)
            else: W.append(mul(W[p], L[:, k])); P.append(P[p] + rot(W[p], np.broadcast_to(s.p0[k], H.shape)))
        return np.stack(W, 1), np.stack(P, 1)
    def local(s, W): return steady(np.stack([W[:, k] if s.par[k] < 0 else mul(inv(W[:, s.par[k]]), W[:, k]) for k in range(len(s.names))], 1))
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
def ease_pops(L, loop):
    """Only the frames round a pop move: the bone's path there is averaged with the frames either side, evenly, so nothing gets late."""
    n = len(L) - 1; L = steady(L); R = 6
    for w in (1.2, 1.8, 2.5, 3.3, 3.3, 3.3):
        hit, _ = pops(L, loop, .8)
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
        if ln[f] < .012: side[f] = side[f]*(ln[f]/.012) + unit(side[f - 1])*(.012 - ln[f])
    side = unit(side - dr*(side*dr).sum(-1, keepdims=True)); al = (l1**2 + D2**2 - l2**2)/(2*D2); out = np.sqrt(np.maximum(0, l1**2 - al**2))
    K2 = A + dr*al[:, None] + side*out[:, None]; C2 = A + dr*D2[:, None]; W = W.copy(); W[:, ia] = mul(between(K - A, K2 - A), W[:, ia]); W[:, ib] = mul(between(C - K, C2 - K2), W[:, ib]); return W

# ── the parts ──
def share_spine(W, P, rig, keyed, H):
    """One spine joint did all the bending in most clips. The chest keeps its turn; the three joints share the way there, and the shoulder blades
    rise with a raised arm. The hands stay where they were."""
    I = rig.i; hands = {s: P[:, I[s + 'Hand']].copy() for s in ('Left', 'Right')}; D = lambda b: mul(W[:, I[b]], np.broadcast_to(inv(rig.W0[I[b]]), W[:, 0].shape)); W = W.copy(); did = []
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
            if s + 'Arm' in keyed: _, P = rig.fk(rig.local(W), H); W = close_chain(W, P, rig, s + 'Arm', s + 'ForeArm', s + 'Hand', hands[s])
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

def plant(W, rig, H, air, loop):
    """Feet: never through the floor, flat when they are on it, and a foot that is down stays on its spot, or on one straight even line when the
    clip runs on the spot (the game carries the body, so the foot must travel back at one speed)."""
    I = rig.i; H = H.copy(); W = W.copy(); N = len(W); note = {}
    if air: return W, H, note
    _, P = rig.fk(rig.local(W), H); low = np.minimum(P[:, I['LeftFoot'], 1], P[:, I['RightFoot'], 1]); base = np.median(np.sort(low)[:max(3, len(low)*2//3)])
    raise_ = np.clip(ANKLE_REST - base, 0, .025); H[:, 1] += raise_; note['raised_cm'] = round(raise_*100, 1); _, P = rig.fk(rig.local(W), H); goal = {}; V = belt(P, rig) if loop else np.zeros(2); note['floor_speed'] = round(float(np.linalg.norm(V)), 2)
    for s in ('Left', 'Right'):
        a, t = I[s + 'Foot'], I[s + 'ToeBase']; tgt = P[:, a].copy(); tgt[:, 1] = np.maximum(tgt[:, 1], ANKLE_REST - .004); D = lambda b: mul(W[:, b], np.broadcast_to(inv(rig.W0[b]), W[:, 0].shape))
        foot = P[:, t] - P[:, a]; q, bend = flat_foot(tgt[:, 1], foot, rot(D(a), np.broadcast_to(UP, foot.shape)), rot(D(t), np.broadcast_to([0., 0, 1], foot.shape))); F, T = mul(q, W[:, a]), mul(bend, mul(q, W[:, t])); foot = rot(q, foot)
        ball = tgt + foot; down = ball[:, 1] < TOE_REST + .015; sp = np.linalg.norm(np.gradient(ball[:, [0, 2]], axis=0), axis=-1)*FPS; line = ball.copy(); hold = np.zeros(N); turn = np.zeros(N)
        parts = [(x, y, None) for x, y in runs(down)]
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
def check(L, H, rig, loop, air):
    _, P = rig.fk(L, H); I = rig.i; hit, v = pops(L, loop); out = dict(pops=int(hit.sum()), severe=int((hit & (v >= 3000)).sum()), top=int(v.max()), elbow=int(min(rig.bend(P, s + 'Arm', s + 'ForeArm', s + 'Hand').min() for s in ('Left', 'Right'))), knee=int(min(rig.bend(P, s + 'UpLeg', s + 'Leg', s + 'Foot').min() for s in ('Left', 'Right'))))
    toes = np.stack([P[:, I[s + 'ToeBase']] for s in ('Left', 'Right')], 1); out['under'] = 0. if air else round(max(0, TOE_REST - toes[..., 1].min())*100, 1)
    V = belt(P, rig) if loop else np.zeros(2); sp = np.linalg.norm(np.diff(toes[..., [0, 2]], axis=0)*FPS - V, axis=-1); low = toes[1:, :, 1] < max(TOE_REST, toes[..., 1].min()) + .02
    best = np.where(low, sp, np.inf).min(1); best = best[np.isfinite(best)]/FPS*100
    out['slide'] = 0. if air or not len(best) else round(float(np.percentile(best, 90)), 1)       # the steadier foot that is down: cm a frame against the floor, 90th of 100
    hd = np.stack([P[:, I[s + 'Hand']] for s in ('Left', 'Right')], 1) - P[:, :1]; hv = np.linalg.norm(np.diff(hd, axis=0), axis=-1).max(1)*FPS; out['hand'] = round(float(np.sort(hv)[-3:].mean()), 1); out['rise'] = round(float(H[:, 1].max())*100, 1)       # the hands' top speed off the hips (m/s), the hips' highest place (cm)
    out['seam'] = int(deg(L[0], L[-1]).max()) if loop else 0; return out

def lying(L, H, rig):
    """A body on its back, its side or its hands: the floor rules for feet do not apply to it."""
    W, P = rig.fk(L, H); up = rot(mul(W[:, rig.i['Spine2']], np.broadcast_to(inv(rig.W0[rig.i['Spine2']]), (len(L), 4))), np.broadcast_to(UP, (len(L), 3)))[:, 1]
    return bool(np.mean((up < .3) & (H[:, 1] < .6)) > .15 or np.mean(H[:, 1] < .32) > .15)
def worse(b, a, feet):
    """Why a cleaned clip may not replace the one it came from: worse on any count, or its snap gone."""
    w = [k for k, room in (('pops', 0), ('severe', 0), ('seam', 2)) + ((('under', .3), ('slide', .4)) if feet else ()) if a[k] > max(b[k] + room, 3 if k == 'slide' else 0)]
    return w + (['snap'] if a['hand'] < (.8 if b['elbow'] < 50 else .88)*b['hand'] and b['pops'] == 0 or a['rise'] < b['rise'] - 4 else [])
def clean(c, rig, air, feet=True, elbows=True):
    L0 = steady(np.array(c['q']).reshape(len(c['q']), -1, 4)); H0 = np.array(c['h']); keyed = set(c['keyed']); loop = bool(deg(L0[0], L0[-1]).max() < 1.5 and np.linalg.norm(H0[0] - H0[-1]) < .005); before = check(L0, H0, rig, loop, air); n = len(L0) - 1
    L, H = ease_pops(L0, loop), H0
    down = lying(L0, H0, rig); feet = feet and not down
    if loop: L, H = np.concatenate([L[:-1], L[:-1], L]), np.concatenate([H[:-1], H[:-1], H])              # three rounds, the middle one kept: a loop has no ends
    W, P = rig.fk(L, H); W, did = share_spine(W, P, rig, keyed, H); W = open_elbows(W, rig, H, keyed) if elbows else W; W, H, note = plant(W, rig, H, air or not feet, loop); note['lying'] = down; L = rig.local(W)
    if loop: L, H = L[n:2*n + 1], H[n:2*n + 1].copy(); L[-1], H[-1] = L[0], H[0]
    L = ease_pops(steady(L), loop); bones = [b for b in rig.names if b in keyed or deg(L[:, rig.i[b]], rig.q0[rig.i[b]]).max() > .3]
    return dict(L=L, H=H, bones=bones, loop=loop, air=air, before=before, after=check(L, H, rig, loop, air), note=note, dur=c['dur'])
def load(p): d = json.load(open(p)); return d, Rig(d)
def packs(): return json.load(open(os.path.join(HERE, 'packs.json')))
