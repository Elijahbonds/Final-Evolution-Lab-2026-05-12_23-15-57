# gi.py: a karate gi for the two kit bodies: the wrap jacket with its stitched lapels, loose trousers, and a tied belt. In a set file of its own that the game fetches only with
# art.clothGi on, and only in the karate match (clothTailored.ts).
#   <blender python> scripts/avatar/tailor/gi.py --who male|female [--again] [--h .0075]   → public/models/kits/sets/fel-kit-<who>.gi.tailored(.mobile).glb
#   <blender python> scripts/avatar/tailor/gi.py --rivals ~/fel-tailor/prints/wear.json     → .../rivals/<who>.gi.tailored(.mobile).glb: the karate cast (athleteRoster.ts MODE_CAST.karate_vs), in red
from uniforms import *
from carry import Lite, carried, hexl
from garment import OBI
WIDE, THICK = .042, .0035      # the belt
def wrap(g, v):
    """The jacket closes left over right: from the point of the V the upper lapel runs on down to the wearer's right hip, and throws a shade on what lies under it."""
    front = next(p for p in g['panels'] if p.name == 'front'); tree = cKDTree(front.U); xy = front.X[:, 3:5]
    def f(p, u, aa):
        t = np.ones(len(u))
        if p.name != 'front': return t
        dd, i = tree.query(u, k=6); q = 1 / (dd + 1e-4) ** 2; x, y = np.moveaxis(np.einsum('nk,nkd->nd', q / q.sum(1, keepdims=True), xy[i]), 1, 0); low = smoothstep(v + .007, v - .005, y); c = -.115 * np.clip((v - y) / (v - .850), 0, 1.1) ** .85; e = (x - c) * .94
        t *= 1 - low * (.62 * np.exp(-(e / max(.0011, aa)) ** 2) + .34 * smoothstep(-.013, 0, e) * (e < 0))
        for k in (.008, .016, .024, .032, .040): t *= 1 - low * .13 * np.exp(-((e - k) / max(.0006, aa * .6)) ** 2)
        return t * (1 - low * .40 * np.exp(-((e - .046) / max(.0010, aa * .8)) ** 2))
    return lambda g_, sh: on(g_, sh, f)
def patch(sh, m, n=36):
    """A free square of the sheet, in texels: the belt's own colour lies there. The highest, leftmost one that no piece touches."""
    px = sh.px; q = n * px // 1024; Id = np.zeros((px, px), bool)
    for i in range(len(sh.at)):
        a, b = sh.at[i], sh.at[i] + sh.hi[i] - sh.lo[i]; x0, x1 = int(a[0] / sh.side * px) - 3, int(b[0] / sh.side * px) + 4; y0, y1 = int((1 - b[1] / sh.side) * px) - 3, int((1 - a[1] / sh.side) * px) + 4; Id[max(0, y0):y1, max(0, x0):x1] = True
    c = np.pad(np.cumsum(np.cumsum(Id, 0), 1), ((1, 0), (1, 0))); free = c[q:, q:] - c[:-q, q:] - c[q:, :-q] + c[:-q, :-q] == 0; at = np.argwhere(free); assert len(at), 'no room on the sheet for the belt'; y, x = at[0]; return x, y, q
def paint_belt(sh, m, base, nn, hit):
    x, y, q = patch(sh, m); v = (np.arange(q) + .5) / q; edge = 1 - .45 * np.exp(-((np.minimum(v, 1 - v) - .10) / .05) ** 2); rows = 1 - .16 * (np.abs((v * 8) % 1 - .5) < .16); base[y:y + q, x:x + q] = (.050 * edge * rows)[:, None]; nn[y:y + q, x:x + q] = [0, 0, 1.]; hit[y:y + q, x:x + q] = True
    m['belt_uv'] = ((x + q * .5) / sh.px, (y + q * .15) / sh.px, q * .70 / sh.px)      # u, and v from one edge of the belt to the other
def belt(m, legs, fine):
    """The belt round the closed jacket, its knot and two hanging ends, as one more piece of the jacket's mesh. Every ring of it goes with the cloth it lies on."""
    P, W = m['P'], m['W']; outer = m['lift_ok']; y0 = np.median(P[np.abs(m['ref'][:, 1] - OBI[0]) < .012, 1]); near = outer & (np.abs(P[:, 1] - y0) < .035) & (np.abs(P[:, 0]) < .30); Q = P[near]; c = np.array([0, (Q[:, 2].max() + Q[:, 2].min()) / 2]); n = 72 if fine else 22; a = np.arange(n) / n * 2 * math.pi
    ang = np.arctan2(Q[:, 0], Q[:, 2] - c[1]); rad = np.hypot(Q[:, 0], Q[:, 2] - c[1]); from scipy.ndimage import gaussian_filter1d; A = np.arange(360) / 180 * math.pi; far = np.array([rad[np.abs((ang - t + math.pi) % (2 * math.pi) - math.pi) < .10].max(initial=0) for t in A]); far = np.where(far > 0, far, np.interp(A, A[far > 0], far[far > 0])); far = np.maximum(gaussian_filter1d(far, 6, mode='wrap'), far * .985); r = np.interp(a, A, far, period=2 * math.pi) + .0045
    tree = cKDTree(Q); WQ = W[near]
    def go(p, k=24): dd, i = tree.query(p, k=min(k, len(Q))); q = np.exp(-(dd / .03) ** 2) + 1e-9; return np.einsum('nk,nkb->nb', q / q.sum(1, keepdims=True), WQ[i])
    d = np.stack([np.sin(a), np.cos(a)], 1); mid = np.c_[d[:, 0] * r, np.full(n, y0), c[1] + d[:, 1] * r]; Wm = go(mid); rows = [(-.5, 0, -.4), (-.46, 1, -.2), (0, 1.25, 0), (.46, 1, .2), (.5, 0, .4)] if fine else [(-.5, 0, -.4), (0, 1.2, 0), (.5, 0, .4)]; V, N, WW, T, F = [], [], [], [], []
    def add(v, nr, w, tv, f): o = sum(map(len, V)); V.append(v); N.append(nr / np.maximum(np.linalg.norm(nr, axis=1, keepdims=True), 1e-9)); WW.append(w); T.append(tv); F.append(np.asarray(f) + o)
    out = np.c_[d[:, 0], np.zeros(n), d[:, 1]]; k = len(rows); v = np.concatenate([mid + [0, h * WIDE, 0] + out * t * THICK for h, t, _ in rows]); nr = np.concatenate([out + [0, u * 1.6, 0] for _, _, u in rows]); f = [q for i in range(k - 1) for j in range(n) for q in ((i * n + j, i * n + (j + 1) % n, (i + 1) * n + j), (i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))]; add(v, nr, np.tile(Wm, (k, 1)), np.repeat([h + .5 for h, _, _ in rows], n), f)
    front = mid[np.argmin(np.abs(a))]; wf = go(front[None])[0]      # the knot: a small flattened cushion
    s, u = (12, 7) if fine else (6, 4); th, ph = np.meshgrid(np.arange(s) / s * 2 * math.pi, np.linspace(0, math.pi, u)); e = np.stack([np.sin(ph) * np.cos(th), np.sin(ph) * np.sin(th), np.cos(ph)], -1).reshape(-1, 3); e = np.sign(e) * np.abs(e) ** .8; add(front + [0, 0, .006] + e * [.027, .023, .013], e / [.027, .023, .013], np.tile(wf, (len(e), 1)), np.full(len(e), .5) + e[:, 1] * .4, [q for i in range(u - 1) for j in range(s) for q in ((i * s + j, (i + 1) * s + j, i * s + (j + 1) % s), (i * s + (j + 1) % s, (i + 1) * s + j, (i + 1) * s + (j + 1) % s))])
    cloth_ = np.r_[P[outer], legs['P'][legs['lift_ok']]]; hip = np.zeros(22); hip[B['Hips']] = 1.
    for sx, L, lean, S_ in ((1, .245, .30, 'Left'), (-1, .225, .36, 'Right')):      # the two ends hang from it, a little apart, on whatever cloth is behind them
        n_ = 10 if fine else 5; t = np.linspace(0, 1, n_); x = sx * (.010 + lean * L * t); y = front[1] - .008 - L * t * .95; z = np.array([cloth_[(np.abs(cloth_[:, 0] - x_) < .035) & (np.abs(cloth_[:, 1] - y_) < .03) & (cloth_[:, 2] > c[1])][:, 2].max(initial=-9) for x_, y_ in zip(x, y)]); z = np.where(z > -1, z + .009, front[2] + .006); z = np.maximum(gaussian_filter1d(z, 1.2 if fine else .6, mode='nearest'), z); z[0] = front[2] + .010
        across = np.array([math.cos(lean), sx * math.sin(lean), 0]) * .018; thigh = np.zeros(22); thigh[B[S_ + 'UpLeg']] = 1.; w = hip * (1 - .62 * smoothstep(.25, 1, t)[:, None]) + thigh * .62 * smoothstep(.25, 1, t)[:, None]; w = wf * (1 - smoothstep(0, .3, t))[:, None] + w * smoothstep(0, .3, t)[:, None]
        c_ = np.stack([x, y, z], 1); v = np.concatenate([c_ - across, c_ + [0, 0, .003], c_ + across]); nr = np.concatenate([np.tile(q, (n_, 1)) for q in ([-.35, 0, 1.], [0, 0, 1.], [.35, 0, 1.])]); add(v, nr, np.tile(w, (3, 1)), np.repeat([.06, .5, .94], n_), [q for i in range(2) for j in range(n_ - 1) for q in ((i * n_ + j, i * n_ + j + 1, (i + 1) * n_ + j), (i * n_ + j + 1, (i + 1) * n_ + j + 1, (i + 1) * n_ + j))])
    v, nr, w, tv, f = (np.concatenate(q) for q in (V, N, WW, T, F)); g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); back = (g * nr[f].mean(1)).sum(1) < 0; f[back] = f[back][:, ::-1]; w = dense_w(*top4(w)); return v, nr, w, tv, f
def with_belt(x, m, legs, fine):
    v, nr, w, t, f = belt(m, legs, fine); u, v0, h = m['belt_uv']; n = len(x['P']); inner = x['note']['inner']; F = x['F']; cut = len(F) - inner
    x.update(P=np.r_[x['P'], v], N=np.r_[x['N'], nr], W=np.r_[x['W'], w], uv=np.r_[x['uv'], np.c_[np.full(len(v), u), v0 + h * t]], F=np.r_[F[:cut], f + n, F[cut:]]); x['note'].update(tris=len(x['F']), gi=True); return x
CAST = ('grit', 'blaze', 'rook', 'nyx', 'zeal', 'orbit'); RED = '#b3243a'      # the red the karate match gives its rival, lifted: in the dojo's light the tint itself read brown. assumption: by eye
def dyed(b, colour): a = linear(np.asarray(Image.open(io.BytesIO(b)).convert('RGB'), float) / 255) * hexl(colour) * 1.25; return webp(np.clip(np.round(srgb(np.clip(a, 0, 1)) * 255), 0, 255).astype(np.uint8), 88)
def rivals(wears, work, out):
    """The finished gi carried to a rival's own body, as carry.py carries the shirts; on computers it borrows the kit set's normals and folds."""
    K_ = {}
    for who in CAST:
        w = wears[who]; sex = w['sex']; f = f'{APP}/public/models/rivals/{who}.glb'
        if sex not in K_: K_[sex] = (wearer(sex), pickle.load(open(f'{work}/{sex}.gi.nets', 'rb')), pickle.load(open(f'{work}/{sex}.gi.done', 'rb')))
        d, N_, (legs, top) = K_[sex]; r = Lite(f, d.b); r.woman = sex == 'female'; size = []
        for i, tier in enumerate(('', '.mobile')):
            q = {k: carried(d, r, N_[k][i]) for k in N_}; [off_the_skin(r, m, *((.0028, .009) if i == 0 else (.0055, .020))) for m in q.values()]; room_for_arms(r, q['gi']); q['gipants'].pop('tuck', None); lie_over(r, q['gipants'], [q['gi']]); tuck(q['gipants'], [q['gi']]); inner_last(q['gi']); o = []
            for k, x, node, slot, item in (('gipants', legs[i], 'Kit_shorts_' + w['bottomId'], 'shorts', w['bottomId']), ('gi', top[i], 'Kit_tops_' + w['topId'], 'tops', w['topId'])):
                m = q[k]; n = len(m['P']); y = dict(name=node, target=node, slot=slot, items=[item], P=m['P'], N=m['N'], W=m['W'], uv=x['uv'][:n], uv2=None, F=m['F'], base=dyed(x['base'], RED), note={**{a: b for a, b in x['note'].items() if a not in ('tuck', 'share')}, 'tris': len(m['F']), 'inner': m['inner'], 'dyed': True, **({'tuck': m['tuck']} if 'tuck' in m else {}), **({'share': [f'/models/kits/sets/fel-kit-{sex}.gi.tailored.glb', ITEMS[k][0]]} if i == 0 else {})}); o.append(with_belt(y, m, q['gipants'], i == 0) if k == 'gi' else y)
            size.append(write_set(f'{out}/{who}.gi.tailored{tier}.glb', f, o) // 1024)
        print(who, sex, size, 'kB', flush=True)
if __name__ == '__main__' and '--rivals' in A_: rivals(json.load(open(os.path.expanduser(opt('--rivals')))), opt('--work', os.path.expanduser('~/fel-tailor')), opt('--out', APP + '/public/models/kits/sets/rivals'))
elif __name__ == '__main__':
    who = opt('--who'); assert who in KIT; h = float(opt('--h', .0075)); work = opt('--work', os.path.expanduser('~/fel-tailor')); t0 = time.time(); d = wearer(who); made = {}
    if '--pack' in A_:
        legs, top = pickle.load(open(f'{work}/{who}.gi.done', 'rb')); [x['note'].update(gi=True) for x in top]
        for i, tier in enumerate(('', '.mobile')): print(write_set(f"{opt('--out', APP + '/public/models/kits/sets')}/fel-kit-{who}.gi.tailored{tier}.glb", KIT[who], [legs[i], top[i]]) // 1024, 'kB')
        sys.exit()
    if '--again' in A_: gs, g = (pickle.load(open(f'{work}/{who}.{k}.sim', 'rb')) for k in ('gipants', 'gi'))
    else:
        gs = simulate(d, 'gipants', h); pickle.dump({k: v for k, v in gs.items() if k != 'runs'}, open(f'{work}/{who}.gipants.sim', 'wb'), -1); g = simulate(d, 'gi', h, under=Under(gs, gs['runs'])); g.pop('runs'); pickle.dump(g, open(f'{work}/{who}.gi.sim', 'wb'), -1)
    print('draped', round(time.time() - t0), 's', flush=True); learn(d, gs); learn(d, g); yoke(d, g, soft=1., room=0., end=(.24, .34)); ride(g, gs); N_ = {k: nets(d, q, k)[:2] for k, q in (('gipants', gs), ('gi', g))}; [sewn_right(m, k) for k in N_ for m in N_[k]]
    for k in N_: [off_the_skin(d, m, *((.0028, .009) if i == 0 else (.0055, .020))) for i, m in enumerate(N_[k])]
    [room_for_arms(d, m) for m in N_['gi']]
    for i in (0, 1): lie_over(d, N_['gipants'][i], [N_['gi'][i]]); tuck(N_['gipants'][i], [N_['gi'][i]])
    legs = finished(d, gs, 'gipants', *N_['gipants']); top = finished(d, g, 'gi', *N_['gi'], paint=wrap(g, V_LOW[d.woman]), spot=paint_belt)
    for i, m in enumerate(N_['gi']):
        at, wt = Read(g).where(m['Id'], m['UR']); m['ref'] = np.einsum('nk,nkd->nd', wt, g['X'][:, 3:6][at]); top[i] = with_belt(top[i], m, N_['gipants'][i], i == 0)
    for x in legs + top: x['mode'], x['on'] = 'add', x['target']      # no body carries one of its own
    pickle.dump(N_, open(f'{work}/{who}.gi.nets', 'wb'), -1); pickle.dump((legs, top), open(f'{work}/{who}.gi.done', 'wb'), -1); print('baked', round(time.time() - t0), 's')
    for i, tier in enumerate(('', '.mobile')): f = f"{opt('--out', APP + '/public/models/kits/sets')}/fel-kit-{who}.gi.tailored{tier}.glb"; print(f, write_set(f, KIT[who], [legs[i], top[i]]) // 1024, 'kB', len(legs[i]['F']), len(top[i]['F']), 'triangles')
