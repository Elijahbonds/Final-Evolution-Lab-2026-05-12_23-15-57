# grip.py (lane/rig-bar): the hand on a ball or the rim. The palm turns to it and seats on it, then each finger closes joint by joint until it
# touches, so nothing passes through. lib/babylon/anim/handGrip.ts does the same sum in the game; its test holds the two together.
# Everything is in the Hand joint's own frame, in metres. A thing to hold is a function: point -> (metres to its surface, the way out of it).
import numpy as np
from hlib import axis_angle
SIDES = ('Left', 'Right'); FINGERS = ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky'); unit = lambda v: v / max(np.linalg.norm(v), 1e-12); rot = lambda v: axis_angle(unit(v), np.linalg.norm(v)) if np.linalg.norm(v) > 1e-9 else np.eye(3); rad = np.radians
def ball(c, r):
    f = lambda p: (np.linalg.norm(p - c) - r, unit(p - c)); f.aim = lambda h: (h.under, c); f.round = True; return f
def ring(c, up, R, r):
    def f(p): d = p - c; h = d @ up; o = unit(d - up * h); q = c + o * R; return np.linalg.norm(p - q) - r, unit(p - q)
    f.aim = lambda h: (h.knuckles + h.n * (r + .012), h.knuckles - f(h.knuckles)[1] * (f(h.knuckles)[0] + r)); return f
class Hand:
    def __init__(self, rig, ex, S):
        at = {n: i for i, n in enumerate(rig.names)}; H = np.linalg.inv(rig.bind[at[S + 'Hand']]); self.S = S; self.sign = 1 if S == 'Left' else -1; h = ex['hands'][S]; self.n, self.under, self.knuckles, self.fore, self.pts, self.pads, self.tip, self.curl = (np.array(h[k], float) for k in ('palm', 'under', 'knuckles', 'fore', 'pts', 'pads', 'tip', 'curl')); self.at = np.zeros((5, 3, 3)); self.ax = np.zeros((5, 3, 3, 3))
        for f, g in enumerate(FINGERS):
            for k in range(3): M = H @ rig.bind[at[f'{S}Hand{g}{k + 1}']]; self.at[f, k] = M[:3, 3]; self.ax[f, k] = M[:3, :3]
    def finger(self, T, f, flex, spread):
        """The finger's four points (three joints, the tip) and each bone's palm side, for the hand turned by T."""
        A, X = self.at[f], self.ax[f]; Rw = T.copy(); P = [T @ A[0]]; side = []
        for k in range(3):
            q = axis_angle(X[k][:, 0], -rad(self.curl[f, k])); q = q @ axis_angle(X[k][:, 2], rad(spread * self.sign)) if k == 0 else q; Rw = Rw @ q @ axis_angle(X[k][:, 0], rad(flex[k])); d = A[k + 1] - A[k] if k < 2 else X[2][:, 1] * self.tip[f]; P.append(P[-1] + Rw @ d); side.append(Rw @ X[k][:, 2])
        return np.array(P), np.array(side)
    def clear(self, T, f, flex, spread, thing, first=0):
        """The least room between the finger's skin and the thing: at the middle and the end of each bone from `first` on."""
        P, _ = self.finger(T, f, flex, spread); return min(thing(P[k] * (1 - u) + P[k + 1] * u)[0] - self.pads[f, k] for k in range(first, 3) for u in (.5, 1))
    def seat(self, thing, max_roll=145, back=50, fwd=20, gap=.003):
        """The hand's own turn (about the forearm, then at the wrist) that lays the palm on the thing."""
        ref, at = thing.aim(self)      # where the thing lies in a hand at rest, and where it is
        l = self.fore; p = lambda v: unit(v - l * (v @ l)); a, b = p(ref), p(at); roll = np.arctan2(l @ np.cross(a, b), a @ b); roll = np.clip(roll, -rad(max_roll), rad(max_roll)); A = axis_angle(l, roll); e = unit(np.cross(l, A @ self.n))      # + about e: the fingers toward the palm
        def room(w):      # the palm, and on a ball the straight fingers too
            T = axis_angle(e, rad(w)) @ A; m = min(thing(T @ q)[0] for q in self.pts) - gap; return min(m, *(self.clear(T, f, (-22, 0, 0), 0, thing) for f in range(1, 5))) if m > 0 and getattr(thing, 'round', False) else m
        w = 0.
        if room(0) < 0:
            while w > -back and room(w) < 0: w -= 1.5
        else:
            while w < fwd and room(w + 1.5) > 0: w += 1.5
        return axis_angle(e, rad(w)) @ A, np.degrees(roll), w
    def wrap(self, T, thing, shape, tight=0.):
        """The fingers: each comes down from straight as one arc until something of it touches, then the bones past the touch close on. The shape
        gives the spread, and is what a finger that finds nothing to touch does."""
        F = np.zeros((5, 3))
        for f in range(5):
            s = shape['spread'][f]; x = np.array(shape['flex'][f], float); a = np.array([-34, -8, -6.] if f == 0 else [-22, 0, 0.]); b = x + (12, 16, 12); k0 = 1 if f == 0 else 0; cur = lambda u: a + (b - a) * u; room = lambda v, k=k0: self.clear(T, f, v, s, thing, k) - tight
            n = 0
            while n < 18 and room(cur((n + 1) / 10)) >= 0: n += 1
            if n == 18: F[f] = x; continue
            lo, up = n / 10, (n + 1) / 10
            for _ in range(5): m = (lo + up) / 2; lo, up = (m, up) if room(cur(m)) >= 0 else (lo, m)
            v = cur(lo)
            for k in (1, 2):
                for _ in range(8):
                    w = v.copy(); w[k] += 4
                    if w[k] > b[k] + 10 or room(w, k) < 0: break
                    v = w
            F[f] = v
        return F
def grip(rig, ex, S, thing, shape, **o):
    """-> what rig_step.drive takes for one hand ('turn' in the bind pose's axes), and what it had to do."""
    h = Hand(rig, ex, S); T, roll, bend = h.seat(thing, **o); F = h.wrap(T, thing, shape); B = rig.bind[rig.names.index(S + 'Hand')][:3, :3]
    return dict(flex=F, spread=shape['spread'], turn=B @ T @ B.T), dict(roll=round(float(roll), 1), bend=round(float(bend), 1), least=round(min(h.clear(T, f, F[f], shape['spread'][f], thing, 1 if f == 0 else 0) for f in range(5)) * 1000, 1), tips=[round(float(thing(h.finger(T, f, F[f], shape['spread'][f])[0][3])[0] - h.pads[f, 2]) * 1000, 1) for f in range(5)])
