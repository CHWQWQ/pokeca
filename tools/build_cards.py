"""Convert E:\\pokar\\cards.json (read-only) into the site's card database.
Output:
  js/data/cards.js   window.CARDDB = compact index of every card (for search / filters / deck builder)
  js/data/cards/<n>.js   CARDDB_D(n,{id:detail}) — full details, ids n*250 .. n*250+249, loaded on demand
Usage: python -I tools\\build_cards.py
"""
import json, os, re

SRC = r'E:\pokar\cards.json'
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'js', 'data')
BUCKET = 250

CAT = {'物品卡': 1, '寶可夢道具': 2, '支援者卡': 3, '競技場卡': 4, '基本能量卡': 5, '特殊能量卡': 6}
STAGE = {'': 0, '基礎': 1, '1階進化': 2, '2階進化': 3, '其他': 4}
ABILITY = ('[特性]', '[寶可力量]', '[寶可體質]', '[特殊能力]')


def gen_of(code):
    c = code.upper()
    if c.startswith('M'):
        return 'M'
    if c.startswith('SV'):
        return 'SV'
    if c.startswith('SM'):
        return 'SM'
    return 'S'


def prize_of(card):
    for s in card['skills']:
        if s['name'].startswith('[') and '規則' in s['name']:
            m = re.search(r'獲得(\d)張獎賞卡', s['effect'])
            if m:
                return int(m.group(1))
    n = card['name']
    if card['category'] != '寶可夢':
        return 0
    if n.startswith('超級') and n.endswith('ex'):
        return 3
    if re.search(r'(VMAX|V-UNION)$', n):
        return 3
    if re.search(r'(ex|EX|V|VSTAR|GX)$', n):
        return 2
    return 1


def main():
    cards = json.load(open(SRC, encoding='utf-8'))
    # ACE SPEC names come from the deck data (the official pages don't mark them)
    ace = set()
    try:
        dj = open(os.path.join(OUT, 'decks.js'), encoding='utf-8').read()
        d = json.loads(dj[dj.index('{'):dj.rindex('}') + 1])
        for dk in d['decks']:
            for a in dk.get('ace_specs') or []:
                ace.add(re.sub(r'[<>]', '', a['name']))
    except Exception as e:
        print('no deck ACE list:', e)

    products, pidx = [], {}
    rows, details = [], {}
    have_img = set()
    for x in cards:
        p = x['products'][0] if x['products'] else {'code': '?', 'name': '其他'}
        if p['code'] not in pidx:
            pidx[p['code']] = len(products)
            products.append([p['code'], p['name'], gen_of(p['code'])])
        if x['category'] == '寶可夢':
            cat = 0
        elif x['category'] == '能量':
            cat = CAT.get(x['subcategory']) or (5 if re.match(r'^基本.+能量$', x['name']) else 6)
        else:
            cat = CAT.get(x['subcategory'], 1)
        names = [s['name'] for s in x['skills']]
        flags = 0
        if any(n.startswith(ABILITY) for n in names):
            flags |= 1
        if x['name'] in ace:
            flags |= 2
        if x['name'].startswith('光輝'):
            flags |= 4
        if any(n.startswith('[太晶') for n in names):
            flags |= 8
        try:
            hp = int(x['hp'])
        except (TypeError, ValueError):
            hp = 0
        rows.append([x['id'], x['name'], cat, STAGE.get(x['stage'], 4), hp,
                     ''.join(t[0] for t in x['types']), flags, prize_of(x),
                     x['regulation'] if x['regulation'] != 'n/a' else '',
                     pidx[p['code']], x['collector_number'] or ''])
        det = {k: x[k] for k in ('skills', 'weakness', 'resistance', 'retreat_cost', 'illustrators',
                                  'evolution', 'pokedex_no', 'species', 'height_m', 'weight_kg', 'description')
               if x.get(k) not in (None, '', [])}
        det['products'] = [q['name'] for q in x['products']]
        details.setdefault(x['id'] // BUCKET, {})[x['id']] = det

    os.makedirs(os.path.join(OUT, 'cards'), exist_ok=True)
    idx = {'source': 'asia.pokemon-card.com/tw', 'count': len(rows), 'bucket': BUCKET,
           'products': products, 'cards': rows}
    with open(os.path.join(OUT, 'cards.js'), 'w', encoding='utf-8') as f:
        f.write('window.CARDDB=' + json.dumps(idx, ensure_ascii=False, separators=(',', ':')) + ';\n')
    for b, dd in details.items():
        with open(os.path.join(OUT, 'cards', f'{b}.js'), 'w', encoding='utf-8') as f:
            f.write(f'CARDDB_D({b},' + json.dumps(dd, ensure_ascii=False, separators=(',', ':')) + ');\n')
    print('cards', len(rows), 'products', len(products), 'buckets', len(details), 'ace', sorted(ace))


if __name__ == '__main__':
    main()
