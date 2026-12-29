#!/usr/bin/env python3
"""Rebuild the checked-in Chinese webfonts when the lessons change.

Requires Python 3.10+, fonttools[woff] (tested with 4.61.1, brotli 1.2.1)
fonts-noto-cjk (Sans 2.004, Serif 2.003) and the two PlangothicP[12]-Regular.ttf
files from https://github.com/Fitzgerald-Porthmouth-Koenigsegg/Plangothic_Project/releases/tag/V2.9.5795.
Run python3 scripts/build-hanzi-fonts.py --extra /path/to/ttfs [--source /path/to/ttcs].
The web build uses the generated files and never needs Python or a CDN.
"""
import argparse
import hashlib
import re
from bisect import bisect_left
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'src/fonts'
CJK = re.compile(r'[\u2e80-\u2fdf\u2ff0-\u2ffb\u3000-\u303f\u3400-\u4dbf\u4e00-\u9fff'
                 r'\uf900-\ufaff\uff01-\uff60\U00020000-\U000323af]')
EXTENDED = {
    'PlangothicP1-Regular.ttf': '550b5d0775b15405946b18f4843df439a51e69508d7e6778d94c1f7a53dc5ad6',
    'PlangothicP2-Regular.ttf': '681933370adfe0fc7253f77735275a82fea09fe4f8adba907bdeb46c110daf8f',
}
ENTRY_POINTS = {
    'HomeDashboard.tsx', 'DailyHanziCard.tsx', 'dailyTips.ts', 'WelcomeCenter.tsx',
    'starterDeck.ts', 'NavigationMenu.tsx', 'seoManager.ts', 'DictionaryStudio.tsx',
    'PictureWordCard.tsx', 'ReadingStudio.tsx', 'LessonWordHero.tsx',
}


def points(text):
    return set(map(ord, CJK.findall(text)))


def corpus():
    first = points('中文你好中国学习早上好早安欢迎下午晚上晚安学生老师再见谢谢朋友家学校汉字咚书水'
                   '今明天人高中小你我他她爱写听读说译的了不个在到语文温暖天气很好和时间美丽！好吗？'
                   '星期五月日火山木金土门去来一二三四六七八九十还是你喝茶还是喝咖啡工作喜欢阅读给格独体')
    # Ideographic description operators appear in decompositions, including imported ones.
    study = set(range(0x2FF0, 0x2FFC))
    for file in (ROOT / 'src').rglob('*'):
        if file.suffix not in ('.ts', '.tsx', '.json') or file.name == 'hskDictionary.json':
            continue
        if '.test.' in file.name or '__tests__' in file.parts:
            continue
        text = file.read_text(encoding='utf-8')
        study.update(points(text))
        if file.name in ENTRY_POINTS:
            first.update(points(text))
        if file.name in {'pictureWords.ts', 'chineseData.ts', 'readingLibrary.ts', 'readingEveryday.ts'}:
            for title in re.findall(r"(?:title:\s*'|picture\('[^']+',\s*')([^']+)'", text):
                first.update(points(title))
        if file.name == 'notebooksAndTopics.ts':
            for title in re.findall(r"chineseTitle:\s*'([^']+)'", text):
                first.update(points(title))
        if file.name in {'chineseData.ts', 'notebooksAndTopics.ts'}:
            for word in re.findall(r"hanzi:\s*'([^']{1,5})'", text):
                first.update(points(word))

    # These are literal regex end points, not content in a lesson.
    study.difference_update({0x9FFF, 0xFAFF})
    # Keep the full unified block for user input, plus rare dictionary forms.
    lookup = set(range(0x4E00, 0xA000))
    lookup.update(points((ROOT / 'src/data/dictionary/hskDictionary.json').read_text(encoding='utf-8')))
    for file in (ROOT / 'public/dict/v2').rglob('*.json'):
        if 'idx' not in file.parts:
            lookup.update(points(file.read_text(encoding='utf-8')))
    return first, study - first, lookup - first - study


def ranges(chars):
    result = []
    for code in sorted(chars):
        if result and result[-1][1] == code - 1:
            result[-1][1] = code
        else:
            result.append([code, code])
    return ','.join(f'U+{a:X}-{b:X}' if a != b else f'U+{a:X}' for a, b in result)


def render(job):
    source, family, weight, group, chars = job
    bold = weight == 700
    style = 'Bold' if bold else 'Regular'
    extended = source.suffix == '.ttf'
    if extended:
        font = TTFont(source, recalcTimestamp=False)
    else:
        path = source / f'Noto{family}CJK-{style}.ttc'
        font = TTFont(path, fontNumber=2, recalcTimestamp=False)
        if font['name'].getDebugName(1) != f'Noto {family} CJK SC':
            raise ValueError(f'Expected Simplified Chinese face in {path}')
    chars = set(chars) & font.getBestCmap().keys()
    if not chars:
        raise ValueError(f'Empty font subset: {group}')
    options = subset.Options()
    options.hinting = False
    options.layout_features = []
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    options.recalc_timestamp = False
    options.drop_tables.extend(['BASE', 'vhea', 'vmtx', 'VORG', 'STAT', 'FFTM'])
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=chars)
    subsetter.subset(font)

    # Unique embedded names for modified fonts. Preserve copyright and license.
    name = f'DonDon {family} SC {group}'
    full = f'{name} {style}'
    postscript = full.replace(' ', '')
    for key, value in [(1, name), (3, postscript), (4, full), (6, postscript)]:
        font['name'].setName(value, key, 3, 1, 0x409)
    if 'CFF ' in font:
        cff = font['CFF '].cff
        cff.fontNames[0] = postscript
        cff.topDictIndex[0].FamilyName = name
        cff.topDictIndex[0].FullName = full
    lookup = group.startswith('lookup')
    stem = group if lookup else f'{family.lower()}-{weight}-{group}'
    file = OUT / f'hanzi-{stem}.woff2'
    font.flavor = 'woff2'
    font.save(file)
    with TTFont(file) as packed:
        # fontTools may also include a mirrored partner for punctuation.
        if not chars.issubset(packed.getBestCmap()):
            raise ValueError(f'Character map mismatch: {file}')
    print(file.name, len(chars), file.stat().st_size, flush=True)
    # WebKit may resolve a local family even when it cannot draw the requested glyph.
    return f"""@font-face {{
  font-family: 'Noto {family} SC';
  font-weight: {weight};
  font-display: swap;
  src: url('./{file.name}?no-inline') format('woff2');
  unicode-range: {ranges(chars)};
}}
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=Path('/usr/share/fonts/opentype/noto'))
    parser.add_argument('--extra', type=Path, required=True)
    args = parser.parse_args()
    first, study, lookup = corpus()
    OUT.mkdir(exist_ok=True)
    jobs = []
    for family, weight in [('Sans', 400), ('Serif', 400), ('Serif', 700)]:
        jobs.append((args.source, family, weight, 'start', first))
        jobs.append((args.source, family, weight, 'study', study))
    # Keep fallback requests small even when a query contains just one rare glyph.
    with TTFont(args.source / 'NotoSansCJK-Regular.ttc', fontNumber=2, lazy=True) as font:
        supported = set(font.getBestCmap())
    if not (first | study).issubset(supported):
        raise ValueError('A lesson needs extra glyphs. Include them in an offline subset.')
    codes = sorted(lookup & supported)
    # Retain the boundaries of the original ~800-glyph files. Moving one word
    # into the offline lessons must not invalidate every later dictionary font.
    stops = (
        0x5095, 0x5467, 0x57C2, 0x5B21, 0x5EBF, 0x6243, 0x65CB, 0x695B,
        0x6CB6, 0x7010, 0x736A, 0x76B9, 0x7A19, 0x7D82, 0x80F0, 0x8448,
        0x877B, 0x8AC3, 0x8E40, 0x91B1, 0x94E9, 0x985B, 0x9BA8, 0x9EDF,
        0x110000,
    )
    start = 0
    for index, stop in enumerate(stops):
        end = bisect_left(codes, stop, start)
        if end > start:
            jobs.append((args.source, 'Sans', 400, f'lookup-{index:02}', codes[start:end]))
        start = end
    # Include the dictionary's supplementary-plane ideographs, not an entire second CJK font.
    missing = lookup - supported
    for index, (name, digest) in enumerate(EXTENDED.items(), 1):
        source = args.extra / name
        if hashlib.sha256(source.read_bytes()).hexdigest() != digest:
            raise ValueError(f'Expected Plangothic V2.9.5795: {name}')
        with TTFont(source, lazy=True) as font:
            chars = missing & font.getBestCmap().keys()
        if chars:
            jobs.append((source, 'Sans', 400, f'lookup-ext{index}', chars))
            missing.difference_update(chars)
    if missing:
        raise ValueError(f'Missing dictionary glyphs: {sorted(missing)}')
    header = '/* Generated by scripts/build-hanzi-fonts.py. SIL OFL 1.1, see /fonts/DonDonSC-OFL.txt. */\n'
    with ProcessPoolExecutor(max_workers=3) as pool:
        css = header + '\n'.join(pool.map(render, jobs))
    (OUT / 'hanzi.css').write_text(css, encoding='utf-8')
    for file in OUT.glob('hanzi-*.woff2'):
        if file.name not in css:
            file.unlink()


if __name__ == '__main__':
    main()
