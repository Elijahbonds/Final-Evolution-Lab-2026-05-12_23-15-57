#!/usr/bin/env python3
"""lane/motion-dunks: THE BALL'S WAY INTO THE RING, from a film-ext.mjs film (<out>/film-<TAG>/<move>.json; MB_NODRAW=1 will do).
   ballpath.py film.json...
Every frame from the pass to the make: the ball's middle over the ring's (m), its distance from the ring's middle, the wrist nearest to it. FAIL when the
ball does not cross the seen iron's circle (0.323 m) from above with its radius to spare, touches the bar on the way, or has no hand on it. Written after a film in which the
take was played with the wrong hand and the ball went up through the side of the net."""
import json, math, sys
R_IRON, Y_IRON, TUBE, BALL = 0.323, -0.012, 0.019, 0.12
NEED = Y_IRON + TUBE + BALL   # the ball's middle over the ring's when it just clears the bar
bad = 0
for path in sys.argv[1:]:
    d = json.load(open(path)); N, rim = d['names'], d['rim']; make = next((i for i, m in d['log'] if 'JUICE-LOOK] punch' in m), None)
    if make is None: print(path, 'NO MAKE'); bad = 1; continue
    gap, cross, near, last = 0, None, 9, None
    for f in range(make - 60, make + 1):
        b = d['ball'][f]
        if not b: continue
        r, h = math.hypot(b[0] - rim[1], b[2] - rim[3]), b[1] - rim[2]; g = min(math.dist(b[:3], d['P'][f][N.index(s + 'Hand')]) for s in ('Left', 'Right')); gap = max(gap, g)
        if f >= make - 24:
            print(f'  {f - make:+d}  over the rim {h:+.3f}  from its middle {r:.3f}  wrist to ball {g:.2f}')
            if last:
                for k in range(21):   # between the frames as well
                    u = k / 20; ri, hi = last[0] + (r - last[0]) * u, last[1] + (h - last[1]) * u; near = min(near, math.hypot(ri - R_IRON, hi - Y_IRON) - TUBE)
                if last[0] > R_IRON >= r and cross is None: u = (last[0] - R_IRON) / (last[0] - r); cross = last[1] + (h - last[1]) * u
        last = (r, h)
    ok = cross is not None and cross >= NEED and near >= BALL and gap < 0.31; bad |= not ok
    print(path, 'PASS' if ok else 'FAIL', f'crosses the iron {cross:+.3f} m over the rim (needs {NEED:+.3f}); nearest to the bar {near:.3f} m from the ball\'s middle (its radius {BALL}); wrist to ball at most {gap:.2f} m')
sys.exit(bad)
