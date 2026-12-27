"""牌組屬性：封面寶可夢的屬性 + 核心基本能量的屬性 → js/data/decktypes.js（給「牌組推薦」用）"""
import json, os, re
ROOT = os.path.join(os.path.dirname(__file__), '..')
def load(p, var):
    s = open(os.path.join(ROOT, p), encoding='utf-8').read()
    return json.loads(s[s.index('=') + 1:].rstrip().rstrip(';'))
db = load('js/data/cards.js', 'CARDDB'); decks = load('js/data/decks.js', 'DECKS')
types = {r[0]: r[5] for r in db['cards']}
out = {}
for d in decks['decks']:
    t = list(types.get(d.get('cover'), '') or '')
    for c in d['cards']:
        m = re.fullmatch(r'基本(.)能量', c['name'])
        if m and c.get('tag') == 'Core' and m.group(1) not in t: t.append(m.group(1))
    out[d['name']] = t
open(os.path.join(ROOT, 'js/data/decktypes.js'), 'w', encoding='utf-8').write('window.DECKTYPES=' + json.dumps(out, ensure_ascii=False) + ';\n')
print(json.dumps(out, ensure_ascii=False))
