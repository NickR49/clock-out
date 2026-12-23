"""Draws every sign and poster onto one sheet: python art/signs.py <PassionOne ttf>
CELLS maps a name to its rectangle (u0, v0, u1, v1), v pointing up."""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = Path(__file__).resolve().parent.parent / 'assets' / 'tex'
S = 2048
PAPER, INK, RUST, BLUE, GOLD, TEAL = '#efe0bd', '#2b2723', '#a13a28', '#2c5a8a', '#e3a82e', '#2f6b5a'
# name: (x, y, w, h, text, background, ink)
SIGNS = {
    'RUST': (0, 0, 1024, 256, RUST, '#f3e4c3'), 'COBALT': (1024, 0, 1024, 256, BLUE, '#f3e4c3'),
    'NO SMOKING': (0, 256, 870, 256, GOLD, INK), 'LINE 9': (870, 256, 960, 256, TEAL, '#f3ecd2'),
    'MIND THE TRAIN': (0, 512, 1024, 256, GOLD, INK), 'CENTRAL': (1024, 512, 940, 256, '#26313a', '#f3ecd2'),
    'REACTOR': (0, 768, 906, 256, GOLD, INK), 'SERVER HALL': (906, 768, 1138, 256, '#26313a', '#bff5e8'),
    'LAB 4': (0, 1024, 852, 256, '#26313a', '#bff5e8'), 'WAY OUT': (852, 1024, 852, 256, TEAL, '#f3ecd2'),
}
POSTERS = {'p1': (0, 1280), 'p2': (384, 1280), 'p3': (768, 1280), 'p4': (1152, 1280), 'p5': (1536, 1280)}
PW, PH = 384, 540
SMALL = {'volt': (0, 1828, 220, 220), 'exit': (220, 1828, 440, 220), 'num1': (660, 1828, 220, 220), 'num2': (880, 1828, 220, 220), 'clock': (1100, 1828, 220, 220), 'map': (1320, 1828, 330, 220), 'screen': (1650, 1828, 396, 220)}


def cell(x, y, w, h):
    p = 3
    return (x + p) / S, 1 - (y + h - p) / S, (x + w - p) / S, 1 - (y + p) / S


CELLS = {k: cell(*v[:4]) for k, v in SIGNS.items()} | {k: cell(*v, PW, PH) for k, v in POSTERS.items()} | {k: cell(*v) for k, v in SMALL.items()}


def main(ttf):
    im = Image.new('RGB', (S, S), '#555')
    d = ImageDraw.Draw(im)
    F = lambda s: ImageFont.truetype(ttf, s)  # noqa: E731

    def text(cx, cy, t, size, c, w=None):
        f = F(size)
        while w and d.textlength(t, font=f) > w:
            size -= 2
            f = F(size)
        d.text((cx, cy), t, font=f, fill=c, anchor='mm')
    for t, (x, y, w, h, bg, fg) in SIGNS.items():
        d.rectangle((x, y, x + w, y + h), fill=bg)
        d.rounded_rectangle((x + 14, y + 14, x + w - 14, y + h - 14), 22, outline=fg, width=7)
        text(x + w / 2, y + h / 2 + 2, t, 200, fg, w - 90)
    # posters
    def poster(k, bg):
        x, y = POSTERS[k]
        d.rectangle((x, y, x + PW, y + PH), fill=PAPER)
        d.rectangle((x + 16, y + 16, x + PW - 16, y + PH - 16), fill=bg)
        return x, y, x + PW / 2
    x, y, c = poster('p1', GOLD)  # clock
    d.ellipse((c - 130, y + 50, c + 130, y + 310), fill=PAPER, outline=INK, width=14)
    for i in range(12):
        a = i * np.pi / 6
        d.line((c + np.cos(a) * 96, y + 180 + np.sin(a) * 96, c + np.cos(a) * 112, y + 180 + np.sin(a) * 112), fill=INK, width=8)
    d.line((c, y + 180, c, y + 98), fill=RUST, width=14)
    d.line((c, y + 180, c + 56, y + 212), fill=INK, width=16)
    text(c, y + 388, 'BE ON TIME', 74, INK, 330)
    text(c, y + 462, 'OR BE REPLACED', 46, RUST, 320)
    x, y, c = poster('p2', RUST)  # fist and spanner
    for i in range(14):
        a = i / 14 * 2 * np.pi
        d.polygon([(c, y + 190), (c + np.cos(a) * 240, y + 190 + np.sin(a) * 240), (c + np.cos(a + .2) * 240, y + 190 + np.sin(a + .2) * 240)], fill='#b9503a')
    d.rectangle((x, y + PH - 16, x + PW, y + PH), fill=PAPER)
    d.rectangle((x, y, x + 16, y + PH), fill=PAPER)
    d.rectangle((x + PW - 16, y, x + PW, y + PH), fill=PAPER)
    d.rectangle((x, y, x + PW, y + 16), fill=PAPER)
    d.rounded_rectangle((c - 20, y + 90, c + 20, y + 350), 12, fill=PAPER)
    d.ellipse((c - 58, y + 46, c + 58, y + 162), fill=PAPER)
    d.polygon([(c - 22, y + 30), (c + 22, y + 30), (c + 22, y + 104), (c - 22, y + 104)], fill=RUST)
    d.rounded_rectangle((c - 66, y + 215, c + 66, y + 315), 30, fill=INK)
    for i in range(4):
        d.rounded_rectangle((c - 62, y + 219 + i * 23, c + 48, y + 238 + i * 23), 9, fill='#4a423b')
    text(c, y + 408, 'TIGHTEN UP', 72, PAPER, 330)
    text(c, y + 472, 'RUST WORKS UNION', 38, GOLD, 320)
    x, y, c = poster('p3', BLUE)  # ear defenders
    d.ellipse((c - 90, y + 80, c + 90, y + 300), fill=PAPER)
    d.arc((c - 118, y + 54, c + 118, y + 300), 180, 360, fill=INK, width=22)
    for sx in (-1, 1):
        d.rounded_rectangle((c + sx * 108 - 34, y + 150, c + sx * 108 + 34, y + 252), 24, fill=GOLD)
    d.rounded_rectangle((c - 60, y + 160, c - 10, y + 192), 12, fill=INK)
    d.rounded_rectangle((c + 10, y + 160, c + 60, y + 192), 12, fill=INK)
    d.line((c - 30, y + 246, c + 30, y + 246), fill=INK, width=8)
    text(c, y + 388, 'WHAT?', 104, PAPER, 330)
    text(c, y + 466, 'WEAR EAR PROTECTION', 34, GOLD, 320)
    x, y, c = poster('p4', TEAL)  # train
    d.rounded_rectangle((c - 105, y + 70, c + 105, y + 310), 40, fill=PAPER)
    d.rounded_rectangle((c - 82, y + 100, c + 82, y + 190), 14, fill=INK)
    d.rectangle((c - 105, y + 215, c + 105, y + 240), fill=RUST)
    for sx in (-1, 1):
        d.ellipse((c + sx * 64 - 17, y + 256, c + sx * 64 + 17, y + 290), fill=GOLD)
        d.line((c + sx * 60, y + 312, c + sx * 130, y + 350), fill=INK, width=12)
    text(c, y + 400, 'STAND CLEAR', 68, PAPER, 330)
    text(c, y + 466, 'IT WILL NOT STOP', 42, GOLD, 320)
    x, y, c = poster('p5', '#d9d2bd')  # days without accident
    d.rectangle((x + 16, y + 16, x + PW - 16, y + 120), fill=INK)
    text(c, y + 70, 'SAFETY BOARD', 58, GOLD, 320)
    text(c, y + 170, 'DAYS SINCE LAST', 46, INK, 320)
    text(c, y + 212, 'ACCIDENT', 46, INK, 320)
    d.rounded_rectangle((c - 90, y + 250, c + 90, y + 440), 14, fill=PAPER, outline=INK, width=8)
    text(c, y + 348, '0', 200, RUST)
    text(c, y + 484, 'KEEP IT UP', 40, INK, 320)
    x, y, w, h = SMALL['volt']
    d.rectangle((x, y, x + w, y + h), fill=GOLD)
    d.polygon([(x + 110, y + 24), (x + 200, y + 190), (x + 20, y + 190)], fill=INK)
    d.polygon([(x + 118, y + 66), (x + 86, y + 130), (x + 108, y + 130), (x + 98, y + 178), (x + 138, y + 112), (x + 114, y + 112)], fill=GOLD)
    x, y, w, h = SMALL['exit']
    d.rectangle((x, y, x + w, y + h), fill='#1f7a4c')
    text(x + 170, y + 112, 'EXIT', 150, '#eafff0')
    d.polygon([(x + 330, y + 60), (x + 410, y + 110), (x + 330, y + 160)], fill='#eafff0')
    for k, t in (('num1', '1'), ('num2', '2')):
        x, y, w, h = SMALL[k]
        d.rectangle((x, y, x + w, y + h), fill='#d9d2bd')
        d.ellipse((x + 14, y + 14, x + w - 14, y + h - 14), fill=INK)
        text(x + 110, y + 118, t, 180, PAPER)
    x, y, w, h = SMALL['clock']
    d.rectangle((x, y, x + w, y + h), fill=PAPER)
    for i in range(12):
        a = i * np.pi / 6
        d.line((x + 110 + np.cos(a) * 78, y + 110 + np.sin(a) * 78, x + 110 + np.cos(a) * 94, y + 110 + np.sin(a) * 94), fill=INK, width=8 if i % 3 == 0 else 4)
    d.line((x + 110, y + 110, x + 110, y + 40), fill=INK, width=7)
    d.line((x + 110, y + 110, x + 76, y + 150), fill=INK, width=10)
    x, y, w, h = SMALL['map']
    d.rectangle((x, y, x + w, y + h), fill='#f1ead6')
    r = np.random.default_rng(3)
    for col, pts in ((RUST, [(20, 60), (110, 60), (170, 120), (310, 120)]), (BLUE, [(30, 190), (120, 190), (170, 120), (240, 40), (310, 40)]), (TEAL, [(90, 20), (90, 110), (150, 180), (300, 180)])):
        d.line([(x + a, y + b) for a, b in pts], fill=col, width=11, joint='curve')
        for a, b in pts:
            d.ellipse((x + a - 9, y + b - 9, x + a + 9, y + b + 9), fill='#fff', outline=INK, width=4)
    x, y, w, h = SMALL['screen']
    d.rectangle((x, y, x + w, y + h), fill='#0d2a2c')
    for i in range(9):
        n = int(60 + r.random() * 120)
        d.rectangle((x + 18, y + 20 + i * 21, x + 18 + n, y + 28 + i * 21), fill='#58e0c2' if i % 3 else '#e3b34a')
    d.line([(x + 215 + i * 16, y + 110 + int(np.sin(i * 1.1) * 46 + r.normal() * 14)) for i in range(11)], fill='#7dffe0', width=5)
    d.rectangle((x + 205, y + 40, x + 385, y + 180), outline='#2f8078', width=3)
    # sun bleaching, scuffs and dirt so nothing looks freshly printed
    a = np.asarray(im).astype('float32') / 255
    r = np.random.default_rng(8)
    n = sum(np.asarray(Image.fromarray((r.random((S // k, S // k)) * 255).astype('uint8')).resize((S, S), 3), 'float32') / 255 * w for k, w in ((64, .5), (16, .3), (4, .2)))
    a = a * (.72 + .4 * n[..., None])
    chip = np.clip((n - .665) * 22, 0, 1)[..., None]
    a = a * (1 - chip) + np.array([.42, .36, .31]) * chip
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8'))
    im.save(OUT / 'signs_c.webp', quality=90, method=5)
    Image.new('RGB', (4, 4), (128, 128, 255)).save(OUT / 'signs_n.webp', lossless=True)
    Image.new('RGB', (4, 4), (255, 150, 0)).save(OUT / 'signs_r.webp', lossless=True)


if __name__ == '__main__':
    main(sys.argv[1])
