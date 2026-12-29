"""從 TCGdex 抓 H/I/J 卡片的稀有度（C、U、R、RR、AR、SR、SAR、UR…），給估價用。

卡片對應沿用 fetch_prices.py 的快取（tools/cache/tcgdex_prices.json 裡每張卡的 TCGdex id）。
用法：python tools/fetch_rarity.py          抓取（可中斷，重跑會從快取接著抓）
      python tools/fetch_rarity.py --build  只用快取重建 js/data/rarity.js
輸出：js/data/rarity.js → window.CARD_RARITY={卡片ID:"RR"}
"""
import json, os, sys, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PCACHE = os.path.join(ROOT, 'tools', 'cache', 'tcgdex_prices.json')
CACHE = os.path.join(ROOT, 'tools', 'cache', 'tcgdex_rarity.json')
OUT = os.path.join(ROOT, 'js', 'data', 'rarity.js')
API = 'https://api.tcgdex.net/v2'
DELAY = 0.35
WORKERS = 6
UA = {'User-Agent': 'pokeca-school-project/1.0'}
# TCGdex 的英文稀有度 → 卡面上的代號
CODE = {
    'common': 'C', 'uncommon': 'U', 'rare': 'R', 'double rare': 'RR', 'triple rare': 'RRR',
    'illustration rare': 'AR', 'art rare': 'AR', 'ultra rare': 'SR', 'super rare': 'SR', 'secret rare': 'UR',
    'black white rare': 'BWR', 'futuristic rare': '',
    'special illustration rare': 'SAR', 'special art rare': 'SAR', 'hyper rare': 'UR', 'ultra secret rare': 'UR',
    'mega hyper rare': 'MUR', 'ace spec rare': 'ACE', 'shiny rare': 'S', 'shiny ultra rare': 'SSR',
    'character rare': 'CHR', 'character super rare': 'CSR', 'amazing rare': 'A', 'radiant rare': 'K',
    'promo': 'PR', 'none': '', '': '',
}


def get(url):
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            time.sleep(3 * (i + 1))
        except Exception:
            time.sleep(3 * (i + 1))
    raise RuntimeError('連續失敗：' + url)


def main():
    s = open(os.path.join(ROOT, 'js', 'data', 'cards.js'), encoding='utf-8').read()
    cards = json.loads(s[s.index('{'):s.rindex('}') + 1])['cards']
    hij = [str(c[0]) for c in cards if c[8] in ('H', 'I', 'J')]
    pc = json.load(open(PCACHE, encoding='utf-8'))
    cache = json.load(open(CACHE, encoding='utf-8')) if os.path.exists(CACHE) else {}

    if '--build' not in sys.argv:
        todo = []
        for cid in hij:
            e = pc['cards'].get(cid)
            if not e or cid in cache:
                continue
            setc, no = e['t'].rsplit('-', 1)
            # 跟抓價格時一樣：中文版有這個卡號就用中文版，否則是日文版
            lang = 'zh-tw' if no in pc['sets'].get(f'zh-tw/{setc}', []) else 'ja'
            todo.append((cid, lang, e['t']))
        print(f'要抓 {len(todo)} 張（快取已有 {len(cache)} 張）', flush=True)
        # TCGdex 現在一次回應要 3 秒左右，同時開 WORKERS 條連線；整體約每秒 2 次，比抓價格時（每秒 3 次）還慢
        def one(job):
            cid, lang, tid = job
            d = get(f'{API}/{lang}/cards/{tid}') or {}
            time.sleep(DELAY)
            return cid, d.get('rarity') or ''
        with ThreadPoolExecutor(WORKERS) as ex:
            for i, (cid, r) in enumerate(ex.map(one, todo), 1):
                cache[cid] = r
                if i % 100 == 0 or i == len(todo):
                    json.dump(cache, open(CACHE, 'w', encoding='utf-8'), ensure_ascii=False)
                    print(f'{i}/{len(todo)}', flush=True)

    pset = {str(c[0]): c[9] for c in cards}
    prods = json.loads(s[s.index('{'):s.rindex('}') + 1])['products']
    out, unknown = {}, set()
    for cid, r in cache.items():
        code = CODE.get(r.strip().lower())
        # TCGdex 日文版：朱紫的金卡叫 Secret Rare（＝UR），超級進化系列沒有金卡，Secret Rare 是 SR
        if code == 'UR' and r.strip().lower() == 'secret rare' and prods[pset[cid]][0].startswith('M'):
            code = 'SR'
        if code is None:
            unknown.add(r)
            continue
        if code:
            out[cid] = code
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('/* 由 tools/fetch_rarity.py 從 TCGdex 產生 */\n')
        f.write('window.CARD_RARITY=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print(f'寫入 {OUT}：{len(out)} 張', '｜沒對應到的稀有度：' + '、'.join(sorted(unknown)) if unknown else '')


if __name__ == '__main__':
    main()
