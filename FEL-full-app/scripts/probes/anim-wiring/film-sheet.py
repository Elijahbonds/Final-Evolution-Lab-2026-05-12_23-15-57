# python3 film-sheet.py <out> <mode> [clip ...] : per film two rows, today over new, the same body at the same frames -> <out>/sheet-<mode>.jpg
import json, sys, os
from PIL import Image, ImageDraw, ImageFont
O, m, want = sys.argv[1], sys.argv[2], sys.argv[3:]
new = json.load(open(f"{O}/film-{m}-new.json"))["films"]; op = f"{O}/film-{m}-old.json"; old = json.load(open(op))["films"] if os.path.exists(op) else []
W, H = 200, 230; rows = []
F = ImageFont.load_default(size=13)
for i, n in enumerate(new):
    if want and n["clip"] not in want: continue
    if i < len(old): rows.append(("today", old[i], f"{O}/film-{m}-old"))
    rows.append(("new", n, f"{O}/film-{m}-new"))
cols = max((len(r[1]["pics"]) for r in rows), default=1)
im = Image.new("RGB", (W * cols, (H + 18) * len(rows)), (24, 26, 32)); dr = ImageDraw.Draw(im)
for r, (tag, f, d) in enumerate(rows):
    y = r * (H + 18); dr.text((4, y + 2), f"{tag.upper()}  {m}  {f['clip']}  {f['who']}  {f.get('banner','')}  playing: {', '.join(dict.fromkeys(f['on']))}", font=F, fill=(255, 170, 110) if tag == "today" else (140, 230, 160))
    for k, p in enumerate(f["pics"]):
        a = Image.open(f"{d}/{p}").convert("RGB"); h = a.height; w = int(h * W / H); x = (a.width - w) // 2; im.paste(a.crop((x, 0, x + w, h)).resize((W - 2, H)), (k * W, y + 18))
im.save(f"{O}/sheet-{m}.jpg", quality=80); print(f"{O}/sheet-{m}.jpg", im.size, os.path.getsize(f"{O}/sheet-{m}.jpg") // 1024, "KB")
for i, n in enumerate(new):
    if i < len(old) and n["at"] and old[i]["at"]: print(n["clip"], "same place" if max(abs(a - b) for p, q in zip(n["at"], old[i]["at"]) for a, b in zip(p, q)) < 0.02 else f"MOVED {n['at'][-1]} {old[i]['at'][-1]}")
