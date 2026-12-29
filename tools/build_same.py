"""找出「同名但招式／效果不同」的卡，產生 js/data/same.js。

組牌頁換低價／高價版本時，只能換成招式、特性、效果文字（寶可夢再加 HP、進化階段）完全一樣的版本。
輸出：window.CARD_SAME={卡片ID:組別編號}，只記同名卡裡有 2 種以上內容的；沒記到的卡都算同一組。
用法：python tools/build_same.py   （卡片資料更新後重跑）
"""
import glob, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'js', 'data', 'same.js')


def norm(t):
    # 重印時常只差空白、標點或全半形，比對前拿掉
    return re.sub(r'[\s　、，,。．.・·:：;；!！?？「」『』()（）\[\]【】<>〈〉]', '', t or '')


def main():
    s = open(os.path.join(ROOT, 'js', 'data', 'cards.js'), encoding='utf-8').read()
    db = json.loads(s[s.index('{'):s.rindex('}') + 1])
    det = {}
    for f in glob.glob(os.path.join(ROOT, 'js', 'data', 'cards', '*.js')):
        t = open(f, encoding='utf-8').read()
        det.update(json.loads(t[t.index(',') + 1:t.rindex(')')]))
    groups = {}
    for c in db['cards']:
        d = det.get(str(c[0])) or {}
        sk = tuple((norm(k.get('name')), ''.join(k.get('cost') or []), norm(k.get('damage')), norm(k.get('effect')))
                   for k in d.get('skills') or []
                   # 「[物品規則]」「[支援者卡規則]」這類規則說明各版本寫法不同、有的版本沒印，不算效果
                   if not re.fullmatch(r'\[.*規則\]', k.get('name') or ''))
        sig = (c[3], c[4], sk) if c[2] == 0 else (sk,)
        name = re.sub(r'[<>【】]', '', c[1])
        groups.setdefault(name, {}).setdefault(sig, []).append(c[0])
    out = {}
    for name, sigs in groups.items():
        if len(sigs) < 2:
            continue
        for i, ids in enumerate(sorted(sigs.values(), key=lambda v: min(v))):
            for cid in ids:
                out[cid] = i
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('/* 由 tools/build_same.py 產生：同名但招式／效果不同的卡分組 */\n')
        f.write('window.CARD_SAME=' + json.dumps(out, separators=(',', ':')) + ';\n')
    multi = sum(1 for v in groups.values() if len(v) > 1)
    print(f'{multi} 個卡名有不同內容的版本，共 {len(out)} 張 → {OUT}')


if __name__ == '__main__':
    main()
