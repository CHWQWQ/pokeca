"""E:\\pokar\\rules\\rules.json → js/data/rules.js（只讀 E:\\pokar；PDF 不複製，只留官網連結）"""
import json, os
SRC = r'E:/pokar/rules/rules.json'
OUT = os.path.join(os.path.dirname(__file__), '..', 'js', 'data', 'rules.js')
d = json.load(open(SRC, encoding='utf-8'))
keep = ('key', 'title', 'summary', 'effective_date', 'source_url', 'data', 'note')
out = {
    'checked_at': d['checked_at'], 'season': d.get('season'), 'note': d.get('note'),
    'rules': {r['key']: {k: r.get(k) for k in keep} for r in d['rules']},
    'documents': [{k: x.get(k) for k in ('title', 'updated', 'pdf_url', 'source_url')} for x in d['documents']],
}
open(OUT, 'w', encoding='utf-8').write('window.RULES=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
print('rules', len(out['rules']), 'docs', len(out['documents']))
