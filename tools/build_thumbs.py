"""Make webp thumbnails for every card in E:\\pokar\\images (read-only) into pokeca\\assets\\images\\cards.
Usage: python -I tools\\build_thumbs.py   (skips files that already exist)"""
import os, sys, time
from multiprocessing import Pool
from PIL import Image, PngImagePlugin
PngImagePlugin.MAX_TEXT_CHUNK = 64 * 1024 * 1024  # one official image carries a huge text chunk

SRC = r'E:\pokar\images'
DST = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'images', 'cards')

def one(fn):
    cid = int(fn[2:-4])
    out = os.path.join(DST, f'{cid}.webp')
    if os.path.exists(out):
        return 0
    try:
        with Image.open(os.path.join(SRC, fn)) as im:
            im = im.convert('RGBA')
            bg = Image.new('RGB', im.size, (18, 20, 28))
            bg.paste(im, mask=im.split()[3])
            bg.save(out, 'WEBP', quality=78, method=4)
        return 1
    except Exception as e:
        print('FAIL', fn, e, flush=True)
        return -1

if __name__ == '__main__':
    os.makedirs(DST, exist_ok=True)
    files = sorted(f for f in os.listdir(SRC) if f.startswith('tw') and f.endswith('.png'))
    t = time.time(); done = 0
    with Pool(max(2, (os.cpu_count() or 4) - 1)) as p:
        for i, r in enumerate(p.imap_unordered(one, files, chunksize=32), 1):
            done += r == 1
            if i % 1000 == 0:
                print(f'{i}/{len(files)} new={done} {time.time()-t:.0f}s', flush=True)
    print('DONE', len(files), 'new', done, f'{time.time()-t:.0f}s', flush=True)
