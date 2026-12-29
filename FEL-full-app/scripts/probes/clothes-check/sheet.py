# clothes-check: run.sh's pictures on one sheet, a row a mode, and its numbers against the rules. python3 sheet.py <OUT of run.sh> ; exit 1 when a rule fails
import glob, json, os, re, sys
from PIL import Image, ImageDraw, ImageFont
OUT = sys.argv[1]
MAX_SHARE, MIN_POINTS, MIN_ARM, MAX_INSIDE = 0.02, 8, 12, 0.01   # of the skin that lies next to cloth, and at least so many points. assumption: from the T-shirt fault of 2026-12-29 and the same modes without it. MAX_INSIDE: of the shirt and shorts that are seen, the share that is their inside (a hole); holds.py's own line for a torn garment
W, H, LAB = 150, 250, 22
runs, modes, bad, rows = {}, [], [], []
for f in sorted(glob.glob(OUT + '/*.log'), key=os.path.getmtime):
    m = re.match(r'([a-z0-9]+)-(.+)-(portrait|landscape|desktop)\.log$', os.path.basename(f))
    if not m: continue
    who, mode, view = m.groups(); text = open(f, errors='replace').read(); s = re.search(r' said (\{.*\})', text)
    runs[who, mode, view] = json.loads(s[1]) if s else {'failed': (re.findall(r'FAILED.*', text) or ['no answer'])[-1][:160]}
    sex = 'female' if who.endswith('0') else 'male'; runs[who, mode, view]['body'] = bool(re.search(r'fel-kit-' + sex + r'(\.|\b)', text))   # the file of the body that was asked for was read
    if mode not in modes: modes.append(mode)
modes.sort(); whos = sorted({k[0] for k in runs}); views = [v for v in ('portrait', 'landscape', 'desktop') if any(k[2] == v for k in runs)]
def pic(who, mode, view, kind):
    p = f'{OUT}/{who}-{mode}-{view}-{kind}-game.jpg'
    if not os.path.exists(p): return None
    im = Image.open(p).convert('RGB'); w, h = im.size
    if w * H > h * W: c = int(h * W / H); im = im.crop(((w - c) // 2, 0, (w + c) // 2, h))
    else: c = int(w * H / W); im = im.crop((0, (h - c) // 2, w, (h + c) // 2))
    return im.resize((W, H))
cols = [(w, v, k) for w in whos for v in views for k in ('fullalone_0-hero', 'fullalone_180-hero', 'waist_20-rival')]
sheet = Image.new('RGB', (110 + len(cols) * (W + 2), 40 + len(modes) * (H + LAB + 4)), '#181a1f'); d = ImageDraw.Draw(sheet); font = ImageFont.load_default(size=13)
for i, (w, v, k) in enumerate(cols): d.text((112 + i * (W + 2), 8), f"{'her' if w.endswith('0') else 'him'} {'phone' if v != 'desktop' else 'computer'}\n{'front' if '_0-' in k else 'back' if '180' in k else 'the nearest other'}", fill='white', font=ImageFont.load_default(size=12))
for r, mode in enumerate(modes):
    y = 40 + r * (H + LAB + 4); d.text((4, y + 4), mode.replace('_', '\n'), fill='white', font=font)
    for i, (w, v, k) in enumerate(cols):
        x = 112 + i * (W + 2); im = pic(w, mode, v, k); q = runs.get((w, mode, v)) or {}
        if im: sheet.paste(im, (x, y))
        else: d.text((x + 8, y + H // 2), 'no picture', fill='#888', font=font)
        if '180' in k: continue
        n = q.get('hero' if 'hero' in k else 'other') or {}; red = (n.get('seenShare', n.get('share', 0)) > MAX_SHARE and n.get('seen', n.get('through', 0)) >= MIN_POINTS) or n.get('armGone', 0) > MIN_ARM or n.get('inside', 0) > MAX_INSIDE
        if 'hero' in k and q.get('body') is False and not q.get('failed'): q['failed'] = 'another body than the one asked for'
        note = 'FAILED' if q.get('failed') else f"skin through {n['share'] * 100:.1f}% {n['worstMm']}mm" if 'share' in n else 'no clothes read'
        if n.get('through') and 'seen' in n: note += f", seen {n['seen']} of {n['through']}"
        if n.get('armGone'): note += f", arm -{n['armGone']}"
        if n.get('inside', 0) > 0.001: note += f", in {n['inside'] * 100:.1f}%"
        d.text((x + 2, y + H + 3), note, fill='#ff5555' if red or q.get('failed') else '#9fd39f' if 'share' in n else '#888', font=font)
        rows.append((mode, w, v, 'player' if 'hero' in k else 'other', note, n.get('where', ''), n.get('wears', ''))); 
        if red or q.get('failed'): bad.append(rows[-1] + (q.get('failed', ''),))
sheet.save(OUT + '/sheet.jpg', quality=88)
for q in rows: print(*q, sep=' | ')
print(f'\n{len(modes)} modes, {len(runs)} runs, {len(bad)} over a rule or failed; {OUT}/sheet.jpg'); [print('RED', *b, sep=' | ') for b in bad]
sys.exit(1 if bad else 0)
