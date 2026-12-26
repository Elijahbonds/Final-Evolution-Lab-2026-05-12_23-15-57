# sculpt_look.py <module, or the stem of a built body> <out.jpg> [voxel] [views a,b,..] [size]: the high sculpt, painted, before any baking.
import sys, os, importlib, time, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
import quick, look
CLOSE = {'face': ((1.5, 2.9, 5.0), (.1, 2.35, .3), 24), 'arm': ((-5.5, 1.6, 2.6), (-.6, .95, 0), 24), 'behind': ((-2.2, 3.0, -5.4), (0, 1.25, -.3), 24), 'play': ((.8, 3.4, 9), (0, 1.5, 0), 24)}
t = time.time(); P = quick.baked(sys.argv[1]) if '/' in sys.argv[1] else quick.sculpt(importlib.import_module(sys.argv[1]), float(sys.argv[3]) if len(sys.argv) > 3 else .014); v = sys.argv[4].split(',') if len(sys.argv) > 4 else ['front', 'side', 'back', 'three']; w, h = map(int, (sys.argv[5] if len(sys.argv) > 5 else '460x600').split('x'))
V = P[0]; print(V.min(0).round(2), V.max(0).round(2), 'r', np.hypot(V[:, 0], V[:, 2]).max().round(2), len(P[1]), f'{time.time() - t:.0f}s')
Image.fromarray(np.hstack([quick.shot(P, *(CLOSE[n][:2] if n in CLOSE else (look.VIEWS[n],)), w=w, h=h) for n in v])).save(sys.argv[2], quality=90); print(f'{time.time() - t:.0f}s')
