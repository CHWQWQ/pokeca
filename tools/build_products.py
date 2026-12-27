"""Product box art: E:\\pokar\\products (read-only) -> assets/images/products/<code>.webp + js/data/products.js
Usage: python -I tools\\build_products.py"""
import json, os, re
from PIL import Image

SRC = r'E:\pokar\products'
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
IMG = os.path.join(ROOT, 'assets', 'images', 'products')
OUT = os.path.join(ROOT, 'js', 'data', 'products.js')

def main():
    items = json.load(open(os.path.join(SRC, 'products.json'), encoding='utf-8'))
    os.makedirs(IMG, exist_ok=True)
    out = {}
    for p in items:
        safe = re.sub(r'[^A-Za-z0-9_-]', '_', p['code'])
        img = None
        if p.get('image'):
            with Image.open(os.path.join(SRC, p['image'])) as im:   # 不放大：保持原始尺寸
                im.convert('RGB').save(os.path.join(IMG, safe + '.webp'), 'WEBP', quality=82)
            img = f'assets/images/products/{safe}.webp'
        out[p['code']] = {'img': img, 'release': p.get('release_date'),
                          'regs': [r for r in (p.get('regulations') or []) if r and r != 'n/a'],
                          'official_name': p.get('official_name') or p['name']}
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('window.PRODUCTS=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print('products', len(out), 'with image', sum(1 for v in out.values() if v['img']))

if __name__ == '__main__':
    main()
