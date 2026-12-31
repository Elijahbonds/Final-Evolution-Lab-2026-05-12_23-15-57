# make.py: the tailor, one command. Cuts, sews, drapes, poses, weighs, nets, bakes and packs the garments for one body.
#   <blender python> -P scripts/avatar/tailor/make.py --who male|female [--legs shorts|joggers] [--tops jersey,tee|sweat] [--h .0065] [--work <dir outside the repo>] [--out public/models/kits/sets]
# → <out>/fel-kit-<who>.tailored.glb (computers) and .tailored.mobile.glb (phones). About three minutes a body.
import sys, os, time, pickle; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import *; from sim import _q
A_ = sys.argv[1:]; opt = lambda k, d=None: A_[A_.index(k) + 1] if k in A_ else d
ITEMS = {'gi': ('Kit_tops_top_gi', 'Kit_tops_top_lab', 'tops', ['top_gi']), 'gipants': ('Kit_shorts_pants_gi', 'Kit_shorts_shorts_court', 'shorts', ['pants_gi']), 'sweat': ('Kit_tops_top_sweat', 'Kit_tops_top_lab', 'tops', ['top_sweat']), 'joggers': ('Kit_shorts_pants_joggers', 'Kit_shorts_shorts_court', 'shorts', ['pants_joggers']), 'jersey': ('Kit_tops_top_basketball', 'Kit_tops_top_lab', 'tops', ['top_basketball']), 'tee': ('Kit_tops_top_lab', 'Kit_tops_top_lab', 'tops', ['top_lab', 'top_bonds']), 'football': ('Kit_tops_top_football', 'Kit_tops_top_lab', 'tops', ['top_football']), 'baseball': ('Kit_tops_top_baseball', 'Kit_tops_top_lab', 'tops', ['top_baseball']), 'shorts': ('Kit_shorts_shorts_court', 'Kit_shorts_shorts_court', 'shorts', ['shorts_court', 'shorts_glitch'])}
CLOTH = {'gi': 'sweat', 'gipants': 'joggers'}      # which weave and which folds the game gives them (clothFolds.ts)
DESK = {'gi': (.0175, 2048), 'gipants': (.0195, 2048), 'sweat': (.0165, 2048), 'joggers': (.0180, 2048), 'jersey': (.0138, 2048), 'tee': (.0149, 2048), 'shorts': (.0158, 2048)}; PHONE_H = {'gi': .038, 'gipants': .042, 'sweat': .036, 'joggers': .040, 'jersey': .031, 'tee': .031, 'shorts': .036}
MOST = {'gi': (7200, 1750, 900), 'gipants': (5900, 1300, 700), 'sweat': (7900, 1900, 950), 'joggers': (5900, 1300, 700), 'jersey': (7900, 1750, 800), 'tee': (7900, 1750, 860), 'shorts': (5900, 1100, 560)}      # triangles, computers and phones (limits: 8,000 and 6,000; a phone's kit well under today's 3,200)
def nets(d, g, k):
    out = []
    for h, rows, most, hb in ((DESK[k][0], FINE, MOST[k][0], dict(neck=.010, arm=.010, cuff=.011, hem=.013, waist=.014)), (PHONE_H[k], PHONE, MOST[k][1], dict(neck=.020, arm=.022, cuff=.024, hem=.030, waist=.030)), (PHONE_H[k] * 1.45, PHONE, MOST[k][2], dict(neck=.030, arm=.032, cuff=.036, hem=.045, waist=.046))):      # the last: what a rival wears on a phone (theirs are 1,250 triangles today)
        while True:
            m = net(g, h, dict(hb, seam=h), rows_of(k, rows is FINE))
            if len(m['F']) <= most: break
            h *= 1.03      # a bigger body, a wider mesh: the same count
        wear(d, g, m, 2 if rows is FINE else 4); out.append(m)
    for m in out: m['lift_ok'] = np.array([not (nm in BAND and ch < 0) for (nm, r), ch in zip(m['row'], m['chart'])])
    return out
def ride(g, under, reach=(.21, .08)):
    """A shirt's tail lies on the seat and the hips and goes where they go: its lowest hand's breadth takes the weights of what it lies on. Hung from the spine alone it was cut through by the seat whenever the body arched back (a dunk)."""
    k = smoothstep(reach[0], reach[1], edge_dist(g, ('hem',)))[:, None]; dd, i = cKDTree(under['poses']['idle']).query(g['poses']['idle'], k=16); q = np.exp(-(dd / (dd[:, :1] + .015)) ** 2); Wu = np.einsum('nk,nkb->nb', q / q.sum(1, keepdims=True), under['Wl'][i]); W = g['Wl'] * (1 - k) + Wu * k; W = smooth(W, adjacency(g['Fw'], g['n']), 6, .5); g['Wl'] = dense_w(*top4(np.where(k > 0, W, g['Wl'])))
def lie_over(d, shorts, tops, gap=.0055):
    """The shorts lie under whatever top is worn, in every pose the hoops game plays (poses.json) and the tailor's own. High under the top the shorts give way (their skin is never
    drawn there); near the top's hem the top gives way instead, by a few millimetres, so the shorts never sink into the skin that shows below it."""
    Ls = [clip_pose(k) for k in _q] + list(key_poses().values()); weld = lambda m: (lambda w, i: (w, i, m['P'][i], m['W'][i], m['N'][i]))(m['w'], np.unique(m['w'], return_index=True)[1]); clean = lambda F: F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    ws, fs, Ps, Ws, Ns = weld(shorts); As = adjacency(clean(ws[shorts['F']]), len(Ps)); deep = np.full(len(Ps), 9.); need = np.zeros(len(Ps)); T = []
    for t in tops:
        w, f, P, W, N = weld(t); F = clean(w[t['F']]); outer = np.zeros(len(P), bool); outer[w[t['lift_ok']]] = True; hem = np.unique([w[i] for i, (nm, r) in enumerate(t['row']) if nm == 'hem']); T.append(dict(w=w, P=P, W=W, N=N, F=F, outer=outer, hem=P[hem], out=np.zeros(len(P)), A=adjacency(F, len(P)), low=P[:, 1] < P[hem][:, 1].mean() + .16)); deep = np.minimum(deep, np.clip(Ps[:, 1] - P[hem][:, 1].mean(), -1, 1))
    room = .034 * smoothstep(.035, .075, deep) + .022 * smoothstep(.085, .13, deep)      # how far the shorts may draw in, by how far above the hem they lie
    for L in Ls:
        M = posed(d.b['rig'], L); p, nr = skin(Ps, Ws, M, Ns); near = deep > -.03
        for t in T:
            q, tn = skin(t['P'], t['W'], M, t['N']); k = np.flatnonzero(t['outer'] & t['low']); q2, G, tn2, id_ = subdivide(q, t['F'], tn, np.arange(len(q))[:, None].astype(float)); ok = np.ones(len(q2), bool); ok[:len(q)] = t['outer']; dd, i = cKDTree(q2[ok]).query(p[near]); a, b = q2[ok][i], tn2[ok][i]; b = b / np.maximum(np.linalg.norm(b, axis=1, keepdims=True), 1e-9); h = ((p[near] - a) * b).sum(1); c = (dd < .045) & (np.linalg.norm(p[near] - a - b * h[:, None], axis=1) < .020) & (((nr[near] * b).sum(1) > .2) | (deep[near] > .09)); v = np.flatnonzero(near)[c]; need[v] = np.maximum(need[v], h[c] + gap)
            left = np.where(c, h + gap - room[near], 0); src = p[near][left > 0]; am = left[left > 0]      # what the shorts may not give, the top does
            if len(am):
                dd, i = cKDTree(src).query(q[k], k=4, distance_upper_bound=.03); i = np.minimum(i, len(am) - 1); g_ = np.where(np.isfinite(dd), am[i] * np.exp(-(np.where(np.isfinite(dd), dd, 9) / .014) ** 2), 0).max(1); t['out'][k] = np.maximum(t['out'][k], g_)
    inn = np.minimum(np.clip(need, 0, .056), room); inn = np.maximum(inn, np.minimum(smooth(inn[:, None], As, 3, .5)[:, 0], room)); high = smoothstep(.07, .10, deep)[:, None]; mid = Ps[deep > .07]; mid = (mid.max(0) + mid.min(0)) / 2 if len(mid) else np.zeros(3); flat = (Ps - mid) * [1, 0, 1]; flat /= np.maximum(np.linalg.norm(flat, axis=1, keepdims=True), 1e-9); into = Ns * (1 - high) + flat * high; into /= np.maximum(np.linalg.norm(into, axis=1, keepdims=True), 1e-9)      # at the waistband straight in towards the middle, rolled edge and all
    shorts['P'] = shorts['P'] - into[ws] * inn[ws][:, None]; shaded(d, shorts); print(f'  shorts under the top: drawn in at {(inn > .001).sum()} of {len(Ps)} points, most {inn.max() * 1000:.0f} mm', end='')
    for t, m in zip(T, tops): o = np.clip(t['out'], 0, .012); o = np.maximum(smooth(o[:, None], t['A'], 3, .6)[:, 0], o * .6); o[~t['outer']] = o[~t['outer']]; m['P'] = m['P'] + np.where(True, vnormals(smooth(t['P'], t['A'], 6), t['F'])[t['w']], 0) * o[t['w']][:, None]; shaded(d, m); print(f'; top let out at {(o > .001).sum()}, most {o.max() * 1000:.0f} mm', end='')
    print()
def off_the_skin(d, m, gap=.0028, most=.009):
    """In every pose the garment is let out, by a few millimetres at most, where the skin would come through it."""
    w = m['w']; f = np.unique(w, return_index=True)[1]; P, W, N = m['P'][f], m['W'][f], m['N'][f]; F = w[m['F']]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; A = adjacency(F, len(P)); need = np.zeros(len(P)); B_, G, WB = subdivide(d.R, d.F, d.W); lo, hi = P[:, 1].min() - .05, P[:, 1].max() + .05; WB = WB / WB.sum(1, keepdims=True); keep = (B_[:, 1] > lo) & (B_[:, 1] < hi) & (np.abs(B_[:, 0]) < np.abs(P[:, 0]).max() + .05)
    e = np.unique(np.sort(np.r_[F[:, :2], F[:, 1:], F[:, ::2]], 1), axis=0); n0 = len(P); Wa = np.r_[W, (W[e[:, 0]] + W[e[:, 1]]) / 2]; needs = np.zeros(len(Wa))      # the middles of the edges too: a wide net's straight edge cuts through a round arm its corners clear
    for L in [clip_pose(k) for k in _q] + list(key_poses().values()):
        M = posed(d.b['rig'], L); q = skin(B_, WB, M); nb = vnormals(q, G); p = skin(P, W, M); p = np.r_[p, (p[e[:, 0]] + p[e[:, 1]]) / 2]; dd, i = cKDTree(q[keep]).query(p); a, b = q[keep][i], nb[keep][i]; h = ((p - a) * b).sum(1); own = np.minimum(WB[keep][i], Wa).sum(1) > .25; needs = np.maximum(needs, np.where(own & (dd < .035) & (np.abs(h) > dd * .6), gap - h, 0))      # only the skin a point goes with: an arm pressed to the side is not a sleeve too tight
    need = needs[:n0].copy(); [np.maximum.at(need, e[:, k], needs[n0:]) for k in (0, 1)]
    rim = np.unique(w[[i for i, (nm, r) in enumerate(m['row']) if nm in BAND and m['chart'][i] <= 0]]); arm = np.zeros(len(P)); arm[w[np.array(m.get('sleeve', np.zeros(len(w)))) > .5]] = 1; need = need * np.maximum(arm, smoothstep(.10, .06, cKDTree(P[rim]).query(P)[0]))      # further in the skin is not drawn at all, and the cloth keeps its own folds
    o = np.clip(need, 0, most); o = np.maximum(smooth(o[:, None], A, 9 if len(P) > 1500 else 3, .6)[:, 0], o * .35); o = smooth(o[:, None], A, 3, .5)[:, 0]; out = np.ones(len(P)); out[w[m['lift_ok']]] = 1; nn = vnormals(smooth(P, A, 5), F); m['P'] = m['P'] + nn[w] * o[w][:, None]; shaded(d, m); print(f'  let out off the skin at {(o > .001).sum()} of {len(P)} points, {(need > most).sum()} wanted more')
SPORTS = ('tee', 'sweat')      # the tops worn in every sport, not in hoops alone: their shoulders are set with the arms out (yoke)
PHONE_PX = {'jersey': 384}      # a phone's picture: 256 but for the jersey, whose collar is read; the memory of a match stays today's
def room_for_arms(d, m, keep=.004):
    """In a run the upper arm brushes the ribs, and a shirt that stands off them swallows it. Under the arm the side is taken in, in the sixteen poses seen most, by as much as the arm presses and never closer to the skin than keep."""
    w = m['w']; f = np.unique(w, return_index=True)[1]; P, W, N = m['P'][f], m['W'][f], m['N'][f]; F = w[m['F']]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; A = adjacency(F, len(P)); B_, G, WB = subdivide(d.R, d.F, d.W); WB = WB / WB.sum(1, keepdims=True); arm = sum(WB[:, B[s + b]] for s in ('Left', 'Right') for b in ('Arm', 'ForeArm')); limb = arm > .6; mine = np.zeros(len(P)); mine[w[m['sleeve'] > .5]] = 1; mine = np.maximum(mine, W[:, B['LeftArm']] + W[:, B['RightArm']] > .25); need = np.zeros(len(P))
    for k in list(_q)[:16]:
        M = posed(d.b['rig'], clip_pose(k)); q = skin(B_, WB, M); nb = vnormals(q, G)[limb]; q = q[limb]; p = skin(P, W, M); dd, i = cKDTree(q).query(p); h = ((p - q[i]) * nb[i]).sum(1); need = np.maximum(need, np.where((dd < .045) & (h < 0) & (np.abs(h) > .5 * dd), .003 - h, 0))
    trunk = B_[arm < .3]; tn = vnormals(B_, G)[arm < .3]; dd, i = cKDTree(trunk).query(P); have = np.maximum(((P - trunk[i]) * tn[i]).sum(1) - keep, 0); rim = np.unique(w[[j for j, (nm, r) in enumerate(m['row']) if nm in BAND]]); have = have * smoothstep(.01, .05, cKDTree(P[rim]).query(P)[0]) * (mine < .5)
    o = np.minimum(smooth(np.minimum(need, .03)[:, None], A, 8 if len(P) > 1500 else 2, .5)[:, 0], have); o = np.minimum(smooth(o[:, None], A, 6 if len(P) > 1500 else 2, .5)[:, 0], have); m['P'] = m['P'] - vnormals(smooth(P, A, 5), F)[w] * o[w][:, None]; shaded(d, m); print(f'  taken in under the arms at {(o > .001).sum()} of {len(P)} points, most {o.max() * 1000:.0f} mm')
TRIM_OF = {'gi': 1., 'gipants': 1.}      # a gi is one cloth all over
TRIM = .60      # a rib collar, arm binding and waistband a shade deeper than the cloth. assumption: by eye
def fold_picture(d, g, k, m, sh, px=512):
    """RGBA: how two other states' folds differ from the standing ones. A top: arms up, crouch. Shorts: the thigh drawn up, the thigh trailing (each half from the pose where
    that leg does it)."""
    small = Sheet(g, [m], 1024); K = key_poses(); names = ('idle', 'up', 'crouch') if k not in LEGS else ('idle', 'crouch', 'run_a', 'run_b'); o, _, hit, uv = bake(d, g, m, small, names)
    if k in LEGS:
        lean = lambda n, s: posed(d.b['rig'], K[n])[B[s + 'UpLeg']][2, 1]      # how far a leg's down goes back
        tri, bc = raster(uv, m['F'], 1024); x = lerp(m['P'][:, :1], m['F'], tri, bc)[..., 0]; back = {s: max(('run_a', 'run_b'), key=lambda n: lean(n, s)) for s in ('Left', 'Right')}; b = np.where((x > 0)[..., None], o[back['Left']], o[back['Right']]); a = o['crouch']; print('  trailing', back, {n: round(float(lean(n, 'Left')), 2) for n in ('run_a', 'run_b')})
    else: a, b = o['up'], o['crouch']
    n = lambda v: v / np.maximum(np.linalg.norm(v, axis=2, keepdims=True), 1e-9); from scipy.ndimage import gaussian_filter; soft = lambda v: gaussian_filter(np.where(hit[..., None], v, 0), (1.2, 1.2, 0)); q = np.concatenate([soft(n(a) - n(o['idle']))[..., :2], soft(n(b) - n(o['idle']))[..., :2]], 2)
    q = shrink(np.clip(dilate(q, hit), -1, 1), 1024 // px); im = np.clip(np.round((q * .5 + .5) * 255), 1, 254).astype(np.uint8); f = io.BytesIO(); Image.fromarray(im, 'RGBA').save(f, 'WEBP', quality=88, alpha_quality=80, method=6, exact=True); return f.getvalue()
def inner_last(m):
    """The turned-in insides at the end of the triangle list: the game asks only the outside where the cloth lies (bodyMask.ts)."""
    if 'tuck' in m: return m      # already in order
    q = (~m['lift_ok'][m['F']]).any(1); m['F'] = np.r_[m['F'][~q], m['F'][q]]; m['inner'] = int(q.sum()); return m
def tuck(shorts, tops, over=.015):
    """What of the shorts lies well under every top they are worn with: those triangles sit together in the list, and the game leaves them out while such a top is on (clothTailored.tuckShorts). In a deep bend the belly folds past the waistband, and nothing else keeps it from showing."""
    y = max(max(t['P'][i, 1] for i, (nm, r) in enumerate(t['row']) if nm == 'hem') for t in tops) + over; inner_last(shorts); F = shorts['F']; n = len(F) - shorts['inner']; up = (shorts['P'][F][:, :, 1] > y).all(1); a, b = np.flatnonzero(~up[:n]), np.flatnonzero(up[:n]); c, e = n + np.flatnonzero(up[n:]), n + np.flatnonzero(~up[n:]); shorts['F'] = F[np.r_[a, b, c, e]]; shorts['tuck'] = [int(len(a)), int(len(b) + len(c))]; print(f"  not drawn under a top: {shorts['tuck'][1]} of {len(F)} triangles")
def finished(d, g, k, a, b, style=None, paint=None, spot=None):
    """style: another ITEMS row wearing this same garment (a football shirt is the T-shirt's drape), paint(g, sh) → its own shade (stripes, a button band); it borrows the plain one's normals and folds."""
    out = []
    for m, px, tier in ((a, DESK[k][1], 'desk'), (b, 2 * PHONE_PX[k] if k in PHONE_PX else 1024, 'phone')):
        sh = Sheet(g, [m], px); n, shade, hit, uv = bake(d, g, m, sh, ('idle',)); H, S, tr = needlework(g, sh, FINE); nn = finish(n['idle'], H, sh); base = np.clip(shade * S, 0, 1) * (1 - (1 - TRIM_OF.get(k, TRIM)) * tr)
        base = base if paint is None else base * paint(g, sh); nn = nn / np.maximum(np.linalg.norm(nn, axis=2, keepdims=True), 1e-9); hit = hit | (raster(sh.uv(g['Id'], g['U']), g['F'], px)[0] >= 0)
        if spot is not None: spot(sh, m, base, nn, hit)      # what else has a place on this sheet (a gi's belt)
        if tier == 'phone': nn, base, hit = (lambda q: (shrink(np.where(hit[..., None], nn, [0, 0, 1.]), q), shrink(np.where(hit, base, 1.), q), shrink(hit.astype(float), q) > .5))(px // PHONE_PX.get(k, 256))
        if tier == 'phone':      # one picture and no normal map on a phone: what light from above and a little from the front makes of the folds is painted into the colour. assumption: strength by eye
            base = np.clip(base * np.clip(1 + .62 * nn[..., 1] - .55 * (1 - nn[..., 2]), .55, 1.22) * .94, 0, 1)
        pn, pb = pictures(nn, base, hit, (86, 88)); pn = pn if tier == 'desk' and style is None else None; src, F, uv2 = print_uv(g, inner_last(m)) if k not in LEGS else (np.arange(len(uv)), inner_last(m)['F'], None); 
        if k in ('tee', 'sweat', 'gi') and style != 'football': src, F, uv2 = np.arange(len(uv)), m['F'], None
        nm, tgt, slot, items = ITEMS[style or k]; out.append(dict(name=nm, target=tgt, on=nm, slot=slot, items=items, P=m['P'][src], N=m['N'][src], W=m['W'][src], uv=uv[src], uv2=uv2, F=F, normal=pn, base=pb, folds=fold_picture(d, g, k, m, sh) if tier == 'desk' and style is None else None, note=dict(side=round(sh.side, 4), tris=len(F), inner=m['inner'], cloth=CLOTH.get(k, k), **({'armsOut': True} if k in SPORTS + ('gi',) else {}), **({'tuck': m['tuck']} if 'tuck' in m else {}), **({'share': [f'/models/kits/sets/fel-kit-{d.name}.tailored.glb', ITEMS[k][0]]} if style and tier == 'desk' else {})))); print(f'{k} {tier}: {len(F)} triangles, {sh.side:.2f} m on {px} px, pictures {len(pn or b'') // 1024}+{len(pb) // 1024} kB', flush=True)
    return out
if __name__ == '__main__':
    who = opt('--who'); tops = opt('--tops', 'jersey,tee').split(','); h = float(opt('--h', .0065)); work = opt('--work', os.path.expanduser('~/fel-tailor')); t0 = time.time(); os.makedirs(work, exist_ok=True); assert not os.path.abspath(work).startswith(os.path.dirname(APP) + os.sep)
    legs = opt('--legs', 'shorts'); d = wearer(who); keep = f'{work}/{who}.{legs}.sim'; fresh = '--again' not in A_
    if fresh or not os.path.exists(keep): gs = simulate(d, legs, h); pickle.dump(gs, open(keep, 'wb'), -1)
    else: gs = pickle.load(open(keep, 'rb'))
    made = {}
    for k in [legs] + tops:
        f = f'{work}/{who}.{k}.sim'
        if k == legs: g = gs
        elif fresh or not os.path.exists(f): g = simulate(d, k, h, under=Under(gs, gs['runs'])); g.pop('runs'); pickle.dump(g, open(f, 'wb'), -1)
        else: g = pickle.load(open(f, 'rb'))
        learn(d, g)
        if k in SPORTS: yoke(d, g)
        if k != legs: ride(g, gs)
        made[k] = (g, nets(d, g, k)); [sewn_right(m, k) for m in made[k][1]]; print(k, 'sewn', round(time.time() - t0), 's', flush=True)
    for k in made: [off_the_skin(d, m, *((.0028, .009) if i == 0 else (.0055, .020))) for i, m in enumerate(made[k][1])]      # a phone's wider net cuts corners: it stands a little further off
    for k in tops: [room_for_arms(d, m) for m in made[k][1]]
    for i in (0, 1, 2): lie_over(d, made[legs][1][i], [made[k][1][i] for k in tops]); tuck(made[legs][1][i], [made[k][1][i] for k in tops])
    done = [finished(d, g, k, *ab[:2]) for k, (g, ab) in made.items()]; [pickle.dump(ab, open(f'{work}/{who}.{k}.nets', 'wb'), -1) for k, (g, ab) in made.items()]; print('baked', round(time.time() - t0), 's', flush=True)
    if who in KIT and legs == 'shorts':
        out = opt('--out', f'{APP}/public/models/kits/sets')
        for i, tier in enumerate(('', '.mobile')): f = f'{out}/fel-kit-{who}.tailored{tier}.glb'; print(f, write_set(f, KIT[who], [x[i] for x in done]) // 1024, 'kB')
