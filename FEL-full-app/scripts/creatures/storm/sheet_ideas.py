# The ideas sheet: each idea from the front, side, back and three-quarter, its black shape 120 px tall on a phone (beside a 1.8 m person), and one line.
#   sheet_ideas.py <out dir> <ideas module> [ids] [voxel m]
import sys, os, importlib, textwrap, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageDraw, ImageFont
import quick, look
from sdf import *
mod = importlib.import_module(sys.argv[2]); out = sys.argv[1]; ids = sys.argv[3].split(',') if len(sys.argv) > 3 else list(mod.IDEAS); h = float(sys.argv[4]) if len(sys.argv) > 4 else .02
font = lambda s, b=True: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf' % ('-Bold' if b else ''), s)
H = getattr(mod, 'HEIGHT', 3.2); W_, H_ = 440, 580; person = [('dark', *Part('p', 'dark').add(ELL, (0, 1.66, 0), (.1, .13, .11)).add(CAP, (0, .95, 0), (.15, .5, .19)).path([(-.18, 1.45, 0, .05), (-.27, 1.1, 0, .045), (-.25, .82, .05, .04)]).path([(.18, 1.45, 0, .05), (.27, 1.1, 0, .045), (.25, .82, .05, .04)]).path([(-.09, .95, 0, .09), (-.12, .5, .02, .06), (-.13, .05, 0, .05)]).path([(.09, .95, 0, .09), (.12, .5, .02, .06), (.13, .05, 0, .05)]).mesh(.03))]
def shape(P, px, eye):          # the black shape, px tall for H metres
    n = 700; m = quick.shot(P, np.array(eye) * 6, (0, H / 2, 0), n, n, np.degrees(2 * np.arctan(H * .75 / (np.linalg.norm(eye) * 6))), mask=True, ss=1); k = int(round(n * px / (n / 1.5)))
    return np.asarray(Image.fromarray((m * 255).astype(np.uint8)).resize((k, k), Image.LANCZOS)) / 255
rows = []
for i in ids:
    title, line = mod.WORDS[i]; P = quick.pack([(p.mat, *p.mesh(h * (.55 if p.mat in ('water', 'rim', 'white', 'eye', 'iron') else 1))) for p in mod.IDEAS[i]()]); V = P[0]; print(i, V.min(0).round(2), V.max(0).round(2), len(P[1]), flush=True)
    s = H / 3.2; ims = [quick.shot(P, np.array(at) * s, (0, H / 2, 0), W_, H_) for at in look.VIEWS.values()]
    fr = Image.new('RGB', (290, H_), (26, 28, 32)); d = ImageDraw.Draw(fr); d.rounded_rectangle((10, 8, 279, H_ - 8), 22, fill=(120, 116, 98)); d.rectangle((10, 260, 279, H_ - 40), fill=(150, 148, 146)); a = np.asarray(fr).astype(float).copy()
    for P2, eye, x in ((P, look.VIEWS['front'], 92), (P, look.VIEWS['three'], 208), (quick.pack(person), look.VIEWS['front'], 150)):
        m = shape(P2, 120, eye); y0 = 330 - m.shape[0] // 2 + 0; x0 = x - m.shape[1] // 2; yy = slice(y0, y0 + m.shape[0]); xs = slice(max(x0, 0), x0 + m.shape[1]); mm = m[:, xs.start - x0:][:, :a.shape[1] - xs.start]; q = a[yy, xs.start:xs.start + mm.shape[1]]; q *= (1 - mm[..., None])
    fr = Image.fromarray(a.astype(np.uint8)); d = ImageDraw.Draw(fr); d.text((28, 24), 'on a phone: 120 px tall' if H > 3 else f'on a phone: {H:g} m is 120 px', font=font(15), fill=(20, 20, 20)); d.text((28, 440), 'front, a 1.8 m person,\nthree-quarter', font=font(14, False), fill=(20, 20, 20))
    row = Image.new('RGB', (W_ * 4 + 290, H_ + 92), (238, 236, 230)); d = ImageDraw.Draw(row); d.text((18, 10), f'{i}. {title}', font=font(27), fill=(20, 24, 30)); d.text((18, 48), line, font=font(18, False), fill=(50, 54, 60))
    for k, im in enumerate(ims): row.paste(Image.fromarray(im), (k * W_, 92))
    row.paste(fr, (4 * W_, 92)); rows.append(row)
S = Image.new('RGB', (rows[0].width, sum(r.height for r in rows)))
y = 0
for r in rows: S.paste(r, (0, y)); y += r.height
S.save(os.path.join(out, sys.argv[2] + '.jpg'), quality=88)
