"""Build the bundled HSK dictionary for Don Don HSK.

Sources (paths passed as arguments):
  1. complete.min.json  - drkameleon/complete-hsk-vocabulary (MIT): which words
     are in HSK 3.0 levels 1-9, plus traditional form, pinyin, pos, radical, freq.
  2. CVDICT.u8          - ph0ngp/CVDICT (CC BY-SA 4.0): Vietnamese meanings.
  3. hanviet.csv        - ph0ngp/hanviet-pinyin-wordlist (MIT): Han-Viet readings
     per traditional character, matched by the character's pinyin syllable.
"""
import ast
import csv
import json
import re
import sys
from collections import defaultdict

hsk_path, cvdict_path, hanviet_path, out_path = sys.argv[1:5]

# ---- 1. Han-Viet: (traditional char, numeric syllable) -> reading -----------
hv_exact = {}
hv_any = defaultdict(list)
with open(hanviet_path, encoding='utf-8') as fh:
    for row in csv.DictReader(fh):
        char, raw, py = row['char'], row['hanviet'], row['pinyin']
        try:
            readings = ast.literal_eval(raw)
        except (ValueError, SyntaxError):
            continue
        if not readings:
            continue
        reading = readings[0]
        hv_any[char].append(reading)
        if py and py != '*':
            hv_exact.setdefault((char, py.lower()), reading)
        else:
            hv_exact.setdefault((char, '*'), reading)


def han_viet(trad, numeric):
    """Compose a word's Han-Viet reading from its characters."""
    syls = [s.lower() for s in (numeric or '').split()]
    out = []
    for i, ch in enumerate(trad or ''):
        syl = syls[i] if i < len(syls) else ''
        reading = (
            hv_exact.get((ch, syl))
            or hv_exact.get((ch, '*'))
            or (hv_any[ch][0] if hv_any.get(ch) else '')
        )
        if not reading:
            return ''
        out.append(reading)
    return ' '.join(out)


# ---- 2. CVDICT: Vietnamese meanings ---------------------------------------
LINE = re.compile(r'^(\S+)\s+(\S+)\s+\[([^\]]*)\]\s+/(.*)/\s*$')
vi_exact = {}
vi_loose = {}
with open(cvdict_path, encoding='utf-8') as fh:
    for line in fh:
        if line.startswith('#') or not line.strip():
            continue
        m = LINE.match(line.rstrip('\n'))
        if not m:
            continue
        _trad, simp, numeric, body = m.groups()
        senses = [s.strip() for s in body.split('/') if s.strip()]
        if not senses:
            continue
        key = numeric.lower().replace(' ', '')
        vi_exact.setdefault((simp, key), senses)
        vi_loose.setdefault(simp, senses)


def meanings_for(simp, numeric):
    key = (numeric or '').lower().replace(' ', '')
    senses = vi_exact.get((simp, key)) or vi_loose.get(simp) or []
    kept, total = [], 0
    for sense in senses:
        if len(sense) > 90:
            sense = sense[:89].rstrip() + '…'
        kept.append(sense)
        total += len(sense)
        if len(kept) >= 3 or total > 150:
            break
    return '; '.join(kept)


# ---- 3. HSK 3.0 words ------------------------------------------------------
with open(hsk_path, encoding='utf-8') as fh:
    words = json.load(fh)

LEVELS = {f'n{i}': i for i in range(1, 8)}
rows, no_vi, no_hv = [], 0, 0
for w in words:
    levels = [LEVELS[l] for l in w.get('l', []) if l in LEVELS]
    if not levels:
        continue  # old HSK only: not part of HSK 3.0
    simp = w.get('s') or ''
    form = (w.get('f') or [{}])[0]
    tr = form.get('i') or {}
    pinyin = (tr.get('y') or '').strip()
    numeric = (tr.get('n') or '').strip()
    trad = (form.get('t') or simp).strip()
    if not simp or not pinyin:
        continue
    vi = meanings_for(simp, numeric)
    hv = han_viet(trad, numeric)
    if not vi:
        no_vi += 1
    if not hv:
        no_hv += 1
    rows.append([
        simp,
        pinyin,
        hv,
        min(levels),
        vi,
        ','.join(w.get('p') or []),
        (w.get('r') or '').strip(),
        int(w.get('q') or 0),
        trad if trad != simp else '',
    ])

rows.sort(key=lambda r: (r[3], r[7] or 10**9, r[0]))
payload = {
    'format': 'dondon-hsk-dictionary-v1',
    'fields': ['hanzi', 'pinyin', 'hanViet', 'level', 'meaning', 'pos', 'radical', 'frequency', 'traditional'],
    'sources': {
        'wordlist': 'drkameleon/complete-hsk-vocabulary (MIT) — HSK 3.0 levels 1–9',
        'meanings': 'ph0ngp/CVDICT (CC BY-SA 4.0), dịch từ CC-CEDICT',
        'hanViet': 'ph0ngp/hanviet-pinyin-wordlist (MIT)',
    },
    'license': 'CC BY-SA 4.0 (dữ liệu nghĩa tiếng Việt)',
    'entries': rows,
}
with open(out_path, 'w', encoding='utf-8') as fh:
    json.dump(payload, fh, ensure_ascii=False, separators=(',', ':'))

print(f'entries={len(rows)} missing_vi={no_vi} missing_hanviet={no_hv}')
from collections import Counter
print('per level', sorted(Counter(r[3] for r in rows).items()))
