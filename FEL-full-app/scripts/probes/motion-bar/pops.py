"""lane/motion-bar: the numbers of a motion dump (any-ext.mjs, or ../hoops-anim/anim-ext.mjs with AE_DUMP=1): python pops.py <dump.json...>
pops a minute: a bone that turns 600 degrees a second or more in one frame, 3.5 times the middle of the 6 frames each side and 3 times what it does
3 frames away. severe: 3000 or more. slide: how far the steadier foot moves in a frame while it is down, cm, 50th / 90th of 100, standing frames and
frames where the body is placed anew (over 50 cm) left out. press: frames from a button to the first bone that clearly leaves what it was doing. Needs numpy."""
import base64, collections, json, sys
import numpy as np
def rows(p):
    d = json.load(open(p)); F, NB, NW, K = d['frames'], d['NB'], d['NW'], d['K']; g = lambda k, s: np.frombuffer(base64.b64decode(d[k]), np.float32).reshape(F, NB, *s).astype(float); q, pos = np.nan_to_num(g('qd', (NW, 4))), g('pos', (K,)); clip = np.array(d['clipId']).reshape(F, NB)
    for b, who in enumerate(d['ids']):
        x = q[:, b]; v = np.zeros((F, NW)); v[1:] = 2*np.degrees(np.arccos(np.clip(np.abs((x[1:]*x[:-1]).sum(-1)), 0, 1)))*60; v[np.linalg.norm(x, axis=-1) < .5] = 0
        jump = np.zeros(F, bool); jump[1:] = np.linalg.norm(np.diff(pos[:, b][:, [0, 2]], axis=0), axis=1) > .5; cut = np.convolve(jump, np.ones(7), 'same') > 0; hit = np.zeros((F, NW), bool)
        for i in range(7, F - 7):
            if cut[i]: continue
            hot = v[i] >= 600
            if hot.any(): m = np.maximum(1, np.median(np.concatenate([v[i - 6:i], v[i + 1:i + 7]]), 0)); hit[i] = hot & (v[i] >= 3.5*m) & (v[i] >= 3*np.maximum(v[i - 3], v[i + 3]))
        ft = np.stack([pos[:, b, 4:7], pos[:, b, 7:10]], 1); flr = np.percentile(ft[..., 1], 3); step = np.linalg.norm(np.diff(ft[..., [0, 2]], axis=0), axis=-1)*100; low = ft[1:, :, 1] < flr + .035; sl = np.where(low, step, np.inf).min(1); root = np.linalg.norm(np.diff(pos[:, b][:, [0, 2]], axis=0), axis=1)*60; sl = sl[np.isfinite(sl) & (root > .5) & ~cut[1:]]
        resp = []
        for f, _ in d.get('press', []) if who == 'me' else []:
            if f < 8 or f > F - 40: continue
            ref = v[f - 6:f].max(0); k = next((k for k in range(1, 40) if (v[f + k] > 1.35*ref + 90).any()), None)
            if k: resp.append(k*1000/60)
        c = collections.Counter(d['names'][clip[f, b]] for f in np.where(hit.any(1))[0] if clip[f, b] >= 0)
        yield dict(who=who, pops=round(hit.sum()/F*3600, 1), severe=int((hit & (v >= 3000)).sum()), slide=(round(float(np.percentile(sl, 50)), 1), round(float(np.percentile(sl, 90)), 1)) if len(sl) > 20 else None, press=(round(float(np.median(resp))), len(resp)) if resp else None, worst=c.most_common(5))
if __name__ == '__main__':
    for p in sys.argv[1:]:
        print(p.split('/')[-1])
        for r in rows(p): print('  {who:18s} pops/min {pops:6} severe {severe:3} slide {slide} press {press} {worst}'.format(**r))
