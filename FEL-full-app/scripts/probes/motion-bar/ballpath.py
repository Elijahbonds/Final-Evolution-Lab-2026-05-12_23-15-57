#!/usr/bin/env python3
"""lane/motion-dunks: THE BALL'S WAY INTO THE RING, from a film-ext.mjs film (<out>/film-<TAG>/<move>.json; MB_NODRAW=1 will do).
   ballpath.py film.json...                       every make in each film, frame by frame
   ballpath.py --table <switch off dir> <on dir>  one line a dunk: off beside on; FAIL too when on is more than 3 cm lower than off
Every frame from the pass to the make: the ball's middle over the ring's (m), its distance from the ring's middle, the wrist nearest to it. FAIL when the
ball does not cross the seen iron's circle (0.323 m) from above with its radius to spare, touches the bar on the way, or has no hand on it. Written after a film in which the
take was played with the wrong hand and the ball went up through the side of the net."""
import glob, json, math, os, sys
R_IRON, Y_IRON, TUBE, BALL, LOWER = 0.323, -0.012, 0.019, 0.12, 0.03
NEED = Y_IRON + TUBE + BALL   # the ball's middle over the ring's when it just clears the bar
def makes(d): return [i for i, m in d['log'] if 'JUICE-LOOK] punch' in m]
SLAMS = ('plain', 'power', 'reverse', 'rim')
def thrown(path, d):
    """Was the dunk the film is named for really called? A probe that did not know the 720 threw a plain slam, and its numbers were read as a 720's."""
    want = [t for t in os.path.basename(path)[:-5].replace('+', '-').split('-')[:1] if t not in SLAMS]
    return not want or any('DUNK-TRICK] air ' + want[0] in m or 'DUNK-TRICK] runway ' + want[0] in m or (want[0] in ('betweenlegs', 'aut360') and 'DUNK-WHOLE] ' in m) for _, m in d['log'])
def way(d, make, show=False):
    N, rim = d['names'], d['rim']; gap, cross, near, last = 0, None, 9, None
    for f in range(max(0, make - 60), min(make + 1, len(d['ball']))):
        b = d['ball'][f]
        if not b: continue
        r, h = math.hypot(b[0] - rim[1], b[2] - rim[3]), b[1] - rim[2]; g = min(math.dist(b[:3], d['P'][f][N.index(s + 'Hand')]) for s in ('Left', 'Right'))
        if last and f < make - 24 and last[0] <= R_IRON < r: cross, near = None, 9   # it went out again before the window (a second turn swings it round low under the net): that was not its way in
        if last and last[0] > R_IRON >= r: u = (last[0] - R_IRON) / (last[0] - r); c = last[1] + (h - last[1]) * u; cross = c if f < make - 24 or cross is None else min(cross, c); near = 9 if f < make - 24 else near   # its last way in before the window, the lowest in it: a 720 has the ball over the ring for 0.4 s and more
        if f >= make - 24 or (last and max(last[0], r) <= R_IRON):   # (a lob is met before this)
            if f >= make - 24: gap = max(gap, g)
            if show and f >= make - 24: print(f'  {f - make:+d}  over the rim {h:+.3f}  from its middle {r:.3f}  wrist to ball {g:.2f}')
            if last:
                for k in range(21):   # between the frames as well
                    u = k / 20; ri, hi = last[0] + (r - last[0]) * u, last[1] + (h - last[1]) * u; near = min(near, math.hypot(ri - R_IRON, hi - Y_IRON) - TUBE)
        last = (r, h)
    return cross, near, gap, cross is not None and cross >= NEED and near >= BALL and gap < 0.31
fmt = lambda w: '   no make    ' if w is None else f"{'%+.3f' % w[0] if w[0] is not None else ' none '} {w[1]:.3f} {w[2]:.2f} {'PASS' if w[3] else 'FAIL'}"
bad = 0
if sys.argv[1] == '--table':
    print(f'{"dunk":28s} off: over the rim at the iron, nearest to the bar, wrist | on: the same')
    for p in sorted(glob.glob(os.path.join(sys.argv[2], '*.json'))):
        q = os.path.join(sys.argv[3], os.path.basename(p))
        if not os.path.exists(q): continue
        A, B = json.load(open(p)), json.load(open(q)); a, b = [way(A, m) for m in makes(A)] or [None], [way(B, m) for m in makes(B)] or [None]; T = thrown(p, A), thrown(q, B)
        for k in range(max(len(a), len(b))):
            x, y = a[k] if k < len(a) else None, b[k] if k < len(b) else None; ok = all(T) and y is not None and y[3] and (x is None or x[0] is None or y[0] >= x[0] - LOWER); bad |= not ok
            print(f'{os.path.basename(p)[:-5] + (f" #{k + 1}" if k else ""):28s} {fmt(x)} | {fmt(y)}  {"ok" if ok else "<-- LOOK"}{"" if all(T) else " NOT THROWN: " + ("both" if not any(T) else "on" if T[0] else "off")}')
else:
    for path in sys.argv[1:]:
        d = json.load(open(path)); M = makes(d)
        if not thrown(path, d): print(path, 'FAIL: this dunk was never called in this film (a plain slam?)'); bad = 1; continue
        if not M: print(path, 'NO MAKE'); bad = 1
        for m in M:
            c, near, gap, ok = way(d, m, True); bad |= not ok
            print(path, 'PASS' if ok else 'FAIL', f"crosses the iron {'nowhere' if c is None else '%+.3f m over the rim' % c} (needs {NEED:+.3f}); nearest to the bar {near:.3f} m from the ball's middle (its radius {BALL}); wrist to ball at most {gap:.2f} m")
sys.exit(bad)
