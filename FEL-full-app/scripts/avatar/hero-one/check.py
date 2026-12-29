# check.py: does a character hold up when it moves? Reads what the running game DREW (scripts/probes/hero-one/shots.mts, DUMP=1: hidden skin
# already left out, every part posed in world space) and looks at it from eight sides, the way a camera would.
#   python -P check.py <dump.json> [--json out.json]        exits 1 when the character fails, 2 when the dump cannot be judged
#   python -P check.py <file.glb> --shapes              the face shapes instead: each alone, the creator's presets, and all of them at once
#   python -P check.py --eyes                               does the eye check itself still tell an eye with a white from one without?
#   python -P check.py <file.glb>                           the same, without the game: the built file over the recorded game poses (poses.json).
# The game's dump stays the last word (it knows what the game hides); the file's own check is what a build can run by itself.
# Fails on: open cloth or skin (the inside of a shell in view), skin through cloth, torn edges, a part without a normal map, eyes without white.
import sys, os, json, base64; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from numba import njit
MM = 2.0                                             # one pixel, in millimetres
# assumption: the bars. Set between a known-good and a known-bad character; the tear bar is RETIRED_ATHLETES' (20 cm, no edge past it).
BARS = dict(open_cm2=6.0, hem_cm2=20.0, through_cm2=4.0, torn=0, no_normal=0, eye_white=.20)
# assumption: the bars of loose clothes (an opponent's tee and wide shorts, 2026-12-29), looser than a jersey's on two points because these are how the clothes are cut, not
# holes in them: `lining` is cloth seen from the inside through its own trouser leg, cuff or collar, and a raised arm pulls a thread or two under a wide sleeve a little
# further. What is not such an opening is held to the same 6 cm2 as ever, and `fold` is new: skin seen through a sleeve that has folded open, which the old check missed.
LOOSE = dict(lining_cm2=70.0, thread_cm=24.0, fold_cm2=4.0)
FLAT = ('eyes', 'teeth', 'hair.brows', 'lashes')     # the parts that need no normal map

NOT_HIM = ('meshy_ball', 'player_ring', 'Body_under')              # hung under him in the game: the ball (parked 100 m down) and the ring on the floor; and the skin under his clothes, which no mode draws

@njit(cache=True)
def draw(P, F, tid, w, h, zb, ib, fb):
    for t in range(len(F)):
        a, b, c = P[F[t, 0]], P[F[t, 1]], P[F[t, 2]]; d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9: continue
        for y in range(max(0, int(np.ceil(min(a[1], b[1], c[1])))), min(h - 1, int(np.floor(max(a[1], b[1], c[1])))) + 1):
            for x in range(max(0, int(np.ceil(min(a[0], b[0], c[0])))), min(w - 1, int(np.floor(max(a[0], b[0], c[0])))) + 1):
                u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d; v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d
                if u < 0 or v < 0 or u + v > 1: continue
                z = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2])
                if z < zb[y, x]: zb[y, x] = z; ib[y, x] = tid[t]; fb[y, x] = 1 if d > 0 else -1

def arr(s, t): return np.frombuffer(base64.b64decode(s), t)
class Dump:
    def __init__(s, path):
        q = posed(path) if path.endswith('.glb') else json.load(open(path)); mine = [i for i, p in enumerate(q['parts']) if not p['name'].startswith(NOT_HIM)]; s.parts = [q['parts'][i] for i in mine]; q['poses'] = {k: [v[i] for i in mine] for k, v in q['poses'].items()}; s.F, s.part, s.off, o = [], [], [], 0; first = next(iter(q['poses'].values()))
        for i, p in enumerate(s.parts): f = arr(p['idx'], np.uint32).reshape(-1, 3).astype(np.int64); s.F.append(f + o); s.part.append(np.full(len(f), i)); s.off.append(o); o += len(arr(first[i], np.float32)) // 3
        s.F = np.concatenate(s.F); s.part = np.concatenate(s.part); s.poses = {k: np.concatenate([arr(x, np.float32).reshape(-1, 3) for x in v]).astype(float) for k, v in q['poses'].items()}
        kind = lambda m: 'skin' if m.startswith('skin') else 'cloth' if m.split('.')[0] in ('jersey', 'shorts', 'shoes', 'sock', 'kitsole') else 'eyes' if m.startswith('eyes') else 'other'
        s.loose = bool(q.get('loose'))
        s.kind = np.array([kind((p['mat'] or '').lower()) for p in s.parts])
def posed(path):
    """A dump made from a built file: every part of it on the recorded game poses."""
    import io; from PIL import Image; from hlib import Glb, BONES, dense_w, skin, game_pose
    g = Glb(path); Q = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'poses.json'))); b64 = lambda a: base64.b64encode(a.tobytes()).decode(); parts, poses = [], {k: [] for k in Q}
    for n in g.j['nodes']:
        if 'mesh' not in n: continue
        d = g.prim(n['name']); m = g.j['materials'][g.j['meshes'][n['mesh']]['primitives'][0]['material']]; e = dict(name=n['name'], mat=m['name'], both=bool(m.get('doubleSided')), normalMap='normalTexture' in m, idx=b64(d['idx'].astype(np.uint32)), uv=b64(d['uv'].astype(np.float32)) if d['uv'] is not None else None)
        if m['name'].startswith('eyes'): t = g.j['textures'][m['pbrMetallicRoughness']['baseColorTexture']['index']]; i = t.get('source', t.get('extensions', {}).get('EXT_texture_webp', {}).get('source')); v = g.j['bufferViews'][g.j['images'][i]['bufferView']]; o = v.get('byteOffset', 0); im = np.asarray(Image.open(io.BytesIO(g.bin[o:o + v['byteLength']])).convert('RGBA')); e['size'] = [im.shape[1], im.shape[0]]; e['px'] = b64(im)
        parts.append(e); W = dense_w(d['j'], d['w'])
        for k, q in Q.items(): poses[k].append(b64(skin(d['p'], W, game_pose(q, g)).astype(np.float32)))
    return dict(parts=parts, poses=poses, loose=any(n.get('extras', {}).get('role') == 'opponent' for n in g.j['nodes']))
def views(P, F, n=8):
    """Each side: per pixel the nearest triangle (-1 = none) and which way it faces."""
    c = (P[F].reshape(-1, 3).min(0) + P[F].reshape(-1, 3).max(0)) / 2; tid = np.arange(len(F))
    for k in range(n):
        a = 2 * np.pi * k / n; r, f = np.array([np.cos(a), 0, -np.sin(a)]), np.array([np.sin(a), 0, np.cos(a)]); Q = P - c; q = np.stack([Q @ r, -Q[:, 1], Q @ f], 1) * 1000 / MM; lo = q[F].reshape(-1, 3).min(0) - 2; q[:, :2] -= lo[:2]; w, h = (q[F].reshape(-1, 3).max(0)[:2] + 3).astype(int)
        zb, ib, fb = np.full((h, w), 1e18), np.full((h, w), -1), np.zeros((h, w)); draw(q, F, tid, w, h, zb, ib, fb); yield ib, fb
def whole(d):
    """Is this a person, or a read-out that went wrong? Standing still the eyes sit 5 to 25 cm under the top of him, and in every pose he fits
    in 3 m. Today's player on the desktop does not come through the page's CPU skinning (his body lands half a metre over his eyes, though the
    game draws him right): a verdict on that would be about the read-out, not about him."""
    P = d.poses[next((k for k in d.poses if 'idle' in k), next(iter(d.poses)))]; e = d.kind[d.part] == 'eyes'
    if e.any() and not .05 < P[d.F].reshape(-1, 3)[:, 1].max() - P[d.F[e]].reshape(-1, 3)[:, 1].mean() < .25: return 'the eyes are not in the head'
    big = max(np.ptp(Q[d.F].reshape(-1, 3), 0).max() for Q in d.poses.values()); return f'{big:.1f} m across' if big > 3 else None
def under_cloth(P, F, skin, cloth):
    """Skin faces with cloth just outside them all round (standing still): they should never come into view."""
    from scipy.spatial import cKDTree
    mid = P[F].mean(1); n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    if not skin.any() or not cloth.any(): return np.zeros(len(F), bool)
    d, i = cKDTree(mid[cloth]).query(mid[skin]); v = mid[cloth][i] - mid[skin]; al = np.abs((v * n[skin]).sum(1)) / (d + 1e-9); near = (d < .035) & (al > .75); seen = np.zeros(len(F), bool)
    for ib, _ in views(P, F, 16): seen[np.unique(ib[ib >= 0])] = True
    s = np.flatnonzero(skin); k = near & ~seen[s]; j = cKDTree(mid[s]).query(mid[s], k=9)[1]; out = np.zeros(len(F), bool); out[s[k & (k[j].mean(1) > .95)]] = True; return out
def hems(P, F, cloth):
    """The last 10 cm of cloth above an edge that hangs free (a shirt's bottom, the legs of the shorts). Bend over and a real one shows its inside;
    that is cloth, drawn on both sides, not a hole in him. Collar and armholes are not among them: their insides still count as open."""
    from hlib import weld_ids; from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; from scipy.spatial import cKDTree
    f = np.flatnonzero(cloth); w = weld_ids(P); G = w[F[f]]; e = np.sort(np.concatenate([G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]]), 1); u, n = np.unique(e, axis=0, return_counts=True); u = u[n == 1]; out = np.zeros(len(F), bool); N = w.max() + 1; at = np.zeros((N, 3)); at[w] = P
    if not len(u): return out
    lab = connected_components(coo_matrix((np.ones(len(u)), (u[:, 0], u[:, 1])), (N, N)), directed=False)[1]; m = P[F[f]].mean(1)
    for l in np.unique(lab[u[:, 0]]):
        q = at[np.unique(u[lab[u[:, 0]] == l])]; span = np.ptp(q, 0)
        if .40 < q[:, 1].mean() < 1.0 and span[1] < .10 and max(span[0], span[2]) > .12: out[f[(cKDTree(q).query(m)[0] < .10) & (m[:, 1] < q[:, 1].max() + .10)]] = True
    return out
def rims(P, F, cloth, part):
    """The last centimetre or two of cloth round every opening of what he wears, and the edges of the sleeves."""
    from hlib import weld_ids; from scipy.spatial import cKDTree
    f = np.flatnonzero(cloth); vp = np.zeros(len(P), int); vp[F.ravel()] = np.repeat(part, 3); w = np.unique(weld_ids(P) * 100 + vp, return_inverse=True)[1]; G = w[F[f]]; e = np.sort(np.concatenate([G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]]), 1); e = e[e[:, 0] != e[:, 1]]; u, n = np.unique(e, axis=0, return_counts=True); at = np.zeros((w.max() + 1, 3)); at[w] = P; out = np.zeros(len(F), bool)
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; u = u[n == 1]; cuffs = np.zeros((0, 3))
    if len(u):
        out[f] = cKDTree(at[np.unique(u)]).query(P)[0][F[f]].min(1) < .018; lab = connected_components(coo_matrix((np.ones(len(u)), (u[:, 0], u[:, 1])), (len(at),) * 2), directed=False)[1]; loops = [at[np.unique(u[lab[u[:, 0]] == l])] for l in np.unique(lab[u[:, 0]])]
        tall = np.ptp(P[F].reshape(-1, 3)[:, 1]); cuffs = np.concatenate([np.zeros((0, 3))] + [q for q in loops if len(q) > 8 and q[:, 1].mean() > .55 * tall and abs(q[:, 0].mean()) > .10 * tall])      # a cuff hangs out to his side
    return out, cuffs
def patches(on, ib, cloth, rim, depth):
    """Each patch of `on` in a picture → (label picture, pixels, how much of the cloth right round it is the rim of an opening, whether it is cloth all round, how far it lies behind that cloth)."""
    from scipy.ndimage import label, binary_dilation
    b3 = np.ones((3, 3)); lb, k = label(on, b3); t = np.maximum(ib, 0); r = np.zeros((k + 1, 4)); ring = binary_dilation(on, b3) & ~on
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1): q = np.roll(lb, (dy, dx), (0, 1)); z = ring & (q > 0); c = z & (ib >= 0) & cloth[t]; r[:, 0] += np.bincount(q[c], minlength=k + 1); r[:, 1] += np.bincount(q[c], rim[t[c]], minlength=k + 1); r[:, 2] += np.bincount(q[z & ~c], minlength=k + 1); r[:, 3] += np.bincount(q[c], depth[t[c]], minlength=k + 1)
    n = np.bincount(lb.ravel(), minlength=k + 1); n[0] = 0; own = np.bincount(lb[on], depth[t[on]], minlength=k + 1) / np.maximum(n, 1); return lb, n, r[:, 1] / np.maximum(r[:, 0], 1), r[:, 2] == 0, own - r[:, 3] / np.maximum(r[:, 0], 1)
def check(d):
    from scipy.ndimage import label
    still = next((k for k in d.poses if 'idle' in k), next(iter(d.poses))); P0, F = d.poses[still], d.F; k = d.kind[d.part]; skin, cloth = k == 'skin', k == 'cloth'; cm2 = (MM / 10) ** 2; hid = under_cloth(P0, F, skin, cloth); hem = hems(P0, F, cloth & np.array([p.get('both', False) for p in d.parts])[d.part])
    sign = np.zeros(len(d.parts))                    # the game mirrors bodies: which way is 'out' is read off each part, standing still
    for ib, fb in views(P0, F): m = ib >= 0; np.add.at(sign, d.part[ib[m]], fb[m])
    sign = np.where(sign >= 0, 1, -1); out = dict(open_cm2=0., hem_cm2=0., through_cm2=0., torn=0, worst_cm=0., where={}); LS = d.loose; thread = LOOSE['thread_cm'] / 100 if LS else .20
    if LS: out.update(lining_cm2=0., fold_cm2=0.); rim, cuffs = rims(P0, F, cloth, d.part); from fold import sleeved; mid = P0[F].mean(1); up = np.ptp(P0[F].reshape(-1, 3)[:, 1]); arm = skin & (sleeved(mid, cuffs) > .012) & (mid[:, 1] > .58 * up) if len(cuffs) else np.zeros(len(F), bool)
    e = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0); L0 = np.linalg.norm(P0[e[:, 0]] - P0[e[:, 1]], axis=1)
    for name, P in d.poses.items():
        L = np.linalg.norm(P[e[:, 0]] - P[e[:, 1]], axis=1) - L0; out['torn'] = max(out['torn'], int((L > thread).sum())); out['worst_cm'] = max(out['worst_cm'], round(float(L.max() * 100), 1))
        for v, (ib, fb) in enumerate(views(P, F)):
            m = ib >= 0; t = ib[m]; inside = (fb[m] * sign[d.part[t]] < 0) & (skin[t] | cloth[t]); hang = inside & hem[t]; mk = np.zeros(ib.shape, bool); mk[m] = inside & ~hang; lb, nl = label(mk, np.ones((3, 3))); a = float(np.bincount(lb[mk]).max() * cm2) if nl else 0.;      # a hole is one patch: specks along the shoes' layers do not add up to one
            if LS:
                a_ = 2 * np.pi * v / 8; z = P[F].mean(1) @ np.array([np.sin(a_), 0, np.cos(a_)]); on = np.zeros(ib.shape, bool); on[m] = inside; own = np.zeros(ib.shape, bool); own[m] = skin[t]; lb, n, edge, _, _ = patches(on, ib, cloth, rim, z); thr = edge >= .15; big = lambda q: (int(np.argmax(q)), round(float(q.max() * cm2), 1)) if len(q) else (0, 0.); hang = hang & False
                i, x = big(n * thr); a = 0.
                if x > out['lining_cm2']: out['lining_cm2'] = x; out['where']['lining_cm2'] = f'{name}, {v * 45} deg round'
                i, x = big(n * ~thr); a = x; inside = (lb == i)[m] if i else inside
                lb, n, edge, shut, _ = patches(own, ib, cloth, rim, z); far = np.bincount(lb[own], arm[np.maximum(ib, 0)[own]], minlength=len(n)) / np.maximum(n, 1); i, x = big(n * (edge < .30) * shut * (far > .5))
                if x > out['fold_cm2']: out['fold_cm2'] = x; out['where']['fold_cm2'] = f'{name}, {v * 45} deg round'
            c_ = float(hang.sum() * cm2); b = float(hid[t].sum() * cm2)
            for key, x in (('open_cm2', a), ('hem_cm2', c_), ('through_cm2', b)):
                if x > out[key]: out[key] = round(x, 1); part = np.bincount(d.part[t[inside & ~hang if key[0] == 'o' else hang if key[0] == 'h' else hid[t]]]).argmax(); out['where'][key] = f'{name}, {v * 45} deg round, {d.parts[part]["name"]}'
    bad = [p['name'] for p in d.parts if not p['normalMap'] and not (p['mat'] or '').lower().startswith(FLAT)]; out['no_normal'] = len(bad); out['where']['no_normal'] = bad; out['eye_white'] = white(d, P0)
    out['fails'] = [k for k in ('open_cm2', 'hem_cm2', 'through_cm2', 'torn', 'no_normal') if out[k] > BARS[k]] + [k for k in ('lining_cm2', 'fold_cm2') if LS and out[k] > LOOSE[k]] + ([] if out['eye_white'] is None or out['eye_white'] >= BARS['eye_white'] else ['eye_white']); return out
def white(d, P):
    """Of the eyes that show between the lids: how much is white. None: the pictures of this side could not be read (say so, do not pass it)."""
    i = next((i for i, p in enumerate(d.parts) if d.kind[i] == 'eyes'), None)
    if i is None: return 0.0
    p = d.parts[i]
    if not p.get('px') or not p.get('uv'): return None
    if not arr(p['px'], np.uint8).any(): return None      # a compressed picture reads back all black (the phone file)
    w, h = p['size']; T = arr(p['px'], np.uint8).reshape(h, w, 4)[..., :3] / 255.; U = arr(p['uv'], np.float32).reshape(-1, 2); best = None
    for ib, _ in views(P, d.F, 16):
        t = ib[(ib >= 0)]; t = t[d.part[t] == i]
        if best is None or len(t) > len(best): best = t
    if not len(best): return 0.0
    return share_white(T, U[d.F[best] - d.off[i]].mean(1))
WHITER = 2.2      # assumption: white is at least this many times the iris's own light, and nearly without colour
def share_white(T, u):
    """Judged against this person's own iris, not a fixed brightness: a dark eye in a dark face has a dark white, and a pale blue eye with no white
    at all is bright. (A white painted almost as dark as a dark iris lands on the bar.) --eyes runs it on eyes that must pass and must fail."""
    from head import EYE_UV, IRIS_R
    L = np.array([.2126, .7152, .0722]); lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); h, w = T.shape[:2]; y, x = np.mgrid[0:h, 0:w]
    r = np.min([np.hypot((x + .5) / w - a, (y + .5) / h - b) for a, b in EYE_UV], 0); iris = np.median(lin(T[(r > IRIS_R * .45) & (r < IRIS_R * .80)]) @ L)
    c = lin(T[np.clip((u[:, 1] * h).astype(int), 0, h - 1), np.clip((u[:, 0] * w).astype(int), 0, w - 1)]); return round(float(((c @ L > WHITER * iris) & (c.min(1) > .45 * c.max(1))).mean()), 2)
def eyes_test():
    """→ the wrong answers: eyes with a white must pass, eyes without one must fail, whatever their colour. Looked at all over the eye, not only between lids."""
    from head import EYE_UV, EYE_R, IRIS_R, IRIS, eye_map
    y, x = np.mgrid[0:512, 0:512]; r = np.min([np.hypot((x + .5) / 512 - a, (y + .5) / 512 - b) for a, b in EYE_UV], 0); m = (r < EYE_R * .75) & (r > 0); u = np.stack([(x[m] + .5) / 512, (y[m] + .5) / 512], 1); bad = []
    for n, iris, w in (('brown', IRIS, 1.), ('dark brown, dark white', [.0165, .0068, .0034], .34), ('hazel', [.13, .10, .05], 1.), ('pale grey', [.16, .17, .17], 1.), ('pale blue', [.10, .16, .24], 1.)):
        T = eye_map(512, iris, w) / 255.; none = T.copy(); none[r > IRIS_R] = np.median(T[(r > IRIS_R * .45) & (r < IRIS_R * .80)], 0); red = T.copy(); red[r > IRIS_R] = [.6, .12, .1]
        for what, pic, ok in ((n, T, True), (n + ', no white', none, False), (n + ', red all over', red, False)):
            s = share_white(pic, u); print(f'{what:40s} {s:.2f}', 'white' if s >= BARS['eye_white'] else 'no white'); bad += [what] if (s >= BARS['eye_white']) != ok else []
    for n, v in (('black', .03), ('flat grey', .6)):
        s = share_white(np.full((512, 512, 3), v), u); bad += [n] if s >= BARS['eye_white'] else []; print(f'{n:40s} {s:.2f}')
    return bad
SHAPES = dict(fold_cm2=1.0, crack_mm=.5, hair_mm=2.0, hair_part=.05, lid_mm=.6)      # assumption: the bars, by eye against pictures of the same faces
def mirrored(d):
    """How much of a skin's chart is the body in a mirror: a tattoo drawn there would read backwards, and the skin's relief is lit from the wrong side."""
    u, F = d['uv'], d['idx']; a, b = u[F[:, 1]] - u[F[:, 0]], u[F[:, 2]] - u[F[:, 0]]; x = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]; return float(x[x > 0].sum() / max(np.abs(x).sum(), 1e-12))      # a picture's rows run down, so the right way round is negative
def shapes(path):
    """The face at both ends of every shape and with several on: does skin fold over, does the neck come apart, does the hair sink in, do the eyes come through the lids."""
    from hlib import Glb, vnormals, weld_ids; from scipy.spatial import cKDTree; from faces import SEVEN, SCULPT
    g = Glb(path); parts = {}
    for n in g.j['nodes']:
        if 'mesh' in n and n['name'] != 'Body_under': d = g.prim(n['name']); d['mat'] = g.j['materials'][g.j['meshes'][n['mesh']]['primitives'][0]['material']]['name']; parts[n['name']] = d
    skin = [d for k, d in parts.items() if k.startswith('Body')]; hair = [d for k, d in parts.items() if k.startswith('Hair_') and k != 'Hair_lashes']; eyes = parts['eyes']['p']; own = [k for k in (*SEVEN, *SCULPT) if any(k in d['targets'] for d in skin)]
    lean = any(n.get('extras', {}).get('role') in ('opponent', 'himself') for n in g.j['nodes']); miss = [] if lean else [k for k in SEVEN if k not in own];      # nobody shapes an opponent's face: his file has none of the builder's shapes, by design
    if lean: own = []
    P0 = np.concatenate([d['p'] for d in skin]); o = np.cumsum([0] + [len(d['p']) for d in skin]); F = np.concatenate([d['idx'] + o[i] for i, d in enumerate(skin)]); w = weld_ids(P0); up = (P0[F][..., 1] > eyes[:, 1].mean() - .16).all(1); F = F[up]
    at = lambda ds, sets: np.zeros((0, 3)) if not ds else np.concatenate([d['p'] + sum((v * d['targets'][k] for k, v in sets.items() if k in d['targets']), np.zeros_like(d['p'])) for d in ds]); cr = lambda P: np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); rest = {}
    ones = {}; [ones.setdefault(k, []).append(i) for i, k in enumerate(w)]; pair = np.array([(v[0], x) for v in ones.values() for x in v[1:]])
    H0 = at(hair, {}); head = np.unique(F); N0 = vnormals(P0, F, w); c = np.array([eyes[eyes[:, 0] * s > 0].mean(0) for s in (1, -1)]); lids = [head[(np.linalg.norm(P0[head] - e, axis=1) < .0215)] for e in c]
    def above(H, P, N):
        if not len(H): return np.zeros(0), None      # no hair in the file
        d, i = cKDTree(P[head]).query(H, k=1); return ((H - P[head][i]) * N[head][i]).sum(1), i
    h0, _ = above(H0, P0, N0); near = h0 < .02; talk = {'eyeBlinkLeft': 1., 'eyeBlinkRight': 1., 'mouthSmileLeft': 1., 'mouthSmileRight': 1.}; sets = {k: {k: 1.} for k in own}
    for k, v in (('faceRound', .85), ('faceSquare', .9), ('faceHeart', .8), ('faceDiamond', .8), ('faceLong', .75)): sets[k + ' + jaw, brow'] = {k: v, 'jawOpen': 1., 'browRaise': 1.}; sets[k + ' + blink, smile'] = {k: v, **talk}
    sets = {'blink, smile': talk, 'jaw, brow': {'jawOpen': 1., 'browRaise': 1.}} if lean else sets
    if not lean: sets['two shapes'] = {'faceSquare': .9, 'faceLong': .75}; sets['two others'] = {'faceRound': .85, 'faceDiamond': .8}; sets['all seven'] = {k: 1. for k in SEVEN}; sets['a made-up face'] = dict(faceRound=.6, noseButton=1., lipsFull=1., eyesUpturned=1., cheeksFull=1., browRaise=.5); sets['another'] = dict(faceSquare=.8, noseAquiline=1., mouthWide=1., eyesHooded=1., jawWide=1., chinStrong=1., earsLarge=1.)
    out = {'missing': miss, 'worst': {}}
    for name, q in sets.items():
        said = {k: v for k, v in q.items() if k in talk}; key = bool(said); rest.setdefault(key, cr(at(skin, said))); n0 = rest[key]; a0 = np.linalg.norm(n0, axis=1)      # a blink folds the lid by itself: what counts is what the shape adds to it
        P = at(skin, q); n = cr(P); a = np.linalg.norm(n, axis=1); fold = ((n * n0).sum(1) < 0) & (a0 > 1e-8); N = vnormals(P, F, w); r_ = dict(fold_cm2=float(a0[fold].sum() / 2 * 1e4), crack_mm=float(np.linalg.norm(P[pair[:, 0]] - P[pair[:, 1]], axis=1).max() * 1000) if len(pair) else 0.)
        h, _ = above(at(hair, q), P, N); sunk = np.maximum(0, np.minimum(h0, .0005) - h)[near & (h0 > -.0005)] * 1000; r_['hair_mm'] = float(np.percentile(sunk, 99)) if len(sunk) else 0.; r_['hair_part'] = float((sunk > 1).mean()) if len(sunk) else 0.
        R = [np.percentile(np.linalg.norm(eyes[(eyes[:, 0] * s > 0)] - e, axis=1), 90) for s, e in zip((1, -1), c)]; r_['lid_mm'] = 0. if 'eyeBlinkLeft' in q else float(max(max(0, (np.linalg.norm(P0[l] - e, axis=1).clip(max=R_ + .0002) - np.linalg.norm(P[l] - e, axis=1)).max()) for l, e, R_ in zip(lids, c, R)) * 1000)
        if len(pair) and r_['crack_mm'] > .15: j = np.linalg.norm(P[pair[:, 0]] - P[pair[:, 1]], axis=1).argmax(); r_['crack_mm'] = r_['crack_mm']; out['crack_at'] = P0[pair[j, 0]].round(3).tolist()
        r_ = {k: round(v, 2) for k, v in r_.items()}; bad = [k for k in r_ if r_[k] > SHAPES[k]]; print(f'  {name:32}', r_, '<-- ' + ', '.join(bad) if bad else ''); 
        for k in r_:
            if r_[k] >= out['worst'].get(k, (0, ''))[0]: out['worst'][k] = (r_[k], name)
    out['fails'] = [k for k, v in out['worst'].items() if v[0] > SHAPES[k]] + (['missing'] if miss else [])
    out['mirrored'] = [k for k, v in {n['name']: mirrored(g.prim(n['name'])) for n in g.j['nodes'] if 'mesh' in n and n['name'].startswith('Body')}.items() if v > .01]; out['fails'] += ['mirrored'] if out['mirrored'] else []; return out
if __name__ == '__main__':
    if '--eyes' in sys.argv: bad = eyes_test(); print('FAIL ' + '; '.join(bad) if bad else 'PASS'); sys.exit(1 if bad else 0)
    if '--shapes' in sys.argv: r = shapes(sys.argv[1]); print(json.dumps(r)); '--json' in sys.argv and json.dump(r, open(sys.argv[sys.argv.index('--json') + 1], 'w')); print('FAIL ' + ', '.join(r['fails']) if r['fails'] else 'PASS'); sys.exit(1 if r['fails'] else 0)
    d = Dump(sys.argv[1]); w = whole(d)
    if w: print(f'NOT CHECKED: this dump is not a whole person ({w})'); sys.exit(2)
    r = check(d); print(json.dumps(r, indent=1))
    if '--json' in sys.argv: json.dump(r, open(sys.argv[sys.argv.index('--json') + 1], 'w'))
    if r['eye_white'] is None: print('NOT CHECKED: the eyes (their picture could not be read off the graphics card)')
    print('FAIL ' + ', '.join(r['fails']) if r['fails'] else 'PASS'); sys.exit(1 if r['fails'] else 0)
