# arms.py: what a raised arm does to a shirt that bones alone cannot: the wide web of cloth that hangs between a raised arm and the flank is drawn in, kept as one offset a point and blended in by the game as each arm rises
# (lib/babylon/core/clothArms.ts, art.clothArms). Run after make.py (and uniforms.py).
#   <blender python> scripts/avatar/tailor/arms.py --who male|female --gi   → fel-kit-<who>.gi.arms(.mobile).bin (after gi.py)
#   <blender python> scripts/avatar/tailor/arms.py --who male|female   → public/models/kits/sets/fel-kit-<who>.arms(.mobile).bin
from make import *; from sim import _q
REACH = {'jersey': (70, 150), 'tee': (35, 115), 'gi': (35, 115)}      # degrees between arm and trunk over which the shape comes in (clothArms.ts ARM_REACH says the same)
RIVALS = {'male': ('ace', 'blaze'), 'female': ('halo', 'echo')}      # one of that sex in a T-shirt, one in a jersey: all of them wear the same phone nets
def lift_of(d, M): c = d.b['rig']; at = lambda b: (M[B[b]] @ np.r_[c.at[B[b]], 1])[:3]; dn = at('Hips') - at('Spine2'); f = lambda s: (lambda a: np.degrees(np.arccos(np.clip(a @ dn / np.linalg.norm(a) / np.linalg.norm(dn), -1, 1))))(at(s + 'ForeArm') - at(s + 'Arm')); return f('Left'), f('Right')
PARAM = [.005, 0, 0]      # how hard an offset is held small; rounds of evening out on a computer's net and on a phone's: none, a few points carry the web and evening them out brings it back
RAISED = ['dunk_celebrate_big@0.8', 'dunk_mocap@0.8', 'live_dunk@12.82', 'live_dunk@6.15', 'live_dunk@1.75', 'dunk_flush_two@0.5', 'bball_finger_roll@0.5', 'dunk_hide_seek@0.5', 'bball_mikan@0.5', 'bball_mikan_left@0.5', 'bball_layup_reverse_left@0.5', 'bball_layup_reverse@0.5', 'dunk_carry_up_left@0.8', 'dunk_finish_tomahawk@0.5', 'bball_mc_jumpshot@0.5']
KEPT = ['live_dunk@6.82', 'live_dunk@15.35', 'dunk_backflip@0.5', 'bball_up_and_under_left@0.5', 'live_dunk@10.02']      # never fitted to: what the result is judged on
ROOM = {'jersey': .020, 'tee': .009, 'gi': .045}      # how far cloth may hang off a raised arm and the flank under it, metres. assumption: by eye (the T-shirt's was .032 until its shoulder was set with the arms out, mesh.yoke: the web it had to draw in is mostly gone)
def poses_up(): K = key_poses(); return [K['up']] + [clip_pose(k) for k in RAISED]
def slack(d, m, L, room, f, only=None):
    """Where the points stand in a pose, how far off the skin, and how much of that is too much: what hangs further than its room is drawn in toward the skin beside it."""
    M = posed(d.b['rig'], L); X = skin(m['P'][f], m['W'][f], M); q = skin(d.R, d.W, M); n = vnormals(q, d.F); dd, i = cKDTree(q).query(X, k=6); v = (X[:, None] - q[i]); s = np.sign((v * n[i]).sum(2)); u = np.exp(-(dd / (dd[:, :1] + .01)) ** 2); u /= u.sum(1, keepdims=True); c = np.einsum('nk,nkd->nd', u, q[i]); out = X - c; h = np.linalg.norm(out, axis=1) * np.where(((s * u).sum(1) > 0) | (dd[:, 0] > .02), 1, 0); soft = np.where(h > room, room + .25 * room * (1 - np.exp(-(h - room) / (.6 * room))), h)
    return M, X, h, -out * ((h - soft) / np.maximum(h, 1e-6))[:, None]
def offsets(d, g, m, kind):
    """One offset a point, in the garment's rest place, that does this best in every raised pose at once when the bones carry it along (the game adds it before the bones)."""
    w = m['w']; n = w.max() + 1; f = np.unique(w, return_index=True)[1]; F = w[m['F']]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; An = adjacency(F, n); P = m['P'][f]; W = m['W'][f]; it = PARAM[1] if n > 1500 else PARAM[2]; L_ = smoothstep(-.03, .03, P[:, 0])
    rows = np.array([nm for nm, _ in m['row']]); tight = np.unique(w[np.isin(rows, ['hem', 'neck'] + ([] if kind != 'jersey' else ['arm']))]); keep = smoothstep(.01, .07, cKDTree(P[tight]).query(P)[0]); region = keep * smoothstep(.98, 1.06, g_y(g, m)[f]); H = np.zeros((n, 3, 3)); r = np.zeros((n, 3))
    for L in poses_up():
        M, X, h, dl = slack(d, m, L, ROOM[kind], f); a = [smoothstep(*REACH[kind], x) for x in lift_of(d, M)]; a = L_ * a[0] + (1 - L_) * a[1]; dl = smooth(dl * region[:, None], An, it, .5); T = np.einsum('nb,bij->nij', W, M)[:, :3, :3] * a[:, None, None]; H += np.einsum('nki,nkj->nij', T, T); r += np.einsum('nki,nk->ni', T, dl) * (a > .05)[:, None]
    H = H + np.eye(3) * PARAM[0] * len(poses_up()); solve = lambda: smooth(np.linalg.solve(H, r[..., None])[..., 0], An, it, .5) * keep[:, None]; D = solve()
    # where that would put a point, an edge's middle or a triangle's under the skin in some raised pose, and it was not before, "above the skin here" joins the demands, and all are weighed again
    e = np.unique(np.sort(np.r_[F[:, :2], F[:, 1:], F[:, ::2]], 1), axis=0); every = lambda X: np.r_[X, (X[e[:, 0]] + X[e[:, 1]]) / 2, X[F].mean(1)]; who_ = [np.r_[np.arange(n), e[:, k % 2], F[:, k]] for k in range(3)]; B_, G, WB = subdivide(d.R, d.F, d.W); WB = WB / WB.sum(1, keepdims=True); use = (B_[:, 1] > .95) & (np.abs(B_[:, 0]) < .60); body = []
    for L in poses_up():
        M = posed(d.b['rig'], L); a = [smoothstep(*REACH[kind], x) for x in lift_of(d, M)]; q = skin(B_, WB, M); nq = vnormals(q, G)[use]; t = cKDTree(q[use]); q = q[use]
        def high(X, t=t, q=q, nq=nq): Y = every(X); dd, i = t.query(Y); h = ((Y - q[i]) * nq[i]).sum(1); return np.where((np.abs(h) > .5 * dd) & (dd < .05), h, .05), nq[i]
        body.append((M, L_ * a[0] + (1 - L_) * a[1], high, high(skin(P, W, M))[0]))
    left = []
    for _ in range(8):
        left.append(0)
        for M, a, high, h0 in body:
            h, up = high(skin(P + D * a[:, None], W, M)); need = np.minimum(h0, .003) - h; bad = need > .001; left[-1] += int(bad.sum())
            if not bad.any(): continue
            lift = np.zeros((n, 3)); most = np.zeros(n)
            for c in who_: q = np.flatnonzero(bad); q = q[np.argsort(need[q])]; lift[c[q]] = up[q] * need[q][:, None] * 1.4; most[c[q]] = need[q]
            j = np.flatnonzero(most > 0); T = np.einsum('nb,bij->nij', W[j], M)[:, :3, :3] * a[j][:, None, None]; to = np.einsum('nij,nj->ni', T, D[j]) + lift[j]; H[j] += 3 * np.einsum('nki,nkj->nij', T, T); r[j] += 3 * np.einsum('nki,nk->ni', T, to)
        D = solve()
    print('   under the skin, places in all raised poses:', left, end=' '); return D[w], P, f
def g_y(g, m): at, wt = Read(g).where(m['Id'], m['UR']); return np.einsum('nk,nk->n', wt, g['X'][:, 4][at])
def judge(d, m, D, kind, f):
    """The web under the arms, as the raised poses it was never fitted to show it: how far the furthest twentieth of the sleeve and flank hangs, millimetres, before and after."""
    side = smoothstep(-.03, .03, m['P'][:, 0])[:, None]; o = []
    for k in KEPT:
        L = clip_pose(k); M = posed(d.b['rig'], L); a = [smoothstep(*REACH[kind], x) for x in lift_of(d, M)]; q = []
        for z in (0, 1): m2 = {**m, 'P': m['P'] + z * D * (side * a[0] + (1 - side) * a[1])}; h = slack(d, m2, L, ROOM[kind], f)[2]; x = np.abs(m['P'][f][:, 0]); near = (x > .13) & (x < .30); q.append([np.quantile(h[near], .98) * 1000, h[near].max() * 1000, np.linalg.norm(m['P'][f] * 0 + D[f], axis=1).max() * 1000])
        o.append(f'{q[0][0]:.0f}>{q[1][0]:.0f} (most {q[0][1]:.0f}>{q[1][1]:.0f})')
    return ', '.join(o)
def packed(path):
    """The garments of a set file as the game reads them: name, cloth, bind-space points, triangles and each point's blended rest matrix."""
    g = Glb(path); worlds = g.worlds(); o = []
    for n in g.j['nodes']:
        if 'mesh' not in n or 'skin' not in n: continue
        m = g.j['meshes'][n['mesh']]; e = m['extras']['felKitGarment']; a = m['primitives'][0]['attributes']; sk = g.j['skins'][n['skin']]; ibm = g.acc(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float)
        M = np.stack([worlds[g.j['nodes'][q]['name']] for q in sk['joints']]) @ ibm; J = g.acc(a['JOINTS_0']).astype(int); W = g.acc(a['WEIGHTS_0']).astype(float); T = np.einsum('nk,nkij->nij', W, M[J]); o.append((m['name'], e['tailored']['cloth'], g.acc(a['POSITION']).astype(float), g.acc(m['primitives'][0]['indices']).reshape(-1, 3).astype(int), T))
    return o
def normals(P, F, w): N = np.zeros((w.max() + 1, 3)); f = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); [np.add.at(N, w[F[:, k]], f) for k in range(3)]; return (N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12))[w]
def write_arms(path, entries):
    """[(cloth, offsets in metres, change of the normal, side 0..1)] -> 'FELA', the header's length, the header, then per entry int16 x3, int8 x3, uint8 a point."""
    head = []; body = b''
    for cloth, D, dN, side in entries:
        n = len(D); s = float(np.abs(D).max()) / 32767; head.append({'cloth': cloth, 'n': n, 'at': len(body), 'scale': s}); body += np.round(D / s).astype('<i2').tobytes() + np.clip(np.round(dN * 63), -127, 127).astype('i1').tobytes() + np.round(side * 255).astype('u1').tobytes(); body += b'\0' * (-len(body) % 4)
    js = json.dumps(head, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); open(path, 'wb').write(b'FELA' + struct.pack('<I', len(js)) + js + body); return os.path.getsize(path)
if __name__ == '__main__':
    who = opt('--who'); work = opt('--work', os.path.expanduser('~/fel-tailor')); sets = APP + '/public/models/kits/sets'; d = wearer(who); names = ['up', 'dunk', 'shot', 'guard', 'idle']; K = key_poses(); own = {}; gi = '--gi' in A_
    for k in ('gi',) if gi else ('jersey', 'tee'):
        g = pickle.load(open(f'{work}/{who}.{k}.sim', 'rb')); nets_ = pickle.load(open(f'{work}/{who}.{k}.nets', 'rb')); nets_ = nets_['gi'] if gi else nets_; g['shape'] = nets_[0]['shape']
        for i in range(len(nets_)):
            m = nets_[i]; D, P, f = offsets(d, g, m, k); own[k, i] = D, m['P'], smoothstep(-.03, .03, m['P'][:, 0]); print(k, i, 'hangs off the skin, mm:', judge(d, m, D, k, f), flush=True)
    for i, tier in enumerate(('', '.mobile')):
        out = {}; files = [f'{sets}/fel-kit-{who}.tailored{tier}.glb', f'{sets}/fel-kit-{who}.uniforms.tailored{tier}.glb'] + ([f'{sets}/rivals/{r}.tailored.mobile.glb' for r in RIVALS[who]] if i else [f'{sets}/rivals/{r}.tailored.glb' for r in RIVALS[who]])
        if gi: files = [f'{sets}/fel-kit-{who}.gi.tailored{tier}.glb']
        for q in files:
            for name, cloth, Pb, F, T in packed(q):
                if gi and name.startswith('Kit_tops'): cloth = 'gi'
                if cloth not in (('gi',) if gi else ('jersey', 'tee')) or (cloth, len(Pb)) in out: continue
                D, P, side = own[cloth, 2 if i and 'rivals/' in q else i]; n = len(P); assert len(Pb) >= n, (q, name, len(Pb), n)
                R = np.einsum('nij,nj->ni', T[:, :3, :3], Pb) + T[:, :3, 3]; src = np.r_[np.arange(n), cKDTree(Pb[:n]).query(Pb[n:])[1]].astype(int) if len(Pb) > n else np.arange(n); belt = np.arange(len(Pb)) >= n if gi else np.zeros(len(Pb), bool); off = np.linalg.norm((R - P[src])[~belt], axis=1).max() if 'rivals/' not in q else 0.; assert off < .002, (q, name, off)
                sc = np.cbrt(np.linalg.det(T[:, :3, :3])); assert np.abs(T[:, :3, :3] / sc[:, None, None] - np.eye(3)).max() < 1e-3      # a bind space is the drape's, only at another scale: the file holds metres and the game knows each garment's scale
                w = np.unique(np.round(R, 6), axis=0, return_inverse=True)[1].ravel(); N0 = normals(R, F, w); out[cloth, len(Pb)] = (cloth, D[src] * ~belt[:, None], (normals(R + D[src] * ~belt[:, None], F, w) - N0) * ~belt[:, None], side[src]); print(os.path.basename(q), name, len(Pb), 'moves up to', round(float(np.linalg.norm(D, axis=1).max() * 1000)), 'mm')
        f = f"{sets}/fel-kit-{who}{'.gi' * gi}.arms{tier}.bin"; print(f, write_arms(f, list(out.values())) // 1024, 'kB')
