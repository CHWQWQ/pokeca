"""原創首頁背景影片：深紫色漸層 + 漂浮的光點與卡片外框（無縫循環）。
Usage: python -I tools\\make_video.py <frames_dir>   (需要 ffmpeg)"""
import math, os, random, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H, FPS, SEC = 960, 540, 24, 8
N = FPS * SEC
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'assets', 'videos', 'hero-bg.mp4')
POSTER = os.path.join(ROOT, 'assets', 'images', 'hero-poster.webp')
random.seed(7)
orbs = [(random.random(), random.random(), random.uniform(40, 120), random.choice([(167, 139, 250), (224, 79, 208), (96, 165, 250)]), random.randint(1, 2)) for _ in range(14)]
cards = [(random.random(), random.random(), random.uniform(50, 90), random.uniform(-25, 25), random.randint(1, 2)) for _ in range(9)]

def bg():
    im = Image.new('RGB', (W, H))
    px = im.load()
    for y in range(H):
        for x in range(0, W):
            d = math.hypot((x - W * .78) / W, (y - H * .1) / H)
            k = max(0, 1 - d * 1.4)
            px[x, y] = (int(16 + 26 * k), int(14 + 16 * k), int(26 + 58 * k))
    return im

def frame(base, i):
    t = i / N
    glow = Image.new('RGB', (W, H))
    g = ImageDraw.Draw(glow)
    for fx, fy, r, col, sp in orbs:
        x = (fx + .05 * math.sin(2 * math.pi * (t * sp + fx))) * W
        y = ((fy - t * sp) % 1.0) * (H + 2 * r) - r
        a = .55 + .45 * math.sin(2 * math.pi * (t * sp * 2 + fy))
        g.ellipse([x - r, y - r, x + r, y + r], fill=tuple(int(c * .55 * a) for c in col))
    glow = glow.filter(ImageFilter.GaussianBlur(38))
    out = Image.fromarray(np.clip(np.asarray(base, dtype='int16') + np.asarray(glow, dtype='int16'), 0, 255).astype('uint8'))
    layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for fx, fy, w, rot, sp in cards:
        h = w * 1.4
        cx = (fx + .04 * math.sin(2 * math.pi * (t * sp + fy))) * W
        cy = ((fy - t * sp) % 1.0) * (H + 2 * h) - h
        card = Image.new('RGBA', (int(w) + 8, int(h) + 8), (0, 0, 0, 0))
        cd = ImageDraw.Draw(card)
        cd.rounded_rectangle([4, 4, w + 4, h + 4], radius=8, outline=(200, 190, 255, 70), width=2, fill=(167, 139, 250, 14))
        card = card.rotate(rot + 20 * math.sin(2 * math.pi * (t * sp + fx)), expand=True, resample=Image.BICUBIC)
        layer.alpha_composite(card, (int(cx - card.width / 2), int(cy - card.height / 2)))
    out = out.convert('RGBA'); out.alpha_composite(layer)
    return out.convert('RGB')

if __name__ == '__main__':
    tmp = sys.argv[1]
    os.makedirs(tmp, exist_ok=True); os.makedirs(os.path.dirname(OUT), exist_ok=True)
    base = bg()
    for i in range(N):
        f = frame(base, i)
        f.save(os.path.join(tmp, f'f{i:04d}.png'))
        if i == 0:
            f.save(POSTER, 'WEBP', quality=80)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', os.path.join(tmp, 'f%04d.png'),
                    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '30', '-preset', 'slow', '-movflags', '+faststart', '-an', OUT], check=True)
    print('video', OUT, os.path.getsize(OUT) // 1024, 'KB')
