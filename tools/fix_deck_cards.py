"""補齊牌組資料裡缺圖的卡（在 build_decks.py 之後執行）
- 沒有 id 的卡（例如日文名稱、或沒對到的道具）：用中文卡名到卡牌資料庫找最新版本，補上 id、名稱、種類
- 有 id 但沒有圖的卡：改用卡牌資料庫的縮圖 assets/images/cards/<id>.webp
"""
import json, os
ROOT = os.path.join(os.path.dirname(__file__), '..')
P = os.path.join(ROOT, 'js', 'data', 'decks.js')
ALIAS = {'莉莉艾的しんじゅ': '莉莉艾的珍珠', '竹蘭的パワーウエイト': '竹蘭的力量負重'}
CAT = {0: '寶可夢', 1: '訓練家', 2: '訓練家', 3: '訓練家', 4: '訓練家', 5: '能量', 6: '能量'}
def load(p):
    s = open(p, encoding='utf-8').read(); return json.loads(s[s.index('=') + 1:].rstrip().rstrip(';'))
db = load(os.path.join(ROOT, 'js', 'data', 'cards.js')); D = load(P)
catOf = {r[0]: CAT[r[2]] for r in db['cards']}
newest = {}
for r in db['cards']:  # 同名取 id 最大（最新）的版本
    if r[1] not in newest or r[0] > newest[r[1]][0]: newest[r[1]] = r
thumb = lambda i: f'assets/images/cards/{i}.webp' if os.path.exists(os.path.join(ROOT, 'assets', 'images', 'cards', f'{i}.webp')) else None
fixed = 0
for d in D['decks']:
    for c in d['cards']:
        if c.get('id') is None:
            r = newest.get(ALIAS.get(c['name'], c['name']))
            if not r: print('找不到：', c['name']); continue
            c['id'], c['name'], c['category'] = r[0], r[1], CAT[r[2]]
        if catOf.get(c['id']) and c['category'] != catOf[c['id']]:  # 種類以卡牌資料庫為準（例如道具被標成寶可夢）
            print('改種類：', c['name'], c['category'], '→', catOf[c['id']]); c['category'] = catOf[c['id']]
        e = D['cards'].setdefault(str(c['id']), {'name': c['name'], 'category': c['category']})
        if not e.get('img') and thumb(c['id']): e['img'] = thumb(c['id']); fixed += 1
ORDER = {'寶可夢': 0, '訓練家': 1, '能量': 2}
for d in D['decks']: d['cards'].sort(key=lambda c: ORDER.get(c['category'], 3))  # 補過種類的卡移回正確的分組（穩定排序，原順序不變）
open(P, 'w', encoding='utf-8').write('window.DECKS=' + json.dumps(D, ensure_ascii=False, separators=(',', ':')) + ';\n')
print('補圖', fixed)
