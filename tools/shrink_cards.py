# 把卡圖縮小，讓整個網站可以壓成 zip、放上 GitHub Pages
# 用法（在 pokeca 資料夾執行）：python tools/shrink_cards.py <來源資料夾> <輸出資料夾> [寬度] [品質]
# 寬度超過上限的才縮小，其他照原樣複製；輸出一律是 webp，檔名不變
import os, sys, shutil
from concurrent.futures import ProcessPoolExecutor
from PIL import Image

SRC, DST = sys.argv[1], sys.argv[2]
W = int(sys.argv[3]) if len(sys.argv) > 3 else 480
Q = int(sys.argv[4]) if len(sys.argv) > 4 else 78

def one(name):
    s, d = os.path.join(SRC, name), os.path.join(DST, name)
    if os.path.exists(d):
        return os.path.getsize(s), os.path.getsize(d)
    try:
        with Image.open(s) as im:
            if im.width <= W and os.path.getsize(s) < 60_000:
                shutil.copy2(s, d)
            else:
                im = im.convert('RGBA') if im.mode in ('P', 'LA') else im
                if im.width > W:
                    im = im.resize((W, round(im.height * W / im.width)), Image.LANCZOS)
                im.save(d, 'WEBP', quality=Q, method=5)
                if os.path.getsize(d) >= os.path.getsize(s):   # 沒有變小就用原檔
                    shutil.copy2(s, d)
    except Exception as e:
        print('失敗', name, e, flush=True); shutil.copy2(s, d)
    return os.path.getsize(s), os.path.getsize(d)

if __name__ == '__main__':
    os.makedirs(DST, exist_ok=True)
    names = sorted(f for f in os.listdir(SRC) if f.lower().endswith('.webp'))
    if len(sys.argv) > 5:
        names = names[:int(sys.argv[5])]
    a = b = 0
    with ProcessPoolExecutor() as ex:
        for i, (x, y) in enumerate(ex.map(one, names, chunksize=64), 1):
            a += x; b += y
            if i % 2000 == 0: print(f'{i}/{len(names)}  {a/1e6:.0f}MB -> {b/1e6:.0f}MB', flush=True)
    print(f'完成 {len(names)} 張：{a/1e9:.2f}GB -> {b/1e9:.2f}GB')
