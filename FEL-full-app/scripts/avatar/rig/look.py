# look.py (lane/rig-bar): quick pictures of a finished body in hard poses, today's joints beside the extended ones. A plain rasteriser (no Blender,
# no game, a second a picture): for the shape. The game's own frames are the judge (scripts/probes/rig-bar/).
#   python -P look.py <22-joint file.glb> <extended file.glb> <out.jpg> [--set first|body|hands] [--clay] [--px 420]
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from measure import *; HERE = os.path.dirname(os.path.abspath(__file__)); from PIL import ImageDraw, ImageFont
@njit(cache=True)
def draw(S, N, U, C, F, img, zb, tex, L):
    h, w = zb.shape; th, tw = tex.shape[:2]
    for t in range(len(F)):
        a, b, c = F[t]; x0, y0, x1, y1, x2, y2 = S[a, 0], S[a, 1], S[b, 0], S[b, 1], S[c, 0], S[c, 1]; d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(d) < 1e-9: continue
        for y in range(max(0, int(np.ceil(min(y0, y1, y2)))), min(h - 1, int(np.floor(max(y0, y1, y2)))) + 1):
            for x in range(max(0, int(np.ceil(min(x0, x1, x2)))), min(w - 1, int(np.floor(max(x0, x1, x2)))) + 1):
                u = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / d; v = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / d
                if u < 0 or v < 0 or u + v > 1: continue
                q = 1 - u - v; z = q * S[a, 2] + u * S[b, 2] + v * S[c, 2]
                if z >= zb[y, x]: continue
                tu = q * U[a, 0] + u * U[b, 0] + v * U[c, 0]; tv = q * U[a, 1] + u * U[b, 1] + v * U[c, 1]; k = tex[int((tv % 1.0) * (th - 1)), int((tu % 1.0) * (tw - 1))]
                if k[3] < 0.42: continue
                n0 = q * N[a, 0] + u * N[b, 0] + v * N[c, 0]; n1 = q * N[a, 1] + u * N[b, 1] + v * N[c, 1]; n2 = q * N[a, 2] + u * N[b, 2] + v * N[c, 2]; r = (n0 * n0 + n1 * n1 + n2 * n2) ** .5 + 1e-9
                if n2 / r < 0: n0, n1, n2 = -n0, -n1, -n2
                s = 0.20
                for l in range(len(L)): s += L[l, 3] * max(0.0, (n0 * L[l, 0] + n1 * L[l, 1] + n2 * L[l, 2]) / r)
                zb[y, x] = z
                for ch in range(3): img[y, x, ch] = k[ch] * C[ch] * s
def body(path):
    """Every part that is drawn: (positions, triangles, uv, weights by our joint order, its picture)."""
    g = Glb(path); P, F, W, rig = load(path); at = {n: i for i, n in enumerate(rig.names)}; parts = []
    for n in g.j['nodes']:
        if 'mesh' not in n or n['name'].startswith(('Body_under', 'Hair_lashes')): continue
        pr = g.j['meshes'][n['mesh']]['primitives'][0]; A = pr['attributes']; ns = [g.j['nodes'][q]['name'] for q in g.j['skins'][n['skin']]['joints']]; j = np.array([at[x] for x in ns])[g.acc(A['JOINTS_0']).astype(int)]; w = g.acc(A['WEIGHTS_0']).astype(float); w /= w.sum(1, keepdims=True); W = np.zeros((len(j), len(rig.names))); np.add.at(W, (np.arange(len(j))[:, None], j), w)
        m = g.j['materials'][pr['material']]; t = g.j['textures'][m['pbrMetallicRoughness']['baseColorTexture']['index']]; e = t.get('extensions', {}); 
        if 'KHR_texture_basisu' in e: tex = np.ones((2, 2, 4)); tex[..., :3] = .4
        else: i = e.get('EXT_texture_webp', {}).get('source', t.get('source')); v = g.j['bufferViews'][g.j['images'][i]['bufferView']]; o = v.get('byteOffset', 0); im = Image.open(io.BytesIO(g.bin[o:o + v['byteLength']])).convert('RGBA'); im.thumbnail((2048, 2048)); tex = np.asarray(im, float) / 255; tex[..., :3] = linear(tex[..., :3])
        uv = g.acc(A['TEXCOORD_0']).astype(float); parts.append(dict(name=n['name'], p=g.acc(A['POSITION']).astype(float), n=g.acc(A['NORMAL']).astype(float), F=g.acc(pr['indices']).reshape(-1, 3).astype(int), uv=uv, W=W, tex=tex, opaque=m.get('alphaMode', 'OPAQUE') == 'OPAQUE'))
    return parts, rig
def picture(parts, rig, rot, view, hand=None, px=420, clay=False, ball=None, aa=2, on=True):
    """view: (joint or point in the bind pose, offset, distance across in m, yaw, pitch)."""
    M22 = pose22(rig, rot); M = rs.drive(rig, M22, hand, on) if len(rig.names) > 22 else M22; at = {n: i for i, n in enumerate(rig.names)}; j, off, span, yaw, pit = view; c = M[at[j]][:3, :3] @ rig.at[at[j]] + M[at[j]][:3, 3] + off
    y, p = np.radians(yaw), np.radians(pit); f = np.array([np.sin(y) * np.cos(p), np.sin(p), np.cos(y) * np.cos(p)]); r = unit(np.cross(np.array([0, 1., 0]), f)); u = np.cross(f, r); V = np.stack([r, u, f]); n = px * aa; img = np.empty((n, n, 3)); img[:] = np.linspace(.20, .09, n)[:, None, None] * np.array([.9, 1., 1.15]); zb = np.full((n, n), 1e9); L = np.array([[-.5, .62, .6, 1.0], [.85, .25, .1, .42], [.1, -.5, .7, .14]]); L[:, :3] = unit(L[:, :3])
    todo = [(skin(q['p'], q['W'], M, q['n']), q['F'], q['uv'], q['tex'] if not clay else np.where(np.arange(4) == 3, q['tex'], .42)) for q in parts]
    if ball is not None: todo.append((ball_mesh(ball(M, rig)), BALL_F, np.zeros((len(BALL_V), 2)), np.array([[[.62, .20, .05, 1.]]] * 1)))
    for (Q, N), F, uv, tex in todo: S = (Q - c) @ V.T; S = np.stack([(S[:, 0] / span + .5) * n, (.5 - S[:, 1] / span) * n, -S[:, 2]], 1); draw(S, N @ V.T, uv, np.ones(3), F, img, zb, np.ascontiguousarray(tex, float), L)
    return Image.fromarray((srgb(img * 1.15) * 255).astype(np.uint8)).resize((px, px), Image.LANCZOS)
def sphere(k=32):
    a = np.linspace(0, np.pi, k + 1); b = np.linspace(0, 2 * np.pi, 2 * k, endpoint=False); V = np.array([[np.sin(s) * np.cos(t), np.cos(s), np.sin(s) * np.sin(t)] for s in a for t in b]); w = 2 * k; F = [(i * w + j, i * w + (j + 1) % w, (i + 1) * w + j) for i in range(k) for j in range(w)] + [((i + 1) * w + j, i * w + (j + 1) % w, (i + 1) * w + (j + 1) % w) for i in range(k) for j in range(w)]; return V, np.array(F)
BALL_V, BALL_F = sphere(); BALL_R = .12
def ball_mesh(c): return c + BALL_V * BALL_R, BALL_V
SETS = {
    'first': [('elbow bent 140', ('LeftForeArm', [0, 0, .02], .40, 60, 12)), ('forearm turned 170 (palm layer)', ('LeftForeArm', [.05, 0, .08], .46, 90, 35)), ('arm hanging', ('LeftArm', [0, -.02, 0], .46, 30, 10)), ('shoulder up', ('LeftArm', [0, 0, 0], .50, 15, 8)), ('knee bent 135 (deep)', ('LeftLeg', [0, -.03, -.08], .56, 80, 10)), ('forearm turned 180 (hand)', ('LeftForeArm', [.16, 0, 0], .40, 10, 25))],
    'turn': [('forearm turned 90 (hand)', ('LeftForeArm', [.14, 0, 0], .44, 10, 25)), ('forearm turned 180 (hand)', ('LeftForeArm', [.14, 0, 0], .44, 10, 25)), ('forearm turned 90 (palm layer)', ('LeftForeArm', [.05, 0, .08], .46, 90, 35)), ('forearm turned 170 (palm layer)', ('LeftForeArm', [.05, 0, .08], .46, 90, 35))],
    'body': [('elbow bent 140', ('LeftForeArm', [0, 0, 0], .42, 60, 12)), ('forearm turned 170 (palm layer)', ('LeftForeArm', [.05, 0, .08], .46, 40, 15)), ('forearm turned 180 (hand)', ('LeftForeArm', [.14, 0, 0], .50, 10, 25)), ('arm overhead (dunk)', ('LeftArm', [0, .02, 0], .62, 15, 5)), ('arm hanging', ('LeftArm', [0, -.02, 0], .52, 30, 10)), ('arm rolled 80', ('LeftArm', [.08, -.06, 0], .55, 20, 10)), ('arm forward', ('LeftArm', [0, -.02, .05], .56, 40, 15)), ('shoulder up', ('LeftArm', [0, 0, 0], .52, 15, 8)), ('knee bent 135 (deep)', ('LeftLeg', [0, -.03, -.08], .62, 80, 10)), ('hip bent 95', ('LeftUpLeg', [0, 0, .10], .72, 70, 15))],
}
def sheet(rows, px, out, heads):
    font = ImageFont.load_default(18); W = px * len(rows[0][1]) + 6 * (len(rows[0][1]) - 1); im = Image.new('RGB', (W, (px + 30) * len(rows) + 30), '#111'); d = ImageDraw.Draw(im); [d.text((8 + i * (px + 6), 5), h, fill='#fff', font=font) for i, h in enumerate(heads)]
    for r, (name, ps) in enumerate(rows): y = 30 + r * (px + 30); d.text((8, y + 4), name, fill='#ffd37a', font=font); [im.paste(p, (i * (px + 6), y + 30)) for i, p in enumerate(ps)]
    im.save(out, quality=90); print('wrote', out)
def grid(cells, px, out, cols=4):      # cells: (name, before, after)
    font = ImageFont.load_default(17); w = 2 * px + 14; rows = -(-len(cells) // cols); im = Image.new('RGB', (w * cols, rows * (px + 30)), '#111'); d = ImageDraw.Draw(im)
    for i, (n, a, b_) in enumerate(cells): x, y = (i % cols) * w, (i // cols) * (px + 30); d.text((x + 6, y + 6), f'{n}:  today | new', fill='#ffd37a', font=font); im.paste(a, (x, y + 30)); im.paste(b_, (x + px + 3, y + 30))
    im.save(out, quality=90); print('wrote', out)
def hands_sheet(a, b_, px, out, clay):
    sh = json.load(open(os.path.join(HERE, '../../../lib/babylon/config/handShapes.json')))['shapes']; pose = {}; cells = []; a, b_ = [(([q for q in x[0] if q['name'] == 'Body']), x[1]) for x in (a, b_)]
    for n, h in sh.items():
        for yaw, pit in ((60, -62), (30, 25)): v = ('LeftHand', [.085, -.01, 0], .23, yaw, pit); q = {S: h for S in rs.SIDES}; cells.append((n, picture(*a, pose, v, px=px, clay=clay), picture(*b_, pose, v, q, px=px, clay=clay)))
    grid(cells, px, out, 4)
if __name__ == '__main__':
    A = sys.argv[1:]; opt = lambda k, d: A[A.index(k) + 1] if k in A else d; px = int(opt('--px', 420)); a, b_ = body(A[0]), body(A[1]); cl = '--clay' in A
    if '--set' in A and opt('--set', '') == 'hands': hands_sheet(a, b_, px, A[2], cl); sys.exit()
    cells = [(n, picture(*a, TESTS[n][0], v, px=px, clay=cl), picture(*b_, TESTS[n][0], v, px=px, clay=cl)) for n, v in SETS[opt('--set', 'body')]]
    if opt('--set', '') == 'first':      # and four hands
        sh = json.load(open(os.path.join(HERE, '../../../lib/babylon/config/handShapes.json')))['shapes']; a, b_ = [([q for q in x[0] if q['name'] == 'Body'], x[1]) for x in (a, b_)]; vs = {'open': (60, -62), 'fist': (60, -62), 'hold': (30, 25), 'point': (30, 25)}
        cells += [('hand: ' + n, picture(*a, {}, ('LeftHand', [.085, -.01, 0], .23, *q), px=px, clay=cl), picture(*b_, {}, ('LeftHand', [.085, -.01, 0], .23, *q), {S: sh[n] for S in rs.SIDES}, px=px, clay=cl)) for n, q in vs.items()]
    grid(cells, px, A[2], int(opt('--cols', 2)))
