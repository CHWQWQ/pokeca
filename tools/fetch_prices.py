# -*- coding: utf-8 -*-
"""從 TCGdex（免費、免金鑰的開放 API）抓卡片參考價，產生 js/data/prices.js。

對應方式：卡片的「系列代號 + 卡號」→ TCGdex 卡片 id（例如 SV9 + 001 → SV9-001）。
TCGdex 台灣中文版（zh-tw）有的系列用中文版；沒有的改查日文版同系列（台版沿用日版代號與卡號）。
價格是歐洲 Cardmarket 上該卡（日版）的行情，單位歐元。

用法：python tools/fetch_prices.py          抓取（可中斷，重跑會從快取接著抓）
      python tools/fetch_prices.py --limit 30  只抓 30 張試跑
      python tools/fetch_prices.py --build     只用快取重建 prices.js
"""
import json, os, re, sys, time, urllib.request, urllib.error, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, 'tools', 'cache', 'tcgdex_prices.json')
OUT = os.path.join(ROOT, 'js', 'data', 'prices.js')
API = 'https://api.tcgdex.net/v2'
DELAY = 0.35  # 每次請求間隔（約每秒 3 次），對免費 API 客氣一點
UA = {'User-Agent': 'pokeca-school-project/1.0'}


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


def load_cards():
    s = open(os.path.join(ROOT, 'js', 'data', 'cards.js'), encoding='utf-8').read()
    d = json.loads(s[s.index('{'):s.rindex('}') + 1])
    sets = [p[0] for p in d['products']]
    # cards 欄位：0=id … 9=系列索引 10=卡號（如 001/100）
    return [(c[0], sets[c[9]], c[10].split('/')[0]) for c in d['cards']]


def load_names():
    s = open(os.path.join(ROOT, 'js', 'data', 'cards.js'), encoding='utf-8').read()
    d = json.loads(s[s.index('{'):s.rindex('}') + 1])
    # 卡名去掉 <竹蘭的>、【火】 這類括號，和牌組資料的寫法（竹蘭的…、基本火能量）一致
    return {c[0]: re.sub(r'[<>【】]', '', c[1]) for c in d['cards']}


def pick(cm):
    """從 Cardmarket 欄位挑一個代表價：優先近期趨勢價，沒有就用 30 日均價、平均、最低價（含閃卡欄位）。"""
    if not cm:
        return None
    for k in ('trend', 'avg30', 'avg', 'low', 'trend-holo', 'avg30-holo', 'avg-holo', 'low-holo'):
        v = cm.get(k)
        if v:
            return round(v, 2)
    return None


def main():
    args = sys.argv[1:]
    limit = int(args[args.index('--limit') + 1]) if '--limit' in args else None
    os.makedirs(os.path.dirname(CACHE), exist_ok=True)
    cache = json.load(open(CACHE, encoding='utf-8')) if os.path.exists(CACHE) else {'sets': {}, 'cards': {}}

    if '--build' not in args:
        tw = {s['id'] for s in get(API + '/zh-tw/sets')}
        ja = {s['id'] for s in get(API + '/ja/sets')}
        cards = load_cards()
        todo = []
        def setlist(lang, setc):  # 先拿系列卡表，只查真的存在的卡號
            key = f'{lang}/{setc}'
            if key not in cache['sets']:
                sd = get(f'{API}/{lang}/sets/{setc}') or {}
                cache['sets'][key] = [c['localId'] for c in sd.get('cards', [])]
                time.sleep(DELAY)
            return cache['sets'][key]

        for cid, setc, no in cards:
            if str(cid) in cache['cards']:
                continue
            # 中文版優先；中文版常缺高稀有度卡，沒有的卡號改查日文版同系列
            # 特典卡（SV-P、M-P…）台版與日版編號不同，不能用日文版代替
            for lang, have in (('zh-tw', tw), ('ja', ja)):
                if lang == 'ja' and setc.endswith('-P'):
                    continue
                if setc in have and no in setlist(lang, setc):
                    todo.append((cid, lang, f'{setc}-{no}'))
                    break
        if limit:
            todo = todo[:limit]
        print(f'要抓 {len(todo)} 張（快取已有 {len(cache["cards"])} 張）', flush=True)
        for i, (cid, lang, tid) in enumerate(todo, 1):
            d = get(f'{API}/{lang}/cards/{tid}') or {}
            cm = (d.get('pricing') or {}).get('cardmarket')
            cache['cards'][str(cid)] = {'t': tid, 'p': pick(cm), 'u': (cm or {}).get('updated', '')[:10]}
            if i % 100 == 0 or i == len(todo):
                json.dump(cache, open(CACHE, 'w', encoding='utf-8'), ensure_ascii=False)
                print(f'{i}/{len(todo)}', flush=True)
            time.sleep(DELAY)
        json.dump(cache, open(CACHE, 'w', encoding='utf-8'), ensure_ascii=False)

    # 匯率（歐元→新台幣），抓一次存進檔案
    try:
        rate = round(get('https://open.er-api.com/v6/latest/EUR')['rates']['TWD'], 2)
    except Exception:
        rate = cache.get('rate') or 34.0
    cache['rate'] = rate
    json.dump(cache, open(CACHE, 'w', encoding='utf-8'), ensure_ascii=False)

    prices = {k: v['p'] for k, v in cache['cards'].items() if v['p']}
    # 同名卡最低價：整副牌估價時，玩家通常買同名卡裡最便宜的版本
    names = {}
    for cid, name in load_names().items():
        v = prices.get(str(cid))
        if v and (name not in names or v < names[name]):
            names[name] = v
    dates = sorted(v['u'] for v in cache['cards'].values() if v['u'])
    meta = {'source': 'TCGdex（Cardmarket 行情）', 'url': 'https://tcgdex.dev',
            'unit': 'EUR', 'twd_rate': rate, 'updated': dates[-1] if dates else str(datetime.date.today()),
            'count': len(prices)}
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('// 卡片參考價（歐元），由 tools/fetch_prices.py 產生，請勿手動修改\n')
        f.write('window.PRICES=' + json.dumps({'meta': meta, 'p': prices, 'n': names}, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print('寫入', OUT, meta)


if __name__ == '__main__':
    main()
