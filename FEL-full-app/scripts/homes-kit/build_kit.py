"""The homes kit (lane/homes-cities): every wall, door, window, fence and piece of furniture of a home, made here from code.
Original work: no outside model, picture or scan. Needs Blender's Python module (pip install bpy pillow in an environment OUTSIDE the
project; it is a tool for whoever changes the kit, never a dependency of the app):

    <env>/bin/python scripts/homes-kit/build_kit.py            writes public/models/homes/{kit,kit-phone}.glb and the two sheets

Game coordinates: x right, y up, +z the FRONT of a piece (a wall's outside, a chair's open side), metres, the origin on the floor under
the piece's middle. Each corner carries: position, normal, uv (u in sheets across, v 0..1 up its row), its own colour with the baked
corner shade, and _FEL = [paint slot, sheet row, glow, shade]. lib/homes/kitFile.ts reads exactly this.
Paint slots: 0 its own colour, 1 the piece's paint, 2 the home's trim, 3 a lighter tone of the paint, 4 a darker tone, 5 the wall's
finish (the paint, and the row the wall was given)."""
import json, math, os, struct, sys
import bpy, bmesh, numpy as np   # bpy first: it brings bmesh with it
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sheet

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../public/models/homes')
ROW = {r[0]: i for i, r in enumerate(sheet.ROWS)}; ROW_M = [r[3] for r in sheet.ROWS]; SHEET_M = 4.0
ISO = {ROW['leaf']: (64 / 0.6) / 512, ROW['fabric']: (64 / 0.3) / 512}
OWN, PAINT, TRIM, LIGHT, DARK, FINISH = 0, 1, 2, 3, 4, 5
PHONE = False
POS_M = 8.0          # positions are 16-bit, in eighths of eight metres (each node's scale puts the metres back)

# our own colours (sRGB)
WOOD, OAK, WALNUT, IRON, STEEL, CREAM, LINEN = '#B98A5A', '#D3AC78', '#7B5236', '#34383E', '#AEB6BD', '#F3E9D6', '#E9DFCB'
LEAF, LEAF2, TERRA, STONEC, GLASS, WARM, GOLD, RUBBER, ORANGE, WHITE = '#5C9A4C', '#79B45C', '#C9714A', '#C9BCA4', '#8FC1D4', '#FFDFA0', '#E3B341', '#25282C', '#E8703A', '#FAF7F0'

def rgb(h): return tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))

class Part:
    """A piece being made: a list of small solids, each with its material."""
    def __init__(self): self.solids = []
    def _add(self, bm, slot, col, row, glow, smooth, xf, grain):
        if xf is not None: bmesh.ops.transform(bm, matrix=xf, verts=bm.verts)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self.solids.append((bm, slot, rgb(col), ROW[row], glow, smooth, grain)); return self
    def box(self, x0, x1, y0, y1, z0, z1, slot=OWN, col=WHITE, row='plain', b=0.02, seg=2, glow=0, rot=None, at=None, smooth=50, grain=None, open=''):
        """A box with soft edges. rot = (axis, degrees) about the box's own middle (or `at`). open = faces left out (n s e w t b)."""
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        sx, sy, sz = x1 - x0, y1 - y0, z1 - z0; c = Vector(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
        for v in bm.verts: v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz))
        cut = {'n': (0, 0, -1), 's': (0, 0, 1), 'e': (1, 0, 0), 'w': (-1, 0, 0), 't': (0, 1, 0), 'b': (0, -1, 0)}
        b = min(b, 0.45 * min(sx, sy, sz))
        small = max(sx, sy, sz) < 0.16 or b < (0.022 if PHONE else 0.006)
        if b > 0 and not small:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=1 if PHONE else seg, profile=0.5, affect='EDGES', clamp_overlap=True)
        if open:
            bm.normal_update()
            for k in open:
                n = Vector(cut[k]); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.dot(n) > 0.99], context='FACES_ONLY')
        m = Matrix.Translation(c)
        if rot: 
            p = Vector(at) if at else c
            m = Matrix.Translation(p) @ Matrix.Rotation(math.radians(rot[1]), 4, rot[0].upper()) @ Matrix.Translation(-p) @ m
        if open:   # an open shell's outward side is known already
            bmesh.ops.transform(bm, matrix=m, verts=bm.verts); self.solids.append((bm, slot, rgb(col), ROW[row], glow, smooth, grain)); return self
        return self._add(bm, slot, col, row, glow, smooth, m, grain)
    def lathe(self, prof, segs=16, x=0, z=0, y=0, slot=OWN, col=WHITE, row='plain', glow=0, smooth=50, rot=None, squash=1.0):
        """A turned shape: prof = [(radius, height)] from the bottom up."""
        n = max(6, segs * 5 // 10) if PHONE else segs
        bm = bmesh.new(); rings = []
        for r, h in prof:
            rings.append([bm.verts.new((0, h, 0))] if r < 1e-4 else [bm.verts.new((r * math.cos(2 * math.pi * i / n), h, r * math.sin(2 * math.pi * i / n) * squash)) for i in range(n)])
        for a, b in zip(rings, rings[1:]):
            for i in range(n):
                j = (i + 1) % n
                if len(a) == 1 and len(b) == 1: continue
                f = [a[0], b[j], b[i]] if len(a) == 1 else [a[i], a[j], b[0]] if len(b) == 1 else [a[i], a[j], b[j], b[i]]
                bm.faces.new(f)
        for r in (rings[0], rings[-1]):
            if len(r) > 1: bm.faces.new(r)
        m = Matrix.Translation(Vector((x, y, z)))
        if rot: m = m @ Matrix.Rotation(math.radians(rot[1]), 4, rot[0].upper())
        return self._add(bm, slot, col, row, glow, smooth, m, None)
    def bar(self, a, b, r=0.02, segs=8, **k):
        """A round bar from a to b."""
        a, b = Vector(a), Vector(b); d = b - a; n = max(4, segs // 2) if PHONE else segs
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=k.pop('r2', r), depth=d.length)
        m = Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        return self._add(bm, k.get('slot', OWN), k.get('col', IRON), k.get('row', 'plain'), k.get('glow', 0), 60, m, None)
    def ring(self, x, y, z, R, r, axis='Y', segs=18, col=IRON, slot=OWN):
        n, m = (10, 4) if PHONE else (segs, 6); bm = bmesh.new(); vs = []
        for i in range(n):
            a = 2 * math.pi * i / n
            vs.append([bm.verts.new(((R + r * math.cos(2 * math.pi * j / m)) * math.cos(a), r * math.sin(2 * math.pi * j / m), (R + r * math.cos(2 * math.pi * j / m)) * math.sin(a))) for j in range(m)])
        for i in range(n):
            for j in range(m): bm.faces.new([vs[i][j], vs[(i + 1) % n][j], vs[(i + 1) % n][(j + 1) % m], vs[i][(j + 1) % m]])
        q = {'Y': Matrix.Identity(4), 'X': Matrix.Rotation(math.pi / 2, 4, 'Z'), 'Z': Matrix.Rotation(math.pi / 2, 4, 'X')}[axis]
        return self._add(bm, slot, col, 'plain', 0, 60, Matrix.Translation(Vector((x, y, z))) @ q, None)
    def blob(self, x, y, z, rx, ry, rz, slot=OWN, col=LEAF, row='leaf', seed=1, rough=0.12, sub=2, glow=0):
        """A soft clump: leaves, cushions of moss, a cloud of blossom."""
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1 if PHONE else sub, radius=1)
        r = np.random.default_rng(seed)
        for v in bm.verts:
            k = 1 + (r.random() - 0.5) * 2 * rough
            v.co = Vector((v.co.x * rx * k, v.co.y * ry * k, v.co.z * rz * k))
        return self._add(bm, slot, col, row, glow, 70, Matrix.Translation(Vector((x, y, z))), None)
    def quad(self, pts, slot=OWN, col=WHITE, row='plain', glow=0):
        """One flat face seen from the front (points anticlockwise from outside, right-handed reckoning)."""
        bm = bmesh.new(); bm.faces.new([bm.verts.new(p) for p in pts]); bm.normal_update()
        self.solids.append((bm, slot, rgb(col), ROW[row], glow, 0, None)); return self

    # ── corners out ──
    def corners(self, floor_shade=True):
        """[(pos, normal, u, v, colour, slot, row, glow, shade)] three to a triangle, with the corner shade baked by rays."""
        allv, allf = [], []
        for bm, *_ in self.solids:
            o = len(allv); bm.verts.ensure_lookup_table(); bm.verts.index_update(); allv += [v.co.copy() for v in bm.verts]
            allf += [[o + v.index for v in f.verts] for f in bm.faces]
        tree = BVHTree.FromPolygons(allv, allf, epsilon=0.0)
        g = np.random.default_rng(3); N = 48; dirs = []
        for i in range(N):   # an even spread over the half sphere, weighted to the normal
            u = (i + 0.5) / N; ph = i * 2.399963; rr = math.sqrt(u); dirs.append(Vector((rr * math.cos(ph), rr * math.sin(ph), math.sqrt(1 - u))))
        cache = {}
        def shade(p, n):
            k = (round(p.x, 3), round(p.y, 3), round(p.z, 3), round(n.x, 1), round(n.y, 1), round(n.z, 1))
            if k in cache: return cache[k]
            q = n.to_track_quat('Z', 'Y'); hit = 0.0; o = p + n * 0.012
            for d in dirs:
                w = q @ d; h = tree.ray_cast(o, w, 0.9)
                t = h[3] if h[0] is not None else 9
                if floor_shade and w.y < -1e-3: t = min(t, o.y / -w.y if o.y > 0 else 0)
                if t < 0.9: hit += (1 - t / 0.9) ** 0.7
            a = 1 - 0.62 * hit / N; cache[k] = a; return a
        out = []
        for bm, slot, col, row, glow, smooth, grain in self.solids:
            bm.normal_update(); lo = [min(v.co[i] for v in bm.verts) for i in range(3)]; hi = [max(v.co[i] for v in bm.verts) for i in range(3)]
            ext = [hi[i] - lo[i] for i in range(3)]; H = ROW_M[row] if slot != FINISH else 3.0; cosA = math.cos(math.radians(smooth)) if smooth else 2
            for f in bm.faces:
                n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
                a, b = [(2, 1), (0, 2), (0, 1)][ax]   # across, up
                if slot != FINISH and row != ROW['planks'] and row != ROW['rooftile'] and ext[b] > ext[a] * 1.15: a, b = b, a   # the grain runs the long way
                if grain == 'up' and ax != 1: a, b = 1, (2 if ax == 0 else 0)
                cs = []
                for l in f.loops:
                    v = l.vert; nn = Vector((0, 0, 0))
                    for g2 in v.link_faces:
                        if g2.normal.dot(n) >= cosA: nn += g2.normal * max(1e-6, g2.calc_area())
                    nn = nn.normalized() if nn.length > 1e-9 else n
                    vv = (v.co[b] - lo[b]) / max(H, ext[b]) if slot != FINISH else v.co.y / 3.0
                    iso = ISO.get(row, 0) * H / max(H, ext[b]) if ISO.get(row) else 1   # leaves and cloth keep their grain round, however big the piece
                    cs.append((v.co.copy(), nn, v.co[a] * iso / SHEET_M, min(1, max(0, vv)), col, slot, row, glow, shade(v.co, n) if not glow else 1.0))
                for i in range(1, len(cs) - 1): out += [cs[0], cs[i], cs[i + 1]]
        return out

KIT = {}
def piece(name, floor_shade=True):
    def deco(fn): KIT[name] = (fn, floor_shade); return fn
    return deco

# ── walls (2 m wide, 3 m high, 0.2 thick; +z is outside) ──────────────────────────────────────────────────────────────────
T = 0.1
def skin(p, holes=()):
    """The wall's two faces and its top, round its openings (x0, x1, y0, y1); quads, so every wall joins its neighbour without a seam."""
    xs = sorted({-1.0, 1.0, *[h[0] for h in holes], *[h[1] for h in holes]}); ys = sorted({0.0, 1.0, 2.0, 3.0, *[h[2] for h in holes], *[h[3] for h in holes]})
    for x0, x1 in zip(xs, xs[1:]):
        for y0, y1 in zip(ys, ys[1:]):
            if any(x0 >= h[0] - 1e-6 and x1 <= h[1] + 1e-6 and y0 >= h[2] - 1e-6 and y1 <= h[3] + 1e-6 for h in holes): continue
            p.quad([(x0, y0, T), (x1, y0, T), (x1, y1, T), (x0, y1, T)], slot=FINISH, row='plaster')
            p.quad([(x1, y0, -T), (x0, y0, -T), (x0, y1, -T), (x1, y1, -T)], slot=FINISH, row='plaster')
    p.quad([(-1, 3, T), (1, 3, T), (1, 3, -T), (-1, 3, -T)], slot=TRIM)
    # the foot outside, the skirting inside
    for x0, x1 in ([(-1, 1)] if not any(h[2] <= 0.01 for h in holes) else [(-1, holes[0][0]), (holes[0][1], 1)]):
        p.box(x0, x1, 0, 0.32, T, T + 0.05, slot=OWN, col=STONEC, row='stone', b=0.02, seg=1, open='nb')
        p.box(x0, x1, 0, 0.14, -T - 0.025, -T, slot=TRIM, row='wood', b=0.01, seg=1, open='sb')

def frame(p, x0, x1, y0, y1, w=0.1, sill=True):
    for s in (1, -1):
        z0, z1 = (T - 0.03, T + 0.055) if s > 0 else (-T - 0.035, -T + 0.03)
        p.box(x0 - w, x0, y0, y1, z0, z1, slot=TRIM, row='wood', b=0.018); p.box(x1, x1 + w, y0, y1, z0, z1, slot=TRIM, row='wood', b=0.018)
        p.box(x0 - w - 0.03, x1 + w + 0.03, y1, y1 + w * 1.15, z0, z1 + (0.02 * s if s > 0 else 0), slot=TRIM, row='wood', b=0.018)
        if sill: p.box(x0 - w - 0.05, x1 + w + 0.05, y0 - 0.09, y0, min(z0, z1) - (0.05 if s < 0 else 0), max(z0, z1) + (0.07 if s > 0 else 0), slot=TRIM, row='wood', b=0.02)
    for a in ([(x0, y0, x0, y1, 1, 0), (x1, y0, x1, y1, -1, 0)]):   # the reveal
        x = a[0]; q = [(x, y0, T), (x, y0, -T), (x, y1, -T), (x, y1, T)]; p.quad(q if a[4] > 0 else q[::-1], slot=TRIM)
    p.quad([(x0, y1, T), (x0, y1, -T), (x1, y1, -T), (x1, y1, T)], slot=TRIM)

def glazing(p, x0, x1, y0, y1, nx, ny, z=0.0):
    p.quad([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], col=GLASS, glow=2); p.quad([(x1, y0, z), (x0, y0, z), (x0, y1, z), (x1, y1, z)], col='#CFE6EE', glow=3)
    b = 0.025
    for s in (1, -1):
        zz = (z, z + 0.03) if s > 0 else (z - 0.03, z)
        for i in range(1, nx): x = x0 + (x1 - x0) * i / nx; p.box(x - b, x + b, y0, y1, *zz, slot=TRIM, b=0.008, seg=1)
        for j in range(1, ny): y = y0 + (y1 - y0) * j / ny; p.box(x0, x1, y - b, y + b, *zz, slot=TRIM, b=0.008, seg=1)
        p.box(x0, x1, y0, y0 + 0.05, *zz, slot=TRIM, b=0.01, seg=1); p.box(x0, x1, y1 - 0.05, y1, *zz, slot=TRIM, b=0.01, seg=1)
        p.box(x0, x0 + 0.05, y0, y1, *zz, slot=TRIM, b=0.01, seg=1); p.box(x1 - 0.05, x1, y0, y1, *zz, slot=TRIM, b=0.01, seg=1)

@piece('wall')
def _(p): skin(p)

@piece('wall_window')
def _(p):
    h = (-0.55, 0.55, 0.95, 2.35); skin(p, [h]); frame(p, *h); glazing(p, *h, 2, 2)

@piece('wall_shutters')
def _(p):
    h = (-0.45, 0.45, 0.95, 2.35); skin(p, [h]); frame(p, *h); glazing(p, *h, 2, 2)
    for s in (-1, 1):   # painted shutters, folded back
        x0, x1 = (s * 0.58, s * 0.93) if s > 0 else (-0.93, -0.58)
        p.box(x0, x1, 0.95, 2.35, T, T + 0.05, slot=TRIM, row='wood', b=0.015)
        for j in range(6 if not PHONE else 3): 
            n = 6 if not PHONE else 3; y = 1.06 + j * (1.18 / n); p.box(x0 + 0.05, x1 - 0.05, y, y + 0.8 / n, T + 0.04, T + 0.075, slot=TRIM, row='wood', b=0.012, seg=1, rot=('x', -14))

@piece('wall_wide')
def _(p):
    h = (-0.86, 0.86, 0.55, 2.45); skin(p, [h]); frame(p, *h, w=0.08); glazing(p, *h, 3, 1)

@piece('wall_flowerbox')
def _(p):
    KIT['wall_window'][0](p)
    p.box(-0.62, 0.62, 0.62, 0.86, T + 0.05, T + 0.33, slot=LIGHT, row='wood', b=0.03)
    for i, (x, c) in enumerate(((-0.45, LEAF), (-0.15, LEAF2), (0.16, LEAF), (0.45, LEAF2))): p.blob(x, 0.92, T + 0.2, 0.2, 0.14, 0.15, col=c, seed=i + 5, sub=1)
    for i, (x, c) in enumerate(((-0.5, '#F2849E'), (-0.28, '#FFD166'), (0.0, '#F2849E'), (0.3, '#FFFFFF'), (0.52, '#FFD166'))): p.blob(x, 1.03, T + 0.25, 0.07, 0.06, 0.07, col=c, row='plain', seed=i, sub=1)

@piece('wall_door')
def _(p):
    h = (-0.6, 0.6, 0.0, 2.3); skin(p, [h]); frame(p, *h, w=0.13, sill=False)
    p.box(-0.95, 0.95, 0, 0.1, T, T + 0.75, col=STONEC, row='stone', b=0.035)          # the step
    p.box(-0.42, 0.42, 0.1, 0.125, T + 0.12, T + 0.6, slot=DARK, row='fabric', b=0.01, seg=1)   # the mat
    for s in (-1, 1):                                                                   # two lanterns: Lanternside's own sign
        x = s * 0.88
        p.box(x - 0.05, x + 0.05, 1.78, 1.98, T, T + 0.03, col=IRON, b=0.01, seg=1); p.bar((x, 1.94, T + 0.02), (x, 1.98, T + 0.17), 0.012)
        p.lathe([(0.0, 0.0), (0.05, 0.0), (0.07, 0.05), (0.075, 0.2), (0.06, 0.24)], 8, x=x, y=1.68, z=T + 0.17, col=WARM, glow=1)
        p.lathe([(0.095, 0.0), (0.07, 0.05), (0.02, 0.09), (0.0, 0.12)], 8, x=x, y=1.91, z=T + 0.17, col=IRON); p.lathe([(0.0, 0), (0.07, 0.0), (0.05, 0.03), (0, 0.03)], 8, x=x, y=1.66, z=T + 0.17, col=IRON)

@piece('door_leaf', floor_shade=False)
def _(p):   # the door itself, where it hangs when shut: it turns about its left edge (x -0.6)
    p.box(-0.6, 0.6, 0.02, 2.3, -0.035, 0.035, slot=LIGHT, row='wood', b=0.01, grain='up')
    for s in (1, -1):
        z = (0.03, 0.055) if s > 0 else (-0.055, -0.03)
        for x0, x1, y0, y1 in ((-0.46, -0.05, 0.2, 0.95), (0.05, 0.46, 0.2, 0.95)): p.box(x0, x1, y0, y1, *z, slot=PAINT if False else LIGHT, row='wood', b=0.022, grain='up')
        p.box(-0.46, 0.46, 1.12, 1.18, *z, slot=TRIM, b=0.01); p.box(-0.46, 0.46, 2.1, 2.16, *z, slot=TRIM, b=0.01)
        p.quad([(-0.42, 1.2, z[1 if s > 0 else 0] - 0.01 * s), (0.42, 1.2, z[1 if s > 0 else 0] - 0.01 * s), (0.42, 2.08, z[1 if s > 0 else 0] - 0.01 * s), (-0.42, 2.08, z[1 if s > 0 else 0] - 0.01 * s)][::1 if s > 0 else -1], col=GLASS, glow=2 if s > 0 else 3)
        for x in (-0.43, 0.43, 0.0): p.box(x - 0.022, x + 0.022, 1.16, 2.12, *z, slot=TRIM, b=0.008, seg=1)
        p.lathe([(0.0, 0), (0.035, 0.0), (0.035, 0.03), (0.055, 0.05), (0.05, 0.09), (0.0, 0.1)], 12, x=0.5, y=1.02, z=0.035 * s, col=GOLD, rot=('x', 90 if s > 0 else -90))

@piece('wall_arch')
def _(p):
    h = (-0.75, 0.75, 0.0, 2.45); skin(p, [h]); frame(p, *h, w=0.12, sill=False)

@piece('post')
def _(p):   # where two walls meet
    p.box(-0.14, 0.14, 0, 3.0, -0.14, 0.14, slot=TRIM, row='wood', b=0.03, open='b', grain='up'); p.box(-0.18, 0.18, 0, 0.36, -0.18, 0.18, col=STONEC, row='stone', b=0.03, open='b')

@piece('rail')
def _(p):
    p.box(-1, 1, 0.92, 1.0, -0.05, 0.05, slot=TRIM, row='wood', b=0.02)
    for i in range(7 if not PHONE else 5): n = 7 if not PHONE else 5; x = -1 + 2 * (i + 0.5) / n; p.box(x - 0.025, x + 0.025, 0, 0.93, -0.025, 0.025, slot=TRIM, b=0.008, seg=1, grain='up')

# ── the yard ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
@piece('fence')
def _(p):
    for y in (0.28, 0.72): p.box(-1, 1, y, y + 0.09, -0.05, -0.01, slot=PAINT, row='wood', b=0.012, seg=1)
    n = 7
    for i in range(n):
        x = -1 + 2 * (i + 0.5) / n; h = 0.98 + 0.05 * math.sin(i * math.pi / (n - 1))
        p.box(x - 0.085, x + 0.085, 0.05, h, -0.01, 0.03, slot=PAINT, row='wood', b=0.02, seg=1, grain='up')
        if not PHONE: p.box(x - 0.06, x + 0.06, h - 0.02, h + 0.05, -0.01, 0.03, slot=PAINT, row='wood', b=0.02, seg=1)
    p.box(-1.06, -0.94, 0, 1.12, -0.07, 0.05, slot=PAINT, row='wood', b=0.02, grain='up'); p.lathe([(0.0, 0.0), (0.05, 0.0), (0.075, 0.05), (0.05, 0.11), (0.0, 0.13)], 10, x=-1, y=1.12, z=-0.01, slot=PAINT)

@piece('gate')
def _(p):
    for s in (-1, 1):
        p.box(s * 1.0 - 0.1, s * 1.0 + 0.1, 0, 2.35, -0.1, 0.1, slot=PAINT, row='wood', b=0.03, grain='up')
        p.box(s * 0.95 - 0.02, s * 0.95 + 0.02, 0.1, 1.0, 0.1, 0.85, slot=PAINT, row='wood', b=0.02, seg=1, grain='up')
    p.box(-1.3, 1.3, 2.3, 2.45, -0.09, 0.09, slot=PAINT, row='wood', b=0.03); p.box(-1.15, 1.15, 2.55, 2.65, -0.07, 0.07, slot=PAINT, row='wood', b=0.03)
    for i in range(5): x = -0.9 + i * 0.45; p.box(x - 0.03, x + 0.03, 2.44, 2.56, -0.03, 0.03, slot=PAINT, b=0.01, seg=1)
    p.bar((0, 2.3, 0), (0, 2.12, 0), 0.01); p.lathe([(0, 0), (0.07, 0), (0.1, 0.07), (0.1, 0.2), (0.07, 0.26), (0, 0.27)], 10, y=1.86, col=WARM, glow=1)
    p.lathe([(0.12, 0), (0.08, 0.05), (0, 0.08)], 10, y=2.1, col=IRON)
    for i in range(6): p.blob(-1.2 + i * 0.48, 2.7 + 0.05 * (i % 2), 0, 0.3, 0.14, 0.2, col=LEAF if i % 2 else LEAF2, seed=i + 20, sub=1)
    for i in range(5): p.blob(-1.0 + i * 0.5, 2.78, 0.16, 0.07, 0.06, 0.06, col='#F7A8BE', row='plain', seed=i, sub=1)

@piece('hoop')
def _(p):   # a regulation yard hoop: the ring at 3.05 m over z = 0.6
    p.box(-0.16, 0.16, 0, 0.12, -1.0, -0.68, col=IRON, b=0.02); p.box(-0.08, 0.08, 0.1, 3.3, -0.92, -0.76, col='#3E4A57', b=0.03, open='b', grain='up')
    p.box(-0.13, 0.13, 0.15, 2.0, -0.95, -0.68, slot=PAINT, row='fabric', b=0.05)
    p.bar((0, 3.2, -0.84), (0, 3.4, 0.1), 0.04, col='#3E4A57'); p.bar((0, 2.6, -0.8), (0, 3.15, 0.1), 0.03, col='#3E4A57')
    p.box(-0.92, 0.92, 2.9, 3.98, 0.1, 0.15, col=WHITE, b=0.025); p.box(-0.96, 0.96, 2.86, 2.93, 0.08, 0.17, slot=PAINT, b=0.02)
    for x0, x1, y0, y1 in ((-0.31, 0.31, 3.1, 3.15), (-0.31, 0.31, 3.52, 3.57), (-0.31, -0.26, 3.1, 3.57), (0.26, 0.31, 3.1, 3.57)): p.box(x0, x1, y0, y1, 0.148, 0.156, slot=PAINT, b=0)
    p.box(-0.09, 0.09, 2.98, 3.08, 0.14, 0.38, col=ORANGE, b=0.015); p.ring(0, 3.05, 0.6, 0.23, 0.012, col=ORANGE, segs=22)
    n = 12 if not PHONE else 8
    for i in range(n):   # the net, two rings of cord
        a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        P = lambda a, r, y: (r * math.cos(a), y, 0.6 + r * math.sin(a))
        p.bar(P(a0, 0.225, 3.04), P(a1, 0.17, 2.82), 0.006, 4, col=WHITE); p.bar(P(a1, 0.225, 3.04), P(a0, 0.17, 2.82), 0.006, 4, col=WHITE)
        p.bar(P(a0, 0.17, 2.82), P(a1, 0.13, 2.62), 0.006, 4, col=WHITE); p.bar(P(a1, 0.17, 2.82), P(a0, 0.13, 2.62), 0.006, 4, col=WHITE)

@piece('tree')
def _(p):
    p.lathe([(0.32, 0), (0.2, 0.25), (0.15, 1.2), (0.17, 2.0), (0.1, 2.7)], 9, col='#7A5C40', row='wood'); p.bar((0, 1.7, 0), (0.75, 2.6, 0.2), 0.09, col='#7A5C40', r2=0.05); p.bar((0, 1.9, 0), (-0.65, 2.8, -0.3), 0.08, col='#7A5C40', r2=0.04)
    for i, (x, y, z, r, c) in enumerate(((0, 3.6, 0, 1.25, LEAF), (0.95, 3.05, 0.35, 0.9, LEAF2), (-0.9, 3.15, -0.35, 0.92, LEAF), (0.15, 3.2, -0.9, 0.85, LEAF), (-0.25, 3.1, 0.9, 0.88, LEAF2), (0.1, 4.45, 0.05, 0.78, LEAF2))): p.blob(x, y, z, r, r * 0.8, r, col=c, seed=i + 1, rough=0.13)

@piece('bush')
def _(p):
    for i, (x, z, r, c) in enumerate(((0, 0, 0.42, LEAF), (0.38, 0.1, 0.32, LEAF2), (-0.36, 0.05, 0.34, LEAF2), (0.05, 0.28, 0.28, LEAF2))): p.blob(x, r * 0.75, z, r, r * 0.85, r, col=c, seed=i + 40, sub=2)
    for i, (x, y, z) in enumerate(((0.1, 0.72, 0.2), (-0.3, 0.55, 0.25), (0.4, 0.5, 0.3), (0.25, 0.45, 0.45), (-0.1, 0.5, 0.5))): p.blob(x, y, z, 0.07, 0.06, 0.07, slot=PAINT, row='plain', seed=i, sub=1)

@piece('garden')
def _(p):   # the partner's garden bed, 2 x 1.2
    for z in (-0.6, 0.52): p.box(-1, 1, 0, 0.32, z, z + 0.08, slot=PAINT, row='wood', b=0.02)
    for x in (-1, 0.92): p.box(x, x + 0.08, 0, 0.34, -0.6, 0.6, slot=PAINT, row='wood', b=0.02)
    p.box(-0.93, 0.93, 0.05, 0.27, -0.53, 0.53, col='#5A4030', row='leaf', b=0.03)
    for i in range(4):
        x = -0.7 + i * 0.47; c = ('#E8573F', '#FFD166', '#F2849E', '#8E7CE0')[i]
        for j, z in enumerate((-0.27, 0.24)):
            p.blob(x, 0.36, z, 0.17, 0.12, 0.17, col=LEAF if (i + j) % 2 else LEAF2, seed=i * 3 + j, sub=1); p.bar((x, 0.4, z), (x + 0.03, 0.66 + 0.05 * j, z), 0.012, 5, col=LEAF)
            p.blob(x + 0.03, 0.7 + 0.05 * j, z, 0.09, 0.075, 0.09, col=c, row='plain', seed=i + j, sub=1)

@piece('mailbox')
def _(p):
    p.box(-0.05, 0.05, 0, 1.0, -0.05, 0.05, slot=TRIM, row='wood', b=0.015, grain='up'); p.box(-0.14, 0.14, 1.0, 1.26, -0.24, 0.24, slot=PAINT, b=0.07, seg=3); p.box(-0.11, 0.11, 1.03, 1.2, 0.235, 0.25, slot=LIGHT, b=0.02)
    p.box(0.14, 0.16, 1.12, 1.4, -0.06, -0.02, col='#E8573F', b=0.006); p.box(0.14, 0.16, 1.3, 1.4, -0.06, 0.08, col='#E8573F', b=0.006)

@piece('yard_bench')
def _(p):
    for i in range(4): p.box(-0.8, 0.8, 0.43, 0.47, -0.22 + i * 0.12, -0.12 + i * 0.12, slot=PAINT, row='wood', b=0.012)
    for i in range(3): p.box(-0.8, 0.8, 0.58 + i * 0.13, 0.68 + i * 0.13, -0.3, -0.26, slot=PAINT, row='wood', b=0.012, rot=('x', -8), at=(0, 0.5, -0.28))
    for s in (-0.68, 0.68):
        p.box(s - 0.03, s + 0.03, 0, 0.43, 0.16, 0.22, col=IRON, b=0.012, grain='up'); p.box(s - 0.03, s + 0.03, 0, 0.98, -0.3, -0.24, col=IRON, b=0.012, rot=('x', -6), at=(0, 0, -0.27), grain='up'); p.box(s - 0.03, s + 0.03, 0.62, 0.66, -0.28, 0.22, col=IRON, b=0.012); p.box(s - 0.03, s + 0.03, 0.42, 0.64, 0.16, 0.2, col=IRON, b=0.012)

@piece('bike_rack')
def _(p):
    p.bar((-0.9, 0.05, -0.2), (0.9, 0.05, -0.2), 0.035, col=STEEL); p.bar((-0.9, 0.05, 0.2), (0.9, 0.05, 0.2), 0.035, col=STEEL)
    for i in range(4):
        x = -0.75 + i * 0.5
        p.bar((x, 0.05, -0.2), (x, 0.62, -0.1), 0.028, slot=PAINT); p.bar((x, 0.05, 0.2), (x, 0.62, 0.1), 0.028, slot=PAINT); p.bar((x, 0.62, -0.1), (x, 0.62, 0.1), 0.028, slot=PAINT)

@piece('parasol')
def _(p):
    p.lathe([(0.0, 0), (0.32, 0), (0.3, 0.07), (0.06, 0.1), (0.03, 0.12), (0.03, 2.45), (0.0, 2.5)], 14, col=WHITE); p.lathe([(1.45, 2.0), (0.8, 2.3), (0.05, 2.52), (0.0, 2.55)], 10, slot=PAINT, row='fabric', smooth=20)
    p.lathe([(0.0, 0.70), (0.55, 0.70), (0.57, 0.73), (0.55, 0.76), (0, 0.76)], 18, slot=TRIM, row='wood')

@piece('awning', floor_shade=False)
def _(p):   # hangs on a wall over a window: back at z = 0.1
    n = 8
    for i in range(n):
        x0 = -1 + 2 * i / n; x1 = x0 + 2 / n; s = PAINT if i % 2 else OWN
        p.quad([(x0, 2.62, 0.1), (x0, 2.2, 1.0), (x1, 2.2, 1.0), (x1, 2.62, 0.1)], slot=s, col=CREAM, row='fabric'); p.quad([(x0, 2.62, 0.09), (x1, 2.62, 0.09), (x1, 2.19, 0.99), (x0, 2.19, 0.99)], slot=s, col=LINEN, row='fabric')
        p.quad([(x0, 2.2, 1.0), (x0 + 0.03, 2.02, 1.0), (x1 - 0.03, 2.02, 1.0), (x1, 2.2, 1.0)], slot=s, col=CREAM, row='fabric'); p.quad([(x1, 2.2, 0.995), (x1 - 0.03, 2.02, 0.995), (x0 + 0.03, 2.02, 0.995), (x0, 2.2, 0.995)], slot=s, col=LINEN, row='fabric')
    for x in (-0.98, 0.98): p.bar((x, 2.0, 0.1), (x, 2.18, 0.97), 0.015)

# ── inside ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
def legs(p, w, d, h, r=0.03, col=OAK, inset=0.07, slot=OWN):
    for sx in (-1, 1):
        for sz in (-1, 1): p.bar((sx * (w / 2 - inset * 0.6), 0, sz * (d / 2 - inset * 0.6)), (sx * (w / 2 - inset * 1.4), h, sz * (d / 2 - inset * 1.4)), r * 0.7, 8, col=col, slot=slot, row='wood', r2=r)

@piece('sofa')
def _(p):   # 2.2 x 0.95, faces +z
    p.box(-1.08, 1.08, 0.14, 0.36, -0.44, 0.42, slot=PAINT, row='fabric', b=0.06); legs(p, 2.1, 0.86, 0.15)
    for s in (-1, 1):
        p.box(min(s * 0.86, s * 1.1), max(s * 0.86, s * 1.1), 0.14, 0.64, -0.46, 0.44, slot=PAINT, row='fabric', b=0.1, seg=3)
        p.box(min(s * 0.02, s * 0.85), max(s * 0.02, s * 0.85), 0.35, 0.52, -0.2, 0.46, slot=LIGHT, row='fabric', b=0.07, seg=3)
        p.box(min(s * 0.02, s * 0.86), max(s * 0.02, s * 0.86), 0.46, 0.92, -0.42, -0.18, slot=LIGHT, row='fabric', b=0.09, seg=3, rot=('x', -10))
    p.box(-1.0, 1.0, 0.3, 0.86, -0.47, -0.32, slot=PAINT, row='fabric', b=0.07)
    p.box(-0.78, -0.4, 0.5, 0.86, -0.22, -0.06, col='#F2C14E', row='fabric', b=0.07, seg=3, rot=('x', -20)); p.box(0.45, 0.78, 0.5, 0.82, -0.2, -0.05, slot=TRIM, row='fabric', b=0.07, seg=3, rot=('x', -22))

@piece('armchair')
def _(p):
    p.box(-0.42, 0.42, 0.16, 0.38, -0.38, 0.4, slot=PAINT, row='fabric', b=0.06); legs(p, 0.84, 0.8, 0.18)
    for s in (-1, 1): p.box(min(s * 0.36, s * 0.54), max(s * 0.36, s * 0.54), 0.16, 0.6, -0.42, 0.42, slot=PAINT, row='fabric', b=0.08, seg=3)
    p.box(-0.36, 0.36, 0.36, 0.52, -0.2, 0.43, slot=LIGHT, row='fabric', b=0.07, seg=3); p.box(-0.42, 0.42, 0.34, 1.0, -0.46, -0.24, slot=PAINT, row='fabric', b=0.1, seg=3, rot=('x', -10))

@piece('coffee_table')
def _(p):
    p.box(-0.6, 0.6, 0.36, 0.42, -0.34, 0.34, slot=PAINT, row='wood', b=0.03, seg=3); p.box(-0.5, 0.5, 0.16, 0.19, -0.26, 0.26, slot=PAINT, row='wood', b=0.012); legs(p, 1.16, 0.64, 0.37, slot=PAINT)

@piece('table')
def _(p):
    p.box(-0.9, 0.9, 0.71, 0.77, -0.45, 0.45, slot=PAINT, row='wood', b=0.025, seg=3); p.box(-0.78, 0.78, 0.62, 0.71, -0.34, 0.34, slot=PAINT, row='wood', b=0.01); legs(p, 1.75, 0.86, 0.71, r=0.042, slot=PAINT)

@piece('chair')
def _(p):
    p.box(-0.23, 0.23, 0.43, 0.48, -0.22, 0.24, slot=PAINT, row='wood', b=0.02); p.box(-0.2, 0.2, 0.475, 0.52, -0.18, 0.22, slot=LIGHT, row='fabric', b=0.025); legs(p, 0.46, 0.46, 0.44, r=0.024, inset=0.05, slot=PAINT)
    for s in (-0.2, 0.2): p.bar((s, 0.46, -0.2), (s * 0.95, 0.95, -0.29), 0.02, slot=PAINT, row='wood')
    p.box(-0.24, 0.24, 0.76, 0.96, -0.305, -0.265, slot=PAINT, row='wood', b=0.02, rot=('x', -9))

@piece('bed')
def _(p):   # 1.6 x 2.15, the pillow end at -z
    p.box(-0.82, 0.82, 0.14, 0.36, -1.02, 1.05, slot=TRIM, row='wood', b=0.04); p.box(-0.76, 0.76, 0.33, 0.56, -0.98, 1.0, col=WHITE, row='fabric', b=0.08, seg=3)
    p.box(-0.86, 0.86, 0.1, 1.15, -1.1, -1.0, slot=TRIM, row='wood', b=0.05, seg=3); p.box(-0.72, 0.72, 0.5, 1.02, -1.01, -0.95, slot=PAINT, row='fabric', b=0.05, seg=3)
    p.box(-0.8, 0.8, 0.3, 0.63, -0.32, 1.04, slot=PAINT, row='fabric', b=0.09, seg=3); p.box(-0.81, 0.81, 0.5, 0.66, -0.42, -0.16, slot=LIGHT, row='fabric', b=0.06, seg=3)
    for s in (-0.38, 0.38): p.box(s - 0.32, s + 0.32, 0.53, 0.72, -0.92, -0.5, col=CREAM, row='fabric', b=0.085, seg=3, rot=('x', 8))
    legs(p, 1.6, 2.0, 0.15, r=0.04, col=WALNUT)

@piece('nightstand')
def _(p):
    p.box(-0.25, 0.25, 0.14, 0.54, -0.2, 0.2, slot=PAINT, row='wood', b=0.025); legs(p, 0.48, 0.4, 0.15, r=0.02)
    for y in (0.17, 0.355): p.box(-0.21, 0.21, y, y + 0.16, 0.195, 0.215, slot=LIGHT, row='wood', b=0.012); p.lathe([(0, 0), (0.018, 0), (0.022, 0.025), (0, 0.03)], 8, y=y + 0.08, z=0.215, col=GOLD, rot=('x', 90))

@piece('lamp_floor')
def _(p):
    p.lathe([(0, 0), (0.17, 0), (0.17, 0.03), (0.03, 0.05), (0.014, 0.08), (0.014, 1.42), (0, 1.44)], 14, col=IRON); p.lathe([(0.24, 1.32), (0.17, 1.66)], 16, col=WARM, glow=1); p.lathe([(0.0, 1.655), (0.168, 1.66), (0, 1.665)], 16, col='#FFF3D2', glow=1)

@piece('lamp_table')
def _(p):
    p.lathe([(0, 0), (0.075, 0), (0.095, 0.05), (0.08, 0.13), (0.03, 0.19), (0.014, 0.21), (0.014, 0.26), (0, 0.27)], 14, slot=PAINT); p.lathe([(0.15, 0.24), (0.1, 0.42), (0, 0.42)], 14, col=WARM, glow=1)

@piece('rug')
def _(p):
    p.box(-1.2, 1.2, 0, 0.022, -0.85, 0.85, slot=PAINT, row='fabric', b=0.01, seg=1, open='b')
    for s in (0, 1): i = 0.12 + s * 0.16; q = 0.0235; w = 0.05; X, Z = 1.2 - i, 0.85 - i; 
    for i, sl in ((0.12, LIGHT), (0.3, TRIM)):
        X, Z, y, w = 1.2 - i, 0.85 - i, 0.024, 0.05
        for x0, x1, z0, z1 in ((-X, X, Z - w, Z), (-X, X, -Z, -Z + w), (-X, -X + w, -Z + w, Z - w), (X - w, X, -Z + w, Z - w)): p.quad([(x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0)], slot=sl, row='fabric')

@piece('plant')
def _(p):
    p.lathe([(0, 0), (0.15, 0), (0.2, 0.3), (0.215, 0.32), (0.2, 0.34), (0.17, 0.33), (0.0, 0.31)], 14, slot=PAINT)
    r = np.random.default_rng(4); n = 11 if not PHONE else 8
    for i in range(n):   # long arching leaves
        a = 2 * math.pi * i / n + r.random() * 0.4; h = 0.7 + r.random() * 0.55; o = 0.28 + r.random() * 0.2; c = LEAF if i % 2 else LEAF2; w = 0.075
        q = [(0.03, 0.32), (o * 0.45, h * 0.75), (o * 0.85, h), (o * 1.25, h * 0.86)]; ws = [0.02, w, w * 0.85, 0.004]; ca, sa = math.cos(a), math.sin(a)
        for (r0, y0), (r1, y1), w0, w1 in zip(q, q[1:], ws, ws[1:]):
            A = [(r0 * ca - w0 * sa, y0, r0 * sa + w0 * ca), (r0 * ca + w0 * sa, y0, r0 * sa - w0 * ca), (r1 * ca + w1 * sa, y1, r1 * sa - w1 * ca), (r1 * ca - w1 * sa, y1, r1 * sa + w1 * ca)]
            p.quad(A, col=c, row='leaf'); p.quad([(x, y - 0.004, z) for x, y, z in A[::-1]], col=c, row='leaf')

@piece('shelf')
def _(p):
    p.box(-0.6, 0.6, 0, 1.9, -0.18, -0.14, slot=PAINT, row='wood', b=0.01)
    for s in (-1, 1): p.box(min(s * 0.56, s * 0.6), max(s * 0.56, s * 0.6), 0, 1.9, -0.18, 0.18, slot=PAINT, row='wood', b=0.012, grain='up')
    ys = (0.06, 0.5, 0.94, 1.38, 1.86); r = np.random.default_rng(9); cols = ['#C8553D', '#2E6E8E', '#E3B341', '#6A8F4E', '#8A5FA8', '#EFE3CC', '#3E4A57']
    for y in ys: p.box(-0.58, 0.58, y, y + 0.035, -0.16, 0.17, slot=PAINT, row='wood', b=0.01)
    for k, y in enumerate(ys[:-1]):
        x = -0.53; stop = 0.5 if k % 2 else 0.05
        while x < stop:
            w = 0.035 + r.random() * 0.035; h = 0.24 + r.random() * 0.12; p.box(x, x + w, y + 0.035, y + 0.035 + h, -0.12, 0.08 + r.random() * 0.04, col=cols[int(r.integers(0, 7))], b=0.006, seg=1); x += w + 0.004
        if k == 0: p.blob(0.3, y + 0.17, 0, 0.13, 0.13, 0.13, col=ORANGE, row='plain', rough=0)
        if k == 2: p.lathe([(0, 0), (0.07, 0), (0.09, 0.1), (0.05, 0.2), (0.06, 0.24), (0, 0.24)], 10, x=0.3, y=y + 0.035, slot=TRIM)

@piece('wardrobe')
def _(p):
    p.box(-0.72, 0.72, 0.08, 2.05, -0.3, 0.28, slot=PAINT, row='wood', b=0.03, grain='up'); p.box(-0.78, 0.78, 2.04, 2.14, -0.33, 0.33, slot=TRIM, row='wood', b=0.03); p.box(-0.76, 0.76, 0, 0.1, -0.31, 0.3, slot=TRIM, row='wood', b=0.02)
    for s in (-1, 1):
        x0, x1 = min(s * 0.02, s * 0.68), max(s * 0.02, s * 0.68); p.box(x0, x1, 0.14, 2.0, 0.27, 0.305, slot=LIGHT, row='wood', b=0.015, grain='up')
        p.box(x0 + 0.09, x1 - 0.09, 0.25, 0.85, 0.3, 0.32, slot=LIGHT, row='wood', b=0.018, grain='up'); p.bar((s * 0.08, 0.95, 0.335), (s * 0.08, 1.15, 0.335), 0.013, col=GOLD)
    p.quad([(-0.6, 0.98, 0.309), (-0.1, 0.98, 0.309), (-0.1, 1.9, 0.309), (-0.6, 1.9, 0.309)], col='#D5E6EC', glow=3); p.quad([(0.1, 0.98, 0.309), (0.6, 0.98, 0.309), (0.6, 1.9, 0.309), (0.1, 1.9, 0.309)], col='#D5E6EC', glow=3)

@piece('trophy_wall')
def _(p):   # stands on the floor against a wall; its shelves hold real trophies (slots in lib/homes/trophies.ts)
    p.box(-1.2, 1.2, 0, 2.5, -0.16, -0.1, slot=PAINT, row='wood', b=0.02, grain='up'); p.box(-1.26, 1.26, 2.46, 2.58, -0.18, 0.2, slot=TRIM, row='wood', b=0.03); p.box(-1.24, 1.24, 0, 0.62, -0.16, 0.18, slot=PAINT, row='wood', b=0.03)
    for i in range(3): x = -0.8 + i * 0.8; p.box(x - 0.36, x + 0.36, 0.1, 0.53, 0.175, 0.195, slot=LIGHT, row='wood', b=0.018); p.bar((x - 0.07, 0.42, 0.215), (x + 0.07, 0.42, 0.215), 0.011, col=GOLD)
    for y in (0.62, 1.24, 1.86): p.box(-1.18, 1.18, y, y + 0.045, -0.12, 0.18, slot=TRIM, row='wood', b=0.014); p.box(-1.1, 1.1, y + 0.56, y + 0.575, -0.09, -0.06, col=WARM, glow=1, b=0)
    for s in (-1, 1): p.box(min(s * 1.17, s * 1.23), max(s * 1.17, s * 1.23), 0.6, 2.48, -0.16, 0.18, slot=TRIM, row='wood', b=0.02, grain='up')

@piece('trophy_cup')
def _(p):
    p.box(-0.075, 0.075, 0, 0.06, -0.075, 0.075, col=WALNUT, row='wood', b=0.012); p.lathe([(0.05, 0.06), (0.045, 0.08), (0.015, 0.1), (0.015, 0.15), (0.045, 0.18), (0.085, 0.24), (0.1, 0.36), (0.09, 0.36), (0.0, 0.26)], 16, slot=PAINT)
    for s in (-1, 1): p.ring(s * 0.105, 0.285, 0, 0.042, 0.009, axis='Z', slot=PAINT, segs=12)

@piece('trophy_ribbon')
def _(p):
    p.box(-0.1, 0.1, 0, 0.02, -0.05, 0.05, col=WALNUT, row='wood', b=0.006); p.box(-0.007, 0.007, 0.01, 0.2, -0.02, 0.0, col=WALNUT, b=0)
    p.lathe([(0, 0), (0.1, 0), (0.105, 0.012), (0.075, 0.025), (0, 0.03)], 14, y=0.27, z=0, slot=PAINT, rot=('x', 90)); p.lathe([(0, 0.03), (0.055, 0.03), (0.05, 0.04), (0, 0.042)], 12, y=0.27, col=CREAM, rot=('x', 90))
    for s in (-1, 1): p.box(s * 0.035 - 0.022, s * 0.035 + 0.022, 0.05, 0.22, 0.0, 0.008, slot=DARK, b=0, rot=('z', s * 12))

@piece('trophy_star')
def _(p):   # a chapter finished
    p.lathe([(0, 0), (0.08, 0), (0.07, 0.035), (0.02, 0.06), (0.015, 0.12), (0, 0.12)], 12, col=WALNUT)
    bm = bmesh.new(); pts = []; 
    for i in range(10): a = math.pi / 2 + i * math.pi / 5; r = 0.13 if i % 2 == 0 else 0.058; pts.append((r * math.cos(a), 0.25 + r * math.sin(a)))
    f = [bm.verts.new((0, 0.25, 0.04)), bm.verts.new((0, 0.25, -0.04))]; e = [bm.verts.new((x, y, 0)) for x, y in pts]
    for i in range(10): j = (i + 1) % 10; bm.faces.new([e[i], e[j], f[0]]); bm.faces.new([e[j], e[i], f[1]])
    p._add(bm, PAINT, WHITE, ROW_NAME, 0, 0, None, None)
ROW_NAME = 'plain'

@piece('trophy_empty')
def _(p):   # a quiet stand: something still to win
    p.box(-0.1, 0.1, 0, 0.03, -0.07, 0.07, slot=DARK, row='wood', b=0.01); p.box(-0.08, 0.08, 0.03, 0.032, -0.05, 0.05, slot=LIGHT, b=0)

@piece('music')
def _(p):   # a record player on a cabinet with two speakers
    p.box(-0.6, 0.6, 0.12, 0.62, -0.22, 0.22, slot=PAINT, row='wood', b=0.025); legs(p, 1.15, 0.42, 0.13, r=0.022)
    for i in range(12): x = -0.5 + i * 0.03; p.box(x, x + 0.022, 0.18, 0.5, 0.2, 0.235, col=('#C8553D', '#2E6E8E', '#E3B341', '#EFE3CC')[i % 4], b=0)
    p.box(-0.02, 0.56, 0.17, 0.57, 0.215, 0.232, slot=LIGHT, row='wood', b=0.012)
    p.box(-0.24, 0.24, 0.62, 0.72, -0.17, 0.17, slot=TRIM, row='wood', b=0.02); p.lathe([(0, 0), (0.14, 0), (0.14, 0.012), (0, 0.014)], 22, x=-0.04, y=0.72, col=RUBBER); p.lathe([(0, 0), (0.045, 0), (0, 0.003)], 12, x=-0.04, y=0.735, slot=LIGHT)
    p.bar((0.17, 0.72, -0.1), (0.17, 0.78, -0.1), 0.012, col=STEEL); p.bar((0.17, 0.775, -0.1), (0.05, 0.745, 0.05), 0.007, col=STEEL)
    for s in (-0.44, 0.44):
        p.box(s - 0.13, s + 0.13, 0.62, 1.05, -0.13, 0.13, col=WALNUT, row='wood', b=0.02, grain='up'); p.lathe([(0, 0), (0.09, 0), (0.095, 0.012), (0.03, -0.01), (0, 0.005)], 16, x=s, y=0.76, z=0.13, col=RUBBER, rot=('x', 90)); p.lathe([(0, 0), (0.04, 0), (0.042, 0.01), (0, 0.004)], 12, x=s, y=0.95, z=0.13, col=RUBBER, rot=('x', 90))

@piece('kitchen')
def _(p):   # 2 m: counter, sink, cupboards over
    p.box(-1, 1, 0.08, 0.88, -0.3, 0.28, slot=PAINT, row='wood', b=0.015); p.box(-1, 1, 0, 0.1, -0.3, 0.22, col=IRON, b=0); p.box(-1.02, 1.02, 0.88, 0.94, -0.32, 0.32, col='#E6DFD2', row='stone', b=0.018)
    for i in range(4): x = -0.75 + i * 0.5; p.box(x - 0.23, x + 0.23, 0.14, 0.84, 0.275, 0.3, slot=LIGHT, row='wood', b=0.015, grain='up'); p.bar((x - 0.07, 0.77, 0.318), (x + 0.07, 0.77, 0.318), 0.01, col=GOLD)
    p.box(-0.7, -0.15, 0.9, 0.945, -0.2, 0.2, col=STEEL, b=0.02); p.box(-0.65, -0.2, 0.93, 0.948, -0.15, 0.15, col='#7D868D', b=0.01); p.bar((-0.42, 0.94, -0.24), (-0.42, 1.2, -0.24), 0.016, col=GOLD); p.bar((-0.42, 1.2, -0.24), (-0.42, 1.17, -0.06), 0.014, col=GOLD)
    p.box(-1, 1, 1.5, 2.2, -0.32, 0.04, slot=PAINT, row='wood', b=0.018)
    for i in range(4): x = -0.75 + i * 0.5; p.box(x - 0.23, x + 0.23, 1.54, 2.16, 0.035, 0.06, slot=LIGHT, row='wood', b=0.015, grain='up')
    p.box(-0.9, 0.9, 1.48, 1.5, -0.2, -0.14, col=WARM, glow=1, b=0); p.lathe([(0, 0), (0.09, 0), (0.12, 0.08), (0.11, 0.08), (0, 0.03)], 14, x=0.5, y=0.94, slot=TRIM)
    for i, (x, z, c) in enumerate(((0.46, 0.03, '#E8573F'), (0.54, 0.02, '#F2A33A'), (0.5, -0.04, '#8FB84E'))): p.blob(x, 1.02, z, 0.045, 0.045, 0.045, col=c, row='plain', rough=0, sub=1)

@piece('stove')
def _(p):
    p.box(-0.4, 0.4, 0.04, 0.92, -0.3, 0.3, slot=PAINT, b=0.03); p.box(-0.32, 0.32, 0.2, 0.62, 0.295, 0.315, col=RUBBER, b=0.02); p.bar((-0.28, 0.68, 0.345), (0.28, 0.68, 0.345), 0.014, col=STEEL)
    for i in range(4): p.lathe([(0, 0), (0.028, 0), (0.024, 0.03), (0, 0.032)], 10, x=-0.24 + i * 0.16, y=0.8, z=0.3, col=STEEL, rot=('x', 90)); 
    for x in (-0.18, 0.18):
        for z in (-0.13, 0.14): p.ring(x, 0.935, z, 0.09, 0.012, col=RUBBER, segs=14)
    p.lathe([(0, 0), (0.1, 0), (0.115, 0.09), (0.12, 0.12), (0.11, 0.12), (0, 0.1)], 14, x=0.18, y=0.95, z=0.14, col='#D9633F'); p.box(-0.4, 0.4, 0.92, 1.05, -0.3, -0.25, slot=PAINT, b=0.015)

@piece('fridge')
def _(p):
    p.box(-0.38, 0.38, 0.05, 1.85, -0.34, 0.3, slot=PAINT, b=0.07, seg=3); p.box(-0.35, 0.35, 1.22, 1.8, 0.29, 0.33, slot=LIGHT, b=0.03); p.box(-0.35, 0.35, 0.1, 1.18, 0.29, 0.33, slot=LIGHT, b=0.03)
    p.bar((-0.28, 0.8, 0.36), (-0.28, 1.1, 0.36), 0.014, col=STEEL); p.bar((-0.28, 1.3, 0.36), (-0.28, 1.5, 0.36), 0.014, col=STEEL)
    for i, (x, y, c) in enumerate(((0.05, 1.5, '#F2C14E'), (0.18, 1.58, '#E8573F'), (0.12, 0.95, '#2E8EA8'))): p.box(x, x + 0.09, y, y + 0.09, 0.33, 0.338, col=c, b=0)

@piece('gym')
def _(p):   # a bench under a rack with a loaded bar; opens training
    for s in (-1, 1):
        p.box(s * 0.62 - 0.035, s * 0.62 + 0.035, 0, 2.05, -0.62, -0.55, slot=PAINT, b=0.012, grain='up'); p.box(s * 0.62 - 0.04, s * 0.62 + 0.04, 0, 0.07, -0.9, 0.55, slot=PAINT, b=0.015); p.box(s * 0.62 - 0.03, s * 0.62 + 0.03, 0.98, 1.05, -0.62, -0.44, col=STEEL, b=0.01)
    p.box(-0.62, 0.62, 1.98, 2.05, -0.62, -0.55, slot=PAINT, b=0.012); p.box(-0.62, 0.62, 0.0, 0.07, -0.88, -0.8, slot=PAINT, b=0.012)
    p.bar((-1.05, 1.08, -0.5), (1.05, 1.08, -0.5), 0.016, col=STEEL)
    for s in (-1, 1):
        for i, (r, c) in enumerate(((0.21, RUBBER), (0.17, '#C8553D'), (0.12, '#E3B341'))): p.lathe([(0, 0), (r, 0), (r, 0.045), (r * 0.8, 0.05), (0, 0.05)], 20, x=s * (0.78 + i * 0.055), y=1.08, z=-0.5, col=c, rot=('z', -90 if s > 0 else 90))
    p.box(-0.15, 0.15, 0.38, 0.48, -0.72, 0.55, col=RUBBER, row='fabric', b=0.035, seg=3); p.box(-0.04, 0.04, 0.06, 0.38, 0.35, 0.42, slot=PAINT, b=0.01); p.box(-0.2, 0.2, 0, 0.06, 0.35, 0.42, slot=PAINT, b=0.01); p.box(-0.04, 0.04, 0.06, 0.38, -0.6, -0.53, slot=PAINT, b=0.01)

@piece('dumbbells')
def _(p):
    for s in (-1, 1): p.box(s * 0.58 - 0.03, s * 0.58 + 0.03, 0, 0.85, -0.2, 0.2, slot=PAINT, b=0.015)
    for y, z in ((0.3, 0.05), (0.68, -0.05)):
        p.box(-0.57, 0.57, y, y + 0.03, z - 0.14, z + 0.14, col=STEEL, b=0.01, rot=('x', 14))
        for i in range(4):
            x = -0.42 + i * 0.28; r = 0.075 if y < 0.5 else 0.058; p.bar((x, y + 0.1, z - 0.13), (x, y + 0.1, z + 0.13), 0.013, col=STEEL)
            for q in (-0.1, 0.1): p.lathe([(0, -0.035), (r, -0.035), (r, 0.035), (0, 0.035)], 8, x=x, y=y + 0.1, z=z + q, col=RUBBER, rot=('x', 90), smooth=20)

@piece('punch_bag')
def _(p):
    p.box(-0.5, 0.5, 0, 0.08, -0.5, 0.35, col=IRON, b=0.02); p.box(-0.05, 0.05, 0.08, 2.2, -0.48, -0.38, col=IRON, b=0.015, grain='up'); p.box(-0.04, 0.04, 2.12, 2.2, -0.45, 0.08, col=IRON, b=0.015); p.bar((0, 2.12, 0.02), (0, 1.88, 0.02), 0.012, col=STEEL)
    p.lathe([(0, 0.55), (0.16, 0.56), (0.19, 0.62), (0.19, 1.82), (0.15, 1.88), (0, 1.89)], 18, z=0.02, slot=PAINT, row='fabric')
    for y in (0.75, 1.6): p.lathe([(0.192, 0), (0.195, 0.01), (0.195, 0.07), (0.192, 0.08)], 18, y=y, z=0.02, slot=TRIM)

@piece('mirror')
def _(p):
    p.box(-0.5, 0.5, 0.08, 2.0, -0.05, 0.0, slot=PAINT, row='wood', b=0.03, grain='up'); p.quad([(-0.42, 0.16, 0.003), (0.42, 0.16, 0.003), (0.42, 1.92, 0.003), (-0.42, 1.92, 0.003)], col='#D5E6EC', glow=3); p.box(-0.35, -0.29, 0, 0.12, -0.12, 0.12, slot=PAINT, b=0.015); p.box(0.29, 0.35, 0, 0.12, -0.12, 0.12, slot=PAINT, b=0.015)

@piece('desk')
def _(p):
    p.box(-0.7, 0.7, 0.72, 0.77, -0.35, 0.35, slot=PAINT, row='wood', b=0.02); p.box(0.3, 0.66, 0.1, 0.72, -0.3, 0.3, slot=PAINT, row='wood', b=0.02)
    for y in (0.14, 0.34, 0.54): p.box(0.33, 0.63, y, y + 0.17, 0.295, 0.315, slot=LIGHT, row='wood', b=0.012)
    for z in (-0.29, 0.29): p.bar((-0.64, 0, z), (-0.6, 0.72, z), 0.022, slot=PAINT, row='wood')
    p.box(-0.35, 0.15, 0.77, 0.79, -0.22, 0.0, col=STEEL, b=0.006); p.box(-0.35, 0.15, 0.9, 1.22, -0.26, -0.235, col=IRON, b=0.01); p.quad([(-0.33, 0.92, -0.233), (0.13, 0.92, -0.233), (0.13, 1.2, -0.233), (-0.33, 1.2, -0.233)], col='#7FD0E8', glow=1); p.box(-0.13, -0.07, 0.78, 0.92, -0.26, -0.24, col=IRON, b=0)

@piece('painting', floor_shade=False)
def _(p):   # hangs on a wall: its origin on the wall's line
    p.box(-0.5, 0.5, 1.3, 2.0, 0.1, 0.15, slot=TRIM, row='wood', b=0.018); p.quad([(-0.44, 1.36, 0.152), (0.44, 1.36, 0.152), (0.44, 1.94, 0.152), (-0.44, 1.94, 0.152)], slot=LIGHT)
    p.quad([(-0.44, 1.36, 0.154), (0.44, 1.36, 0.154), (0.44, 1.56, 0.154), (-0.44, 1.6, 0.154)], slot=PAINT); p.quad([(-0.44, 1.36, 0.156), (0.44, 1.36, 0.156), (0.44, 1.48, 0.156), (-0.44, 1.44, 0.156)], slot=DARK)
    p.lathe([(0, 0), (0.09, 0), (0, 0.002)], 16, x=0.18, y=1.76, z=0.154, col='#FFE2A0', rot=('x', 90))

@piece('ball_rack')
def _(p):
    for s in (-1, 1): p.box(s * 0.5 - 0.02, s * 0.5 + 0.02, 0, 1.0, -0.16, 0.16, slot=PAINT, b=0.01)
    for y in (0.12, 0.45, 0.78):
        for z in (-0.09, 0.09): p.bar((-0.5, y, z), (0.5, y, z), 0.012, col=STEEL)
        for i in range(4): p.lathe([(0, -0.12), (0.06, -0.104), (0.104, -0.06), (0.12, 0), (0.104, 0.06), (0.06, 0.104), (0, 0.12)], 14, x=-0.375 + i * 0.25, y=y + 0.115, col=ORANGE if (i + int(y * 10)) % 3 else '#C8553D', row='leaf')

@piece('cushion')
def _(p): p.box(-0.3, 0.3, 0, 0.16, -0.3, 0.3, slot=PAINT, row='fabric', b=0.075, seg=3); p.lathe([(0, 0), (0.03, 0), (0, 0.012)], 8, y=0.155, slot=TRIM)

@piece('partner_bed')
def _(p):   # your partner's basket
    p.lathe([(0, 0), (0.55, 0), (0.62, 0.1), (0.6, 0.24), (0.52, 0.26), (0.45, 0.14), (0, 0.13)], 20, slot=PAINT, row='fabric'); p.lathe([(0, 0.12), (0.42, 0.13), (0.38, 0.2), (0, 0.22)], 18, slot=LIGHT, row='fabric')

@piece('stairs')
def _(p):   # one floor to the next: the foot at +z, 14 steps up to 3.2 m, a rail each side
    n, d, w, r = 14, 4.0, 0.75, 3.2 / 14
    for i in range(n):
        z1 = d / 2 - d * i / n; z0 = d / 2 - d * (i + 1) / n; y = r * (i + 1)
        p.box(-w + 0.06, w - 0.06, y - 0.05, y, z0 - 0.02, z1 + 0.025, slot=PAINT, row='wood', b=0.012, seg=1)
        p.quad([(-w + 0.06, y - r, z1), (w - 0.06, y - r, z1), (w - 0.06, y - 0.05, z1), (-w + 0.06, y - 0.05, z1)], slot=LIGHT, row='wood')
        for s in (-1, 1):   # the side under each step, to the floor
            x = s * (w - 0.03); q = [(x, 0, z1), (x, 0, z0), (x, y, z0), (x, y, z1)]; p.quad(q if s > 0 else q[::-1], slot=TRIM, row='wood')
            if i % (2 if not PHONE else 4) == 1: p.box(x - 0.022, x + 0.022, y - 0.02, y + 0.88, (z0 + z1) / 2 - 0.022, (z0 + z1) / 2 + 0.022, slot=TRIM, b=0.006, seg=1, grain='up')
    p.quad([(w - 0.03, 0, -d / 2), (-w + 0.03, 0, -d / 2), (-w + 0.03, 3.2, -d / 2), (w - 0.03, 3.2, -d / 2)], slot=TRIM, row='wood')
    for s in (-1, 1):
        x = s * (w - 0.03); p.bar((x, r + 0.88, d / 2 - 0.12), (x, 3.2 + 0.88, -d / 2 + 0.12), 0.034, slot=TRIM)
        p.box(x - 0.05, x + 0.05, 0, r + 1.0, d / 2 - 0.16, d / 2 - 0.06, slot=TRIM, row='wood', b=0.02, grain='up')

@piece('stairs_rail', floor_shade=False)
def _(p):   # round the opening upstairs: both sides and the end over the foot; you step off at -z
    w, e = 0.70, 1.95
    def run(a, b, n):
        (x0, z0), (x1, z1) = a, b; h = 0.035
        p.box(min(x0, x1) - h, max(x0, x1) + h, 0.92, 1.0, min(z0, z1) - h, max(z0, z1) + h, slot=TRIM, row='wood', b=0.015)
        for i in range(n): k = (i + 0.5) / n; x, z = x0 + (x1 - x0) * k, z0 + (z1 - z0) * k; p.box(x - 0.022, x + 0.022, 0, 0.93, z - 0.022, z + 0.022, slot=TRIM, b=0.006, seg=1, grain='up')
    k = 1 if not PHONE else 0
    run((-w, -e), (-w, e), 7 + 5 * k); run((w, -e), (w, e), 7 + 5 * k); run((-w, e), (w, e), 3 + 2 * k)
    for x, z in ((-w, -e), (w, -e), (-w, e), (w, e)): p.box(x - 0.055, x + 0.055, 0, 1.08, z - 0.055, z + 0.055, slot=TRIM, row='wood', b=0.02, grain='up')

CITY_FROM = len(KIT)   # every piece from here on goes into the city's own file: a home never loads it
# ── the city's buildings: fronts and signs ───────────────────────────────────────────────────────────────────────────────
@piece('shop_window')
def _(p):   # a big pane over a low painted panel
    h = (-0.94, 0.94, 0.5, 2.5); skin(p, [h]); frame(p, *h, w=0.055); glazing(p, *h, 2, 1)
    p.box(-0.94, 0.94, 0.06, 0.5, T, T + 0.06, slot=LIGHT, row='wood', b=0.02)
    for x in (-0.47, 0.47): p.box(x - 0.38, x + 0.38, 0.12, 0.42, T + 0.05, T + 0.085, slot=PAINT, row='wood', b=0.02)
    p.box(-1, 1, 2.62, 2.98, T, T + 0.1, slot=LIGHT, row='wood', b=0.025); p.box(-1, 1, 2.96, 3.04, T, T + 0.18, slot=TRIM, row='wood', b=0.025)

@piece('shop_door')
def _(p):
    h = (-0.62, 0.62, 0.0, 2.4); skin(p, [h]); frame(p, *h, w=0.1, sill=False)
    p.box(-0.9, 0.9, 0, 0.07, T, T + 0.55, col=STONEC, row='stone', b=0.025); p.box(-1, 1, 2.62, 2.98, T, T + 0.1, slot=LIGHT, row='wood', b=0.025); p.box(-1, 1, 2.96, 3.04, T, T + 0.18, slot=TRIM, row='wood', b=0.025)

@piece('shop_leaf', floor_shade=False)
def _(p):   # its glass door, where it hangs when shut
    for x0, x1 in ((-0.6, -0.5), (0.5, 0.6)): p.box(x0, x1, 0.02, 2.4, -0.035, 0.035, slot=LIGHT, row='wood', b=0.012, grain='up')
    p.box(-0.5, 0.5, 0.02, 0.42, -0.035, 0.035, slot=LIGHT, row='wood', b=0.012); p.box(-0.5, 0.5, 2.26, 2.4, -0.035, 0.035, slot=LIGHT, row='wood', b=0.012)
    p.quad([(-0.5, 0.42, 0.0), (0.5, 0.42, 0.0), (0.5, 2.26, 0.0), (-0.5, 2.26, 0.0)], col=GLASS, glow=2); p.quad([(0.5, 0.42, -0.005), (-0.5, 0.42, -0.005), (-0.5, 2.26, -0.005), (0.5, 2.26, -0.005)], col=GLASS, glow=3)
    for s in (0.06, -0.06): p.bar((0.42, 0.9, s), (0.42, 1.35, s), 0.018, col=GOLD)
    p.box(-0.18, 0.18, 1.5, 1.68, 0.01, 0.022, col=CREAM, b=0.01); p.box(-0.13, 0.13, 1.56, 1.62, 0.02, 0.026, col='#4F9A5C', b=0)      # the open card: a green bar, no word

def blade(p, art):
    """A round sign on an iron arm, both faces painted with a picture: read from down the street, in any language."""
    p.bar((0, 2.98, 0.1), (0, 2.98, 0.98), 0.02); p.bar((0, 2.72, 0.12), (0, 2.96, 0.4), 0.012); p.box(-0.05, 0.05, 2.66, 3.06, 0.1, 0.125, col=IRON, b=0.01)
    for z in (0.34, 0.82): p.bar((0, 2.98, z), (0, 2.88, z), 0.009)
    p.lathe([(0, -0.035), (0.4, -0.035), (0.42, -0.02), (0.42, 0.02), (0.4, 0.035), (0, 0.035)], 26, y=2.46, z=0.58, slot=PAINT, rot=('z', 90)); p.ring(0, 2.46, 0.58, 0.41, 0.022, axis='X', slot=TRIM, segs=26)
    for s in (1, -1): art(lambda a, y0, b, y1, col=CREAM, t=0.012, s=s: p.box(min(s * 0.034, s * (0.034 + t)), max(s * 0.034, s * (0.034 + t)), 2.46 + y0, 2.46 + y1, 0.58 + s * a if s > 0 else 0.58 - b, 0.58 + s * b if s > 0 else 0.58 - a, col=col, b=0.004, seg=1), s, lambda a, y, r, col=CREAM, t=0.014, s=s: p.lathe([(0, 0), (r, 0), (r * 0.9, t), (0, t)], 14, x=s * 0.034, y=2.46 + y, z=0.58 + s * a, col=col, rot=('z', -90 * s)))

@piece('sign_store', floor_shade=False)
def _(p):   # a basket with fruit
    def art(b, s, c):
        for a, col in ((-0.13, '#E8573F'), (0.02, '#F2A33A'), (0.15, '#8FB84E')): c(a, 0.06, 0.085, col=col)
        b(-0.24, -0.2, 0.24, 0.02, t=0.02); b(-0.27, 0.0, 0.27, 0.05, t=0.026)
        for i in range(3): b(-0.2 + i * 0.16, -0.16, -0.13 + i * 0.16, -0.03, col='#C9A36A', t=0.026)
    blade(p, art)

@piece('sign_barber', floor_shade=False)
def _(p):   # a comb
    def art(b, s, c):
        b(-0.26, 0.04, 0.26, 0.14, t=0.02)
        for i in range(9): b(-0.26 + i * 0.06, -0.17, -0.225 + i * 0.06, 0.05, t=0.02)
    blade(p, art)

@piece('sign_cafe', floor_shade=False)
def _(p):   # a cup with its steam
    def art(b, s, c):
        b(-0.17, -0.17, 0.12, 0.04, t=0.02); b(0.12, -0.1, 0.21, -0.06, t=0.02); b(0.12, 0.0, 0.21, 0.035, t=0.02); b(0.18, -0.1, 0.215, 0.035, t=0.02); b(-0.24, -0.23, 0.2, -0.19, t=0.02)
        for i in range(3): b(-0.12 + i * 0.085, 0.09, -0.09 + i * 0.085, 0.22 - (i % 2) * 0.04, col='#FFE2A0', t=0.016)
    blade(p, art)

@piece('sign_gym', floor_shade=False)
def _(p):   # a dumbbell
    def art(b, s, c):
        b(-0.15, -0.03, 0.15, 0.03, t=0.02)
        for a in (-0.2, 0.2): b(a - 0.045, -0.15, a + 0.045, 0.15, t=0.026)
        for a in (-0.28, 0.28): b(a - 0.03, -0.09, a + 0.03, 0.09, t=0.02)
    blade(p, art)

@piece('sign_flats', floor_shade=False)
def _(p):   # a key
    def art(b, s, c):
        c(-0.15, 0.0, 0.115, t=0.02); c(-0.15, 0.0, 0.05, col='#3B4149', t=0.026); b(-0.06, -0.025, 0.27, 0.025, t=0.02); b(0.13, -0.11, 0.17, 0.0, t=0.02); b(0.22, -0.13, 0.26, 0.0, t=0.02)
    blade(p, art)

@piece('sign_centre', floor_shade=False)
def _(p):   # people side by side
    def art(b, s, c):
        for a, col in ((-0.17, '#F2C14E'), (0.0, CREAM), (0.17, '#9FD3C2')): c(a, 0.1, 0.065, col=col); b(a - 0.075, -0.18, a + 0.075, 0.02, col=col, t=0.02)
    blade(p, art)

@piece('barber_pole', floor_shade=False)
def _(p):
    p.box(-0.06, 0.06, 1.25, 2.15, 0.1, 0.14, col=IRON, b=0.015); p.lathe([(0, 1.2), (0.1, 1.2), (0.12, 1.26), (0.085, 1.3), (0, 1.3)], 14, z=0.24, col=GOLD); p.lathe([(0.085, 1.29), (0.085, 2.1)], 14, z=0.24, col=WHITE); p.lathe([(0.085, 2.09), (0.12, 2.12), (0.1, 2.2), (0, 2.27)], 14, z=0.24, col=GOLD)
    n = 14 if not PHONE else 7
    for k, c in ((0, '#C8473A'), (0.5, '#3F7FA6')):   # two ribbons climbing round it
        for i in range(n * 2):
            a0, a1 = (2 * math.pi * (i / n + k)), (2 * math.pi * ((i + 1) / n + k)); y0, y1 = 1.31 + 0.62 * i / (n * 2), 1.31 + 0.62 * (i + 1) / (n * 2); r = 0.0875; P = lambda a, y: (r * math.cos(a), y, 0.24 + r * math.sin(a))
            p.quad([P(a0, y0), P(a0, y0 + 0.13), P(a1, y1 + 0.13), P(a1, y1)], col=c)

# ── the city's rooms ─────────────────────────────────────────────────────────────────────────────────────────────────────
@piece('shop_counter')
def _(p):   # with its till
    p.box(-1, 1, 0.0, 0.92, -0.32, 0.28, slot=PAINT, row='wood', b=0.03); p.box(-1.05, 1.05, 0.92, 0.98, -0.38, 0.36, slot=TRIM, row='wood', b=0.02)
    for i in range(3): x = -0.65 + i * 0.65; p.box(x - 0.28, x + 0.28, 0.12, 0.8, 0.275, 0.3, slot=LIGHT, row='wood', b=0.018)
    p.box(0.3, 0.72, 0.98, 1.1, -0.2, 0.14, col=IRON, b=0.02); p.box(0.34, 0.68, 1.08, 1.32, -0.1, -0.06, col=IRON, b=0.015, rot=('x', 14)); p.quad([(0.66, 1.12, -0.112), (0.36, 1.12, -0.112), (0.36, 1.29, -0.155), (0.66, 1.29, -0.155)], col='#7FD0E8', glow=1)
    p.lathe([(0, 0), (0.07, 0), (0.09, 0.16), (0.08, 0.17), (0, 0.12)], 12, x=-0.75, y=0.98, col='#9FD3C2')
    for i in range(4): p.blob(-0.78 + 0.05 * i, 1.16, 0.02 * (i % 2), 0.035, 0.035, 0.035, col=('#E8573F', '#F2C14E', '#8E7CE0', '#F2849E')[i], row='plain', rough=0, sub=1)

@piece('grocery')
def _(p):   # shelves of tins, boxes and bottles, both sides
    p.box(-0.95, 0.95, 0, 0.12, -0.32, 0.32, slot=TRIM, row='wood', b=0.015); p.box(-0.95, 0.95, 0.1, 1.62, -0.025, 0.025, slot=PAINT, row='wood', b=0.01); r = np.random.default_rng(5); cols = ['#C8553D', '#2E6E8E', '#E3B341', '#6A8F4E', '#EFE3CC', '#F2849E', '#8A5FA8']
    for s in (-1, 1): p.box(min(s * 0.92, s * 0.97), max(s * 0.92, s * 0.97), 0, 1.66, -0.3, 0.3, slot=PAINT, row='wood', b=0.015, grain='up')
    for y in (0.12, 0.62, 1.12):
        for z in (-1, 1):
            p.box(-0.92, 0.92, y, y + 0.03, min(0, z * 0.3), max(0, z * 0.3), slot=LIGHT, row='wood', b=0.008); x = -0.86; k = 0
            while x < 0.78:
                c = cols[int(r.integers(0, 7))]; n = 3 if not PHONE else 2; w = 0.1 + 0.05 * (k % 3 == 0)
                if k % 3 == 0: p.box(x, x + w * 1.6, y + 0.03, y + 0.31, z * 0.17 - 0.07, z * 0.17 + 0.07, col=c, b=0.008); x += w * 1.6 + 0.03
                else:
                    for q in range(n): p.lathe([(0, 0), (0.045, 0), (0.045, 0.13 + 0.09 * (k % 3 == 1)), (0.02, 0.17 + 0.09 * (k % 3 == 1)), (0, 0.17 + 0.09 * (k % 3 == 1))], 8, x=x + 0.05 + q * 0.1, y=y + 0.03, z=z * 0.18, col=c)
                    x += n * 0.1 + 0.03
                k += 1

@piece('cold_case')
def _(p):
    p.box(-0.9, 0.9, 0, 2.0, -0.36, 0.3, slot=PAINT, b=0.03); p.box(-0.84, 0.84, 1.74, 1.94, 0.29, 0.32, slot=LIGHT, b=0.02)
    for s in (-1, 1): x0, x1 = min(s * 0.02, s * 0.82), max(s * 0.02, s * 0.82); p.quad([(x0, 0.2, 0.305), (x1, 0.2, 0.305), (x1, 1.68, 0.305), (x0, 1.68, 0.305)], col='#DFF4FA', glow=1); p.bar((s * 0.08, 0.8, 0.35), (s * 0.08, 1.2, 0.35), 0.014, col=STEEL)
    cols = ['#E8573F', '#F2C14E', '#5F9150', '#3F7FA6', '#F08A72']
    for j in range(4):
        p.box(-0.82, 0.82, 0.52 + j * 0.37, 0.535 + j * 0.37, 0.306, 0.316, col=STEEL, b=0)
        for i in range(10 if not PHONE else 6): n = 10 if not PHONE else 6; x = -0.74 + 1.48 * i / (n - 1); p.box(x - 0.045, x + 0.045, 0.2 + j * 0.37, 0.42 + j * 0.37, 0.3, 0.315, col=cols[(i + j) % 5], b=0)

@piece('fruit_stand')
def _(p):
    legs(p, 1.6, 0.8, 0.5, r=0.03); 
    for k, (z, y) in enumerate(((-0.22, 0.72), (0.2, 0.52))):
        for i in range(3):
            x = -0.53 + i * 0.53; p.box(x - 0.25, x + 0.25, y, y + 0.05, z - 0.2, z + 0.2, slot=PAINT, row='wood', b=0.01)
            for q in (-1, 1): p.box(x - 0.25, x + 0.25, y, y + 0.16, z + q * 0.2 - 0.012, z + q * 0.2 + 0.012, slot=PAINT, row='wood', b=0.006, seg=1); p.box(x + q * 0.25 - 0.012, x + q * 0.25 + 0.012, y, y + 0.16, z - 0.2, z + 0.2, slot=PAINT, row='wood', b=0.006, seg=1)
            c = ('#E8573F', '#F2A33A', '#8FB84E', '#F2C14E', '#8E4E8C', '#D9633F')[k * 3 + i]
            for a in range(3 if PHONE else 4):
                for b in range(2 if PHONE else 3): n, m = (3, 2) if PHONE else (4, 3); p.blob(x - 0.17 + a * 0.34 / (n - 1), y + 0.14 + 0.03 * ((a + b) % 2), z - 0.12 + b * 0.24 / (m - 1), 0.065, 0.062, 0.065, col=c, row='plain', rough=0.03, sub=1, seed=a + b)
    p.box(-0.8, 0.8, 0.46, 0.5, -0.4, 0.4, slot=TRIM, row='wood', b=0.012)

@piece('barber_chair')
def _(p):
    p.lathe([(0, 0), (0.32, 0), (0.31, 0.04), (0.08, 0.07), (0.06, 0.1), (0.06, 0.4), (0, 0.4)], 18, col=STEEL); p.box(-0.29, 0.29, 0.42, 0.56, -0.26, 0.3, slot=PAINT, row='fabric', b=0.06, seg=3); p.box(-0.27, 0.27, 0.52, 1.12, -0.34, -0.2, slot=PAINT, row='fabric', b=0.06, seg=3, rot=('x', -12)); p.box(-0.14, 0.14, 1.12, 1.32, -0.44, -0.34, slot=PAINT, row='fabric', b=0.045, seg=3)
    for s in (-1, 1): p.box(min(s * 0.29, s * 0.38), max(s * 0.29, s * 0.38), 0.68, 0.76, -0.24, 0.22, slot=PAINT, row='fabric', b=0.03); p.bar((s * 0.335, 0.5, 0.1), (s * 0.335, 0.7, 0.1), 0.018, col=STEEL); p.bar((s * 0.335, 0.5, -0.15), (s * 0.335, 0.7, -0.15), 0.018, col=STEEL)
    p.bar((-0.12, 0.45, 0.28), (-0.12, 0.22, 0.5), 0.016, col=STEEL); p.bar((0.12, 0.45, 0.28), (0.12, 0.22, 0.5), 0.016, col=STEEL); p.box(-0.19, 0.19, 0.19, 0.23, 0.42, 0.58, col=STEEL, b=0.012)

@piece('barber_station')
def _(p):
    p.box(-0.7, 0.7, 0.72, 0.8, -0.24, 0.2, slot=TRIM, row='wood', b=0.02); p.box(-0.66, 0.66, 0.3, 0.72, -0.22, 0.14, slot=PAINT, row='wood', b=0.02)
    for s in (-1, 1): p.box(s * 0.33 - 0.28, s * 0.33 + 0.28, 0.35, 0.67, 0.135, 0.155, slot=LIGHT, row='wood', b=0.014); p.lathe([(0, 0), (0.018, 0), (0.02, 0.022), (0, 0.026)], 8, x=s * 0.33, y=0.51, z=0.155, col=GOLD, rot=('x', 90))
    p.box(-0.5, 0.5, 0.98, 2.12, -0.24, -0.19, slot=TRIM, row='wood', b=0.03); p.quad([(-0.43, 1.05, -0.186), (0.43, 1.05, -0.186), (0.43, 2.05, -0.186), (-0.43, 2.05, -0.186)], col='#D5E6EC', glow=3)
    for s in (-1, 1):
        for y in (1.2, 1.5, 1.8): p.lathe([(0, -0.045), (0.032, -0.032), (0.045, 0), (0.032, 0.032), (0, 0.045)], 10, x=s * 0.56, y=y, z=-0.17, col=WARM, glow=1)
    for i, c in enumerate(('#2E6E8E', '#E3B341', '#C8553D')): p.lathe([(0, 0), (0.035, 0), (0.035, 0.12), (0.014, 0.15), (0.014, 0.19), (0, 0.19)], 10, x=0.3 + i * 0.1, y=0.8, z=-0.06, col=c)
    p.lathe([(0, 0), (0.05, 0), (0.05, 0.14), (0, 0.14)], 12, x=-0.42, y=0.8, z=-0.05, col='#9FD3E6')

@piece('coffee_bar')
def _(p):   # the counter with the coffee machine and a case of cakes
    p.box(-1.2, 1.2, 0, 0.98, -0.34, 0.3, slot=PAINT, row='wood', b=0.03); p.box(-1.26, 1.26, 0.98, 1.05, -0.4, 0.38, col='#E6DFD2', row='stone', b=0.02)
    for i in range(8): x = -1.05 + i * 0.3; p.box(x - 0.13, x + 0.13, 0.12, 0.88, 0.295, 0.315, slot=LIGHT, row='wood', b=0.012, grain='up')
    p.box(-1.0, -0.35, 1.08, 1.42, -0.26, 0.12, col=STEEL, b=0.04, seg=3); p.box(-1.02, -0.33, 1.4, 1.5, -0.28, 0.16, slot=LIGHT, b=0.03)
    for x in (-0.83, -0.52): p.lathe([(0, 0), (0.05, 0), (0.05, 0.06), (0, 0.06)], 10, x=x, y=1.26, z=0.16, col=IRON); p.bar((x, 1.27, 0.2), (x, 1.24, 0.34), 0.014, col=WALNUT); p.lathe([(0, 0), (0.028, 0), (0.04, 0.06), (0, 0.05)], 10, x=x, y=1.055, z=0.17, col=WHITE)
    for i in range(3): p.lathe([(0, 0), (0.034, 0), (0.046, 0.06), (0.04, 0.06), (0, 0.045)], 10, x=-0.9 + i * 0.12, y=1.5, z=-0.08, col=WHITE)
    p.box(0.1, 1.1, 1.05, 1.09, -0.24, 0.24, slot=TRIM, row='wood', b=0.01); p.box(0.1, 1.1, 1.4, 1.43, -0.24, 0.18, slot=TRIM, row='wood', b=0.01)
    for x in (0.12, 1.08): p.bar((x, 1.08, 0.2), (x, 1.41, 0.16), 0.012, col=GOLD); p.bar((x, 1.08, -0.22), (x, 1.41, -0.22), 0.012, col=GOLD)
    for i, c in enumerate(('#C98A4B', '#F2849E', '#7B4A2E', '#F2C14E')): p.lathe([(0, 0), (0.1, 0), (0.1, 0.02), (0.075, 0.03), (0.08, 0.1), (0.03, 0.13), (0, 0.14)], 14, x=0.24 + i * 0.24, y=1.09, col=c)

@piece('stool')
def _(p): p.lathe([(0, 0), (0.17, 0), (0.16, 0.025), (0.03, 0.05), (0.022, 0.08), (0.022, 0.66), (0, 0.66)], 14, col=IRON); p.ring(0, 0.26, 0, 0.13, 0.01, col=GOLD, segs=14); p.lathe([(0, 0.64), (0.17, 0.65), (0.185, 0.69), (0.16, 0.73), (0, 0.735)], 16, slot=PAINT, row='fabric')

@piece('cafe_table')
def _(p):
    p.lathe([(0, 0), (0.24, 0), (0.22, 0.03), (0.035, 0.06), (0.028, 0.1), (0.028, 0.7), (0, 0.7)], 14, col=IRON); p.lathe([(0, 0.7), (0.38, 0.7), (0.4, 0.72), (0.38, 0.745), (0, 0.745)], 20, slot=PAINT, row='wood')
    p.lathe([(0, 0), (0.07, 0), (0.075, 0.01), (0, 0.012)], 12, x=0.1, y=0.745, z=0.06, col=WHITE); p.lathe([(0, 0), (0.028, 0), (0.042, 0.06), (0.036, 0.06), (0, 0.045)], 10, x=0.1, y=0.755, z=0.06, slot=LIGHT); p.lathe([(0, 0), (0.03, 0), (0.035, 0.08), (0, 0.08)], 8, x=-0.1, y=0.745, z=-0.06, col=TERRA); p.blob(-0.1, 0.87, -0.06, 0.06, 0.055, 0.06, col=LEAF2, sub=1)

@piece('treadmill')
def _(p):
    p.box(-0.36, 0.36, 0.05, 0.18, -0.8, 0.75, col=IRON, b=0.03); p.box(-0.26, 0.26, 0.17, 0.195, -0.72, 0.72, col=RUBBER, row='fabric', b=0.005, seg=1)
    for s in (-1, 1): p.box(min(s * 0.3, s * 0.36), max(s * 0.3, s * 0.36), 0.12, 1.2, -0.72, -0.64, slot=PAINT, b=0.015, grain='up', rot=('x', 6), at=(0, 0.12, -0.68)); p.bar((s * 0.33, 1.05, -0.62), (s * 0.33, 1.0, -0.15), 0.022, col=RUBBER)
    p.box(-0.38, 0.38, 1.12, 1.4, -0.66, -0.58, slot=PAINT, b=0.03, rot=('x', -18)); p.quad([(-0.24, 1.18, -0.555), (0.24, 1.18, -0.555), (0.24, 1.35, -0.61), (-0.24, 1.35, -0.61)], col='#7FE0B8', glow=1)

@piece('training_mat')
def _(p):
    p.box(-0.95, 0.95, 0, 0.03, -0.6, 0.6, slot=PAINT, row='fabric', b=0.012, open='b'); p.box(-0.95, 0.95, 0.03, 0.034, -0.03, 0.03, slot=LIGHT, b=0)

@piece('lockers')
def _(p):
    p.box(-0.9, 0.9, 0, 1.9, -0.22, 0.2, slot=PAINT, b=0.02)
    for i in range(4):
        x = -0.675 + i * 0.45
        for y0, y1 in ((0.08, 0.94), (0.98, 1.84)): p.box(x - 0.2, x + 0.2, y0, y1, 0.19, 0.215, slot=LIGHT, b=0.014, grain='up'); p.box(x + 0.12, x + 0.15, (y0 + y1) / 2 - 0.06, (y0 + y1) / 2 + 0.06, 0.21, 0.235, col=STEEL, b=0.005)

@piece('mail_lockers')
def _(p):   # the flats' letter boxes
    p.box(-0.8, 0.8, 0.5, 1.7, -0.14, 0.12, slot=TRIM, row='wood', b=0.025)
    for i in range(5):
        for j in range(4): x, y = -0.62 + i * 0.31, 0.63 + j * 0.285; p.box(x - 0.14, x + 0.14, y - 0.12, y + 0.12, 0.11, 0.135, slot=PAINT, b=0.01); p.box(x - 0.08, x + 0.08, y + 0.05, y + 0.07, 0.13, 0.142, col=IRON, b=0); p.lathe([(0, 0), (0.012, 0), (0, 0.012)], 6, x=x, y=y - 0.04, z=0.135, col=GOLD, rot=('x', 90))
    for s in (-0.7, 0.7): p.box(s - 0.04, s + 0.04, 0, 0.5, -0.1, 0.08, slot=TRIM, row='wood', b=0.012, grain='up')

@piece('notice_board')
def _(p):   # papers with pictures, no words
    p.box(-0.9, 0.9, 0.85, 2.05, -0.06, 0.0, slot=TRIM, row='wood', b=0.03); p.box(-0.83, 0.83, 0.92, 1.98, -0.02, 0.008, col='#C99B66', row='fabric', b=0.005)
    for i, (x, y, w, h, c) in enumerate(((-0.55, 1.6, 0.34, 0.42, '#F2C14E'), (-0.12, 1.55, 0.3, 0.4, '#9FD3C2'), (0.35, 1.62, 0.42, 0.36, '#F08A72'), (-0.5, 1.12, 0.36, 0.28, CREAM), (0.02, 1.12, 0.3, 0.3, '#A5CFE3'), (0.5, 1.16, 0.32, 0.4, '#EFB1BE'))):
        p.box(x - w / 2, x + w / 2, y - h / 2, y + h / 2, 0.008, 0.014, col=c, b=0, rot=('z', (-3, 2, 4, -2, 3, -4)[i])); p.lathe([(0, 0), (0.016, 0), (0, 0.016)], 8, x=x, y=y + h / 2 - 0.035, z=0.015, col='#C8473A', rot=('x', 90)); p.lathe([(0, 0), (w * 0.2, 0), (0, 0.002)], 12, x=x, y=y, z=0.015, col=WHITE, rot=('x', 90))
    for s in (-0.75, 0.75): p.box(s - 0.035, s + 0.035, 0, 0.86, -0.07, 0.0, slot=TRIM, row='wood', b=0.012, grain='up'); p.box(s - 0.03, s + 0.03, 0, 0.05, -0.2, 0.14, slot=TRIM, row='wood', b=0.012)

@piece('long_table')
def _(p):   # with a bench each side
    p.box(-1.3, 1.3, 0.7, 0.76, -0.4, 0.4, slot=PAINT, row='wood', b=0.02)
    for s in (-1, 1):
        p.box(s * 1.0 - 0.04, s * 1.0 + 0.04, 0, 0.7, -0.3, 0.3, slot=TRIM, row='wood', b=0.015, grain='up'); p.box(-1.25, 1.25, 0.42, 0.47, s * 0.68 - 0.15, s * 0.68 + 0.15, slot=PAINT, row='wood', b=0.018)
        for x in (-1.0, 1.0): p.box(x - 0.035, x + 0.035, 0, 0.42, s * 0.68 - 0.11, s * 0.68 + 0.11, slot=TRIM, row='wood', b=0.012, grain='up')
    p.lathe([(0, 0), (0.12, 0), (0.17, 0.09), (0.16, 0.09), (0, 0.04)], 14, y=0.76, slot=LIGHT)
    for i, c in enumerate(('#E8573F', '#F2A33A', '#8FB84E')): p.blob(-0.05 + i * 0.06, 0.86, 0.03 * (i - 1), 0.05, 0.05, 0.05, col=c, row='plain', rough=0, sub=1)

@piece('piano')
def _(p):
    p.box(-0.75, 0.75, 0.0, 1.2, -0.32, 0.02, slot=PAINT, row='wood', b=0.03); p.box(-0.78, 0.78, 1.18, 1.25, -0.35, 0.06, slot=PAINT, row='wood', b=0.025); p.box(-0.74, 0.74, 0.62, 0.72, 0.0, 0.32, slot=PAINT, row='wood', b=0.025); p.box(-0.66, 0.66, 0.72, 0.745, 0.05, 0.28, col=WHITE, b=0.004)
    for i in range(13):
        if i % 7 not in (2, 6): x = -0.58 + i * 0.094; p.box(x, x + 0.045, 0.745, 0.765, 0.05, 0.18, col=RUBBER, b=0)
    for s in (-1, 1): p.box(s * 0.68 - 0.04, s * 0.68 + 0.04, 0, 0.62, 0.2, 0.28, slot=PAINT, row='wood', b=0.015, grain='up')

# ── the second street: the app's own places ──────────────────────────────────────────────────
@piece('sign_tailor', floor_shade=False)
def _(p):   # a shirt
    def art(b, s, c):
        b(-0.13, -0.2, 0.13, 0.13, t=0.02); b(-0.27, 0.0, -0.13, 0.13, t=0.02); b(0.13, 0.0, 0.27, 0.13, t=0.02); b(-0.05, 0.09, 0.05, 0.14, col='#3B4149', t=0.026); b(-0.13, -0.07, 0.13, -0.02, col='#E3B341', t=0.026)
    blade(p, art)

@piece('sign_library', floor_shade=False)
def _(p):   # an open book
    def art(b, s, c):
        b(-0.27, -0.14, -0.015, 0.14, t=0.02); b(0.015, -0.14, 0.27, 0.14, t=0.02); b(-0.015, -0.17, 0.015, 0.12, col='#C8553D', t=0.026)
        for i in range(3): b(-0.22, 0.06 - i * 0.075, -0.06, 0.08 - i * 0.075, col='#7D868D', t=0.024); b(0.06, 0.06 - i * 0.075, 0.22, 0.08 - i * 0.075, col='#7D868D', t=0.024)
    blade(p, art)

@piece('sign_coach', floor_shade=False)
def _(p):   # a whistle
    def art(b, s, c):
        c(-0.08, -0.04, 0.14, t=0.02); c(-0.08, -0.04, 0.05, col='#3B4149', t=0.026); b(-0.08, 0.02, 0.24, 0.1, t=0.02); b(0.1, 0.1, 0.15, 0.13, col='#3B4149', t=0.024); c(-0.2, 0.13, 0.04, col='#E3B341', t=0.024)
    blade(p, art)

@piece('sign_workshop', floor_shade=False)
def _(p):   # building blocks
    def art(b, s, c):
        b(-0.22, -0.2, -0.01, 0.0, col='#4F8FD0', t=0.02); b(0.01, -0.2, 0.22, 0.0, col='#F2C14E', t=0.022); b(-0.1, 0.02, 0.11, 0.21, col='#E8573F', t=0.024)
    blade(p, art)

@piece('sign_cards', floor_shade=False)
def _(p):   # three cards
    def art(b, s, c):
        for i, col in enumerate(('#4F8FD0', '#E8573F', CREAM)): b(-0.24 + i * 0.13, -0.18 + i * 0.03, -0.02 + i * 0.13, 0.13 + i * 0.03, col=col, t=0.018 + i * 0.004)
        c(0.13, 0.05, 0.05, col='#E3B341', t=0.032)
    blade(p, art)

@piece('clothes_rail')
def _(p):   # shirts and jackets on a rail
    for s in (-0.8, 0.8): p.bar((s, 0.04, 0), (s, 1.62, 0), 0.02, col=IRON); p.bar((s, 0.04, -0.22), (s, 0.04, 0.22), 0.022, col=IRON)
    p.bar((-0.84, 1.62, 0), (0.84, 1.62, 0), 0.02, col=IRON); n = 7 if PHONE else 11; cols = ['#E8573F', '#F3E9D6', '#3F7FA6', '#E3B341', '#5F9150', '#34383E']
    for i in range(n):
        x = -0.7 + 1.4 * i / (n - 1); h = 0.78 if i % 3 else 0.62; k = dict(slot=PAINT) if i % 4 == 1 else dict(col=cols[i % 6])
        p.box(x - 0.03, x + 0.03, 1.5 - h, 1.5, -0.2, 0.2, row='fabric', b=0.025, **k); p.box(x - 0.022, x + 0.022, 1.12, 1.46, -0.27, 0.27, row='fabric', b=0.02, **k); p.bar((x, 1.5, 0), (x, 1.62, 0), 0.007, col=STEEL)

@piece('card_case')
def _(p):   # a glass counter with cards standing in it
    p.box(-0.9, 0.9, 0, 0.55, -0.3, 0.3, slot=PAINT, row='wood', b=0.025); p.box(-0.92, 0.92, 1.0, 1.04, -0.32, 0.32, slot=TRIM, row='wood', b=0.015)
    p.quad([(-0.86, 0.57, 0.25), (0.86, 0.57, 0.25), (0.86, 1.0, 0.25), (-0.86, 1.0, 0.25)], col='#F6E7C2', glow=1)
    for s in (-0.89, 0.89): p.box(s - 0.02, s + 0.02, 0.55, 1.0, -0.3, 0.3, slot=TRIM, row='wood', b=0.008)
    cols = ['#E8573F', '#4F8FD0', '#E3B341', '#5F9150', '#8E6BB5']; n = 7
    for i in range(n): x = -0.72 + 1.44 * i / (n - 1); p.box(x - 0.075, x + 0.075, 0.64, 0.88, 0.255, 0.265, col=CREAM, b=0); p.box(x - 0.055, x + 0.055, 0.7, 0.86, 0.265, 0.272, col=cols[i % 5], b=0)

@piece('big_screen')
def _(p):   # a wide screen on a stand, with a little world being built on it
    p.box(-1.0, 1.0, 0, 0.42, -0.2, 0.2, slot=PAINT, row='wood', b=0.03); p.box(-1.1, 1.1, 0.62, 1.86, -0.06, 0.0, col=IRON, b=0.02); p.box(-0.08, 0.08, 0.4, 0.66, -0.06, 0.0, col=IRON, b=0.01)
    def face(x0, x1, y0, y1, c, z=0.006): p.quad([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], col=c, glow=1)
    face(-1.04, 1.04, 0.68, 1.8, '#8FD0EA'); face(-1.04, 1.04, 0.68, 0.98, '#7DBB63', 0.009); face(-0.75, -0.35, 0.86, 1.3, '#F2A33A', 0.012); face(-0.3, 0.05, 0.86, 1.52, '#E8573F', 0.012); face(0.3, 0.62, 0.86, 1.2, '#F3E9D6', 0.012)
    face(0.26, 0.66, 1.2, 1.26, '#C8553D', 0.014); face(0.78, 0.84, 0.86, 1.1, '#7B5236', 0.012); face(0.68, 0.94, 1.08, 1.4, '#4E9A4C', 0.013); face(-1.04, -0.86, 0.68, 1.8, '#2B3440', 0.015)
    for i, c in enumerate(('#E8573F', '#F2C14E', '#4F8FD0', '#79B45C')): face(-1.0, -0.9, 1.62 - i * 0.16, 1.72 - i * 0.16, c, 0.018)

# ── the rest of the city's kinds: rooms, a market, and ways to travel by (homes.nexus) ──
@piece('arcade_cab')
def _(p):   # a game cabinet: a screen with a little hoop on it, no name
    for s in (-1, 1): p.box(min(s * 0.33, s * 0.38), max(s * 0.33, s * 0.38), 0, 1.78, -0.36, 0.3, slot=PAINT, row='wood', b=0.03, grain='up')
    p.box(-0.33, 0.33, 0.04, 0.86, -0.3, 0.24, slot=DARK, row='wood', b=0.02); p.box(-0.33, 0.33, 0.86, 0.94, -0.1, 0.4, col=IRON, b=0.02); p.box(-0.33, 0.33, 1.5, 1.76, -0.3, 0.3, slot=LIGHT, b=0.02); p.box(-0.33, 0.33, 0.92, 1.52, -0.32, 0.0, col=IRON, b=0.02)
    p.quad([(-0.28, 0.99, 0.01), (0.28, 0.99, 0.01), (0.28, 1.46, 0.01), (-0.28, 1.46, 0.01)], col='#2B4C8C', glow=1); p.quad([(-0.28, 0.99, 0.016), (0.28, 0.99, 0.016), (0.28, 1.1, 0.016), (-0.28, 1.1, 0.016)], col='#E3B341', glow=1); p.quad([(0.04, 1.28, 0.018), (0.2, 1.28, 0.018), (0.2, 1.4, 0.018), (0.04, 1.4, 0.018)], col='#FAF7F0', glow=1); p.quad([(-0.16, 1.16, 0.018), (-0.08, 1.16, 0.018), (-0.08, 1.24, 0.018), (-0.16, 1.24, 0.018)], col='#E8703A', glow=1)
    p.quad([(-0.3, 1.55, 0.306), (0.3, 1.55, 0.306), (0.3, 1.71, 0.306), (-0.3, 1.71, 0.306)], col='#FFDFA0', glow=1)
    p.bar((-0.17, 0.94, 0.25), (-0.17, 1.04, 0.25), 0.012); p.blob(-0.17, 1.05, 0.25, 0.028, 0.028, 0.028, col='#E8573F', row='plain', rough=0, sub=1)
    for i, c in enumerate(('#F2C14E', '#79B45C', '#4F8FD0')): p.lathe([(0, 0), (0.028, 0), (0.024, 0.018), (0, 0.02)], 8, x=0.04 + i * 0.09, y=0.94, z=0.25, col=c)

@piece('exam_bed')
def _(p):   # a raised couch with a paper sheet and a step
    legs(p, 0.72, 1.9, 0.62, r=0.03, col=STEEL); p.box(-0.36, 0.36, 0.6, 0.76, -0.95, 0.95, slot=PAINT, row='fabric', b=0.05); p.box(-0.3, 0.3, 0.755, 0.772, -0.4, 0.95, col=WHITE, row='fabric', b=0.006); p.box(-0.3, 0.3, 0.75, 0.88, -0.93, -0.55, col=WHITE, row='fabric', b=0.05)
    p.box(-0.3, 0.3, 0.18, 0.24, -0.6, 0.6, col=STEEL, b=0.015)

@piece('school_desk')
def _(p):   # a desk for two with its bench
    p.box(-0.6, 0.6, 0.66, 0.71, -0.1, 0.42, col=OAK, row='wood', b=0.015); p.box(-0.58, 0.58, 0.5, 0.66, -0.08, 0.02, slot=PAINT, row='wood', b=0.01); p.box(-0.55, 0.55, 0.4, 0.45, -0.5, -0.2, col=OAK, row='wood', b=0.015)
    for x in (-0.5, 0.5): p.bar((x, 0, 0.3), (x, 0.66, 0.3), 0.022); p.bar((x, 0, -0.35), (x, 0.4, -0.35), 0.022); p.bar((x, 0.06, -0.35), (x, 0.06, 0.3), 0.018)
    p.box(-0.42, -0.18, 0.71, 0.735, 0.06, 0.3, col='#C8553D', b=0.005); p.box(0.14, 0.42, 0.71, 0.72, 0.05, 0.32, col=WHITE, b=0.002)

@piece('chalkboard')
def _(p):   # a play drawn on it: rings, crosses and an arrow
    for x in (-0.95, 0.95): p.box(x - 0.03, x + 0.03, 0, 1.86, -0.03, 0.03, col=OAK, row='wood', b=0.01, grain='up'); p.box(x - 0.03, x + 0.03, 0, 0.05, -0.22, 0.22, col=OAK, row='wood', b=0.01)
    p.box(-1.05, 1.05, 0.72, 1.84, -0.02, 0.025, slot=TRIM, row='wood', b=0.015); p.box(-0.98, 0.98, 0.79, 1.77, 0.02, 0.03, col='#2F5146', b=0.004); p.box(-0.9, 0.9, 0.7, 0.73, 0.02, 0.1, col=OAK, row='wood', b=0.008)
    for x, y in ((-0.6, 1.5), (-0.15, 1.2), (0.55, 1.55)): p.ring(x, y, 0.036, 0.075, 0.009, axis='Z', segs=12, col=WHITE)
    for x, y in ((-0.3, 1.55), (0.3, 1.05), (0.75, 1.2)):
        for r in (45, -45): p.box(x - 0.08, x + 0.08, y - 0.008, y + 0.008, 0.03, 0.038, col='#FFE2A0', b=0, rot=('z', r))
    for a, b in (((-0.5, 1.45), (0.1, 1.05)), ((0.1, 1.05), (0.02, 1.16)), ((0.1, 1.05), (-0.03, 1.05))): p.bar((*a, 0.036), (*b, 0.036), 0.008, segs=4, col=WHITE)

@piece('workbench')
def _(p):   # tools on a board over a bench with a vice
    p.box(-1, 1, 0.82, 0.9, -0.32, 0.34, col=OAK, row='wood', b=0.02); p.box(-0.98, 0.98, 0.95, 1.75, -0.33, -0.29, slot=PAINT, row='wood', b=0.01)
    for x in (-0.9, 0.9): p.box(x - 0.05, x + 0.05, 0, 0.82, -0.28, 0.3, col=IRON, b=0.012)
    p.box(-0.85, 0.85, 0.25, 0.3, -0.26, 0.28, col=OAK, row='wood', b=0.01); p.box(-0.7, -0.2, 0.3, 0.56, -0.2, 0.2, col='#C8473A', b=0.02); p.box(0.5, 0.74, 0.9, 1.06, 0.1, 0.32, col=STEEL, b=0.02)
    for i, (h, c) in enumerate(((0.34, STEEL), (0.28, STEEL), (0.4, '#E3B341'), (0.3, STEEL), (0.36, '#C8473A'))): x = -0.72 + i * 0.32; p.box(x - 0.018, x + 0.018, 1.62 - h, 1.62, -0.29, -0.265, col=c, b=0.006); p.box(x - 0.05, x + 0.05, 1.56, 1.64, -0.29, -0.26, col=IRON, b=0.01)

@piece('tyre_stack')
def _(p):
    for i in range(3): p.lathe([(0.17, 0), (0.3, 0), (0.33, 0.05), (0.33, 0.17), (0.3, 0.22), (0.17, 0.22), (0.15, 0.11), (0.17, 0)], 18 if not PHONE else 12, y=i * 0.225, x=0.02 * (i - 1), z=0.015 * (i % 2), col=RUBBER)

@piece('market_stall')
def _(p):   # a striped cover over crates of fruit
    for x in (-1.1, 1.1):
        for z, h in ((-0.62, 2.35), (0.62, 2.0)): p.box(x - 0.035, x + 0.035, 0, h, z - 0.035, z + 0.035, col=OAK, row='wood', b=0.01, grain='up')
    p.box(-1.12, 1.12, 0.7, 0.76, -0.6, 0.62, col=OAK, row='wood', b=0.015); p.box(-1.1, 1.1, 0.2, 0.7, 0.58, 0.61, slot=PAINT, row='wood', b=0.01)
    n = 8
    for i in range(n):
        x0, x1 = -1.18 + 2.36 * i / n, -1.18 + 2.36 * (i + 1) / n; s = PAINT if i % 2 else OWN; q = [(x0, 2.0, 0.76), (x1, 2.0, 0.76), (x1, 2.42, -0.72), (x0, 2.42, -0.72)]
        p.quad(q, slot=s, col=WHITE, row='fabric'); p.quad(q[::-1], slot=s, col=LINEN, row='fabric'); f = [(x0, 1.82, 0.77), (x1, 1.82, 0.77), (x1, 2.0, 0.76), (x0, 2.0, 0.76)]; p.quad(f, slot=s, col=WHITE, row='fabric'); p.quad(f[::-1], slot=s, col=LINEN, row='fabric')
    for i, c in enumerate(('#E8573F', '#F2A33A', '#8FB84E', '#8E5BA6')):
        x = -0.82 + i * 0.55; p.box(x - 0.24, x + 0.24, 0.76, 0.9, -0.2, 0.5, col=WOOD, row='wood', b=0.012)
        for j in range(6 if not PHONE else 3): p.blob(x - 0.14 + 0.14 * (j % 3), 0.93, -0.02 + 0.26 * (j // 3), 0.075, 0.07, 0.075, col=c, row='plain', rough=0, sub=1)

@piece('bleachers')
def _(p):   # three rows of seats
    for i in range(3): y, z = 0.42 + i * 0.36, 0.55 - i * 0.58; p.box(-1, 1, y - 0.05, y, z - 0.19, z + 0.19, slot=PAINT, row='wood', b=0.015); p.box(-1, 1, y - 0.36, y - 0.32, z - 0.42, z - 0.2, col=STEEL, b=0.008)
    for x in (-0.85, 0, 0.85):
        p.bar((x, 0.02, 0.7), (x, 1.05, -0.72), 0.028, col=STEEL); p.bar((x, 0, -0.72), (x, 1.05, -0.72), 0.028, col=STEEL); p.bar((x, 0, 0.0), (x, 0.6, 0.0), 0.024, col=STEEL)

@piece('windsock')
def _(p):   # which way the wind blows, at a landing strip
    p.box(-0.22, 0.22, 0, 0.16, -0.22, 0.22, col=STONEC, row='stone', b=0.03); p.bar((0, 0.1, 0), (0, 4.4, 0), 0.04, col=WHITE); r = [0.2, 0.18, 0.155, 0.13, 0.1]
    for i in range(4):   # it hangs along the pole, so its ground is only its foot
        p.lathe([(r[i], 0), (r[i + 1], -0.28), (r[i + 1] - 0.012, -0.28), (r[i] - 0.012, 0)], 12, y=4.3 - i * 0.28, x=0.0, z=0.02, slot=PAINT if i % 2 == 0 else OWN, col=WHITE, row='fabric')

@piece('bollard')
def _(p):   # a boat is tied to it
    p.lathe([(0, 0), (0.17, 0), (0.17, 0.05), (0.1, 0.1), (0.09, 0.45), (0.16, 0.55), (0.16, 0.62), (0, 0.66)], 14, slot=PAINT); p.ring(0, 0.22, 0, 0.115, 0.03, col=LINEN)

@piece('street_lamp')
def _(p):   # a lantern on a post: Lanternside's own
    p.lathe([(0, 0), (0.17, 0), (0.15, 0.12), (0.07, 0.3), (0.05, 0.5), (0.04, 3.0), (0, 3.0)], 12, slot=TRIM); p.box(-0.2, 0.2, 2.9, 2.94, -0.02, 0.02, slot=TRIM, b=0.008)
    p.lathe([(0, 0), (0.09, 0), (0.13, 0.08), (0.14, 0.34), (0.1, 0.4), (0, 0.4)], 10, y=3.02, col=WARM, glow=1); p.lathe([(0.18, 0), (0.12, 0.09), (0.03, 0.15), (0, 0.18)], 10, y=3.4, slot=TRIM)

@piece('ramp')
def _(p):   # boards over a frame: on at +z, off the lip at -z, 1.5 m up
    w, d, h, n = 1.5, 2.5, 1.5, 10
    y = lambda k: h * k   # straight, as the ground under it is (lib/adventure/travel/templates.ts rampGround)
    for i in range(n):
        k0, k1 = i / n, (i + 1) / n; z0, z1 = d - 2 * d * k0, d - 2 * d * k1; a = [(-w, y(k0), z0), (w, y(k0), z0), (w, y(k1), z1), (-w, y(k1), z1)]; p.quad(a, slot=PAINT, row='planks')
        for s in (1, -1): q = [(s * w, 0, z0), (s * w, 0, z1), (s * w, y(k1), z1), (s * w, y(k0), z0)]; p.quad(q if s > 0 else q[::-1], slot=DARK, row='boards')
    p.quad([(w, 0, -d), (-w, 0, -d), (-w, h, -d), (w, h, -d)], slot=DARK, row='boards'); p.box(-w, w, h - 0.05, h + 0.01, -d - 0.02, -d + 0.06, col=GOLD, b=0.01)

def tile(p, col, y, row='plaster'): p.quad([(-1, y, 1), (1, y, 1), (1, y, -1), (-1, y, -1)], col=col, row=row)
@piece('road', floor_shade=False)
def _(p): tile(p, '#5A5E64', 0.035)

@piece('road_line', floor_shade=False)
def _(p):   # with the middle line, along z
    tile(p, '#5A5E64', 0.035); p.quad([(-0.07, 0.042, 0.55), (0.07, 0.042, 0.55), (0.07, 0.042, -0.55), (-0.07, 0.042, -0.55)], col='#F0D9A0')

@piece('kerb', floor_shade=False)
def _(p):   # a pavement square
    p.box(-1, 1, -0.05, 0.1, -1, 1, slot=PAINT, row='stone', b=0.02, seg=1, open='b')

@piece('runway', floor_shade=False)
def _(p): tile(p, '#474C54', 0.035)

@piece('runway_line', floor_shade=False)
def _(p):
    tile(p, '#474C54', 0.035); p.quad([(-0.18, 0.042, 0.8), (0.18, 0.042, 0.8), (0.18, 0.042, -0.8), (-0.18, 0.042, -0.8)], col=WHITE)

@piece('runway_bars', floor_shade=False)
def _(p):   # its two ends
    tile(p, '#474C54', 0.035)
    for x in (-0.75, -0.25, 0.25, 0.75): p.quad([(x - 0.14, 0.042, 0.85), (x + 0.14, 0.042, 0.85), (x + 0.14, 0.042, -0.85), (x - 0.14, 0.042, -0.85)], col=WHITE)

@piece('deck', floor_shade=False)
def _(p):   # a dock's boards on piles that go down into the water
    n = 6 if not PHONE else 4
    for i in range(n): z = -1 + 2 * (i + 0.5) / n; p.box(-1, 1, 0.0, 0.07, z - 0.93 / n, z + 0.93 / n, slot=PAINT, row='wood', b=0.012, seg=1, open='b')
    for x in (-0.85, 0.85): p.box(x - 0.09, x + 0.09, -2.2, 0.0, -0.09, 0.09, slot=DARK, row='wood', b=0.03, seg=1, grain='up', open='bt')

# ── writing ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
def write(path, phone, names):
    global PHONE; PHONE = phone
    blob = bytearray(); views, accs, meshes, nodes, stats = [], [], [], [], {}
    def acc(arr, ct, kind, target, norm=False, mm=False, stride=0):
        while len(blob) % 4: blob.append(0)
        off = len(blob); b = arr.tobytes(); blob.extend(b); views.append({'buffer': 0, 'byteOffset': off, 'byteLength': len(b), 'target': target, **({'byteStride': stride} if stride else {})})
        a = {'bufferView': len(views) - 1, 'componentType': ct, 'count': len(arr), 'type': kind}
        if norm: a['normalized'] = True
        if mm: a['min'] = [int(x) for x in arr.min(0)[:3]]; a['max'] = [int(x) for x in arr.max(0)[:3]]
        accs.append(a); return len(accs) - 1
    for name in names:
        fn, fl = KIT[name]
        p = Part(); fn(p); cs = p.corners(fl); seen, idx = {}, []; P, N, U, C, F = [], [], [], [], []
        for pos, n, u, v, col, slot, row, glow, sh in cs:
            k = (round(pos.x, 4), round(pos.y, 4), round(pos.z, 4), round(n.x, 2), round(n.y, 2), round(n.z, 2), round(u, 3), round(v, 3), col, slot, row, glow, round(sh * 25) / 25)
            if k not in seen:
                seen[k] = len(P); P.append(k[:3]); N.append((n.x, n.y, n.z, 0)); U.append((u, v)); C.append((*[c * sh for c in col], 1)); F.append((slot, row, glow, int(round(sh * 255))))
            idx.append(seen[k])
        idx = np.array(idx, np.uint16).reshape(-1, 3)
        PA = np.array(P, np.float32); a, b, c = (PA[idx[:, i]] for i in range(3)); keep = np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-8; idx = idx[keep]
        assert len(P) < 65535
        prim = {'attributes': {
            'POSITION': acc(np.concatenate([np.round(PA / POS_M * 32767), np.zeros((len(PA), 1))], 1).astype(np.int16), 5122, 'VEC3', 34962, True, mm=True, stride=8), 'NORMAL': acc(np.array(np.round(np.clip(np.array(N), -1, 1) * 127), np.int8), 5120, 'VEC3', 34962, True, stride=4),
            'TEXCOORD_0': acc(np.round(np.clip(np.array(U), -1, 1) * 32767).astype(np.int16), 5122, 'VEC2', 34962, True), 'COLOR_0': acc(np.array(np.round(np.array(C) * 255), np.uint8), 5121, 'VEC4', 34962, True), '_FEL': acc(np.array(F, np.uint8), 5121, 'VEC4', 34962)},
            'indices': acc(idx.reshape(-1), 5123, 'SCALAR', 34963), 'material': 0}
        meshes.append({'name': name, 'primitives': [prim]}); nodes.append({'name': name, 'mesh': len(meshes) - 1, 'scale': [POS_M] * 3}); stats[name] = len(idx)
    doc = {'asset': {'version': '2.0', 'generator': 'FEL homes kit (scripts/homes-kit/build_kit.py)', 'copyright': 'Final Evolution Lab. Our own work.'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}],
           'nodes': nodes, 'meshes': meshes, 'materials': [{'name': 'homes_kit', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 0.9}}], 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    j = json.dumps(doc, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); blob += b'\0' * (-len(blob) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(blob))); f.write(struct.pack('<II', len(j), 0x4E4F534A)); f.write(j); f.write(struct.pack('<II', len(blob), 0x004E4942)); f.write(blob)
    return stats

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    order = list(KIT); PARTS = {'kit': order[:CITY_FROM], 'city': order[CITY_FROM:]}
    if len(sys.argv) > 1:   # one of the four, asked for by the run below
        f, phone = sys.argv[1], sys.argv[2] == 'phone'; print(json.dumps(write(os.path.join(OUT, f + ('-phone' if phone else '') + '.glb'), phone, PARTS[f]))); sys.exit(0)
    import subprocess       # all four at once: each is one core's work
    runs = [subprocess.Popen([sys.executable, os.path.abspath(__file__), f, t], stdout=subprocess.PIPE) for f in PARTS for t in ('desktop', 'phone')]
    r = [json.loads(q.communicate()[0].decode().strip().splitlines()[-1]) for q in runs]; d, m = {**r[0], **r[2]}, {**r[1], **r[3]}
    sheet.build(2048).save(os.path.join(OUT, 'sheet.webp'), quality=82, method=6); sheet.build(1024).save(os.path.join(OUT, 'sheet-phone.webp'), quality=78, method=6)
    with open(os.path.join(HERE, '../../lib/homes/kitCost.ts'), 'w') as f:
        f.write('/** Written by scripts/homes-kit/build_kit.py: triangles of each kit piece on a phone (the "Room left" bar reads these). */\n')
        f.write('export const KIT_COST: Readonly<Record<string, number>> = {\n' + ''.join(f'  {k}: {m[k]},\n' for k in m) + '};\n')
    for k in d: print(f'{k:16} desktop {d[k]:5}  phone {m[k]:5}')
    print('total', sum(d.values()), sum(m.values()), {f: os.path.getsize(os.path.join(OUT, f)) for f in sorted(os.listdir(OUT))})
