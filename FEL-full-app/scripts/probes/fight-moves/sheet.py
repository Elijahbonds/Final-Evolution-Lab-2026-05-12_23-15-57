"""sheet.py <film out dir> <side,side,...> <take...>: per take one strip (a row per side and camera, ten frames) and one mp4 (sides beside each other, game camera over side view)."""
import glob, subprocess, sys
from PIL import Image, ImageDraw
D, sides, takes = sys.argv[1], sys.argv[2].split(','), sys.argv[3:]
W, H = 288, 162
for t in takes:
    rows = []
    for cam in ('game', 'side'):
        for s in sides:
            fs = sorted(glob.glob(f'{D}/fr/{t}-{s}-{cam}-*.jpg'))
            if fs: rows.append((f'{s} - {cam}', [fs[round(i * (len(fs) - 1) / 9)] for i in range(10)]))
    if not rows: print('no frames', t); continue
    out = Image.new('RGB', (10 * (W + 2), len(rows) * (H + 2)))
    for y, (label, fs) in enumerate(rows):
        for x, f in enumerate(fs): out.paste(Image.open(f).resize((W, H)), (x * (W + 2), y * (H + 2)))
        d = ImageDraw.Draw(out); d.rectangle((0, y * (H + 2), 130, y * (H + 2) + 14), fill='black'); d.text((4, y * (H + 2) + 1), label, fill='white')
    out.save(f'{D}/{t}.jpg', quality=82)
    n = len(sides); ins = []
    for cam in ('game', 'side'):
        for s in sides: ins += ['-framerate', '15', '-i', f'{D}/fr/{t}-{s}-{cam}-%03d.jpg']
    g = ''.join(f'[{i}]' for i in range(n)) + f'hstack={n}[a];' + ''.join(f'[{i + n}]' for i in range(n)) + f'hstack={n}[b];[a][b]vstack'
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', *ins, '-filter_complex', g, '-c:v', 'libx264', '-crf', '24', '-pix_fmt', 'yuv420p', f'{D}/{t}.mp4'], check=False)
    print('ok', t)
