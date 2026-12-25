"""lane/motion-bar: a body's track (a raw take, a filmed game) as numbers. Used by dunk-compare.py. Needs numpy.
A track is every joint's place and turn, 60 times a second, turned so the body faces +z at take-off, +x its left, +y up, in metres."""
import json, numpy as np
FPS = 60
def mul(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw*bx + ax*bw + ay*bz - az*by, aw*by - ax*bz + ay*bw + az*bx, aw*bz + ax*by - ay*bx + az*bw, aw*bw - ax*bx - ay*by - az*bz], -1)
inv = lambda q: q*np.array([-1., -1., -1., 1.])
def rot(q, v): u, w = q[..., :3], q[..., 3:]; t = 2*np.cross(u, v); return v + w*t + np.cross(u, t)
unit = lambda v: v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
yawq = lambda a: np.stack([0*a, np.sin(a/2), 0*a, np.cos(a/2)], -1)
def angle(a, b, c): return np.degrees(np.arccos(np.clip((unit(a - b)*unit(c - b)).sum(-1), -1, 1)))
class Body:
    def __init__(s, d):
        b = json.load(open(d + '/body.json')); s.names, s.par = b['bones'], b['parent']; s.i = {n: k for k, n in enumerate(s.names)}; s.rP, s.rQ, s.lP, s.lQ = (np.array(b[k], float) for k in ('restP', 'restQ', 'localP', 'localQ')); raw = open(d + '/body.bin', 'rb').read(); at = 0; s.parts = []
        for m in b['mesh']:
            g = lambda t, n: np.frombuffer(raw, t, n, at); ix = g(np.uint32, m['tris']*3).reshape(-1, 3); at += m['tris']*12; v = g(np.float32, m['verts']*3).reshape(-1, 3).astype(float); at += m['verts']*12; w = g(np.float32, m['verts']*4).reshape(-1, 4); at += m['verts']*16; j = g(np.float32, m['verts']*4).reshape(-1, 4).astype(int); at += m['verts']*16; s.parts.append((m['name'], ix, v, w, j))
        # everything here is in the body's own axes (its left, up, front); the engine's world is a mirror of them, so the way there is a plain matrix
        wP = s.rP; Q, P = s.fk(s.lQ[None], s.lP[None, 0]); s.rQ, s.rP = Q[0], P[0]; A = np.linalg.lstsq(np.c_[s.rP, np.ones(len(wP))], wP, rcond=None)[0]; s.M, s.o = A[:3], A[3]; s.back = np.linalg.inv(s.M); s.parts = [(n, ix, (v - s.o) @ s.back, w, j) for n, ix, v, w, j in s.parts]
    def fk(s, L, hips, top=None):
        Q, P = [], []; top = np.broadcast_to(np.array([0., 0, 0, 1]) if top is None else top, L[:, 0].shape)
        for k, p in enumerate(s.par):
            if p < 0: Q.append(mul(top, L[:, k])); P.append(np.asarray(hips, float))
            else: Q.append(mul(Q[p], L[:, k])); P.append(P[p] + rot(Q[p], np.broadcast_to(s.lP[k], P[p].shape)))
        return np.stack(Q, 1), np.stack(P, 1)
    def skin(s, Q, P):          # one frame: every part's points in the world
        D = mul(Q, inv(s.rQ)); return [(n, ix, sum(w[:, e, None]*(rot(D[j[:, e]], v - s.rP[j[:, e]]) + P[j[:, e]]) for e in range(4))) for n, ix, v, w, j in s.parts]
class Track:
    def __init__(s, body, Q, P, name, ball=None, held=None):
        s.b, s.Q, s.P, s.name, s.ball, s.held, i = body, Q, P, name, ball, held, body.i; s.n = len(P); s.events(); s.face()
    def p(s, n): return s.P[:, s.b.i[n]]
    def events(s):
        hips = s.p('Hips')[:, 1]; low = np.minimum(np.minimum(s.p('LeftToeBase')[:, 1], s.p('RightToeBase')[:, 1]), np.minimum(s.p('LeftFoot')[:, 1], s.p('RightFoot')[:, 1]) - .05); s.low = low; up = low > np.percentile(low, 8) + .07
        best = (0, 0); a = 0
        for f in range(s.n + 1):
            if f == s.n or not up[f]:
                if f - a > 5 and low[a:f].max()*(f - a) > best[0]: best = (low[a:f].max()*(f - a), a, f)
                a = f + 1
        s.off, s.land = (best[1], min(s.n - 1, best[2])) if best[0] else (0, s.n - 1)
        hand = np.stack([s.hand(x)[:, 1] for x in ('Left', 'Right')], 1); s.side = ('Left', 'Right')[int(hand[s.off:s.land + 1].max(0).argmax())]; s.top = s.off + int(s.hand(s.side)[s.off:s.land + 1, 1].argmax()); s.rel = None
        if s.held is not None:          # the game: the slam is the frame the ball leaves the hand, the top is the hand's highest point on the way to it
            go = [f for f in range(s.off + 5, s.land) if s.held[f - 1] and not s.held[f]]
            if go: s.rel = go[0]; a = max(s.off + 5, s.rel - 18); s.top = a + int(s.hand(s.side)[a:s.rel + 1, 1].argmax())
    def hand(s, x): w, e = s.p(x + 'Hand'), s.p(x + 'ForeArm'); return w + unit(w - e)*.1
    def chest(s, v): return rot(inv(mul(s.Q[:, s.b.i['Spine2']], np.broadcast_to(inv(s.b.rQ[s.b.i['Spine2']]), s.Q[:, 0].shape))), v)
    def face(s):
        """Turn the whole track so the body travels (or, going straight up, faces) forwards in the jump."""
        l = s.p('LeftUpLeg') - s.p('RightUpLeg'); a = max(0, s.off - 6); f = np.cross(l[a:s.off + 3].mean(0), [0, 1, 0]); go = (s.P[s.top, 0] - s.P[s.off, 0])*[1, 0, 1]; f = go if np.linalg.norm(go)/max(1, s.top - s.off)*FPS > 1.2 else f; s.pace = np.linalg.norm(go)/max(1, s.top - s.off)*FPS; y = np.arctan2(f[0], f[2]); q = yawq(np.full((s.n, 1), -y))[:, 0]; s.Q = mul(q[:, None], s.Q); o = s.P[s.off, 0].copy(); o[1] = 0; s.P = rot(q[:, None], s.P - o)
        if s.ball is not None: s.ball = rot(q, s.ball - o)
    def measure(s):
        a, t, z = s.off, s.top, s.land; f = slice(max(0, a - 30), a + 4); air = slice(a, max(t + 6, a + 8)); I = s.side; hd = s.chest(s.hand(I) - s.p(I + 'Arm')); wind = a + 4 + int(hd[a + 4:max(t - 2, a + 6), 2].argmin()); trunk = unit(s.p('Neck') - s.p('Hips'))
        knee = np.minimum(*(angle(s.p(x + 'UpLeg'), s.p(x + 'Leg'), s.p(x + 'Foot')) for x in ('Left', 'Right'))); hip = np.minimum(*(angle(s.p('Neck'), (s.p('LeftUpLeg') + s.p('RightUpLeg'))/2, s.p(x + 'Leg')) for x in ('Left', 'Right')))
        h = s.hand(I)[:, 1]; down = np.where(h[t:min(s.n, z + 25)] < h[t] - .25)[0]; s.wind = wind; s.slam = s.rel if s.rel else t + int(down[0]) if len(down) else min(s.n - 1, t + 12); foot = np.maximum(s.p('LeftFoot')[:, 1], s.p('RightFoot')[:, 1]) - s.p('Hips')[:, 1]
        s.dip = max(0, a - 36) + int(s.p('Hips')[max(0, a - 36):a + 1, 1].argmin()); s.deep = z + int(s.p('Hips')[z:min(s.n, z + 40), 1].argmin()) if z < s.n else z
        lean = np.degrees(np.arctan2(trunk[:, 2], trunk[:, 1])); el = angle(s.p(I + 'Arm'), s.p(I + 'ForeArm'), s.p(I + 'Hand'))
        return dict(wind_deg=float(np.degrees(np.arctan2(-hd[wind, 2], max(.01, hd[wind, 1])))), wind_back_cm=-hd[wind, 2]*100, wind_elbow=el[wind], wind_high_cm=hd[wind, 1]*100, knee_gather=knee[f].min(), hip_gather=hip[f].min(), trail_foot_cm=foot[air].max()*100, trail_knee=knee[air].min(), lean_wind=lean[wind], lean_max=lean[air][np.abs(lean[air]).argmax()], hand_over_hips_cm=(h[t] - s.p('Hips')[t, 1])*100, hand_cm=h[t]*100, hips_rise_cm=(s.p('Hips')[a:z + 1, 1].max() - s.p('Hips')[a, 1])*100, off_to_wind_s=(wind - a)/FPS, off_to_top_s=(t - a)/FPS, top_to_slam_s=(s.slam - t)/FPS, air_s=(z - a)/FPS, pace=s.pace)
    def trust(s):
        """Is this take proof of how he moves? A body in the air rises g·t²/8 whoever it is; the floor is as high after as before; no arm folds shut or spins."""
        a, z = s.off, s.land; T = (z - a)/FPS; before, after = np.median(s.low[max(0, a - 40):max(1, a - 4)]), np.median(s.low[min(z + 4, s.n - 1):z + 40]); lost = {}
        for x in ('Left', 'Right'):
            e = angle(s.p(x + 'Arm'), s.p(x + 'ForeArm'), s.p(x + 'Hand')); f = unit(s.p(x + 'Hand') - s.p(x + 'ForeArm')); v = np.degrees(np.arccos(np.clip((f[1:]*f[:-1]).sum(-1), -1, 1)))*FPS; lost[x] = int(((e[1:] < 32) | (v > 2800))[max(0, a - 30):z + 10].sum())
        return dict(air_s=round(T, 2), rise_cm=round((s.P[a:z + 1, 0, 1].max() - s.P[a, 0, 1])*100), rise_by_gravity_cm=round(9.81*T*T/8*100), floor_drift_cm=round((after - before)*100, 1), arm_frames_lost=lost, ball_hand=s.side)
def raw(body, d, name):
    r = json.load(open(d + '/raw.json'))[name]; Q, P = body.fk(np.array(r['q'], float), np.array(r['hips'], float)); return Track(body, Q, P, name)
def film(body, file):
    """A move filmed in the game (scripts/probes/motion-bar/film-ext.mjs): the bones as drawn, the ball. The game draws its bodies as their own mirror image (anim/groupMirror.ts: the
    rig's left hand is the right hand you see), so the track is turned into what is SEEN: left and right change places."""
    j = json.load(open(file))
    if 'p' in j:          # the 1v1 finish driver (dunk-ext.mjs) writes the same things under short names, and only where the ball is
        n = [x.split(':')[-1] for x in j['names']]; hit = [l[0] for l in j['log'] if 'dunk contact punch' in l[1]]; hit = j['frames'].index(j['press'] + hit[0]) if hit and j['press'] + hit[0] in j['frames'] else len(j['p']); j = dict(names=n, P=j['p'], Q=j['q'], log=j['log'], clip=[None]*len(j['p']), ball=[[*b, 'hand' if k < hit else ''] for k, b in enumerate(j['ball'])])
    o = [j['names'].index(n) for n in body.names]; Pw = np.array(j['P'], float)[:, o]; L = np.array(j['Q'], float)[:, o]; ball = np.array([b[:3] if b else [np.nan]*3 for b in j['ball']], float); N = len(L); Q0, P0 = body.fk(L, np.zeros((N, 3))); top = np.zeros((N, 4)); err = 0
    seen = np.linalg.det(np.linalg.lstsq(P0[0] - P0[0].mean(0), Pw[0] - Pw[0].mean(0), rcond=None)[0]) > 0
    if not seen: Pw, ball = Pw @ body.back, ball @ body.back
    for f in range(N):          # the turn the game has the whole body in
        A = P0[f] - P0[f].mean(0); B = Pw[f] - Pw[f].mean(0); U, _, V = np.linalg.svd(A.T @ B); R = V.T @ np.diag([1, 1, np.sign(np.linalg.det(V.T @ U.T))]) @ U.T; k = np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]]); w = np.sqrt(max(0, 1 + np.trace(R)))/2
        if w > .02: top[f] = [*(k/(4*w)), w]
        else: e, v = np.linalg.eigh(R); top[f] = [*v[:, -1], 0]
        err = max(err, np.abs(A @ R.T - B).max())
    Q, P = body.fk(L, Pw[:, 0], top)
    if seen:
        sw = [body.i[n.replace('Left', '#').replace('Right', 'Left').replace('#', 'Right')] for n in body.names]; flip = np.array([1., -1, -1, 1]); D = mul(Q, np.broadcast_to(inv(body.rQ), Q.shape))[:, sw]*flip; Q = mul(D, np.broadcast_to(body.rQ, D.shape)); P = P[:, sw]*[-1, 1, 1]; ball = ball*[-1, 1, 1]
    t = Track(body, Q, P, file, ball, [bool(b and b[3]) for b in j['ball']]); t.err, t.clips, t.log = err, [c[0] if c else '-' for c in j['clip']], j['log']; return t
