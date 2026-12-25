"""lane/motion-bar: THE TAKE AND THE GAME, SIDE BY SIDE. The owner's own capture, untouched, beside the dunk the game plays, lined up at take-off and at the
hand's highest point: strips from the side and the front, one video, and what the cut changed in numbers. How to run it: docs/DUNK-COMPARE.md.
    python3 dunk-compare.py <folder of raw-take.mts> <out name> "<raw piece>=<film-ext .json>:<label>" ...  [--no-video]
Needs numpy, Pillow and ffmpeg. Nothing leaves the machine."""
import sys, os, json, subprocess, shutil
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from dunk_track import *
font = lambda z: next((ImageFont.truetype(p, z) for p in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/System/Library/Fonts/Supplemental/Arial Bold.ttf') if os.path.exists(p)), ImageFont.load_default())
def colour(n):
    n = n.lower()
    for k, c in (('top', (235, 235, 240)), ('short', (50, 75, 145)), ('shoe', (215, 65, 45)), ('hair', (45, 32, 26)), ('eyes', (240, 240, 240))):
        if k in n and not n.startswith('body'): return c
    return (150, 100, 72)
def axes(view, tilt=0., roll=0.):
    """A camera's right, up and towards-it. view: degrees round the body (0 front, 90 its left side). tilt: how far it is over the body (+) or under it (-)."""
    a, b, c = np.radians([view, tilt, roll]); right = np.array([np.cos(a), 0, -np.sin(a)]); to = np.array([np.sin(a)*np.cos(b), np.sin(b), np.cos(a)*np.cos(b)]); up = np.cross(to, right); return right*np.cos(c) + up*np.sin(c), up*np.cos(c) - right*np.sin(c), to
def draw(body, Q, P, view, S=260, H=4.25, ball=None, rim=3.05, tilt=0., roll=0., at=None):
    """One picture of one body. at: (pixels a metre, x and y of the hips in the picture) when the picture must fit another one (dunk-vs-video.py); else the floor is at the bottom."""
    im = np.full((S, S, 3), 26.); zb = np.full((S, S), 1e9); right, up, to = axes(view, tilt, roll); k, cx, cy = at or (S/H, S/2, 0); mid = P[0] if at else np.array([P[0, 0], 0, P[0, 2]])
    if not at: cy = S - .15*k; gy, ry = int(cy), int(cy - rim*k); im[gy:] = 48; im[ry:ry + 2] = (150, 80, 30)
    for n, ix, v in body.skin(Q, P):
        d = v - mid; X, Y, Z = cx + d @ right*k, cy - d @ up*k, -(d @ to); A, B, C = ix.T; nr = unit(np.cross(v[B] - v[A], v[C] - v[A])); sh = .35 + .65*np.abs(nr @ unit(to*.6 + right*.3 + np.array([0, .75, 0]))); c = np.array(colour(n), float)
        ext = np.maximum(np.ptp(np.stack([X[A], X[B], X[C]]), 0), np.ptp(np.stack([Y[A], Y[B], Y[C]]), 0)); q = np.clip(np.ceil(ext*1.3).astype(int), 1, 40)
        for m in np.unique(q):
            t = np.where(q == m)[0]; g = np.array([(i/m, j/m) for i in range(m + 1) for j in range(m + 1 - i)]); u, w = g[:, 0, None], g[:, 1, None]; r = 1 - u - w; mix = lambda V: (V[A[t]]*r + V[B[t]]*u + V[C[t]]*w).ravel()
            px, py, pz = mix(X).astype(int), mix(Y).astype(int), mix(Z); tt = np.tile(t, len(g)); ok = (px >= 0) & (px < S) & (py >= 0) & (py < S); px, py, pz, tt = px[ok], py[ok], pz[ok], tt[ok]; o = np.argsort(-pz); px, py, pz, tt = px[o], py[o], pz[o], tt[o]; near = pz < zb[py, px]; px, py, pz, tt = px[near], py[near], pz[near], tt[near]; zb[py, px] = pz; im[py, px] = c*sh[tt][:, None]
    I = Image.fromarray(im.clip(0, 255).astype(np.uint8))
    if ball is not None and np.isfinite(ball).all(): d = ball - mid; x, y, R = cx + d @ right*k, cy - d @ up*k, .12*k; ImageDraw.Draw(I).ellipse([x - R, y - R, x + R, y + R], outline=(255, 140, 50), width=2)
    return I
BODY = None; TR = {}
def boot(folder, pairs):
    global BODY; BODY = Body(folder)
    for r, f, _ in pairs: TR[r] = (raw(BODY, folder, r), film(BODY, f))
    for a, b in TR.values(): a.m, b.m = a.measure(), b.measure()
def cell(job): r, w, f, view, S = job; t = TR[r][w]; f = int(np.clip(f, 0, t.n - 1)); return draw(BODY, t.Q[f], t.P[f], view, S, ball=t.ball[f] if t.ball is not None else None)
MOMENTS = [('gather', 'dip'), ('take-off', 'off'), ('rising', None), ('wind-up', 'wind'), ('top', 'top'), ('slam', 'slam'), ('landing', 'land'), ('lowest', 'deep')]
def moment(t, k): return (t.off + t.top)//2 if k is None else getattr(t, k)
WORDS = [('wind_back_cm', 'hand behind the shoulder at the wind-up', 'cm'), ('wind_elbow', 'elbow at the wind-up', '°'), ('knee_gather', 'tightest knee before take-off', '°'), ('hip_gather', 'tightest hip before take-off', '°'), ('trail_foot_cm', 'higher foot against the hips, in the air', 'cm'), ('trail_knee', 'tightest knee in the air', '°'), ('lean_wind', 'body lean at the wind-up (forward +)', '°'), ('hand_over_hips_cm', 'hand over the hips at the top', 'cm'), ('hand_cm', 'hand over the floor at the top', 'cm'), ('hips_rise_cm', 'hips rise', 'cm'), ('off_to_top_s', 'take-off to the top', 's'), ('top_to_slam_s', 'top to the slam (the take has no ball: hand 25 cm down)', 's'), ('air_s', 'time in the air', 's')]
if __name__ == '__main__':
    A = [a for a in sys.argv[1:] if a != '--no-video']; folder, out = A[:2]; pairs = []
    for a in A[2:]: r, rest = a.split('=', 1); f, l = rest.rsplit(':', 1); pairs.append((r, f, l))
    boot(folder, pairs); pool = ProcessPoolExecutor(max(1, min(4, os.cpu_count() or 1)), initializer=boot, initargs=(folder, pairs)); S = 230; table = {}
    big = []
    for r, _, label in pairs:
        a, b = TR[r]; jobs = [(r, w, moment((a, b)[w], k), v, S) for v in (90, 0) for w in (0, 1) for _, k in MOMENTS]; C = list(pool.map(cell, jobs, chunksize=4)); W = Image.new('RGB', (S*len(MOMENTS) + 90, S*4 + 34), (12, 12, 12)); d = ImageDraw.Draw(W); d.text((8, 6), label, font=font(20), fill=(255, 255, 255))
        for i, c in enumerate(C): W.paste(c, (90 + i % 8*S, 34 + i//8*S))
        for j, (n, k) in enumerate(MOMENTS):
            for w in (0, 1): t = (a, b)[w]; d.text((96 + j*S, 38 + w*S), f'{n} {(moment(t, k) - t.off)/FPS:+.2f}s', font=font(13), fill=(255, 220, 90))
        for i, n in enumerate(('YOU\nside', 'GAME\nside', 'YOU\nfront', 'GAME\nfront')): d.text((8, 34 + i*S + S//2 - 20), n, font=font(18), fill=(120, 220, 255) if i % 2 == 0 else (255, 170, 90))
        big.append(W); table[label] = {k: [round(float(a.m[k]), 2), round(float(b.m[k]), 2)] for k, _, _ in WORDS}
    J = Image.new('RGB', (big[0].width, sum(b.height for b in big))); y = 0
    for b in big: J.paste(b, (0, y)); y += b.height
    J.save(out + '.jpg', quality=84); json.dump(table, open(out + '.json', 'w'), indent=1); print(out + '.jpg', J.size)
    print('| | ' + ' | '.join(l for _, _, l in pairs) + ' |\n|---|' + '---|'*len(pairs))
    for k, w, u in WORDS: print(f'| {w} | ' + ' | '.join(f'{table[l][k][0]:g} → {table[l][k][1]:g} {u}' for _, _, l in pairs) + ' |')
    for r, _, l in pairs: print('the take of', l, TR[r][0].trust())
    if '--no-video' in sys.argv: sys.exit()
    tmp = out + '.frames'; os.makedirs(tmp, exist_ok=True); n = 0; V = 400; R = 30
    for r, _, label in pairs:
        a, b = TR[r]
        for how, za, zb, t0, t1, rate in (('lined up at take-off, real speed', a.off, b.off, -36, max(a.land - a.off, b.land - b.off) + 24, 2), ("lined up at the hand's highest point, half speed", a.top, b.top, -30, 24, 1)):
            T = list(range(t0, t1, rate)); C = list(pool.map(cell, [(r, w, z + t, v, V) for t in T for v in (90, 0) for w, z in ((0, za), (1, zb))], chunksize=8))
            for i, t in enumerate(T):
                I = Image.new('RGB', (V*4, V + 44), (12, 12, 12)); d = ImageDraw.Draw(I)
                for j in range(4): I.paste(C[i*4 + j], (j*V, 44)); d.text((j*V + 10, 52), ('YOUR TAKE', 'THE GAME')[j % 2] + (', side', ', front')[j//2], font=font(18), fill=(120, 220, 255) if j % 2 == 0 else (255, 170, 90))
                d.text((10, 10), f'{label} · {how} · {t/FPS:+.2f} s', font=font(20), fill=(255, 255, 255)); I.save(f'{tmp}/{n:05d}.jpg', quality=90); n += 1
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(R), '-i', tmp + '/%05d.jpg', '-c:v', 'libx264', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out + '.mp4'], check=True); shutil.rmtree(tmp); print(out + '.mp4', round(n/R, 1), 's', os.path.getsize(out + '.mp4')//1024, 'KB')
