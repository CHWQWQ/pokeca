# 用法（在 pokeca 資料夾執行）：python tools/build_decklib.py E:/pokar/decklib/<日期>/decklist.json js/data/decklib.js E:/pokar/cards.json
import json, sys, collections
src = sys.argv[1]; out = sys.argv[2]
L = json.load(open(src, encoding='utf8'))
print(collections.Counter(x['rank'] for x in L), collections.Counter(x['placement'] for x in L))
print(collections.Counter(x['division'] for x in L), collections.Counter(x['event_title'] for x in L).most_common(5))
order = {'優勝': 0, '準優勝': 1, 'TOP 4': 2, 'TOP 8': 3, 'TOP 16': 4}
L.sort(key=lambda x: (order.get(x['placement'], 9), x['date']), reverse=False)
L.sort(key=lambda x: x['date'], reverse=True)
L.sort(key=lambda x: order.get(x['placement'], 9))
decks = []
for x in L:
    cards = []
    for c in x['cards']:
        cards.append([c['card_id'] if c['card_id'] is not None else c['name'], c['count']])
    decks.append({
        'id': x['id'], 'p': order.get(x['placement'], 9), 'a': x['archetype'], 'v': x.get('variant') or '',
        'd': x['date'], 'pr': x['prefecture'], 'dv': x['division'], 'code': x['deckCode'], 'c': cards,
    })
import os
cdb = {int(c['id']): c for c in json.load(open(sys.argv[3], encoding='utf8'))}
used = sorted({c[0] for d in decks for c in d['c'] if isinstance(c[0], int)})
names = {}
miss = []
for i in used:
    c = cdb.get(i)
    names[i] = [c['name'] if c else str(i), {'寶可夢': 0, '訓練家': 1, '能量': 2}.get(c['category'] if c else '', 9)]
    if not os.path.exists(f'assets/images/cards/{i}.webp'): miss.append(i)
print('cards used', len(used), 'missing images', len(miss), miss[:10])
meta = {'source': 'https://www.pokeca.gg/decklib', 'from': min(x['date'] for x in L), 'to': max(x['date'] for x in L),
        'count': len(decks), 'note': '日本城市聯盟賽入賞牌組（資料來自 pokeca.gg）'}
s = 'window.DECKLIB=' + json.dumps({'meta': meta, 'names': names, 'decks': decks}, ensure_ascii=False, separators=(',', ':')) + ';\n'
open(out, 'w', encoding='utf8').write(s)
print(len(decks), len(s.encode('utf8')))
