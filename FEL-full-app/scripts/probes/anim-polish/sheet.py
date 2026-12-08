#!/usr/bin/env python3
# lane/anim-polish: the evidence pictures from two polish-ext.mjs runs (STRIPS=1), LEFT = before (knobs 0), RIGHT = after (knobs 1).
#   python3 -I scripts/probes/anim-polish/sheet.py <before-strips-dir> <after-strips-dir> <out-dir> [--mp4]
# For each strip: a JPG sheet (one row per kept frame: before | after, cropped round the body that matters and enlarged), and with --mp4
# a short side-by-side clip of every frame of it. The two runs play the same game frame for frame (the parity proof), so row k on
# the left and on the right is the same frame.
import json, os, subprocess, sys, tempfile
from PIL import Image, ImageDraw

before, after, out = sys.argv[1], sys.argv[2], sys.argv[3]
mp4 = '--mp4' in sys.argv
os.makedirs(out, exist_ok=True)
MB, MA = json.load(open(os.path.join(before, 'meta.json'))), json.load(open(os.path.join(after, 'meta.json')))
# which body each strip is about (0 = the hero, 1 = the rival), the crop's half-size (px of the 960x540 frame), the rows kept
FOCUS = {'stop': (0, 120), 'cut': (0, 120), 'crossover': (0, 100), 'jumper': (0, 120), 'layup': (0, 150), 'defense': (0, 120)}
CELL = 300

def crop(path, at, half):
    im = Image.open(path).convert('RGB'); x, y = at
    y = y - half * 0.35   # the hips sit low in the box: more of the body above them
    box = (int(x - half), int(y - half), int(x + half), int(y + half))
    return im.crop(box).resize((CELL, CELL), Image.LANCZOS)

for name, frames in MB.items():
    if name not in MA: continue
    who, half = FOCUS.get(name, (0, 120))
    n = min(len(frames), len(MA[name]))
    pairs = []
    for i in range(n):
        fb, fa = frames[i], MA[name][i]
        at = fb['at'][who]   # the same frame: the same place on screen in both runs (the roots are identical)
        a = crop(os.path.join(before, f'{name}-{i:02d}.jpg'), at, half)
        b = crop(os.path.join(after, f'{name}-{i:02d}.jpg'), at, half)
        pairs.append((fb['f'], a, b))
    rows = pairs[::max(1, len(pairs) // 6)][:6]
    sheet = Image.new('RGB', (CELL * 2 + 30, len(rows) * (CELL + 6) + 40), (16, 16, 20))
    d = ImageDraw.Draw(sheet)
    d.text((10, 10), f'{name}: LEFT = before (polish 0)   RIGHT = after (polish 1)', fill=(235, 235, 235))
    for r, (f, a, b) in enumerate(rows):
        y = 40 + r * (CELL + 6)
        sheet.paste(a, (10, y)); sheet.paste(b, (20 + CELL, y))
        d.text((14, y + 4), f'frame {f}', fill=(255, 230, 120))
    sheet.save(os.path.join(out, f'{name}-before-after.jpg'), quality=88)
    if mp4:
        with tempfile.TemporaryDirectory() as td:
            for k, (f, a, b) in enumerate(pairs):
                im = Image.new('RGB', (CELL * 2 + 10, CELL), (16, 16, 20)); im.paste(a, (0, 0)); im.paste(b, (CELL + 10, 0))
                ImageDraw.Draw(im).text((6, 6), 'before', fill=(255, 230, 120)); ImageDraw.Draw(im).text((CELL + 16, 6), 'after', fill=(255, 230, 120))
                im.save(os.path.join(td, f'{k:03d}.png'))
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-framerate', '8', '-i', os.path.join(td, '%03d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', os.path.join(out, f'{name}-before-after.mp4')], check=True)
    print('wrote', name, len(rows), 'rows', len(pairs), 'frames')
