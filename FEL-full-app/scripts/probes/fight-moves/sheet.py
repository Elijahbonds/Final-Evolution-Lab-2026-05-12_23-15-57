"""sheet.py <film out dir> <side,side,...> <take...>: per take one strip (a row per side and camera, ten frames) and one mp4 (sides beside each other, game camera over side view)."""
import glob, os, subprocess, sys
from PIL import Image, ImageDraw
ZOOM = float(os.environ.get('ZOOM', '1'))   # the game camera's picture, cropped in on the fighters (1 = whole)
def cell(f, cam):
    im = Image.open(f)
    if cam == 'game' and ZOOM > 1:
        w, h = im.width / ZOOM, im.height / ZOOM; x, y = (im.width - w) / 2, min(im.height - h, im.height * float(os.environ.get('MID', '0.55')) - h / 2)
        im = im.crop((int(x), int(y), int(x + w), int(y + h)))
    return im.resize((W, H))
D, sides, takes = sys.argv[1], sys.argv[2].split(','), sys.argv[3:]
W, H = (int(v) for v in os.environ.get('CELL', '288x162').split('x'))   # CELL=150x270 for an upright phone
CAMS = os.environ.get('CAMS', 'game,side').split(',')
PER = int(os.environ.get('PER', '10'))   # pictures in a row
WRAP = int(os.environ.get('WRAP', '1'))   # rows of them for each side: 2 = twice as many pictures
for t in takes:
    rows = []
    for cam in CAMS:
        for s in sides:
            fs = sorted(glob.glob(f'{D}/fr/{t}-{s}-{cam}-*.jpg'))
            for w in range(WRAP if fs else 0): rows.append((cam, f'{s} - {cam}' if w == 0 else '', [fs[round((w * PER + i) * (len(fs) - 1) / (PER * WRAP - 1))] for i in range(PER)]))
    if not rows: print('no frames', t); continue
    out = Image.new('RGB', (PER * (W + 2), len(rows) * (H + 2)))
    for y, (cam, label, fs) in enumerate(rows):
        for x, f in enumerate(fs): out.paste(cell(f, cam), (x * (W + 2), y * (H + 2)))
        if not label: continue
        d = ImageDraw.Draw(out); d.rectangle((0, y * (H + 2), 130, y * (H + 2) + 14), fill='black'); d.text((4, y * (H + 2) + 1), label, fill='white')
    out.save(f'{D}/{t}.jpg', quality=82)
    n = len(sides); ins = []
    for cam in ('game', 'side'):
        for s in sides: ins += ['-framerate', '15', '-i', f'{D}/fr/{t}-{s}-{cam}-%03d.jpg']
    g = ''.join(f'[{i}]' for i in range(n)) + f'hstack={n}[a];' + ''.join(f'[{i + n}]' for i in range(n)) + f'hstack={n}[b];[a][b]vstack'
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', *ins, '-filter_complex', g, '-c:v', 'libx264', '-crf', '24', '-pix_fmt', 'yuv420p', f'{D}/{t}.mp4'], check=False)
    print('ok', t)
