# STEP 2 of the clip clean-up (docs/CLEAN-CLIPS.md), inside Blender.
#   <blender python> clean.py <baked.json> --out <folder> [--blend <file.blend>] [--only <regex>] [--report <file.json>] [--all]
#   <blender python> clean.py <baked.json> --out <folder> --read <file.blend>       (after editing a move by hand in Blender)
#   <blender python> clean.py <baked.json> --out <folder> --shoulder                (only the elbows of the arms named under "shoulder" in packs.json: writes shoulder.json)
#   <blender python> clean.py <baked.json> --out <folder> --arms                    (only the arms named under "arms" in packs.json, drawn again: writes arms.json)
# Each clip becomes a Blender action on the game's own skeleton: "<clip>" is the cleaned one, "<clip>.before" the one the game plays today.
# What is written for the game is read back from the Blender actions, so a move corrected by hand in the .blend goes the same way in.
import sys, os, re, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Matrix, Vector, Quaternion
from cleanlib import *
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]; opt = lambda k, d=None: A[A.index(k) + 1] if k in A else d
d, rig = load(A[0]); pk = packs(); only = re.compile(opt('--only', '.')); NB = len(rig.names)
C = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))                          # the game's y up to Blender's z up
cm = np.array(C)

def armature():
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.render.fps = FPS
    ob = bpy.data.objects.new('player', bpy.data.armatures.new('player')); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; bpy.ops.object.mode_set(mode='EDIT'); eb = []
    for k, n in enumerate(rig.names):
        b = ob.data.edit_bones.new(n); b.head = cm @ rig.P0[k]; kids = [j for j in range(NB) if rig.par[j] == k]; b.tail = cm @ rig.P0[kids[0]] if kids else b.head + (Vector((0, 0, .15)) if n == 'Head' else (b.head - eb[rig.par[k]].head).normalized()*.08)
        if rig.par[k] >= 0: b.parent = eb[rig.par[k]]
        eb.append(b)
    bpy.ops.object.mode_set(mode='POSE')
    for p in ob.pose.bones: p.rotation_mode = 'QUATERNION'
    return ob
def q_b(m): q = Matrix(m).to_quaternion(); return np.array([q.x, q.y, q.z, q.w])
def to_blender(q): return np.concatenate([q[..., :1], -q[..., 2:3], q[..., 1:2], q[..., 3:]], -1)      # the same turn, in Blender's axes
def from_blender(q): return np.concatenate([q[..., :1], q[..., 2:3], -q[..., 1:2], q[..., 3:]], -1)
ob = armature(); R0 = np.stack([q_b(ob.data.bones[n].matrix_local.to_3x3()) for n in rig.names])
def rest(k): return R0[k] if rig.par[k] < 0 else mul(inv(R0[rig.par[k]]), R0[k])

def write_action(name, L, H):
    W, _ = rig.fk(L, H); D = to_blender(mul(W, np.broadcast_to(inv(rig.W0), W.shape))); M = mul(D, np.broadcast_to(R0, D.shape)); act = bpy.data.actions.new(name); act.use_fake_user = True
    slot = act.slots.new('OBJECT', 'player'); bag = act.layers.new('moves').strips.new(type='KEYFRAME').channelbag(slot, ensure=True); fr = np.arange(len(L), dtype=float)
    def curve(path, i, v): c = bag.fcurves.new(path, index=i); c.keyframe_points.add(len(v)); c.keyframe_points.foreach_set('co', np.stack([fr, v], 1).ravel()); c.keyframe_points.foreach_set('interpolation', [1]*len(v)); c.update()
    for k, n in enumerate(rig.names):
        p = rig.par[k]; b = mul(np.broadcast_to(inv(rest(k)), M[:, k].shape), M[:, k] if p < 0 else mul(inv(M[:, p]), M[:, k])); b = steady(b[:, None])[:, 0]
        for i, c in enumerate((3, 0, 1, 2)): curve(f'pose.bones["{n}"].rotation_quaternion', i, b[:, c])
    off = rot(np.broadcast_to(inv(R0[0]), (len(H), 4)), (H - rig.p0[0]) @ cm.T)
    for i in range(3): curve('pose.bones["Hips"].location', i, off[:, i])
    return act
def read_action(act, n):
    val = {}
    for c in act.layers[0].strips[0].channelbags[0].fcurves: val[(c.data_path, c.array_index)] = np.array([c.evaluate(f) for f in range(n)])
    M = []
    for k, b in enumerate(rig.names): q = np.stack([val[(f'pose.bones["{b}"].rotation_quaternion', i)] for i in (1, 2, 3, 0)], -1); m = mul(np.broadcast_to(rest(k), q.shape), unit(q)); M.append(m if rig.par[k] < 0 else mul(M[rig.par[k]], m))
    M = np.stack(M, 1); W = mul(from_blender(mul(M, np.broadcast_to(inv(R0), M.shape))), np.broadcast_to(rig.W0, M.shape)); loc = np.stack([val[('pose.bones["Hips"].location', i)] for i in range(3)], -1)
    return rig.local(W), rot(np.broadcast_to(R0[0], (n, 4)), loc) @ cm + rig.p0[0]

def thin(q, tol=.35):
    """The fewest keys that keep a bone within `tol` degrees of its path."""
    n = len(q); keep = {0, n - 1}; todo = [(0, n - 1)]
    if deg(q, q[:1]).max() < tol/2: return [0]
    while todo:
        a, b = todo.pop()
        if b - a < 2: continue
        k = np.arange(a, b + 1); e = deg(slerp(np.broadcast_to(q[a], (len(k), 4)), np.broadcast_to(q[b], (len(k), 4)), (k - a)/(b - a)), q[k]); j = int(e.argmax())
        if e[j] > tol: keep.add(a + j); todo += [(a, a + j), (a + j, b)]
    return sorted(keep)
def thin_line(p, tol=.0012):
    """The same for the hips' path: straight between keys within `tol` metres."""
    n = len(p); keep = {0, n - 1}; todo = [(0, n - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2: continue
        k = np.arange(a, b + 1); t = ((k - a)/(b - a))[:, None]; e = np.linalg.norm(p[a]*(1 - t) + p[b]*t - p[k], axis=1); j = int(e.argmax())
        if e[j] > tol: keep.add(a + j); todo += [(a, a + j), (a + j, b)]
    return sorted(keep)
def keyed(c, r, L, H, tol):
    """The game's form of a clip: the fewest keys per bone."""
    keys = {}; hk = thin_line(H)
    for bn in r['bones']:
        q = L[:, rig.i[bn]]; k = thin(q, tol); q = q[k]*np.where(q[k][:, 3:] < 0, -1, 1); keys[bn] = [k, np.round(q[:, :3]*32767).astype(int).ravel().tolist()]
    return dict(sec=c['dur'], n=len(L), loop=r['loop'], hips=[hk, np.round((H[hk] - rig.p0[0])*1e4).astype(int).ravel().tolist()], keys=keys)
old = {}
if '--read' in A:
    with bpy.data.libraries.load(opt('--read')) as (src, dst): dst.actions = [a for a in src.actions if not a.endswith('.before')]
    old = {a.name: a for a in dst.actions}
out, report, left = {}, {}, {}
def todo():
    """Every clip, then its further versions ("<clip>~2"): the same clip with other words from packs.json."""
    for name, was in pk.get('from', {}).items():                                           # this clip is made again out of another one (the reason is in packs.json): its own length and place, the other's movement
        if name in d['clips'] and was in d['clips'] and abs(d['clips'][name]['dur'] - d['clips'][was]['dur']) < .01: d['clips'][name] = {**d['clips'][was], 'suite': d['clips'][name]['suite']}
    for name, c in list(d['clips'].items()):
        base = pk.get('shape', {}).get(name.split('@')[0]); yield name, c, base
        if '~' in name or '@' in name: continue
        for i, v in enumerate(pk.get('versions', {}).get(name, [])): d['clips'][f'{name}~{i + 2}'] = c; yield f'{name}~{i + 2}', c, {**(base or {}), **v}
arms = '--shoulder' in A; drawn = '--arms' in A; own = pk['shoulder'] if arms else pk['arms'] if drawn else None
for name, c, spec in todo():
    if not only.search(name) or name in pk['keep'] or own is not None and name not in own: continue
    if own is not None:
        r = shoulders(c, rig, own[name]) if arms else arms_again(c, rig, own[name]); act = old.get(name) or write_action(name, r['L'], r['H']); write_action(name + '.before', steady(np.array(c['q']).reshape(len(c['q']), -1, 4)), np.array(c['h'])); L, H = read_action(act, len(r['L']))
        out[name] = keyed(c, r, steady(L), H, .2); report[name] = r['note']; c['suite'] = 'shoulder' if arms else 'arms'; print(' ', name, r['note']); continue
    air, ex = bool(re.search(pk['air'], name)), c['suite'] == 'exercise'                 # an exercise keeps its arms as they are: how far they fold is the exercise
    r = clean(c, rig, air, elbows=not ex, spec=spec, demo=ex); b, a = r['before'], r['after']; why = [w for w in worse(b, a, not air) if not (spec and w == 'snap')]
    for feet, say in (('flat', 'feet flat, not held'), (False, 'feet as they were')) if why else ():
        r = clean(c, rig, air, feet=feet, elbows=not ex, spec=spec, demo=ex); no = [w for w in worse(b, r['after'], not air) if not (w == 'slide' and feet == 'flat' and r['after']['slide'] < b['slide'] + 2.5) and not (spec and w == 'snap')]    # the game carries the body through these: the clip alone cannot say how far a foot slides
        left[name] = (say if not no else 'left as it is') + ': ' + ', '.join(why if not no else no)
        if not no: break
    if why and no: continue
    if ex and r['note'].get('lying') and not b['pops']: continue                               # a body on its hands keeps its feet as they were: nothing to gain, so today's clip stays
    if '~' in name and '@' not in name and name[:-1] + str(int(name[-1]) - 1) not in out and name[-1] != '2': left[name] = 'left out: the version before it was left out'; continue
    better = b['pops'] > 0 or not r['note'].get('lying') and (b['under'] > 2 or b['slide'] > 3) or (b['elbow'] < 50 or b['chest'] > 1.5) and not ex
    if not better and not spec and '--all' not in A: continue
    act = old.get(name) or write_action(name, r['L'], r['H']); L, H = read_action(act, len(r['L']))
    if '--blend' in A: write_action(name + '.before', steady(np.array(c['q']).reshape(len(c['q']), -1, 4)), np.array(c['h']))
    if not '--blend' in A and name not in old: bpy.data.actions.remove(act)
    out[name] = keyed(c, r, steady(L), H, .6 if ex else .35); report[name] = dict(before=b, after=check(L, H, rig, r['loop'], r['air'], r['free']), loop=r['loop'], air=r['air'], **r['note'])
rest_pose = dict(bones=rig.names, parent=rig.par, q=[[round(x, 6) for x in q] for q in rig.q0.tolist()], p=[[round(x, 5) for x in p] for p in rig.p0.tolist()])
os.makedirs(opt('--out'), exist_ok=True)
for suite in ['shoulder' if arms else 'arms'] if own is not None else sorted({d['clips'][n]['suite'] for n in d['clips'] if only.search(n)}):       # one file a suite; the clips of other bakes in it stay
    if suite == 'exercise':                                                                # a file an exercise: the demo screen shows one at a time
        os.makedirs(os.path.join(opt('--out'), suite), exist_ok=True)
        for n, v in out.items():
            if d['clips'][n]['suite'] == suite: json.dump(dict(rest=rest_pose, clips={n: v}), open(os.path.join(opt('--out'), suite, n + '.json'), 'w'), separators=(',', ':'))
        json.dump(sorted(f[:-5] for f in os.listdir(os.path.join(opt('--out'), suite)) if f.endswith('.json') and f != 'index.json'), open(os.path.join(opt('--out'), suite, 'index.json'), 'w'), separators=(',', ':')); continue
    f = os.path.join(opt('--out'), suite + '.json'); have = json.load(open(f))['clips'] if os.path.exists(f) else {}
    for n in d['clips']:
        if d['clips'][n]['suite'] == suite and only.search(n): have.pop(n, None)
    have.update({n: v for n, v in out.items() if d['clips'][n]['suite'] == suite})
    if have: json.dump(dict(rest=rest_pose, clips={n: have[n] for n in sorted(have)}), open(f, 'w'), separators=(',', ':'))
if '--report' in A: json.dump(report, open(opt('--report'), 'w'), default=float)
if '--blend' in A: bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(opt('--blend')), compress=True)
for n, w in left.items(): print(f'  {n}: {w}')
if own is not None: print(len(out), 'clips: only the', 'elbows of the named arms' if arms else 'named arms'); sys.exit(0)
B, F = [x['before'] for x in report.values()], [x['after'] for x in report.values()]; tot = lambda k, over: f"{sum(x[k] > over for x in B)} -> {sum(x[k] > over for x in F)}"
print(f"{len(out)} clips cleaned of {len(d['clips'])}. With a hard pop {tot('pops', 0)}, a foot over 2 cm in the floor {tot('under', 2)}, a foot sliding over 3 cm a frame {tot('slide', 3)}, an arm over 1.5 cm into the chest {tot('chest', 1.5)}, an elbow folded under 50 degrees {sum(x['elbow'] < 50 for x in B)} -> {sum(x['elbow'] < 50 for x in F)}")
