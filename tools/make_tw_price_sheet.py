"""產生「台版價格填寫表」Excel：列出所有 H/I/J 標記的卡片，讓人手動填入台版價格。

用法：python tools/make_tw_price_sheet.py
若表格已存在，已填好的台版價格與備註會保留（以卡片ID對應），不會被覆蓋。
填完後執行 python tools/import_tw_prices.py 匯入網站。
"""
import json, os
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.worksheet.datavalidation import DataValidation

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, '價格', '台版價格填寫表.xlsx')
MARKS = ('H', 'I', 'J')
SUBS = ['寶可夢', '物品卡', '寶可夢道具', '支援者卡', '競技場卡', '基本能量卡', '特殊能量卡']
HEAD = ['卡片ID', '擴充包', '擴充包名稱', '卡號', '卡名', '分類', '日版參考價(NT$)', '台版價(NT$)', '備註']
COL_TW, COL_NOTE = 8, 9


def load_js(name):
    s = open(os.path.join(ROOT, 'js', 'data', name), encoding='utf-8').read()
    return json.loads(s[s.index('{'):s.rindex('}') + 1])


def old_values():
    """讀出舊表已填的資料，避免重新產生時把使用者填的價格洗掉。"""
    if not os.path.exists(OUT):
        return {}
    keep = {}
    wb = load_workbook(OUT, data_only=True)
    for m in MARKS:
        if m not in wb.sheetnames:
            continue
        for r in wb[m].iter_rows(min_row=2, values_only=True):
            if r and r[0] is not None and (r[COL_TW - 1] not in (None, '') or r[COL_NOTE - 1]):
                keep[int(r[0])] = (r[COL_TW - 1], r[COL_NOTE - 1])
    return keep


def main():
    db, pr = load_js('cards.js'), load_js('prices.js')
    rate = pr['meta']['twd_rate']
    keep = old_values()
    prods = db['products']
    order = {i: i for i in range(len(prods))}

    wb = Workbook()
    info = wb.active
    info.title = '說明'
    for line in [
        ['台版價格填寫表'],
        [],
        ['1. H、I、J 三個分頁各是一種標記的全部卡片，依擴充包、卡號排序。'],
        ['2. 只要在黃色的「台版價(NT$)」欄填數字（台幣，整數即可），不用每張都填。'],
        ['3. 「日版參考價」是歐洲 Cardmarket 日版行情換算的台幣，僅供對照。'],
        ['4. 不要改「卡片ID」欄，匯入時靠它對應卡片。'],
        ['5. 填完存檔後執行：python tools/import_tw_prices.py'],
        ['6. 沒填的卡，網站會繼續顯示日版估價。'],
    ]:
        info.append(line)
    info['A1'].font = Font(size=14, bold=True)
    info.column_dimensions['A'].width = 80

    yellow = PatternFill('solid', fgColor='FFF4B8')
    gray = Font(color='999999')
    total = filled = 0
    for m in MARKS:
        ws = wb.create_sheet(m)
        ws.append(HEAD)
        for c in ws[1]:
            c.font = Font(bold=True, color='FFFFFF')
            c.fill = PatternFill('solid', fgColor='3B3486')
            c.alignment = Alignment(horizontal='center')
        rows = [r for r in db['cards'] if r[8] == m]
        rows.sort(key=lambda r: (order.get(r[9], 0), str(r[10] or ''), r[0]))
        for r in rows:
            eur = pr['p'].get(str(r[0]))
            jp = max(1, round(eur * rate)) if eur else None
            tw, note = keep.get(r[0], (None, None))
            p = prods[r[9]] if r[9] is not None and r[9] < len(prods) else ['', '']
            ws.append([r[0], p[0], p[1], r[10] or '', r[1], SUBS[r[2]] if r[2] < len(SUBS) else '', jp, tw, note])
            total += 1
            filled += tw not in (None, '')
        n = ws.max_row
        for i in range(2, n + 1):
            ws.cell(i, 1).font = gray
            ws.cell(i, COL_TW).fill = yellow
        dv = DataValidation(type='decimal', operator='greaterThanOrEqual', formula1='0',
                            showErrorMessage=True, error='請填數字（台幣）')
        dv.add(f'H2:H{n}')
        ws.add_data_validation(dv)
        for col, w in zip('ABCDEFGHI', [9, 9, 34, 10, 26, 11, 15, 13, 20]):
            ws.column_dimensions[col].width = w
        ws.freeze_panes = 'B2'
        ws.auto_filter.ref = f'A1:I{n}'

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    wb.save(OUT)
    print(f'已產生 {OUT}：共 {total} 張，保留已填價格 {filled} 張')


if __name__ == '__main__':
    main()
