#!/usr/bin/env python3
"""Normalize the legacy illustration set once. Requires Pillow."""
import re
from pathlib import Path

from PIL import Image, ImageFilter, ImageStat

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
ART = PUBLIC / 'illustrations'
LANCZOS = Image.Resampling.LANCZOS


def clean_dead_files():
    # Only remove the obsolete wrappers around an existing WebP, never original SVG art.
    removed = 0
    for svg in ART.glob('*.svg'):
        source = svg.read_text(encoding='utf-8')
        name = re.sub(r'_[23]$', '', svg.stem) + '.webp'
        if (ART / name).is_file() and re.fullmatch(
            r'<svg [^>]*>\s*<image href="/illustrations/' + re.escape(name) + r'" [^>]*/>\s*</svg>\s*', source
        ):
            svg.unlink()
            removed += 1
    print(f"Removed {removed} legacy SVG wrappers")
    (PUBLIC / 'og-image.svg').unlink(missing_ok=True)
    # 山水 is a live vocabulary card. Keep the artwork in the runtime-cached folder.
    landscape = PUBLIC / 'brand/study-landscape.webp'
    if landscape.exists() and not (ART / landscape.name).exists():
        landscape.rename(ART / landscape.name)


def fix_school_study_white_strip():
    path = ART / 'school_study.webp'
    with Image.open(path) as im:
        bottom = im.crop((0, im.height - 4, im.width, im.height))
        if min(ImageStat.Stat(bottom).mean) < 242:
            return
        fixed = im.convert('RGB').crop((0, 0, im.width, im.height - 10)).resize((800, 500), LANCZOS)
    fixed.save(path, 'WEBP', quality=84, method=6)
    print('Removed white strip from', path.name)


def normalize_square_archetypes():
    for name in ['action_exchange', 'state_warm_sun', 'state_willing_heart',
                 'time_quarter_clock', 'work_effort']:
        path = ART / (name + '.webp')
        with Image.open(path) as source:
            if source.size != (510, 474):
                continue
            im = source.convert('RGB')
        bg = im.resize((800, 500), LANCZOS).filter(ImageFilter.GaussianBlur(18))
        fg = im.resize((round(im.width * 500 / im.height), 500), LANCZOS)
        fg = fg.filter(ImageFilter.UnsharpMask(radius=1.0, percent=80, threshold=3))
        bg.paste(fg, ((800 - fg.width) // 2, 0))
        bg.save(path, 'WEBP', quality=84, method=6)
        print('Normalized to 800x500:', path.name)


def upscale_word_cards():
    updated = 0
    for path in sorted((ART / 'words').glob('*.webp')):
        with Image.open(path) as im:
            if im.size != (384, 240):
                continue
            up = im.convert('RGB').resize((768, 480), LANCZOS)
        up = up.filter(ImageFilter.UnsharpMask(radius=1.1, percent=95, threshold=3))
        up.save(path, 'WEBP', quality=82, method=6)
        updated += 1
    print(f"Upscaled {updated} word illustrations to 768x480")


def optimize_og_image():
    path = PUBLIC / 'og-image.png'
    before = path.stat().st_size
    with Image.open(path) as im:
        if im.mode == 'P':
            return
        quantized = im.convert('RGB').quantize(colors=256, method=Image.Quantize.MEDIANCUT)
    quantized.save(path, 'PNG', optimize=True)
    print(f"Optimized og-image.png: {before // 1024}KB -> {path.stat().st_size // 1024}KB")


if __name__ == '__main__':
    clean_dead_files()
    fix_school_study_white_strip()
    normalize_square_archetypes()
    upscale_word_cards()
    optimize_og_image()
