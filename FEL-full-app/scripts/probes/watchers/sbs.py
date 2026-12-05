# watchers — side-by-side (left = before, right = after) and strip sheets for the lane report. Pillow only (already on the box).
#   python3 -I scripts/probes/watchers/sbs.py sbs <before.jpg> <after.jpg> <out.jpg> [title]
#   python3 -I scripts/probes/watchers/sbs.py strip <out.jpg> <title> <img1> <img2> ...
import sys
from PIL import Image, ImageDraw, ImageFont

def font(n):
    for f in ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf']:
        try: return ImageFont.truetype(f, n)
        except OSError: pass
    return ImageFont.load_default()

def fit(im, h):
    return im.resize((max(1, round(im.width * h / im.height)), h)) if im.height != h else im

def label(d, xy, text, f):
    x, y = xy
    b = d.textbbox((x, y), text, font=f)
    d.rectangle((b[0] - 6, b[1] - 4, b[2] + 6, b[3] + 4), fill=(0, 0, 0))
    d.text((x, y), text, fill=(255, 255, 255), font=f)

def sbs(a, b, out, title=''):
    A, B = Image.open(a).convert('RGB'), Image.open(b).convert('RGB')
    h = min(A.height, B.height, 1100)
    A, B = fit(A, h), fit(B, h)
    top = 48 if title else 0
    im = Image.new('RGB', (A.width + B.width + 12, h + top), (24, 24, 24))
    im.paste(A, (0, top)); im.paste(B, (A.width + 12, top))
    d = ImageDraw.Draw(im); f = font(max(16, h // 30))
    if title: d.text((10, 10), title, fill=(255, 255, 255), font=font(24))
    label(d, (12, top + 10), 'BEFORE' if A.width < 900 else 'BEFORE (art.courtWatchers 0)', f)
    label(d, (A.width + 24, top + 10), 'AFTER' if A.width < 900 else 'AFTER (watchers on)', f)
    im.save(out, quality=88)

def strip(out, title, imgs):
    ims = [Image.open(p).convert('RGB') for p in imgs]
    h = min(min(i.height for i in ims), 560)
    ims = [fit(i, h) for i in ims]
    cols = 3 if len(ims) > 3 else len(ims)
    rows = (len(ims) + cols - 1) // cols
    w = max(i.width for i in ims)
    sheet = Image.new('RGB', (cols * w + (cols - 1) * 8, rows * h + (rows - 1) * 8 + 48), (24, 24, 24))
    d = ImageDraw.Draw(sheet); d.text((10, 10), title, fill=(255, 255, 255), font=font(24))
    for k, i in enumerate(ims):
        x, y = (k % cols) * (w + 8), 48 + (k // cols) * (h + 8)
        sheet.paste(i, (x, y)); label(d, (x + 10, y + 10), f'{k + 1}', font(22))
    sheet.save(out, quality=88)

if __name__ == '__main__':
    if sys.argv[1] == 'sbs': sbs(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5] if len(sys.argv) > 5 else '')
    else: strip(sys.argv[2], sys.argv[3], sys.argv[4:])
