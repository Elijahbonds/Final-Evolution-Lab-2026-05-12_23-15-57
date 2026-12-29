# made_holds.py: does a finished body's garment hold in the poses of every sport? holds.py's question, asked of the very file the game loads (public/models/players/clothes): in each of the
# tailor's poses (poses.json: hoops, bat, club, serve, punch, dive, skate, flight) it is put on the body, the skin the game leaves out left out (finishedClothes.ts insideHoodie, insideJacket ...),
# and looked at from twelve sides. How much of what is seen of it is its INSIDE, away from its edges, or skin that has come through?
#   <blender python> scripts/avatar/tailor/made_holds.py --who hero_one --files hoodie.him,jacket.him [--dir <folder>] [--sheet <jpg> --worst 4] [--poses a,b]
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make import *; from shot import _z, shot; from sim import _q
TORN = .01      # holds.py's own line, calibrated there by eye on the batting stance
def mid_(P): return np.abs(P[:, 0]), P[:, 1], P[:, 2], np.hypot(P[:, 0], P[:, 2] + .02)
def hoodie_in(P, low=1.0): x, y, z, r = mid_(P); return (x < .625) & (y > np.where(x > .25, 1.2, low)) & (y < np.where(x > .12, 1.52, 1.43)) & ~((y > 1.36) & (r < .135))
def jacket_in(P): x, y, z, r = mid_(P); h = hoodie_in(P); s = (z > 0) & (x < .095); return np.where(s, False, h | ((y > 1.36) & (y < 1.48) & (x < .3) & (r > .105)))
def trousers_in(P): x, y, z, r = mid_(P); return (x < .27) & (y > .16) & (y < 1.012)
INSIDE = {'hoodie': hoodie_in, 'hoodie_waist': lambda P: hoodie_in(P, 1.135), 'jacket': jacket_in}
def deep_of(style, C, lo):
    """Faces whose inside nobody should see: not within a hand's breadth of a cuff or the hem, nor about the neck and an open front."""
    x, y, z, r = mid_(C); k = (x < .585) & (y > lo + .085) & ~((y > 1.36) & (r < .19)); return k & ~((z > 0) & (x < .12)) if style == 'jacket' else k
class Made:
    """One garment on one body, over the tailored trousers or the character's shorts (whichever `under` says): (points, faces, weights) at rest."""
    def __init__(s, d, style, P, W, F, zone, under=None, px=170):
        s.d, s.px, s.style = d, px, style; s.P, s.W, s.F = P, W / W.sum(1, keepdims=True), F.astype(np.int64); hid = INSIDE[style](d.R); hid = hid if under is None else hid | trousers_in(d.R); C = s.P[s.F].mean(1); lo = s.P[np.abs(s.P[:, 0]) < .25, 1].min(); s.deep = deep_of(style, C, lo) & (zone[s.F] < 2).all(1)
        legs = lambda W_: W_[:, [B[a + 'UpLeg'] for a in ('Left', 'Right')]].sum(1) < .3; on = deep_of(style, d.R, lo) & np.where(np.abs(d.R[:, 0]) > .25, d.R[:, 1] > 1.2, True) & legs(d.W); s.Q, s.QW, s.QF, s.on = d.R, d.W, d.F[~hid[d.F].all(1)].astype(np.int64), on; s.n = len(s.QF)
        if under is not None:      # what is worn under it is not drawn where it is tucked (finishedClothes.ts TUCK), and may not come through above the hem
            uP, uF, uW = under; uF = uF[~(uP[uF][:, :, 1] > .985).all(1)] if style == 'hoodie' else uF; s.QF = np.r_[s.QF, uF + len(s.Q)].astype(np.int64); s.Q = np.r_[s.Q, uP]; s.QW = np.r_[s.QW, uW / uW.sum(1, keepdims=True)]; x, y, z, r = mid_(uP); s.on = np.r_[on, (y > lo + .025) & legs(uW) & ~((style == 'jacket') & (z > 0) & (x < .12))]
    @classmethod
    def of_file(c, d, path, **k):
        g = Glb(path); q = g.prim(next(n['name'] for n in g.j['nodes'] if n['name'].startswith('Cloth_'))); zones = g.j['materials'][0]['extras']['felCloth']['zones']; return c(d, os.path.basename(path).split('.')[0], q['p'], dense_w(q['j'], q['w']), q['idx'], np.repeat(np.arange(len(zones)), zones), **k)
    def at(s, L):
        """(share seen wrong, the worst side)"""
        M = posed(s.d.b['rig'], L); q, p = skin(s.Q, s.QW, M), skin(s.P, s.W, M); c = p.mean(0); half = np.abs(p - c).max() * 1.05; bad = al = 0; worst = (0, (0, 3)); one = lambda n, v: np.tile(np.array(v, float), (n, 1)); Z = np.zeros_like(p)
        for yaw in range(0, 360, 45):
            for pit in ((3, 35) if yaw % 90 == 0 else (8,)):
                y, r_ = np.radians(yaw), np.radians(pit); f = np.array([np.sin(y) * np.cos(r_), np.sin(r_), np.cos(y) * np.cos(r_)]); r = np.cross([0, 1, 0], f); r /= np.linalg.norm(r); u = np.cross(f, r); H = s.px; k = H / 2 / half; to = lambda x: np.stack([H / 2 + ((x - c) @ r) * k, H / 2 - ((x - c) @ u) * k, -((x - c) @ f)], 1); zb = np.full((H, H), 1e9); nb = np.zeros((H, H, 3)); cb = np.zeros((H, H, 3)); back = (np.cross(p[s.F[:, 1]] - p[s.F[:, 0]], p[s.F[:, 2]] - p[s.F[:, 0]]) @ f) < 0; Q = to(p)
                for sel, col in ((~back, (1, 0, 0)), (back & ~s.deep, (0, .7, 0)), (back & s.deep, (0, 1, 0))): _z(Q, s.F[sel], Z, one(len(p), col), H, H, zb, nb, cb, True)
                _z(to(q), s.QF, np.zeros_like(q), np.stack([.6 * ~s.on, 0 * s.on, s.on], 1).astype(float), H, H, zb, nb, cb, True); b = (cb[..., 1] > .9).sum() + (cb[..., 2] > .9).sum(); a = (cb.max(2) > .5).sum(); bad += b; al += a
                if b / max(a, 1) > worst[0]: worst = (b / max(a, 1), (yaw, pit))
        return bad / max(al, 1), worst[1]
    def picture(s, L, yp, px=420):
        """The cloth blue, its inside green, what has come through red, the rest of the body plain and always in its trousers or shorts."""
        M = posed(s.d.b['rig'], L); q, p = skin(s.Q, s.QW, M), skin(s.P, s.W, M); c = p.mean(0); half = np.abs(p - c).max() * 1.05; n = np.cross(p[s.F[:, 1]] - p[s.F[:, 0]], p[s.F[:, 2]] - p[s.F[:, 0]]); y, r_ = np.radians(yp[0]), np.radians(yp[1]); f = np.array([np.sin(y) * np.cos(r_), np.sin(r_), np.cos(y) * np.cos(r_)]); back = n @ f < 0
        col = np.tile([.78, .55, .42], (len(q), 1)); col[len(s.d.R):] = .25, .25, .28; col[s.on] = .9, .1, .1; return shot([(p, s.F[~back], (.55, .60, .72), None), (p, s.F[back], (.15, .75, .25), None), (q, s.QF, col, None)], yaw=yp[0], pitch=yp[1], at=tuple(c), half=half, px=px, asp=1.)
def worn_under(d, who):
    f = f'{APP}/public/models/players/clothes/trousers.{ {"hero_one": "him", "cast_one": "her"}[who]}.glb'; q = Glb(f).prim('Cloth_trousers'); z = Glb(f).j['materials'][0]['extras']['felCloth']['zones']; k = np.repeat(np.arange(len(z)), z); F = q['idx']; F = F[~np.isin(k[F], (1, 4, 5)).all(1)]; return q['p'], F, dense_w(q['j'], q['w'])
def tell(name, r):
    h = np.array([v[0] for v in r.values()]); o = sorted(r, key=lambda k: -r[k][0]); n = min(112, len(h)); print(f"{name}: {len(h)} poses, seen wrong mean {h.mean() * 100:.2f} %, torn {(h > TORN).sum()} (hoops {(h[:n] > TORN).sum()}, other sports {(h[n:] > TORN).sum()}) | " + ', '.join(f'{k} {r[k][0] * 100:.1f}%' for k in o[:10]), flush=True); return o
def sheet(path, tiles, cols):
    from PIL import ImageDraw
    w, hh = tiles[0][0].shape[1], tiles[0][0].shape[0]; S = Image.new('RGB', (w * cols, (hh + 16) * -(-len(tiles) // cols)), 'white'); dr = ImageDraw.Draw(S)
    for i, (im, nm) in enumerate(tiles): x, y = i % cols * w, i // cols * (hh + 16); S.paste(Image.fromarray(im[..., :3]), (x, y + 16)); dr.text((x + 3, y + 2), nm, fill='black')
    S.save(path, quality=85)
def judge(tests, K, out=None, worst=4):
    tiles = []
    for name, t in tests.items():
        r = {k: t.at(L) for k, L in K.items()}; o = tell(name, r)
        if out: tiles += [(np.asarray(t.picture(K[k], r[k][1])), f'{name} {k} {r[k][0] * 100:.1f}%') for k in o[:worst]]
    if out: sheet(out, tiles, worst)
if __name__ == '__main__':
    who = opt('--who'); d = wearer(who); base = opt('--dir', f'{APP}/public/models/players/clothes'); K = {k: clip_pose(k) for k in (opt('--poses').split(',') if '--poses' in A_ else _q)}; u = worn_under(d, who); judge({f: Made.of_file(d, f'{base}/{f}.glb', under=u) for f in opt('--files').split(',')}, K, opt('--sheet'), int(opt('--worst', 4)))
