"""A contact sheet of every shot, for the reviewer.

    node tools/py.mjs tools/sheet.py

One page per twenty-four shots, each labelled with the chapter line it shows,
so a reviewer can see the whole cut list at a glance and say which line is
missing, repeated or wrong.
"""

import json
import os

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'out')
SHOTS = os.path.join(ROOT, 'shots')

COLS = 6
ROWS = 4
TW, TH = 480, 270

clock = json.load(open(os.path.join(OUT, 'clock.json'), encoding='utf-8'))
lines = [b for b in clock['lines'] if b['kind'] == 'line']

pages = []
for i in range(0, len(lines), COLS * ROWS):
    pages.append(lines[i:i + COLS * ROWS])

for p, page in enumerate(pages):
    sheet = Image.new('RGB', (COLS * TW, ROWS * TH), '#101014')
    draw = ImageDraw.Draw(sheet)
    for i, beat in enumerate(page):
        x = (i % COLS) * TW
        y = (i // COLS) * TH
        path = os.path.join(SHOTS, f"line{beat['n']:03d}.png")
        if os.path.exists(path):
            im = Image.open(path).convert('RGB').resize((TW - 4, TH - 4), Image.LANCZOS)
            sheet.paste(im, (x + 2, y + 2))
        else:
            draw.rectangle([x + 2, y + 2, x + TW - 2, y + TH - 2], outline='#a33', width=3)
        # the line number and its place on the clock
        tag = f"{beat['n']}  {beat['t0']:.1f}s"
        if beat['spoken']:
            tag += '  spoken'
        draw.rectangle([x + 2, y + TH - 22, x + 150, y + TH - 2], fill='#000000cc')
        draw.text((x + 8, y + TH - 20), tag, fill='#e6dcc6')
    path = os.path.join(OUT, f'sheet-{p + 1}.jpg')
    sheet.save(path, quality=88)
    print('wrote', path)

print(f'{len(lines)} shots across {len(pages)} pages')
