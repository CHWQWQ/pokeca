"""把「價格/台版價格填寫表.xlsx」裡手動填的台版價格匯入網站。

用法：python tools/import_tw_prices.py
輸出 js/data/prices_tw.js，內容會併進 window.PRICES.tw（以卡片ID對應台幣價）
與 window.PRICES.twn（同名卡最便宜的台版價，給整副牌估價用）。
"""
import json, os, re
from openpyxl import load_workbook

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, '價格', '台版價格填寫表.xlsx')
OUT = os.path.join(ROOT, 'js', 'data', 'prices_tw.js')


def norm(name):
    return re.sub(r'[<>【】]', '', str(name or ''))


def main():
    wb = load_workbook(SRC, data_only=True)
    tw, twn, bad = {}, {}, []
    for m in ('H', 'I', 'J'):
        if m not in wb.sheetnames:
            continue
        for i, r in enumerate(wb[m].iter_rows(min_row=2, values_only=True), start=2):
            if not r or r[0] is None or r[7] in (None, ''):
                continue
            try:
                v = round(float(str(r[7]).replace(',', '').replace('NT$', '').strip()))
            except ValueError:
                bad.append(f'{m} 第{i}列「{r[4]}」：{r[7]!r}')
                continue
            if v <= 0:
                continue
            tw[str(int(r[0]))] = v
            k = norm(r[4])
            twn[k] = min(v, twn.get(k, v))
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('/* 由 tools/import_tw_prices.py 從 價格/台版價格填寫表.xlsx 產生，請勿手改 */\n')
        f.write('window.PRICES=window.PRICES||{meta:{twd_rate:0},p:{},n:{}};')
        f.write('PRICES.tw=' + json.dumps(tw, ensure_ascii=False, separators=(',', ':')) + ';')
        f.write('PRICES.twn=' + json.dumps(twn, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print(f'已匯入 {len(tw)} 張台版價格 → {OUT}')
    for b in bad:
        print('  略過（不是數字）', b)


if __name__ == '__main__':
    main()
