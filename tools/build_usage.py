"""從熱門牌組資料（js/data/decks.js）算出每張卡的「使用熱度」，給估價用。

熱度 = 每副牌組的環境佔比(%) × 這張卡在該牌組的採用率 加總。
例如老大的指令幾乎每副都放，熱度約 90；只有一副冷門牌組在用的卡，熱度不到 1。
用法：python tools/build_usage.py（牌組資料更新後重跑一次）
輸出：js/data/usage.js → window.CARD_USE={卡名:熱度}、window.CARD_PRINTS={卡名:一般版重印次數}
"""
import json, os, re, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main():
    s = open(os.path.join(ROOT, 'js', 'data', 'decks.js'), encoding='utf-8').read()
    data = json.loads(s[s.index('{'):s.rindex('}') + 1])
    use = collections.Counter()
    for d in data['decks']:
        for c in d['cards']:
            use[re.sub(r'[<>【】]', '', c['name'])] += d['meta_share'] * c['usage'] / 100
    out = {k: round(v, 2) for k, v in sorted(use.items(), key=lambda x: -x[1]) if v >= 0.01}
    # 一般版重印次數（H/I/J、卡號沒超過系列總數）：重印越多、市面越多，價格越低。只記 4 版以上的卡
    cs = open(os.path.join(ROOT, 'js', 'data', 'cards.js'), encoding='utf-8').read()
    cards = json.loads(cs[cs.index('{'):cs.rindex('}') + 1])['cards']
    prints = collections.Counter()
    for r in cards:
        if r[8] not in ('H', 'I', 'J'):
            continue
        m = re.fullmatch(r'(\d+)/(\d+)', str(r[10] or ''))
        if m and int(m.group(1)) > int(m.group(2)):
            continue
        prints[re.sub(r'[<>【】]', '', r[1])] += 1
    many = {k: v for k, v in sorted(prints.items(), key=lambda x: -x[1]) if v >= 4}
    path = os.path.join(ROOT, 'js', 'data', 'usage.js')
    with open(path, 'w', encoding='utf-8') as f:
        # 週次標籤用 json.dumps 寫成字串值，不直接塞進註解（避免資料裡的 */ 跳出註解變成程式碼）
        f.write('/* 由 tools/build_usage.py 從 decks.js 產生 */\n')
        f.write('window.CARD_USE_WEEK=' + json.dumps(str(data['week']['label']), ensure_ascii=False) + ';\n')
        f.write('window.CARD_USE=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
        f.write('window.CARD_PRINTS=' + json.dumps(many, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print(f'已產生 {path}：{len(out)} 種卡')


if __name__ == '__main__':
    main()
