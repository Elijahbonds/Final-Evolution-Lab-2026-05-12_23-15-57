# rival_cloth.py: an opponent's own clothes on his finished body. The garments are the tailor's (scripts/avatar/tailor, lane cloth-bar): draped once on the finished man
# and once on the finished woman, then carried onto each opponent by carry.py, let out where skin would show and laid over each other as the tailor does it. What each
# one wears, in which colours, with which print, is the roster's own (../rivalWear.mts, as prints.mts writes it down). Nothing is cut, sewn or folded here.
#   once a body:   <blender python> -P ../tailor/make.py --who hero_one --tops jersey,tee --h .0085 --work <cloth work>     (and --who cast_one)
#   once:          npx tsx scripts/avatar/tailor/prints.mts <cloth work>/prints
import sys, os, copy, pickle, json; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '../tailor'))
import carry as K
from carry import *
from sim import _q
from hlib import *
K.webp = lambda a, q: a      # the pictures stay arrays: build.py puts them on its own sheets
MID = {'jersey': (.0215, 3700), 'tee': (.0215, 3700), 'shorts': (.0255, 2500)}      # a finished body's phone file has room for a closer net than a crowd's: spacing, and the most triangles
def nets_of(d, g, k, work, base):
    """The computer's net, as close as the tailor's, and one for phones: worked out once a garment and kept beside the drape."""
    f = f'{work}/{base}.{k}.pair'
    if not os.path.exists(f) or os.path.getmtime(f) < os.path.getmtime(f'{work}/{base}.{k}.learnt'):
        out = []
        for h, most, hb, fine, n in ((DESK[k][0], MOST[k][0], dict(neck=.010, arm=.010, cuff=.011, hem=.013, waist=.014), True, 2), (*MID[k], dict(neck=.016, arm=.017, cuff=.019, hem=.022, waist=.022), False, 3)):
            while True:
                m = net(g, h, dict(hb, seam=h), rows_of(k, fine))
                if len(m['F']) <= most: break
                h *= 1.03
            wear(d, g, m, n); m['lift_ok'] = np.array([not (nm in BAND and ch < 0) for (nm, r), ch in zip(m['row'], m['chart'])]); sewn_right(m, k); out.append(m)
        pickle.dump(out, open(f, 'wb'), -1)
    return pickle.load(open(f, 'rb'))
def relief(d, g, k, m, px, f):
    """The cloth's folds, stitches and rib as a normal map, and how matte it is: the same for everyone who wears it, so made once."""
    if not os.path.exists(f):
        sh = Sheet(g, [m], px); n, shade, hit, uv = bake(d, g, m, sh, ('idle',)); H, S, tr = needlework(g, sh, FINE); nn = finish(n['idle'], H, sh); nn = nn / np.maximum(np.linalg.norm(nn, axis=2, keepdims=True), 1e-9); hit = hit | (raster(sh.uv(g['Id'], g['U']), g['F'], px)[0] >= 0); orm = np.zeros((px, px, 3)); orm[..., 0] = np.clip(np.clip(shade * S, 0, 1), .4, 1); orm[..., 1] = .84 - .04 * tr
        np.savez_compressed(f, normal=np.clip(np.round(encode_n(dilate(nn, hit)) * 255), 0, 255).astype(np.uint8), orm=np.clip(np.round(dilate(orm, hit) * 255), 0, 255).astype(np.uint8))
    z = np.load(f); return z['normal'], z['orm']
def hung(d, m, name):
    """The garment as it hangs on him, in the words skinfit.covered asks in: where its open edges run, so the skin under it is left out as far as the cloth goes."""
    w = m['w']; n = w.max() + 1; f = np.unique(w, return_index=True)[1]; F = w[m['F']]; on = [set() for _ in range(n)]; edge = {'neck': 'neck', 'hem': 'hem', 'cuff': 'hem', 'waist': 'waist', **({'arm': 'arm'} if name == 'jersey' else {})}
    for i, ((nm, r), ch) in enumerate(zip(m['row'], m['chart'])):
        if nm in edge and abs(ch) < 7e-4: on[w[i]].add(edge[nm])
    return dict(name=name, P=skin(m['P'][f], m['W'][f], d.M), Fw=F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])], w=np.arange(n), on=on)
def known(d, f, under=None):
    """The drape with its weights learnt (make.py keeps the bare drape), kept beside it. A shirt's tail rides on the shorts, as the tailor has it."""
    w = f[:-4] + '.learnt'
    if os.path.exists(w) and (not os.path.exists(f) or os.path.getmtime(w) >= os.path.getmtime(f)): return pickle.load(open(w, 'rb'))
    g = pickle.load(open(f, 'rb')); learn(d, g); under and ride(g, under); pickle.dump(g, open(w, 'wb'), -1); return g
def rival_clothes(r, who, work, size):
    """r: the body as cloth.Dress holds it. (A shirt or shorts his own sheet colours otherwise than the roster's table are worn as the sheet says: four are seen in other colours today than that table names.) → (top's name, {'desk'|'phone': [(net, uv, {base, normal, orm}) for top and shorts]})"""
    name = who['id']; w = dict(json.load(open(f'{work}/prints/wear.json'))[name]); woman = w['sex'] == 'female'; base = 'cast_one' if woman else 'hero_one'; d = wearer(base); b = r.b; assert (d.b['idx'] == b['idx']).all(), 'the two bodies are not the same net'
    r = copy.copy(d); r.b = {**d.b, 'p': b['p'], 'W': b['W'], 'rig': b['rig']}; w_ = d.b['weld']; F, _, r.R, r.W, _ = compact(w_[b['idx']], *r._welded(w_)); assert (F == d.F).all()      # his body in the words of the one it was draped on: the same points, sewn together the same way
    top = 'jersey' if w['top'] == 'tank' else 'tee'; mine = {k: '#%02x%02x%02x' % tuple(np.clip(np.round(srgb(np.array(who['kit'][q])) * 255), 0, 255).astype(int)) for k, q in (('jersey', 'main'), ('shorts', 'shorts'))}; w['shirt'] = K.shirt(f'{APP}/public/models/rivals/{name}.glb') if mine['jersey'] == w['jersey'].lower() else mine['jersey']; w['shorts'] = mine['shorts']; g = {'shorts': known(d, f'{work}/{base}.shorts.sim')}; g = {top: known(d, f'{work}/{base}.{top}.sim', g['shorts']), **g}; raw = {k: [own_sides(d, m) for m in nets_of(d, g[k], k, work, base)] if k == 'jersey' else nets_of(d, g[k], k, work, base) for k in g}; out = {}
    for k in g: g[k]['shape'] = raw[k][0]['shape']
    for i, tier in enumerate(('desk', 'phone')):
        m = {k: K.carried(d, r, raw[k][i]) for k in g}
        underarm(r, m[top])
        for k in m: off_the_skin(r, m[k], *((.0028, .024) if i == 0 else (.0045, .026)))
        room_for_arms(r, m[top])
        clear(r, m['shorts'], .004 if i == 0 else .006)
        if top == 'tee': clear(r, m[top], .003 if i == 0 else .005, .020, ('Arm', 'ForeArm'), 'cuff', (.28, .20)); closer(r, m[top], .010 if i == 0 else .013); evened(r, m[top])
        lie_over(r, m['shorts'], [m[top]]); out[tier] = []; low = m[top]['P'][[i for i, (nm, _) in enumerate(m[top]['row']) if nm == 'hem'], 1].mean(); y = m['shorts']['P'][:, 1]; tucked(r, m['shorts'], m[top], y - low); q = m['shorts']; q['P'], out_ = give_way(q['P'], q['W'], q['F'], q['w'], y - low, [m[top]]); shaded(r, q); q['F'] = q['F'][~out_[q['F']].all(1)]; m['shorts']['F'] = m['shorts']['F'][(y[m["shorts"]["F"]] < low + .085).any(1)]      # nobody changes his clothes: what of the shorts is never seen under the top is left out, and cannot come through it
        for k in (top, 'shorts'):
            px = size if i == 0 else size // 2; nm, orm = relief(d, g[k], k, raw[k][i], px, f'{work}/{base}.{k}.{tier}.{px}.relief.npz'); K.SEWN.clear()
            paint = lambda: K.dressed(d, g[k], k, raw[k][i], px, w, {q: f'{work}/prints/{name}-{q}.png' for q in ('front', 'back') if os.path.exists(f'{work}/prints/{name}-{q}.png')} if k != 'shorts' else {}, False)
            paint(); q_ = next(iter(K.SEWN)); K.SEWN[q_] = (K.SEWN[q_][0], np.maximum(K.SEWN[q_][1], .5 + .4 * K.SEWN[q_][1]), *K.SEWN[q_][2:]); uv, base_, sh = paint()      # the shade of a hanging arm, painted into the cloth, was a black smudge once the arm went up; half of it stays, the light does the rest
            lin = linear(base_.astype(float) / 255)
            if k == 'shorts': lin = lin / K.hexl('#f2f2f2') * K.hexl(w['shorts'])      # they come white, for the game to dye: here they are worn in their own colour
            for b in w['bands']:
                if b['kind'] == 'yoke' and k != 'shorts': lin = lin * yoke(sh, g[k], b)[..., None]      # a polo's darker shoulders
            m[k]['uv'] = uv; inner_last(m[k]); out[tier].append((m[k], dict(base=np.clip(np.round(srgb(lin) * 255), 0, 255).astype(np.uint8), normal=nm, orm=orm)))
    return top, out
GAME = [np.stack([np.array([*q[b][:12], 0, 0, 0, 1], float).reshape(4, 4) for b in BONES]) for q in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'poses.json'))).values()]
def give_way(P, W, idx, weld, cov, nets, most=.040):
    """Skin no opening shows never needs to be where it was: wherever it would come out through his clothes in a move of the game it is drawn in at rest, so the
    cloth can hang as it was cut. cov: how far each point lies under the cloth from its nearest edge. → P, and the points that still come out (an arm turned half
    round at the shoulder folds the sleeve's back in on itself, and no place at rest is behind it): the skin there is left out."""
    w = np.unique(weld, return_inverse=True)[1]; f = np.unique(w, return_index=True)[1]; F = w[idx]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; p, v = P[f], W[f]; deep = smoothstep(.012, .035, cov[f]); mine = np.flatnonzero(deep > 0); arm = lambda x: sum(x[:, B[s + b]] for s in ('Left', 'Right') for b in ('Arm', 'ForeArm')); A = adjacency(F, len(p)); N = vnormals(p, F); C = [[(c, vnormals(c, m['F'], m['w'])) for m in nets for c in [skin(m['P'], m['W'], M)]] for M in GAME]
    def outside(p):
        need = np.full(len(p), -1.)
        for M, cs in zip(GAME, C):
            q = skin(p, v, M); n = vnormals(q, F); q, n = q[mine], n[mine]
            for m, (c, nc) in zip(nets, cs):
                dd, i = cKDTree(c).query(q, k=6); h = ((q[:, None] - c[i]) * nc[i]).sum(-1); ok = (dd < .06) & ((n[:, None] * nc[i]).sum(-1) > .25) & (np.abs(arm(v[mine])[:, None] - arm(m['W'])[i]) < .75); need[mine] = np.maximum(need[mine], np.where(ok.any(1), np.where(ok, h, -1).max(1), -1))
        return need
    gone = np.zeros(len(p))
    for _ in range(2):
        need = np.clip(outside(p - N * gone[:, None]) + .004, 0, most) * deep; o = need.copy()
        for _ in range(10): o = np.maximum(need, smooth(o[:, None], A, 1, .6)[:, 0])
        gone = np.minimum(gone + o * deep, most)
    p = p - N * gone[:, None]; still = (outside(p) > .002) & (cov[f] > .028); still = still | (np.asarray(A @ still.astype(float)).ravel() > 0) & (cov[f] > .028)
    if len(nets) > 1: still &= ~below_the_hem(p, v, nets[1::2])      # (the knee: a stride lifts the hem over it, and where its skin had been left out one looked into the leg)
    print(f'  skin under the clothes drawn in at {(gone > .0005).sum()} points, most {gone.max() * 1000:.0f} mm; left out at {still.sum()}'); return p[w], still[w]
def below_the_hem(p, v, shorts):
    """The points of the legs that some move of the game shows under the hem of the shorts."""
    out = np.zeros(len(p), bool)
    for M in GAME:
        q = skin(p, v, M)
        for s, x in (('Left', 1), ('Right', -1)):
            leg = np.flatnonzero(v[:, B[s + 'UpLeg']] + v[:, B[s + 'Leg']] > .5); up = q[v[:, B[s + 'UpLeg']] > .8].mean(0)
            for m in shorts: ring = skin(m['P'], m['W'], M)[[j for j, (nm, _) in enumerate(m['row']) if nm == 'hem' and m['P'][j, 0] * x > 0]]; a = up - ring.mean(0); a /= np.linalg.norm(a); out[leg] |= ((q[leg] - ring[cKDTree(ring).query(q[leg])[1]]) @ a) < 0
    return out
def clear(r, m, gap, most=.030, limb=('UpLeg', 'Leg'), edge='hem', reach=(.12, .07)):
    """A big man's thigh can still come through the hem, and his arm through the sleeve, because evening the let-out takes some of it back: here the evening may only ever add."""
    w = m['w']; f = np.unique(w, return_index=True)[1]; P, W = m['P'][f], m['W'][f]; F = w[m['F']]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; A = adjacency(F, len(P)); need = np.zeros(len(P)); leg = lambda W, s: sum(W[:, B[s + b]] for b in limb)
    Q, G, WQ = subdivide(r.R, r.F, r.W); near = (Q[:, 1] > P[:, 1].min() - .05) & (Q[:, 1] < P[:, 1].max() + .05); at = [np.flatnonzero(near & (leg(WQ, s) > .5)) for s in ('Left', 'Right')]; mine = [np.flatnonzero(leg(W, s) > .5) for s in ('Left', 'Right')]
    for M in [posed(r.b['rig'], L) for L in [clip_pose(k) for k in _q] + list(key_poses().values())] + GAME:
        q = skin(Q, WQ, M); nq = vnormals(q, G); p = skin(P, W, M)
        for a, b in zip(at, mine): dd, i = cKDTree(q[a]).query(p[b]); h = ((p[b] - q[a][i]) * nq[a][i]).sum(1); need[b] = np.maximum(need[b], np.where((dd < .05) & (np.abs(h) > dd * .5), gap - h, 0))
    hem = P[np.unique(w[[i for i, (nm, _) in enumerate(m['row']) if nm == edge]])]; need = np.clip(need, 0, most) * smoothstep(*reach, cKDTree(hem).query(P)[0]); o = need.copy()
    for _ in range(14): o = np.maximum(need, smooth(o[:, None], A, 1, .6)[:, 0])
    m['P'] = m['P'] + vnormals(smooth(P, A, 5), F)[w] * o[w][:, None]; shaded(r, m); print(f'  clear of the {limb[0]} at {(need > .0005).sum()} points, most {need.max() * 1000:.0f} mm')
def closer(r, m, keep, share=.7, most=.030, reach=(.17, .09)):
    """A sleeve cut for a bigger arm stands off a slim one, and a raised arm shows its inside as a wide dark ring or a slit: toward the cuff it is taken in, by most of what is
    more than `keep` off the skin in every move of the game. Only ever in, and never past the closest it comes. assumption: .7 of the spare room, so it still hangs loose."""
    w = m['w']; f = np.unique(w, return_index=True)[1]; P, W = m['P'][f], m['W'][f]; F = w[m['F']]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; A = adjacency(F, len(P)); limb = lambda W, s: sum(W[:, B[s + b]] for b in ('Arm', 'ForeArm')); room = np.full(len(P), .06)
    cuff = P[np.unique(w[[i for i, (nm, _) in enumerate(m['row']) if nm == 'cuff']])]; k = smoothstep(*reach, cKDTree(cuff).query(P)[0]); Q, G, WQ = subdivide(r.R, r.F, r.W); at = [np.flatnonzero(limb(WQ, s) > .5) for s in ('Left', 'Right')]; mine = [np.flatnonzero((limb(W, s) > .8) & (k > 0)) for s in ('Left', 'Right')]; k[np.setdiff1d(np.arange(len(P)), np.concatenate(mine))] = 0
    for M in [posed(r.b['rig'], key_poses()['idle'])] + GAME:
        q = skin(Q, WQ, M); p = skin(P, W, M)
        for a, b in zip(at, mine): room[b] = np.minimum(room[b], cKDTree(q[a]).query(p[b])[0])
    spare = np.clip((room - keep) * share, 0, most) * k; o = spare.copy()
    for _ in range(8): o = smooth(o[:, None], A, 1, .5)[:, 0]
    o = np.minimum(o, np.clip(room - keep * .8, 0, most))
    m['P'] = m['P'] - vnormals(smooth(P, A, 5), F)[w] * o[w][:, None]; shaded(r, m); print(f'  sleeves taken in at {(o > .0005).sum()} points, most {o.max() * 1000:.0f} mm (they stood {np.median(room[np.concatenate(mine)]) * 1000:.0f} mm off)')
def evened(r, m, reach=.14, over=.053):
    """What of a sleeve's weights goes with the arm, evened out over its length: an arm turned at the shoulder (the post up, the hook) rolled the cuff's front in on itself, and one saw
    the sleeve's inside beside it. Standing still nothing moves. assumption: over 5 cm, measured on Ace (10.6 cm2 to 3.7) and Tusk (7.6 to 5.2)."""
    w = m['w']; n = w.max() + 1; f = np.unique(w, return_index=True)[1]; W, P = m['W'][f], m['P'][f]; F = w[m['F']]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; A = adjacency(F, n); e = np.r_[F[:, :2], F[:, 1:], F[:, ::2]]; cuff = P[np.unique(w[[i for i, (nm, _) in enumerate(m['row']) if nm == 'cuff']])]
    k = (np.clip((reach - cKDTree(cuff).query(P)[0]) / (reach * .4), 0, 1) * (W[:, B['LeftArm']] + W[:, B['RightArm']] > .05))[:, None] * .6; V = W.copy()
    for _ in range(max(1, round((over / np.linalg.norm(P[e[:, 0]] - P[e[:, 1]], axis=1).mean()) ** 2))): V = V * (1 - k) + smooth(V, A, 1, 1.) * k
    V = dense_w(*top4(V)); M = posed(r.b['rig'], key_poses()['idle']); X = skin(m['P'], m['W'], M); m['W'] = V[w]; m['P'] = unskin(X, m['W'], M); shaded(r, m); print(f'  a sleeve\'s weights evened, most {np.abs(V - W).sum(1).max() / 2:.2f}')
def underarm(r, m, step=.10, reach=.11):
    """Under a sleeve the cloth goes from the arm's to the chest's within one stitch, and a raised arm pulls that stitch a foot long: here it goes over a hand's breadth."""
    w = m['w']; n = w.max() + 1; f = np.unique(w, return_index=True)[1]; W, P = m['W'][f], m['P'][f]; F = w[m['F']]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; A = adjacency(F, n); arm = W[:, B['LeftArm']] + W[:, B['RightArm']]; e = np.r_[F[:, :2], F[:, 1:], F[:, ::2]]; jump = np.abs(arm[e[:, 0]] - arm[e[:, 1]]) > step
    if not jump.any(): return
    at = P[np.unique(e[jump])]; k = smoothstep(reach, reach * .35, cKDTree(at).query(P)[0])[:, None]; low = np.zeros(n)
    for side, x in (('Left', 1), ('Right', -1)):      # only the very underside: a sleeve's back that goes half with the chest folds in on itself once the arm turns (the hook shot)
        J = r.b['rig'].at; o = J[B[side + 'Arm']]; a = J[B[side + 'ForeArm']] - o; a /= np.linalg.norm(a); u = np.array([0, 1., 0]) - a * a[1]; u /= np.linalg.norm(u); q = P[:, 0] * x > 0; h = -(P[q] - o) @ u; near = np.abs((P[q] - o) @ a) < .10; low[q] = smoothstep(.45, .85, h / max(np.percentile(h[near & (h < .16)], 98), .04))
    cuff = [i for i, (nm, _) in enumerate(m['row']) if nm == 'cuff']
    if cuff: low = low * smoothstep(.02, .06, cKDTree(m['P'][cuff]).query(P)[0])      # and the cuff itself always goes with the arm
    k = k * low[:, None]; V = W.copy(); long_ = np.linalg.norm(P[e[:, 0]] - P[e[:, 1]], axis=1).mean()
    for _ in range(int((.032 / long_) ** 2 * 2) + 1): V = V * (1 - k) + smooth(V, A, 1, .6) * k
    V = dense_w(*top4(V)); M = posed(r.b['rig'], key_poses()['idle']); X = skin(m['P'], m['W'], M); m['W'] = V[w]; m['P'] = unskin(X, m['W'], M); shaded(r, m)
def own_sides(d, m, most=.02):
    """A tank's side hangs right beside the arm, and learns half of the arm's weight from it: a raised arm then lifts the side away like a pocket. From the bottom of the arm
    hole down the side goes with the chest; over the shoulder the strap keeps its share of the arm, as the skin under it does. Standing still nothing moves."""
    a = [B[s + b] for s in ('Left', 'Right') for b in ('Arm', 'ForeArm')]; W = m['W']; arm = W[:, a].sum(1); isrim = np.array([nm == 'arm' for nm, _ in m['row']]); M = posed(d.b['rig'], key_poses()['idle']); X = skin(m['P'], W, M)
    cap = most + (1 - most) * smoothstep(.05, .14, X[:, 1] - np.percentile(X[isrim, 1], 3)); to = np.minimum(arm, cap); V = W.copy(); V[:, a] *= (to / np.maximum(arm, 1e-9))[:, None]; rest = np.setdiff1d(np.arange(22), a); V[:, rest] *= ((1 - to) / np.maximum(1 - arm, 1e-9))[:, None]
    V = dense_w(*top4(V)); o = {**m, 'W': V, 'P': unskin(X, V, M)}; print(f'  sides that went with the arm: {(arm > to + .02).sum()} points, most {arm.max():.2f}'); return shaded(d, o)
def tucked(r, m, top, up):
    """What of the shorts lies under the top goes with the top: held by its weights, a few millimetres further in, it stays behind it when he bends and strides."""
    k = smoothstep(.004, .045, up)[:, None]; out = top['lift_ok']; dd, i = cKDTree(top['P'][out]).query(m['P'], k=4); q = 1 / (dd + .004); W = np.einsum('nk,nkj->nj', q / q.sum(1, keepdims=True), top['W'][out][i]); m['P'] = m['P'] - m['N'] * (.006 * k + .012 * smoothstep(.045, .085, up)[:, None]); W = m['W'] * (1 - k) + W * k; m['W'] = W / W.sum(1, keepdims=True); shaded(r, m)
def yoke(sh, g, b):
    """A polo's darker shoulders: a straight cut across the flat pieces, and the head of each sleeve."""
    Id, U = flat_places(sh, g); t = np.ones(Id.shape)
    for i, p in enumerate(g['panels']):
        if p.kind == 'body': mid = np.abs(p.X[:, 0]) < .012; o = np.argsort(p.X[mid, 4]); v = float(np.interp(1.353, p.X[mid, 4][o], p.U[mid, 1][o]))
        else: v = p.U[:, 1].max() - .053
        q = Id == i; t[q] = 1 - b['ink'] * .8 * smoothstep(v - .001, v + .001, U[q][:, 1])
    return t
