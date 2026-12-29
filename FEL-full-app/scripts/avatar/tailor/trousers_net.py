# trousers_net.py: the trousers the game wears, from the cloth trousers.py simulated: a net for computers and one for phones, with waistband, fly, slant pockets, back
# patches and flat-felled seams drawn at their true size, and two things that only some looks have: a tape down the outer seam and a cargo pocket on each thigh
# (their triangles lie at the end of the list, `extras.felCloth.parts`; lib/babylon/core/finishedClothes.ts draws them when the look asks).
#   <blender python> -P scripts/avatar/tailor/trousers_net.py --who hero_one --out public/models/players/clothes
from trousers import *; from hoodie_net import *; from sim import _q
W_, D_ = .036, .024      # the waistband's depth and the hem's
T_ROWS = {'desk': {'waist': [(W_ + .001, W_ + .001, 0), (W_ - .001, W_ - .001, .0014), (W_ / 2, W_ / 2, .0018), (.0015, .0015, .0014), (0, -.0006, -.0004), (.0015, -.0026, -.0020), (.014, -.0155, -.0018)], 'hem': [(D_, D_, 0), (.011, .011, .0004), (.0010, .0010, .0006), (0, -.0006, -.0006), (.0010, -.0024, -.0020), (.022, -.0235, -.0018)]},
          'phone': {'waist': [(W_, W_, 0), (.0004, 0, .0014), (.012, -.013, -.0018)], 'hem': [(.018, .018, 0), (.0003, 0, .0004), (.018, -.019, -.0018)]}}
T_SIZE = {'desk': (.0178, dict(waist=.015, hem=.014), 5150), 'phone': (.0405, dict(waist=.034, hem=.032), 1160)}      # net spacing, edges, most triangles without the tape and the pockets
LEG, TAPE, BAND_, INNER, CARGO, BUTTON = range(6)      # the colour zones, in the hoodie's places: main, second, band, inside, pocket, metal
TAPE_W = .024; CARGO_AT = dict(low=.555, high=.745, front=.078, back=.092)      # the tape's width; the pocket's ends (reference heights) and how far it runs to the front and the back of the outer seam
class Chart:
    """A place of its own on the sheet for a part that is laid on."""
    curves = []
    def __init__(s, name, w, h): s.name, s.kind, s.U, s.X = name, 'part', np.array([[0., 0], [w, h]]), np.zeros((2, 28))
def outer_seams(g):
    """Each leg's outer seam as it runs on its front and its back piece, from the waist down: (line, inward normal, reference height) by arc length."""
    out = {}
    for pi, p in enumerate(g['panels']):
        ci = max((c for c, (nm, _) in enumerate(p.curves) if nm == 'seam'), key=lambda c: np.abs(p.X[p.curves[c][1], 3]).mean()); ids = p.curves[ci][1]; ids = ids if p.X[ids[0], 1] > p.X[ids[-1], 1] else ids[::-1]; U = p.U[ids]; X = p.X[ids, :3]; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(X, axis=0), axis=1))]; t = np.linspace(0, 1, 600); L = gaussian(np.stack([np.interp(t * s[-1], s, U[:, k]) for k in (0, 1)], 1), 10); d = np.gradient(L, axis=0); n = np.stack([-d[:, 1], d[:, 0]], 1); n /= np.linalg.norm(n, axis=1, keepdims=True); n *= np.sign(((p.U.mean(0) - L.mean(0)) * n.mean(0)).sum()); y = np.interp(t * s[-1], s, p.X[ids, 4])
        out[(p.name[-1], p.name[:-2])] = (pi, np.stack([np.interp(t * s[-1], s, U[:, k]) for k in (0, 1)], 1), n, y, s[-1])
    return out
def spread(P, F, k=4):
    """Points all over a surface: k steps along each edge of every triangle, as weights of its corners."""
    c = np.array([(i / k, j / k, 1 - (i + j) / k) for i in range(k + 1) for j in range(k + 1 - i)]); return np.einsum('ck,fkx->fcx', c, P[F]).reshape(-1, 3), np.repeat(F, len(c), 0), np.tile(c, (len(F), 1))
def over(m, P, F, a, b):
    """A patch lies over the cloth, never in it: where a fold of the net stands through it, it is lifted, but for its edges, which are sewn down."""
    gap, most, reach, side = (.0006, .006, .008, .0025) if b > 3 else (.0025, .020, .024, .006); near_ = m['F'][cKDTree(P[F].mean(1)).query(m['P'][m['F']].mean(1))[0] < .06]; q = spread(m['P'], near_, 5 if b > 3 else 10)[0]; mid = np.ones((a, b)); up = np.zeros(a * b)
    if b > 3: mid[:, [0, -1]] = 0
    if b > 5: mid[[0, -1]] = 0
    mid = mid.ravel(); n = vnormals(P, F)
    for _ in range(5):
        x = P + n * up[:, None]; s, ids, w = spread(x, F); ok = (w * mid[ids]).sum(1) > .6; s, ids, w = s[ok], ids[ok], w[ok]; sn = (n[ids] * w[..., None]).sum(1); sn /= np.linalg.norm(sn, axis=1, keepdims=True)
        i = cKDTree(q).query(s)[1]; h = ((q[i] - s) * sn).sum(1); flat = np.linalg.norm(q[i] - s - sn * h[:, None], axis=1); hit = (flat < side) & (h > -gap) & (h < reach); need = np.zeros(len(P)); [np.maximum.at(need, ids[hit, k], (h[hit] + gap) * w[hit, k]) for k in range(3)]; up = np.minimum(up + need * mid, most)
    return P + n * up[:, None]
def laid_on(g, m, side, rows, cols, lift, chart, zone):
    """A patch on the leg round its outer seam. rows: seam fractions; cols: metres from the seam, front negative; lift(r, c) metres off the cloth."""
    S = outer_seams(g); t = np.linspace(0, 1, 600); P, N, W = (np.zeros((len(rows), len(cols), k)) for k in (3, 3, 22))
    for nm, sel in (('front', cols <= 0), ('back', cols > 0)):
        pi, L, n, _, _ = S[(side, nm)]; rd = OnNet(m, pi); at = np.stack([np.interp(rows, t, L[:, k]) for k in (0, 1)], 1); nr = np.stack([np.interp(rows, t, n[:, k]) for k in (0, 1)], 1); u = at[:, None] + nr[:, None] * np.maximum(np.abs(cols[sel]), .0004)[None, :, None]; p, q, w = rd(u.reshape(-1, 2)); P[:, sel], N[:, sel], W[:, sel] = p.reshape(len(rows), -1, 3), q.reshape(len(rows), -1, 3), w.reshape(len(rows), -1, 22)
    N = smooth_grid(N); N /= np.linalg.norm(N, axis=2, keepdims=True); W = smooth_grid(W); W = dense_w(*top4(W.reshape(-1, 22))).reshape(W.shape); P = P + N * lift[..., None]; a, b = len(rows), len(cols); i = np.arange(a * b).reshape(a, b); q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); F = np.r_[q[:, [0, 1, 2]], q[:, [0, 2, 3]]]; P, N, W = P.reshape(-1, 3), N.reshape(-1, 3), W.reshape(-1, 22)
    if (np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]) * N[F[:, 0]]).sum() < 0: F = F[:, ::-1]
    P = over(m, P, F, a, b); n = vnormals(P, F); return dict(P=P, W=W, F=F, N=n, P0=P, N0=n, UC=chart, Id=np.zeros(len(P), int), zone=np.full(len(P), zone))
def smooth_grid(X): Y = np.pad(X, ((1, 1), (1, 1), (0, 0)), 'edge'); return (Y[1:-1, 1:-1] * 2 + Y[:-2, 1:-1] + Y[2:, 1:-1] + Y[1:-1, :-2] + Y[1:-1, 2:]) / 6
def seam_at(g, side, y): _, _, _, ys, l = outer_seams(g)[(side, 'front')]; o = np.argsort(ys); return np.interp(y, ys[o], np.linspace(0, 1, 600)[o]), l
def tapes(g, m, fine):
    out = []
    for si, side in enumerate('LR'):
        _, l = seam_at(g, side, .5); r = np.linspace((W_ + .001) / l, 1 - .001 / l, 46 if fine else 26); w = TAPE_W / 2; c = np.array([-w - .0004, -w, 0, w, w + .0004]) if fine else np.array([-w, 0, w]); L = np.tile([-.0008, .0020, .0026, .0020, -.0008] if fine else [.0036, .0050, .0036], (len(r), 1)); out.append(laid_on(g, m, side, r, c, L, np.stack([np.tile(c + w + .002 + si * .034, len(r)), np.repeat((1 - r) * l, len(c))], 1), TAPE))
    return merged(out)
def cargo(g, m, fine):
    """A bellows pocket over the outer seam with a flap: two laid-on pieces a leg."""
    out = []; f_, b_ = CARGO_AT['front'], CARGO_AT['back']; wide = f_ + b_
    for si, side in enumerate('LR'):
        lo, l = seam_at(g, side, CARGO_AT['low']); hi, _ = seam_at(g, side, CARGO_AT['high']); H = (lo - hi) * l; x0 = .004 + si * (wide + .012)
        for part in ('bag', 'flap'):
            h0, h1, x_ = (0., 1., 0.) if part == 'bag' else (-.035, .30, .003); nx, ny = ((9, 9) if part == 'bag' else (9, 4)) if fine else ((4, 3) if part == 'bag' else (4, 2)); e = .0035; c = np.linspace(-f_ - x_, b_ + x_, nx + 1); c = np.r_[c[0] - .0006, c[0], c[0] + e, c[1:-1], c[-1] - e, c[-1], c[-1] + .0006] if fine else np.r_[c[0] - .0006, c, c[-1] + .0006]; v = np.linspace(h0, h1, ny + 1); v = np.r_[v[0] - .0006 / H, v[0], v[0] + e / H, v[1:-1], v[-1] - e / H, v[-1], v[-1] + .0006 / H] if fine else np.r_[v[0] - .0006 / H, v, v[-1] + .0006 / H]
            X, Y = np.meshgrid((c + f_) / wide, np.clip((v - h0) / (h1 - h0), 0, 1)); mid = np.clip(np.minimum(X, 1 - X) * 5, 0, 1); bag = .0050 + .0065 * mid * np.clip((1.04 - Y) * 7, 0, 1) * np.clip(Y * 4 + .4, 0, 1); L = bag if part == 'bag' else .0060 + .0080 * mid * np.clip(Y * 3 + .2, 0, 1); L[[0, -1]] = -.0010; L[:, [0, -1]] = -.0010
            if part == 'flap': L[-1] = .0052 + .0065 * mid[-1]      # its lower edge hangs free over the bag
            rows = hi + v * (lo - hi); out.append(laid_on(g, m, side, rows, c, L, np.stack([np.tile(c + f_ + x0, len(v)), np.repeat((1 - v) * H + .004 + (.028 + H if part == 'flap' else 0), len(c))], 1), CARGO))
    return merged(out)
def under_tops(d, m, who, sink=.0012):
    """High up the trousers stay inside the shape of the character's own shorts: every top hangs clear of those already."""
    s = Worn(d, FILE(who), f'Kit_shorts_{who}'); w = m['w']; f = np.unique(w, return_index=True)[1]; P, W, N = m['P'][f], m['W'][f], m['N'][f]; F = w[m['F']]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; A = adjacency(F, len(P)); need = np.zeros(len(P)); high = smoothstep(.865, .925, P[:, 1])
    for L in [clip_pose(k) for k in _q] + list(key_poses().values()):
        a_, b_ = s.at(L); M = posed(d.b['rig'], L); p = skin(P, W, M); dd, i = cKDTree(a_).query(p); h = ((p - a_[i]) * b_[i]).sum(1); need = np.maximum(need, np.where((dd < .03) & (np.abs(h) > .5 * dd), h + sink, 0))
    B_, G, _ = subdivide(d.R, d.F, d.W); dd, i = cKDTree(B_).query(P); have = np.maximum(((P - B_[i]) * vnormals(B_, G)[i]).sum(1) - (.0032 if len(P) > 1200 else .0050), 0)      # never into the skin
    o = np.minimum(np.minimum(need, .014) * high, have); o = np.minimum(smooth(o[:, None], A, 5 if len(P) > 1200 else 2, .5)[:, 0], have); nn = vnormals(smooth(P, A, 5), F); m['P'] = m['P'] - nn[w] * o[w][:, None]; shaded(d, m); print(f'  drawn in under the tops at {(o > .001).sum()} of {len(P)} points, most {o.max() * 1000:.0f} mm'); return m
def on_the_foot(d, m, under):
    """The hem lies on the instep: in front, low down, it goes a little with the foot, so a bent ankle does not come through it."""
    P = m['P']; low = smoothstep(.135, .06, P[:, 1]); fr = smoothstep(.00, .06, P[:, 2]); k = (.45 * low * fr)[:, None]; W = m['W'] * (1 - k)
    for S_, s in (('Left', 1), ('Right', -1)): W[:, B[S_ + 'Foot']] += (k[:, 0] * (P[:, 0] * s > 0))
    M = posed(d.b['rig'], key_poses()['idle']); x = skin(P, m['W'], M); m['W'] = dense_w(*top4(W)); m['P'] = unskin(x, m['W'], M); shaded(d, m)
def sock(who): q = Glb(FILE(who)).prim(f'Kit_shoes_{who}'); F = q['idx']; return q['p'], F[(q['p'][F][:, :, 1] > .105).all(1)], dense_w(q['j'], q['w'])      # the ribbed sock over the shoe's collar: thicker than the shin the leg was draped on
def cover(d, m, other, gap, most=.014):
    """Nothing of what is worn inside comes through a triangle's face, not only its corners: a phone's net is wide."""
    w = m['w']; f = np.unique(w, return_index=True)[1]; F = w[m['F']]; F = F[(m['P'][f][F][:, :, 1] < .32).all(1) & (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; Po, Fo, Wo = other; use = np.unique(Fo); sub = spread(Po, Fo, 3); up = np.zeros(len(f)); n0 = vnormals(m['P'][f], F); Wq = np.einsum('nk,nkb->nb', sub[2], Wo[sub[1]])
    for turn in range(3):
        need = np.zeros(len(f)); P = m['P'][f] + n0 * up[:, None]
        for L in key_poses().values():
            M = posed(d.b['rig'], L); q = skin(sub[0], Wq, M); p, n = skin(P, m['W'][f], M, n0); c, ids, b = spread(p, F, 6); cn = (n[ids] * b[..., None]).sum(1); cn /= np.maximum(np.linalg.norm(cn, axis=1, keepdims=True), 1e-9); dd, i = cKDTree(c).query(q); h = ((q - c[i]) * cn[i]).sum(1); flat = np.sqrt(np.maximum(dd ** 2 - h ** 2, 0)); hit = (flat < .005) & (h > -gap) & (h < .02)
            for k in range(3): np.maximum.at(need, ids[i[hit], k], np.where(b[i[hit], k] > .12, h[hit] + gap, 0))
        up = np.minimum(up + need, most)
    m['P'] = m['P'] + (n0 * up[:, None])[w]; shaded(d, m); print(f'  clear of the sock at {(up > .0005).sum()} points, most {up.max() * 1000:.0f} mm')
def dress_legs(d, g, who, tier):
    fine = tier == 'desk'; h, edge, most = T_SIZE[tier]
    while True:
        a = net(g, h, dict(edge, seam=h), T_ROWS[tier])
        if len(a['F']) <= most: break
        h *= 1.03
    wear(d, g, a, 2 if fine else 4); a['lift_ok'] = np.array([ch >= 0 for ch in a['chart']]); sh = worn_shoes(d, who); on_the_foot(d, a, sh); off_the_skin(d, a, *((.0036, .010) if fine else (.0060, .020)))
    clear_of(d, a, (sh.P, sh.F, sh.W), .0035 if fine else .0055, .024, where=lambda P, f: smoothstep(.19, .15, P[:, 1]), smooth_=3); cover(d, a, sock(who), .0015 if fine else .0025); under_tops(d, a, who)      # (further in than the edges the skin is not drawn: finishedClothes.ts)
    wear_rows = np.array([(nm, r)[0] == 'waist' and r >= 1 for nm, r in a['row']]); a['zone'] = np.where(wear_rows, BAND_, LEG); inner = np.array([nm in ('waist', 'hem') and ch < 0 for (nm, r), ch in zip(a['row'], a['chart'])]); a['zone'] = np.where(inner & ~wear_rows, INNER, a['zone'])
    fr = wear_rows[a['F']].all(1); used = np.unique(a['F'][fr]); new = np.arange(len(a['P'])); new[used] = len(a['P']) + np.arange(len(used)); F = a['F'].copy(); F[fr] = new[F[fr]]; src = np.r_[np.arange(len(a['P'])), used]; cols = [x for x in COLS if x in a]; q = {x: a[x][src] for x in cols}; q['zone'][:len(a['P'])] = np.where(wear_rows, LEG, q['zone'][:len(a['P'])]); left = np.flatnonzero(np.bincount(F.ravel(), minlength=len(src)) > 0); back = np.full(len(src), -1); back[left] = np.arange(len(left)); q = dict({x: q[x][left] for x in cols}, F=back[F])
    n = len(g['panels']); t, c = tapes(g, a, fine), cargo(g, a, fine); t['Id'][:] = n; c['Id'][:] = n + 1; full = merged([q, t, c]); full['w'] = weld_ids(full['P'], 2e-6); q['w'] = weld_ids(q['P'], 2e-6); a_, b_ = len(q['F']), len(t['F']); return full, q, dict(tape=[a_, b_], cargo=[a_ + b_, len(c['F'])])
def with_parts(g):
    H = [seam_at(g, 'L', .5)[1]]; lo, l = seam_at(g, 'L', CARGO_AT['low']); hi, _ = seam_at(g, 'L', CARGO_AT['high']); w = CARGO_AT['front'] + CARGO_AT['back']; return dict(g, panels=g['panels'] + [Chart('tape', .062, H[0]), Chart('cargo', 2 * w + .02, (lo - hi) * l * 1.36 + .04)])
def leg_marks(p):
    """Where a piece's own seams lie on it: lines on the flat (metres)."""
    k = {}; cv = [(nm, p.U[ids], p.X[ids]) for nm, ids in p.curves]; side = max((c for c in cv if c[0] == 'seam'), key=lambda c: np.abs(c[2][:, 3]).mean()); centre = next(c for c in cv if c[0] == 'centre'); down = lambda c: c[1] if c[2][0, 4] > c[2][-1, 4] else c[1][::-1]; s, m = down(side), down(centre); at = lambda L, q: np.array([np.interp(q, np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))], L[:, j]) for j in (0, 1)]); wide = np.linalg.norm(m[0] - s[0]); e = (m[0] - s[0]) / wide; return s, m, at, e
def sewing_legs(g, sh):
    px = sh.px; Id, U = flat_places(sh, g); H = np.zeros(px * px); S = np.ones(px * px); texel = sh.side / px; soft = max(texel * .6, .0004); fine = texel < .0011; bump = lambda x, c, r: np.exp(-((x - c) / r) ** 2); st = lambda x, at, c, a=.0005: a * bump(x, c, max(.0006, soft)) * (.30 + .70 * (np.mod(at, .0036) < .0026) if fine else .7)
    def line(L, u, reach=.075): l = arc(L); n = max(3, int(l / .0008)); pts = resample(L, n, L)[0]; dd, j = cKDTree(pts).query(u, distance_upper_bound=reach); k = np.flatnonzero(np.isfinite(dd)); t = np.gradient(pts, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); return k, dd[k], j[k] * l / n, np.sign(cross2(t[j[k]], u[k] - pts[j[k]])), j[k] / n
    for i, p in enumerate(g['panels']):
        m = np.flatnonzero(Id.ravel() == i); u = U.reshape(-1, 2)[m]; h = np.zeros(len(m)); s_ = np.ones(len(m))
        if p.name == 'tape': x = np.minimum(np.abs(u[:, 0] - .014), np.abs(u[:, 0] - .048)); h += .0004 * bump(x, .0095, soft * 2) + .00025 * np.cos(u[:, 1] * 2 * math.pi / .0024); s_ *= 1 - .22 * bump(x, .012, .0014); H[m] += h; S[m] = s_; continue
        if p.name == 'cargo':
            w = CARGO_AT['front'] + CARGO_AT['back']; x = np.where(u[:, 0] > w + .010, u[:, 0] - (w + .016), u[:, 0] - .004); hh = p.U[1, 1] - .04; hh = hh / 1.36; flap = u[:, 1] > hh + .018; y = np.where(flap, u[:, 1] - (hh + .032) - hh * .70, u[:, 1] - .004); tall = np.where(flap, hh * .335, hh); e = np.minimum(np.minimum(x, w - x), np.minimum(y, tall - y)); at = u[:, 0] + u[:, 1]; h += st(e, at, .004) + st(e, at, .0095); s_ *= 1 - .20 * np.exp(-np.maximum(e, 0) / .0035); pl = np.abs(x - w / 2); h += np.where(~flap, -.0012 * bump(pl, .017, .0018) + .0009 * smoothstep(.0185, .0165, pl), 0); s_ *= np.where(~flap, 1 - .30 * bump(pl, .0178, .0022), 1); btn = np.where(flap, np.minimum(np.hypot(x - w * .2, y - .018), np.hypot(x - w * .8, y - .018)), 9); h += .0010 * smoothstep(.0062, .0052, btn) - .0006 * smoothstep(.0035, .0028, btn); s_ *= 1 - .35 * bump(btn, .0066, .0012); H[m] += h; S[m] = s_; continue
        inward = np.sign(sum(cross2(p.U[ids[:-1]], p.U[ids[1:]]).sum() for _, ids in p.curves)); front = p.name.startswith('front')
        for nm, ids in p.curves:
            k, dd, at, sg, _ = line(p.U[ids], u); x = dd * sg * inward
            if nm == 'waist': on = smoothstep(W_ + texel, W_ - texel, x); h[k] += -.0010 * bump(x, W_, max(.0010, soft)) + st(x, at, W_ - .004) + st(x, at, .0045) + .0006 * on; s_[k] *= 1 - .36 * bump(x, W_ + .0006, max(.0016, soft * 1.5)); pk = np.cos(at * 2 * math.pi / .0145 + np.sin(at * 61)); up = np.maximum(x - W_, 0); h[k] += .0005 * pk * np.exp(-up / .010) * (x > W_)
            elif nm == 'hem': h[k] += st(x, at, D_ - .004) + .0004 * smoothstep(D_, D_ - .002, x) + .0005 * np.sin(at / .0042 + 1.1 * np.sin(at / .013)) * bump(x, .012, .010); s_[k] *= 1 - .20 * bump(x, D_ - .001, max(.0014, soft * 1.5)) - .10 * bump(x, 0, .003)
            else: w = max(.0010, soft); felled = nm == 'centre' or not front; h[k] += -.0010 * bump(x, 0, w) + (.0006 * smoothstep(.0088, .0075, np.abs(x)) + st(x, at, .0028) + st(x, at, .0080) if felled else 0) + .00035 * np.sin(at / .0021 + 2 * np.sin(at / .011)) * np.exp(-np.abs(x) / .006); s_[k] *= 1 - .34 * bump(x, 0, w * 1.4)
        s, c, at_, e = leg_marks(p); n_ = np.array([0, -1.])
        if front:      # the slant pocket: from the waistband to the side seam, a deep edge with the bag's cloth in its shade
            a = at_(s, W_) + e * .052; b = at_(s, W_ + .165); q = np.linspace(0, 1, 40)[:, None]; L = a + (b - a) * q - e * .010 * np.sin(q * math.pi); k, dd, at, sg, f = line(L, u); out = np.sign(cross2((b - a)[None], (s[len(s) // 6] - a)[None]))[0]; x = -dd * sg * out; inside_ = (f > .001) & (f < .999); h[k] += inside_ * (.0011 * smoothstep(-.001, .0012, x) * np.exp(-np.maximum(x, 0) / .03) + st(x, at, .0035) + st(x, at, .0095)); s_[k] *= 1 - inside_ * (.52 * np.exp(np.minimum(x, 0) / .0042) * (x <= 0) + .20 * bump(x, 0, .0015) * (x > 0))
            if p.name == 'front_L':      # the fly's stitching
                L = c + e * -.034; L = L[np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))] < .128]; end = at_(c, .165); t = np.linspace(0, 1, 16)[1:, None]; L = np.r_[L, L[-1] * (1 - t) ** 2 + 2 * t * (1 - t) * (L[-1] + (L[-1] - L[-6]) / np.linalg.norm(L[-1] - L[-6]) * .03) + end * t ** 2]; k, dd, at, sg, f = line(L, u); ok = (at > W_) & (f < .999); h[k] += ok * (st(dd * sg, at, 0) + st(dd * sg, at, .005)); s_[k] *= 1 - .10 * ok * bump(dd, 0, .002)
        else:      # the patch on the seat
            top = (at_(s, W_ + .055) + at_(c, W_ + .055)) / 2; y_ = np.array([-e[1], e[0]]); y_ = y_ if y_[1] < 0 else -y_; v = u - top; X, Y = v @ e, v @ y_; hw = .074 - .006 * np.clip(Y / .15, 0, 1); low = .150 - .020 * np.abs(X) / .07; q = np.minimum(np.minimum(hw - np.abs(X), Y), low - Y); at = X + Y; h += .0011 * smoothstep(-.0012, .0008, q) * (q > -.004) * np.exp(-np.maximum(q, 0) / .05); d2 = np.minimum(hw - np.abs(X), low - Y); ins = q > 0; h += ins * (st(d2, at, .0030) + st(d2, at, .0085) + st(Y, X, .020) + st(Y, X, .0265)); s_ *= np.where(q <= 0, 1 - .42 * np.exp(q / .0035), 1 - .12 * bump(q, 0, .002))
        H[m] += h; S[m] = s_
    return H.reshape(px, px), S.reshape(px, px)
def picture_legs(d, g, full, cloth, tier):
    px = 2048; al = with_parts(g); sh = Sheet(al, [full], px); n, shade, hit, _ = bake(d, al, cloth, sh, ('idle',)); H, S = sewing_legs(al, sh); nn = finish(n['idle'], H, sh); nn = nn / np.maximum(np.linalg.norm(nn, axis=2, keepdims=True), 1e-9); base = np.clip(shade * S, 0, 1); hit = hit | (raster(sh.uv(full['Id'], full['UC']), full['F'], px)[0] >= 0) | (raster(sh.uv(al['Id'], al['U']), al['F'], px)[0] >= 0)
    if tier == 'phone': nn, base, hit = shrink(np.where(hit[..., None], nn, [0, 0, 1.]), 2), shrink(np.where(hit, base, 1.), 2), shrink(hit.astype(float), 2) > .5
    pn, pb = pictures(nn, base, hit, (90, 88) if tier == 'desk' else (84, 82)); return sh, pn, pb, (fold_picture(d, al, 'joggers', full, sh) if tier == 'desk' else None)
if __name__ == '__main__':
    who = opt('--who'); work = opt('--work', os.path.expanduser('~/fel-tailor')); out = opt('--out'); os.makedirs(out, exist_ok=True); d = wearer(who); g = pickle.load(open(opt('--sim', f'{work}/{who}.trousers.sim'), 'rb')); learn(d, g); name = {'hero_one': 'him', 'cast_one': 'her'}[who]
    for tier, tag in (('desk', ''), ('phone', '.mobile')):
        full, cloth, parts = dress_legs(d, g, who, tier); pickle.dump((full, cloth, parts), open(f'{work}/{who}.trousers.{tier}.net', 'wb'), -1); sh, *pics = picture_legs(d, g, full, cloth, tier); write(f'{out}/trousers.{name}{tag}.glb', full, sh, pics, d.b['rig'], 'trousers', .84, dict(parts=parts))
