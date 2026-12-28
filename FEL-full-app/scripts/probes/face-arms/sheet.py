# face-arms: ./bench.mts pictures side by side.  python3 sheet.py <out.jpg> <width> <title> -- <row label>=<img>,<img>,... ...
# (each picture is cut to its middle square if CROP=x0,y0,x1,y1 in shares is set)
import os, sys
from PIL import Image, ImageDraw, ImageFont
out, W, title = sys.argv[1], int(sys.argv[2]), sys.argv[3]; rows = [a.split('=', 1) for a in sys.argv[5:]]; crop = [float(x) for x in os.environ.get('CROP', '0,0,1,1').split(',')]
try: font = lambda s: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', s); font(10)
except OSError: font = lambda s: ImageFont.load_default()
def load(f):
    if not os.path.exists(f): return None
    im = Image.open(f).convert('RGB'); w, h = im.size; im = im.crop((int(crop[0] * w), int(crop[1] * h), int(crop[2] * w), int(crop[3] * h))); return im.resize((W, round(im.height * W / im.width)), Image.LANCZOS)
grid = [(l, [load(f) for f in fs.split(',')]) for l, fs in rows]; H = next(i.height for _, r in grid for i in r if i); n = max(len(r) for _, r in grid); L = 120
o = Image.new('RGB', (L + n * (W + 4), 34 + len(grid) * (H + 4)), 'white'); d = ImageDraw.Draw(o); d.text((8, 8), title, fill='black', font=font(16))
for i, (l, r) in enumerate(grid):
    y = 34 + i * (H + 4); [d.text((6, y + 8 + 18 * k), s, fill='black', font=font(14)) for k, s in enumerate(l.split('|'))]
    for k, im in enumerate(r):
        if im: o.paste(im, (L + k * (W + 4), y))
        else: d.text((L + k * (W + 4) + 8, y + 8), 'no picture', fill='red', font=font(14))
o.save(out, quality=91); print(out, o.size)
