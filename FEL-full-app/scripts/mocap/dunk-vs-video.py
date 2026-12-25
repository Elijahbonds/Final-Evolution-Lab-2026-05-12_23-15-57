"""lane/motion-bar: REAL FOOTAGE BESIDE THE GAME. Takes a video of you (or a few stills), pulls the pictures at take-off, wind-up, top, slam and landing, and lays our dunk beside
each one from the same camera angle. Everything stays on this machine; it will not write inside a git folder, so your pictures cannot be committed by mistake.

  1. see the frames, numbered with their seconds:   python3 dunk-vs-video.py sheet <video> <out folder> [--from 2 --to 5]
  2. lay the dunk beside them:                       python3 dunk-vs-video.py lay <video or stills folder> <out folder> --body <raw-take folder> --dunk <raw:piece or film .json>
         --at off=2.10,wind=2.42,top=2.55,slam=2.66,land=3.0          seconds in the video (stills: file names, off=IMG_1.jpg,...)
         --view 60 --tilt -10                                         where the camera stood: 0 in front of you, 90 at your left side, -90 at your right; tilt below 0 = low, looking up
     or let it work the angle out, from where you see yourself in each picture (pixels; any four or more parts):
         --points "top:Head=512,220;Hips=530,410;RightHand=560,120;LeftFoot=500,600;RightFoot=590,590 | off:..."
     Parts: Head Neck Hips LeftHand RightHand LeftForeArm RightForeArm LeftLeg RightLeg (the knees) LeftFoot RightFoot. Left is YOUR left.
Needs numpy, Pillow, ffmpeg. How-to with an example: docs/DUNK-COMPARE.md."""
import sys, os, json, subprocess, argparse, importlib.util
import numpy as np
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); sp = importlib.util.spec_from_file_location('dc', HERE + '/dunk-compare.py'); dc = importlib.util.module_from_spec(sp); sp.loader.exec_module(dc); from dunk_track import *
NAMES = dict(off='take-off', wind='wind-up', top='top', slam='slam', land='landing')
def outside_git(p):
    os.makedirs(p, exist_ok=True)
    if subprocess.run(['git', '-C', p, 'rev-parse', '--show-toplevel'], capture_output=True).returncode == 0: sys.exit(f'{p} is inside a git folder. Your pictures must not be committed: choose a folder outside the project.')
def grab(video, t, out): subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', str(t), '-i', video, '-frames:v', '1', out], check=True); return Image.open(out).convert('RGB')
def fit(sets):
    """The one camera (view, tilt, roll) that puts the body's parts where you marked them; size and place are free in every picture. sets: [(points n×3, pixels n×2)]."""
    def score(v, t, r):
        R, U, _ = dc.axes(v, t, r); e = 0; n = 0; at = []
        for X, Y in sets:
            a = np.stack([X @ R, -(X @ U)], 1); ac, yc = a - a.mean(0), Y - Y.mean(0); k = max(1e-6, (ac*yc).sum()/(ac**2).sum()); e += ((ac*k - yc)**2).sum()/max(1e-9, (yc**2).sum()); at.append((k, *(Y.mean(0) - a.mean(0)*k)))
        return e/len(sets), at
    best = min(((score(v, t, 0)[0], v, t, 0.) for v in range(-180, 180, 6) for t in range(-40, 41, 8)), key=lambda x: x[0]); step = 4.
    while step > .2:
        near = [(score(best[1] + a*step, best[2] + b*step, best[3] + c*step)[0], best[1] + a*step, best[2] + b*step, best[3] + c*step) for a in (-1, 0, 1) for b in (-1, 0, 1) for c in (-1, 0, 1)]; m = min(near, key=lambda x: x[0]); best, step = (m, step) if m[0] < best[0] - 1e-9 else (best, step/2)
    return best, score(*best[1:])[1]
if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('do', choices=['sheet', 'lay']); ap.add_argument('src'); ap.add_argument('out'); ap.add_argument('--from', dest='a', type=float, default=0); ap.add_argument('--to', dest='b', type=float); ap.add_argument('--body'); ap.add_argument('--dunk'); ap.add_argument('--at'); ap.add_argument('--view', type=float); ap.add_argument('--tilt', type=float, default=0); ap.add_argument('--points'); o = ap.parse_args(); outside_git(o.out)
    if o.do == 'sheet':
        long = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', o.src], capture_output=True, text=True).stdout or 0); b = min(o.b or long, long - .02); T = np.linspace(o.a, b, 40); C = []
        for i, t in enumerate(T): im = grab(o.src, round(t, 3), o.out + '/_f.jpg'); im.thumbnail((300, 300)); ImageDraw.Draw(im).text((6, 4), f'{t:.2f} s', font=dc.font(22), fill=(255, 220, 90), stroke_width=2, stroke_fill=(0, 0, 0)); C.append(im)
        w, h = C[0].size; W = Image.new('RGB', (w*8, h*5))
        for i, c in enumerate(C): W.paste(c, (i % 8*w, i//8*h))
        W.save(o.out + '/sheet.jpg'); print(o.out + '/sheet.jpg'); sys.exit()
    body = Body(o.body); t = raw(body, o.body, o.dunk[4:]) if o.dunk.startswith('raw:') else film(body, o.dunk); t.measure(); at = dict(x.split('=') for x in o.at.split(',')); still = os.path.isdir(o.src); pics = {k: Image.open(os.path.join(o.src, v)).convert('RGB') if still else grab(o.src, v, f'{o.out}/{k}.jpg') for k, v in at.items()}
    view, tilt, roll, place = o.view or 0., o.tilt, 0., {}
    if o.points:
        marks = {p.split(':')[0].strip(): {q.split('=')[0].strip(): [float(x) for x in q.split('=')[1].split(',')] for q in p.split(':', 1)[1].split(';')} for p in o.points.split('|')}; sets = [(np.array([t.p(n)[getattr(t, k)] - t.P[getattr(t, k), 0] for n in m]), np.array(list(m.values()))) for k, m in marks.items()]; (e, view, tilt, roll), ats = fit(sets); place = dict(zip(marks, ats)); print(f'camera: view {(view + 180) % 360 - 180:.0f}, tilt {tilt:.0f}, roll {roll:.0f} degrees; your marks and our body differ by {np.sqrt(e)*100:.0f}% of the body\'s size (that is pose, not camera)')
    S = 460; W = Image.new('RGB', (S*len(pics), S*2 + 30), (12, 12, 12)); d = ImageDraw.Draw(W)
    for i, (k, im) in enumerate(pics.items()):
        f = getattr(t, k); z = S/max(im.size); q = im.resize((round(im.width*z), round(im.height*z))); ox, oy = (S - q.width)//2, (S - q.height)//2; W.paste(q, (i*S + ox, 30)); d.text((i*S + 8, 4), NAMES.get(k, k), font=dc.font(18), fill=(255, 220, 90))
        fitted = (place[k][0]*z, place[k][1]*z + ox, place[k][2]*z + oy) if k in place else (S*.24, S/2, S*.5); W.paste(dc.draw(body, t.Q[f], t.P[f], view, S, ball=t.ball[f] if t.ball is not None else None, tilt=tilt, roll=roll, at=fitted), (i*S, S + 30))
    d.text((8, S + 34), 'OURS, same angle', font=dc.font(18), fill=(255, 170, 90)); W.save(o.out + '/beside.jpg', quality=88); print(o.out + '/beside.jpg')
