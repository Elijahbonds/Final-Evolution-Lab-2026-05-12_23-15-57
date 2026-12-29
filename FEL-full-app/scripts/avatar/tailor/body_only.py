# body_only.py: the bare body a garment is draped on, and nothing else (no clothes, no maps, no Blender scene): the same bytes build.py leaves
# in <work>/<id>/body.npz, in about six seconds instead of a whole character's quarter of an hour.
#   <blender python> -P scripts/avatar/tailor/body_only.py --who hero_one|cast_one --data <CC0 packs folder> --out <folder OUTSIDE the repo> [--app <FEL-full-app to read the body scripts from>]
# The file must never enter git and no picture of it goes anywhere (docs/CAST-ONE.md).
import sys, os, json, hashlib
A = sys.argv[1:]; opt = lambda k, d=None: A[A.index(k) + 1] if k in A else d
APP = os.path.abspath(opt('--app', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..'))); H1 = f'{APP}/scripts/avatar/hero-one'; sys.path.insert(0, H1)
from body import *; from hands import fuller; from weights import soft_shoulders
WANT = {'cast_one': '35c037a15cf893c41be38431f4ebf222a281477b8f5ffc303b58de7fe098c238', 'hero_one': 'ce9d003d836fac218a762ea961d658cf06686e6b0a0def2747e3069db66256a9'}      # final shapes, lane/cast-face-arms-2 at 151755b2a
i = opt('--who'); out = os.path.abspath(opt('--out')); assert not out.startswith(os.path.abspath(APP + '/..') + os.sep), 'write the body outside the repo'
who = json.load(open(f'{H1}/specs/{i}.json')); b = build_body(APP, opt('--data') + '/mpfb/data', who); b['W'] = soft_shoulders(b, f'{H1}/poses.json'); b = fuller(b)
os.makedirs(out, exist_ok=True); f = f'{out}/{i}.body.npz'; np.savez_compressed(f, p=b['p'], W=b['W'], idx=b['idx'], sex='female' if who.get('sex') in ('woman', 'female') else 'male')
h = hashlib.sha256(open(f, 'rb').read()).hexdigest(); print(f, h, 'SAME as the final body' if h == WANT.get(i) else 'NOT the final body')
print('vertices', len(b['p']), 'height', round(float(np.ptp(b['p'][:, 1])), 6), 'sum', repr(float(b['p'].sum())), repr(float((b['W'] ** 2).sum())))
if '--against' in A:      # another machine may round the last digit another way: this is the comparison that counts then
    z = np.load(opt('--against')); print('largest difference', np.abs(z['p'] - b['p']).max(), 'm,', np.abs(z['W'] - b['W']).max(), 'of a weight, triangles', 'same' if (z['idx'] == b['idx']).all() else 'DIFFERENT')
