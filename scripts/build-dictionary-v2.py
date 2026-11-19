#!/usr/bin/env python3
"""Build the sharded large Chinese-Vietnamese-English dictionary (v2) for Don-Don HSK.

Verified open-licensed sources (paths passed as CLI arguments):
  1. complete.min.json  - drkameleon/complete-hsk-vocabulary (MIT)
     HSK 2.0 (o1..o6) & HSK 3.0 (n1..n7) levels, pos, radical, frequency, pinyin.
  2. CVDICT.u8          - ph0ngp/CVDICT (CC BY-SA 4.0)
     ~122,591 Vietnamese definitions translated from CC-CEDICT.
  3. cedict_ts.u8       - MDBG CC-CEDICT (CC BY-SA 4.0)
     ~125,446 English definitions, classifiers (CL:), see-also / variant links.
  4. hanviet.csv        - ph0ngp/hanviet-pinyin-wordlist (MIT)
     Han-Viet readings per traditional character + numeric pinyin syllable.

Outputs into <out_dir> (e.g. public/dict/v2):
  - manifest.json       Version, entryCount, shard/index counts, per-file sha256 & sizes, licenses.
  - shards/e-000.json .. e-255.json   Hash-partitioned entries (< 100 KB gzipped each).
  - idx/hz-000.json ..   Hanzi prefix index (simplified + traditional).
  - idx/py-000.json ..   Diacritic-stripped pinyin index.
  - idx/vi-000.json ..   Vietnamese keyword + bigram inverted index (reverse lookup).
  - idx/en-000.json ..   English keyword inverted index.
  - idx/hv-000.json ..   Han-Viet index.
"""

from __future__ import annotations

import ast
import csv
import gzip
import hashlib
import json
import os
import re
import sys
import unicodedata
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

_SCRIPT_DIR = str(Path(__file__).resolve().parent)
if _SCRIPT_DIR not in sys.path:
    sys.path.insert(0, _SCRIPT_DIR)
from dict_build_safety import run_safe_staged_build, validate_output_dir

ENTRY_SHARD_COUNT = 256
HZ_BUCKET_COUNT = 128
PY_BUCKET_COUNT = 256
VI_BUCKET_COUNT = 256
EN_BUCKET_COUNT = 256
HV_BUCKET_COUNT = 128

MAX_GZIP_BYTES = 100 * 1024  # Hard limit: < 100 KB gzipped per file

# ---- Deterministic FNV-1a 32-bit hash (must match TypeScript fnv1a32Utf8) ---
def fnv1a32(text: str) -> int:
    h = 0x811C9DC5
    for b in text.encode("utf-8"):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


# ---- Pinyin & text normalization --------------------------------------------
TONE_MAP = {
    "a": ["a", "ā", "á", "ǎ", "à", "a"],
    "e": ["e", "ē", "é", "ě", "è", "e"],
    "i": ["i", "ī", "í", "ǐ", "ì", "i"],
    "o": ["o", "ō", "ó", "ǒ", "ò", "o"],
    "u": ["u", "ū", "ú", "ǔ", "ù", "u"],
    "ü": ["ü", "ǖ", "ǘ", "ǚ", "ǜ", "ü"],
    "A": ["A", "Ā", "Á", "Ǎ", "À", "A"],
    "E": ["E", "Ē", "É", "Ě", "È", "E"],
    "I": ["I", "Ī", "Í", "Ǐ", "Ì", "I"],
    "O": ["O", "Ō", "Ó", "Ǒ", "Ò", "O"],
    "U": ["U", "Ū", "Ú", "Ǔ", "Ù", "U"],
    "Ü": ["Ü", "Ǖ", "Ǘ", "Ǚ", "Ǜ", "Ü"],
}

SYLLABLE_RE = re.compile(r"^([A-Za-züÜ:]+)([1-5])?$")


def normalize_numeric_pinyin(raw: str) -> str:
    """Normalize numeric pinyin into stable lowercase space-separated form.

    Example: 'Lü4 shi1' -> 'lu:4 shi1', 'Ni3  hao3' -> 'ni3 hao3'.
    """
    if not raw:
        return ""
    s = raw.strip().replace("ü", "u:").replace("Ü", "u:").replace("v", "u:")
    # Preserve letters/digits/colons/spaces; collapse whitespace
    parts = [p.lower() for p in s.split() if p]
    return " ".join(parts)


def syllable_to_tone_mark(syllable: str) -> str:
    """Convert a single numeric pinyin syllable (e.g. 'dian4', 'nu:3') to tone-marked."""
    s = syllable.strip().replace("u:", "ü").replace("U:", "Ü")
    m = SYLLABLE_RE.match(s)
    if not m:
        return s
    base, tone_str = m.groups()
    if not tone_str:
        return base
    tone = int(tone_str)
    if tone == 5 or tone < 1 or tone > 5:
        return base

    low = base.lower()
    # Standard pinyin tone placement rule:
    # 1. 'a' or 'e' always takes the tone mark.
    # 2. In 'ou', 'o' takes the mark.
    # 3. Otherwise the last vowel takes the mark.
    target_idx = -1
    for vowel in ("a", "e"):
        idx = low.find(vowel)
        if idx != -1:
            target_idx = idx
            break
    if target_idx == -1:
        idx = low.find("ou")
        if idx != -1:
            target_idx = idx
    if target_idx == -1:
        for i in range(len(low) - 1, -1, -1):
            if low[i] in ("a", "e", "i", "o", "u", "ü"):
                target_idx = i
                break

    if target_idx == -1:
        return base
    ch = base[target_idx]
    marked = TONE_MAP.get(ch, [ch] * 6)[tone]
    return base[:target_idx] + marked + base[target_idx + 1 :]


def numeric_to_tone_pinyin(numeric: str) -> str:
    """Convert space-separated numeric pinyin into tone-marked pinyin."""
    if not numeric:
        return ""
    tokens = numeric.split()
    return " ".join(syllable_to_tone_mark(tok) for tok in tokens)


def strip_diacritics(text: str) -> str:
    if not text:
        return ""
    text = text.replace("đ", "d").replace("Đ", "d")
    nfd = unicodedata.normalize("NFD", text)
    stripped = "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn")
    return stripped.lower()


def pinyin_no_space(numeric: str) -> str:
    """Return diacritic-stripped, tone-stripped, space-removed pinyin key."""
    s = numeric.lower().replace("u:", "u").replace("ü", "u")
    s = re.sub(r"([a-z])[1-5]", r"\1", s)
    s = re.sub(r"[^a-z0-9]", "", s)
    return s


# ---- CEDICT / CVDICT line parsing -------------------------------------------
CEDICT_LINE_RE = re.compile(r"^(\S+)\s+(\S+)\s+\[([^\]]*)\]\s+/(.*)/\s*$")
CL_PREFIX_RE = re.compile(r"^CL:(.*)$")
SEE_PATTERNS = (
    re.compile(r"^(?:see also|see|also written|variant of|old variant of|archaic variant of|same as|abbr\. for|short for|erhua variant of)\s+(.+)$", re.I),
)
HANZI_REF_RE = re.compile(r"(?:([\u3400-\u9fff]+)\|)?([\u3400-\u9fff]+)(?:\[([^\]]+)\])?")
CEDICT_INLINE_BRACKET_RE = re.compile(r"\[[^\]]+\]")
TOKEN_WORD_RE = re.compile(r"[a-z0-9]+")

VI_STOPWORDS = {
    "la", "cua", "va", "co", "khong", "trong", "cho", "mot", "cac", "nhung",
    "nguoi", "cai", "su", "duoc", "bi", "theo", "voi", "tu", "den", "ra",
    "vao", "len", "xuong", "nhu", "hay", "hoac", "nhung", "thi", "ma", "tai",
    "ve", "de", "boi", "vi", "nay", "kia", "do", "day", "khi", "sau", "truoc",
    "dang", "da", "se", "rat", "qua", "cung", "chi", "con", "van", "nen",
    "phai", "can", "muon", "biet", "lam", "xem", "thu", "loai", "cach",
    "dung", "chi", "tieng", "long", "nghia", "bong", "dai", "loan", "trung",
    "quoc", "ho", "ten", "bien", "the",
}

EN_STOPWORDS = {
    "a", "an", "the", "to", "of", "in", "on", "at", "by", "for", "from", "with",
    "and", "or", "as", "be", "is", "are", "was", "were", "it", "its", "of",
    "sb", "sth", "one", "ones", "fig", "lit", "abbr", "cl", "etc", "see",
    "also", "variant", "old", "used", "into", "out", "up", "down", "over",
    "under", "about", "that", "this", "which", "who", "whom", "whose", "what",
    "not", "no", "so", "but", "if", "than", "then", "very", "more", "most",
    "such", "can", "may", "will", "would", "could", "should", "have", "has",
    "had", "do", "does", "did", "make", "take", "get", "give", "go", "come",
    "tw", "pr", "prc", "dialect", "colloquial", "formal", "literary", "slang",
    "surname", "name", "person", "place", "city", "county", "province", "district",
    "town", "river", "mountain", "dynasty", "chinese", "china", "taiwan",
}


def parse_classifiers(cl_raw: str) -> list[str]:
    """Parse CEDICT 'CL:臺|台[tai2],部[bu4]' into ['台|tái', '部|bù']."""
    out: list[str] = []
    seen: set[str] = set()
    for part in cl_raw.split(","):
        part = part.strip()
        if not part:
            continue
        m = HANZI_REF_RE.search(part)
        if not m:
            continue
        _trad, simp, py_num = m.groups()
        py_marked = numeric_to_tone_pinyin(normalize_numeric_pinyin(py_num or "")) if py_num else ""
        item = f"{simp}|{py_marked}" if py_marked else simp
        if item not in seen:
            seen.add(item)
            out.append(item)
    return out


def parse_see_also(sense: str) -> list[str]:
    """Extract simplified Hanzi cross-references from 'see also ...' / 'variant of ...'."""
    refs: list[str] = []
    for pat in SEE_PATTERNS:
        m = pat.match(sense.strip())
        if not m:
            continue
        tail = m.group(1)
        for hm in HANZI_REF_RE.finditer(tail):
            _trad, simp, _py = hm.groups()
            if simp and simp not in refs:
                refs.append(simp)
    return refs


def parse_cedict_header(path: str) -> dict[str, str]:
    meta: dict[str, str] = {}
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            if not line.startswith("#"):
                break
            if line.startswith("#! "):
                k, _, v = line[3:].strip().partition("=")
                if k:
                    meta[k.strip()] = v.strip()
    return meta


def load_hanviet(path: str) -> tuple[dict[tuple[str, str], str], dict[str, list[str]]]:
    hv_exact: dict[tuple[str, str], str] = {}
    hv_any: dict[str, list[str]] = defaultdict(list)
    with open(path, encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            char, raw, py = row["char"], row["hanviet"], row["pinyin"]
            try:
                readings = ast.literal_eval(raw)
            except (ValueError, SyntaxError):
                continue
            if not readings:
                continue
            reading = readings[0]
            hv_any[char].append(reading)
            if py and py != "*":
                norm_py = normalize_numeric_pinyin(py)
                hv_exact.setdefault((char, norm_py), reading)
                hv_exact.setdefault((char, py.lower()), reading)
            else:
                hv_exact.setdefault((char, "*"), reading)
    return hv_exact, hv_any


def compose_hanviet(
    trad: str,
    numeric: str,
    hv_exact: dict[tuple[str, str], str],
    hv_any: dict[str, list[str]],
) -> str:
    if not trad:
        return ""
    syls = numeric.split() if numeric else []
    out: list[str] = []
    for i, ch in enumerate(trad):
        # Skip non-Hanzi characters (e.g. digits/Latin in "3C", "2019...")
        if not ("\u3400" <= ch <= "\u9fff"):
            return ""
        syl = syls[i] if i < len(syls) else ""
        syl_alt = syl.replace("u:", "v")
        reading = (
            hv_exact.get((ch, syl))
            or hv_exact.get((ch, syl_alt))
            or hv_exact.get((ch, "*"))
            or (hv_any[ch][0] if hv_any.get(ch) else "")
        )
        if not reading:
            return ""
        out.append(reading)
    return " ".join(out)


def dedup_preserve(items: list[str], limit: int = 12) -> list[str]:
    out: list[str] = []
    seen: set[str] = set()
    for it in items:
        clean = it.strip()
        if not clean:
            continue
        k = clean.lower()
        if k in seen:
            continue
        seen.add(k)
        out.append(clean)
        if len(out) >= limit:
            break
    return out


def compute_rank_score(entry: dict[str, Any]) -> int:
    """Higher score = more common / prioritized in search results."""
    score = 0
    h3 = entry.get("h3")
    h2 = entry.get("h2")
    if isinstance(h3, int) and 1 <= h3 <= 7:
        score += (9 - h3) * 100
    if isinstance(h2, int) and 1 <= h2 <= 6:
        score += (8 - h2) * 60
    freq = entry.get("f")
    if isinstance(freq, int) and freq > 0:
        if freq <= 500:
            score += 240
        elif freq <= 2000:
            score += 180
        elif freq <= 6000:
            score += 120
        elif freq <= 15000:
            score += 60
        else:
            score += 20
    # Prefer entries with Vietnamese meanings
    if entry.get("vi"):
        score += 40
    # Slight preference for concise words (2-char words over very long phrases)
    slen = len(entry["s"])
    if slen <= 2:
        score += 25
    elif slen <= 4:
        score += 12
    return score


def extract_vi_tokens(vi_list: list[str]) -> list[tuple[str, int]]:
    """Extract normalized Vietnamese tokens + bigrams with quality weight."""
    tokens: dict[str, int] = {}
    for sense_idx, sense in enumerate(vi_list):
        # Clean parenthetical notes for exact sense scoring
        cleaned = re.sub(r"\([^)]*\)", " ", sense)
        cleaned = CEDICT_INLINE_BRACKET_RE.sub(" ", cleaned)
        # Split on semicolons / commas to detect exact sub-senses
        sub_senses = re.split(r"[;,.]", cleaned)
        for sub in sub_senses:
            plain = strip_diacritics(sub).strip()
            words = TOKEN_WORD_RE.findall(plain)
            if not words:
                continue
            # Exact short phrase (1..3 words) gets highest weight
            if 1 <= len(words) <= 3:
                exact_phrase = " ".join(words)
                if len(exact_phrase) >= 2 and exact_phrase not in VI_STOPWORDS:
                    w = 500 if sense_idx == 0 else 360
                    tokens[exact_phrase] = max(tokens.get(exact_phrase, 0), w)
            # Bigrams
            for i in range(len(words) - 1):
                bg = f"{words[i]} {words[i + 1]}"
                if len(words[i]) >= 2 and len(words[i + 1]) >= 2:
                    w = 260 if sense_idx == 0 else 180
                    tokens[bg] = max(tokens.get(bg, 0), w)
            # Single words
            for word in words:
                if len(word) < 2 or word in VI_STOPWORDS:
                    continue
                w = 120 if (sense_idx == 0 and len(words) <= 3) else 70
                tokens[word] = max(tokens.get(word, 0), w)
    return list(tokens.items())


def extract_en_tokens(en_list: list[str]) -> list[tuple[str, int]]:
    """Extract normalized English tokens + exact short phrases with quality weight."""
    tokens: dict[str, int] = {}
    for sense_idx, sense in enumerate(en_list):
        cleaned = re.sub(r"\([^)]*\)", " ", sense)
        cleaned = CEDICT_INLINE_BRACKET_RE.sub(" ", cleaned)
        sub_senses = re.split(r"[;,.]", cleaned)
        for sub in sub_senses:
            plain = strip_diacritics(sub).strip()
            words = TOKEN_WORD_RE.findall(plain)
            if not words:
                continue
            # Remove leading 'to ' for English verbs like "to learn" -> "learn"
            if len(words) >= 2 and words[0] == "to":
                words = words[1:]
            if 1 <= len(words) <= 2:
                phrase = " ".join(words)
                if len(phrase) >= 2 and phrase not in EN_STOPWORDS:
                    w = 480 if sense_idx == 0 else 340
                    tokens[phrase] = max(tokens.get(phrase, 0), w)
            for word in words:
                if len(word) < 2 or word in EN_STOPWORDS:
                    continue
                w = 120 if (sense_idx == 0 and len(words) <= 2) else 70
                tokens[word] = max(tokens.get(word, 0), w)
    return list(tokens.items())


def write_json_and_measure(path: Path, data: Any) -> dict[str, Any]:
    raw_bytes = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(raw_bytes)
    gz_bytes = gzip.compress(raw_bytes, compresslevel=6)
    sha256 = hashlib.sha256(raw_bytes).hexdigest()
    return {
        "bytes": len(raw_bytes),
        "gzipBytes": len(gz_bytes),
        "sha256": sha256,
    }


def main() -> None:
    if len(sys.argv) < 6:
        print(
            "Usage: build-dictionary-v2.py <complete.min.json> <CVDICT.u8> <cedict_ts.u8> <hanviet.csv> <out_dir>",
            file=sys.stderr,
        )
        sys.exit(2)

    hsk_path, cvdict_path, cedict_path, hanviet_path, out_dir_str = sys.argv[1:6]
    try:
        out_dir = validate_output_dir(Path(out_dir_str), expected_subdir=None)
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(2)

    print("1/6 Loading Han-Viet readings...")
    hv_exact, hv_any = load_hanviet(hanviet_path)

    print("2/6 Loading HSK 2.0 & 3.0 metadata (complete-hsk-vocabulary)...")
    with open(hsk_path, encoding="utf-8") as fh:
        hsk_raw = json.load(fh)

    OLD_LEVELS = {f"o{i}": i for i in range(1, 7)}
    NEW_LEVELS = {f"n{i}": i for i in range(1, 8)}

    # Keyed by (simplified, normalized_numeric_pinyin) and fallback by simplified
    hsk_exact: dict[tuple[str, str], dict[str, Any]] = {}
    hsk_by_simp: dict[str, dict[str, Any]] = {}
    for w in hsk_raw:
        simp = (w.get("s") or "").strip()
        if not simp:
            continue
        lv_list = w.get("l") or []
        h2_vals = [OLD_LEVELS[l] for l in lv_list if l in OLD_LEVELS]
        h3_vals = [NEW_LEVELS[l] for l in lv_list if l in NEW_LEVELS]
        h2 = min(h2_vals) if h2_vals else None
        h3 = min(h3_vals) if h3_vals else None
        pos = [p for p in (w.get("p") or []) if p]
        rad = (w.get("r") or "").strip()
        freq = int(w.get("q") or 0)
        forms = w.get("f") or []
        meta_base = {
            "h2": h2,
            "h3": h3,
            "pos": pos,
            "rad": rad,
            "f": freq,
        }
        if simp not in hsk_by_simp:
            hsk_by_simp[simp] = {**meta_base}
        else:
            # Keep lowest (most basic) level if duplicated
            prev = hsk_by_simp[simp]
            if h2 is not None and (prev["h2"] is None or h2 < prev["h2"]):
                prev["h2"] = h2
            if h3 is not None and (prev["h3"] is None or h3 < prev["h3"]):
                prev["h3"] = h3
            if freq and (not prev["f"] or freq < prev["f"]):
                prev["f"] = freq

        for form in forms:
            tr = form.get("i") or {}
            pyn = normalize_numeric_pinyin(tr.get("n") or "")
            py_marked = (tr.get("y") or "").strip()
            trad = (form.get("t") or simp).strip()
            cl_hsk = [c for c in (form.get("c") or []) if c]
            en_hsk = [m.strip() for m in (form.get("m") or []) if m and m.strip()]
            if pyn:
                rec = hsk_exact.get((simp, pyn))
                if not rec:
                    hsk_exact[(simp, pyn)] = {
                        **meta_base,
                        "py": py_marked,
                        "t": trad,
                        "cl": cl_hsk,
                        "en": en_hsk,
                    }
                else:
                    if h2 is not None and (rec["h2"] is None or h2 < rec["h2"]):
                        rec["h2"] = h2
                    if h3 is not None and (rec["h3"] is None or h3 < rec["h3"]):
                        rec["h3"] = h3

    print(f"    Loaded {len(hsk_raw)} HSK entries ({len(hsk_exact)} exact forms)")

    print("3/6 Parsing CC-CEDICT and CVDICT and merging by stable wordId...")
    cvdict_header = parse_cedict_header(cvdict_path)
    cedict_header = parse_cedict_header(cedict_path)

    # Master merged map keyed by stable wordId = f"{simp}|{pyn}"
    merged: dict[str, dict[str, Any]] = {}

    def ensure_slot(simp: str, trad: str, pyn: str) -> dict[str, Any]:
        wid = f"{simp}|{pyn}"
        slot = merged.get(wid)
        if slot is None:
            slot = {
                "id": wid,
                "s": simp,
                "t": trad if trad and trad != simp else "",
                "pyn": pyn,
                "py": "",
                "vi": [],
                "en": [],
                "cl": [],
                "see": [],
            }
            merged[wid] = slot
        elif not slot["t"] and trad and trad != simp:
            slot["t"] = trad
        return slot

    # 3a. Read CC-CEDICT (English meanings, CL:, see also)
    cedict_lines = 0
    with open(cedict_path, encoding="utf-8") as fh:
        for line in fh:
            if line.startswith("#") or not line.strip():
                continue
            m = CEDICT_LINE_RE.match(line.rstrip("\r\n"))
            if not m:
                continue
            trad, simp, raw_pyn, body = m.groups()
            pyn = normalize_numeric_pinyin(raw_pyn)
            if not simp or not pyn:
                continue
            senses = [s.strip() for s in body.split("/") if s.strip()]
            if not senses:
                continue
            cedict_lines += 1
            slot = ensure_slot(simp, trad, pyn)
            en_kept: list[str] = []
            for sense in senses:
                cl_m = CL_PREFIX_RE.match(sense)
                if cl_m:
                    slot["cl"].extend(parse_classifiers(cl_m.group(1)))
                    continue
                refs = parse_see_also(sense)
                if refs:
                    slot["see"].extend(refs)
                en_kept.append(sense)
            if en_kept:
                slot["en"].extend(en_kept)

    # 3b. Read CVDICT (Vietnamese meanings)
    cvdict_lines = 0
    with open(cvdict_path, encoding="utf-8") as fh:
        for line in fh:
            if line.startswith("#") or not line.strip():
                continue
            m = CEDICT_LINE_RE.match(line.rstrip("\r\n"))
            if not m:
                continue
            trad, simp, raw_pyn, body = m.groups()
            pyn = normalize_numeric_pinyin(raw_pyn)
            if not simp or not pyn:
                continue
            senses = [s.strip() for s in body.split("/") if s.strip()]
            if not senses:
                continue
            cvdict_lines += 1
            slot = ensure_slot(simp, trad, pyn)
            for sense in senses:
                cl_m = CL_PREFIX_RE.match(sense)
                if cl_m:
                    slot["cl"].extend(parse_classifiers(cl_m.group(1)))
                    continue
                # Extract references if Vietnamese sense has inline "xem thêm ..."
                if "xem thêm" in sense.lower() or "biến thể của" in sense.lower():
                    for hm in HANZI_REF_RE.finditer(sense):
                        _t, s_ref, _p = hm.groups()
                        if s_ref and s_ref != simp:
                            slot["see"].append(s_ref)
                slot["vi"].append(sense)

    # 3c. Ensure all HSK 2.0/3.0 entries exist & enrich merged entries
    for (simp, pyn), meta in hsk_exact.items():
        if not simp or not pyn:
            continue
        wid = f"{simp}|{pyn}"
        if wid not in merged and meta.get("en"):
            slot = ensure_slot(simp, meta.get("t") or simp, pyn)
            slot["en"].extend(meta["en"])

    print(
        f"    Parsed CC-CEDICT={cedict_lines}, CVDICT={cvdict_lines}, merged raw unique wordIds={len(merged)}"
    )

    print("4/6 Enriching with tone-marked pinyin, Han-Viet, HSK 2.0/3.0 levels & cleaning...")
    final_entries: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    for wid, slot in merged.items():
        if wid in seen_ids:
            continue
        simp = slot["s"]
        pyn = slot["pyn"]
        hsk_meta = hsk_exact.get((simp, pyn))
        # Only attach loose HSK metadata if simplified matches and no exact form conflicted
        loose_meta = hsk_by_simp.get(simp) if not hsk_meta else None

        vi_clean = dedup_preserve(slot["vi"], limit=10)
        en_clean = dedup_preserve(slot["en"], limit=10)
        if not vi_clean and not en_clean:
            continue

        # Tone-marked pinyin: prefer HSK official tone-marked if syllable count matches, else generate cleanly
        py_marked = ""
        if hsk_meta and hsk_meta.get("py"):
            hsk_py = hsk_meta["py"]
            if len(hsk_py.split()) == len(pyn.split()):
                py_marked = hsk_py
        if not py_marked:
            py_marked = numeric_to_tone_pinyin(pyn)
        if not py_marked:
            continue

        trad = slot["t"] or (hsk_meta["t"] if hsk_meta and hsk_meta.get("t") != simp else "")
        trad_for_hv = trad or simp
        hv = compose_hanviet(trad_for_hv, pyn, hv_exact, hv_any)

        cl_clean = dedup_preserve(slot["cl"], limit=8)
        if not cl_clean and hsk_meta and hsk_meta.get("cl"):
            cl_clean = dedup_preserve(hsk_meta["cl"], limit=6)

        see_clean = dedup_preserve([r for r in slot["see"] if r != simp], limit=8)

        entry: dict[str, Any] = {
            "id": wid,
            "s": simp,
            "py": py_marked,
            "pyn": pyn,
        }
        if trad and trad != simp:
            entry["t"] = trad
        if hv:
            entry["hv"] = hv
        if vi_clean:
            entry["vi"] = vi_clean
        if en_clean:
            entry["en"] = en_clean
        if cl_clean:
            entry["cl"] = cl_clean
        if see_clean:
            entry["see"] = see_clean

        meta_src = hsk_meta or loose_meta
        if meta_src:
            if meta_src.get("h2") is not None:
                entry["h2"] = meta_src["h2"]
            if meta_src.get("h3") is not None:
                entry["h3"] = meta_src["h3"]
            if meta_src.get("pos"):
                entry["pos"] = meta_src["pos"]
            if meta_src.get("rad"):
                entry["rad"] = meta_src["rad"]
            if meta_src.get("f"):
                entry["f"] = meta_src["f"]

        seen_ids.add(wid)
        final_entries.append(entry)

    # Sort deterministically by rank score desc, then wordId asc
    final_entries.sort(key=lambda e: (-compute_rank_score(e), e["id"]))
    print(f"    Final clean entries: {len(final_entries)} (0 duplicate wordIds)")

    print("5/6 Partitioning entry shards & building inverted search indexes...")
    entry_shards: list[dict[str, dict[str, Any]]] = [{} for _ in range(ENTRY_SHARD_COUNT)]
    hz_buckets: list[dict[str, list[list[Any]]]] = [defaultdict(list) for _ in range(HZ_BUCKET_COUNT)]
    py_buckets: list[dict[str, list[list[Any]]]] = [defaultdict(list) for _ in range(PY_BUCKET_COUNT)]
    hv_buckets: list[dict[str, list[list[Any]]]] = [defaultdict(list) for _ in range(HV_BUCKET_COUNT)]

    # For VI and EN inverted indexes, keep scored postings then cap top K per token
    vi_postings: dict[str, list[tuple[int, str]]] = defaultdict(list)
    en_postings: dict[str, list[tuple[int, str]]] = defaultdict(list)

    for entry in final_entries:
        wid = entry["id"]
        rank = compute_rank_score(entry)
        # Compact ref: [wordId, rank, hsk3_or_0, hsk2_or_0]
        ref = [wid, rank, entry.get("h3") or 0, entry.get("h2") or 0]

        # Entry shard
        shard_idx = fnv1a32(wid) % ENTRY_SHARD_COUNT
        entry_shards[shard_idx][wid] = entry

        # Hanzi index (simplified + traditional)
        simp = entry["s"]
        if simp:
            b = fnv1a32(simp[0]) % HZ_BUCKET_COUNT
            hz_buckets[b][simp].append(ref)
        trad = entry.get("t")
        if trad and trad != simp:
            b_t = fnv1a32(trad[0]) % HZ_BUCKET_COUNT
            hz_buckets[b_t][trad].append(ref)

        # Pinyin index (no space, stripped, 3-char prefix bucket for balanced < 30 KB gz shards)
        py_key = pinyin_no_space(entry["pyn"])
        if py_key:
            p3 = py_key[:3]
            b_py = fnv1a32(p3) % PY_BUCKET_COUNT
            py_buckets[b_py][py_key].append(ref)

        # Han-Viet index
        hv = entry.get("hv")
        if hv:
            hv_plain = strip_diacritics(hv).strip()
            if hv_plain:
                first_w = hv_plain.split()[0]
                b_hv = fnv1a32(first_w) % HV_BUCKET_COUNT
                hv_buckets[b_hv][hv_plain].append(ref)

        # Vietnamese inverted index
        vi_list = entry.get("vi")
        if vi_list:
            for tok, weight in extract_vi_tokens(vi_list):
                vi_postings[tok].append((weight * 10 + rank, wid))

        # English inverted index
        en_list = entry.get("en")
        if en_list:
            for tok, weight in extract_en_tokens(en_list):
                en_postings[tok].append((weight * 10 + rank, wid))

    # Build final bucketed VI & EN inverted indexes (cap per-token postings to keep buckets tiny)
    vi_buckets: list[dict[str, list[list[Any]]]] = [{} for _ in range(VI_BUCKET_COUNT)]
    for tok, plist in vi_postings.items():
        plist.sort(key=lambda x: (-x[0], x[1]))
        # Keep top 80 postings per token (for bigrams/phrases cap at 40)
        cap = 40 if " " in tok else 80
        # Deduplicate wordIds in posting list
        seen_p: set[str] = set()
        compact_list: list[list[Any]] = []
        for score, wid in plist:
            if wid in seen_p:
                continue
            seen_p.add(wid)
            compact_list.append([wid, score])
            if len(compact_list) >= cap:
                break
        if compact_list:
            b = fnv1a32(tok) % VI_BUCKET_COUNT
            vi_buckets[b][tok] = compact_list

    en_buckets: list[dict[str, list[list[Any]]]] = [{} for _ in range(EN_BUCKET_COUNT)]
    for tok, plist in en_postings.items():
        plist.sort(key=lambda x: (-x[0], x[1]))
        cap = 40 if " " in tok else 80
        seen_p = set()
        compact_list = []
        for score, wid in plist:
            if wid in seen_p:
                continue
            seen_p.add(wid)
            compact_list.append([wid, score])
            if len(compact_list) >= cap:
                break
        if compact_list:
            b = fnv1a32(tok) % EN_BUCKET_COUNT
            en_buckets[b][tok] = compact_list

    print(
        f"    Indexed VI tokens={len(vi_postings)}, EN tokens={len(en_postings)}"
    )

    print("6/6 Writing sharded JSON files and manifest.json into staging directory...")
    expected_file_count = (
        ENTRY_SHARD_COUNT
        + HZ_BUCKET_COUNT
        + PY_BUCKET_COUNT
        + HV_BUCKET_COUNT
        + VI_BUCKET_COUNT
        + EN_BUCKET_COUNT
    )
    summary: dict[str, Any] = {}

    def write_staged(staging_dir: Path) -> None:
        file_stats: dict[str, dict[str, Any]] = {}
        oversized: list[tuple[str, int]] = []
        total_raw = 0
        total_gz = 0
        max_gz_file = ("", 0)

        def emit(rel_path: str, payload: Any) -> None:
            nonlocal total_raw, total_gz, max_gz_file
            stat = write_json_and_measure(staging_dir / rel_path, payload)
            file_stats[rel_path] = stat
            total_raw += stat["bytes"]
            total_gz += stat["gzipBytes"]
            if stat["gzipBytes"] > max_gz_file[1]:
                max_gz_file = (rel_path, stat["gzipBytes"])
            if stat["gzipBytes"] >= MAX_GZIP_BYTES:
                oversized.append((rel_path, stat["gzipBytes"]))

        for i, shard in enumerate(entry_shards):
            emit(f"shards/e-{i:03d}.json", shard)
        for i, bucket in enumerate(hz_buckets):
            emit(f"idx/hz-{i:03d}.json", dict(bucket))
        for i, bucket in enumerate(py_buckets):
            emit(f"idx/py-{i:03d}.json", dict(bucket))
        for i, bucket in enumerate(hv_buckets):
            emit(f"idx/hv-{i:03d}.json", dict(bucket))
        for i, bucket in enumerate(vi_buckets):
            emit(f"idx/vi-{i:03d}.json", bucket)
        for i, bucket in enumerate(en_buckets):
            emit(f"idx/en-{i:03d}.json", bucket)

        if oversized:
            sample = ", ".join(f"{p} ({gz / 1024:.1f} KB gz)" for p, gz in oversized[:5])
            raise RuntimeError(f"{len(oversized)} file vượt giới hạn 100 KB gzip: {sample}")

        # Compute overall deterministic checksum across all sorted file sha256s
        master_hash = hashlib.sha256()
        for rel_path in sorted(file_stats.keys()):
            master_hash.update(f"{rel_path}:{file_stats[rel_path]['sha256']}\n".encode("utf-8"))
        dataset_sha256 = master_hash.hexdigest()
        version = f"2.0.0-{dataset_sha256[:10]}"

        with_vi = sum(1 for e in final_entries if e.get("vi"))
        with_en = sum(1 for e in final_entries if e.get("en"))
        with_hv = sum(1 for e in final_entries if e.get("hv"))
        with_cl = sum(1 for e in final_entries if e.get("cl"))
        with_h2 = sum(1 for e in final_entries if e.get("h2"))
        with_h3 = sum(1 for e in final_entries if e.get("h3"))

        manifest = {
            "format": "dondon-dict-v2",
            "version": version,
            "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "entryCount": len(final_entries),
            "checksum": dataset_sha256,
            "hashAlgo": "fnv1a32",
            "shards": {
                "entries": {"count": ENTRY_SHARD_COUNT, "pattern": "shards/e-{i}.json", "pad": 3},
                "hz": {"count": HZ_BUCKET_COUNT, "pattern": "idx/hz-{i}.json", "pad": 3},
                "py": {"count": PY_BUCKET_COUNT, "pattern": "idx/py-{i}.json", "pad": 3},
                "hv": {"count": HV_BUCKET_COUNT, "pattern": "idx/hv-{i}.json", "pad": 3},
                "vi": {"count": VI_BUCKET_COUNT, "pattern": "idx/vi-{i}.json", "pad": 3},
                "en": {"count": EN_BUCKET_COUNT, "pattern": "idx/en-{i}.json", "pad": 3},
            },
            "stats": {
                "withVietnamese": with_vi,
                "withEnglish": with_en,
                "withHanViet": with_hv,
                "withClassifiers": with_cl,
                "withHsk2": with_h2,
                "withHsk3": with_h3,
                "totalFiles": len(file_stats),
                "totalBytes": total_raw,
                "totalGzipBytes": total_gz,
                "maxFileGzipBytes": max_gz_file[1],
                "maxFile": max_gz_file[0],
            },
            "sources": [
                {
                    "name": "ph0ngp/CVDICT",
                    "version": f"v{cvdict_header.get('version', '1.0.1')} (commit c379d909e308343a247e51619f7839a2060a271c)",
                    "date": cvdict_header.get("date", "2024-12-02T17:46:19Z"),
                    "license": "CC BY-SA 4.0",
                    "url": "https://github.com/ph0ngp/CVDICT",
                    "usage": "Nghĩa tiếng Việt (dịch từ CC-CEDICT)",
                },
                {
                    "name": "MDBG CC-CEDICT",
                    "version": f"v{cedict_header.get('version', '1')}.{cedict_header.get('subversion', '0')}",
                    "date": cedict_header.get("date", ""),
                    "license": "CC BY-SA 4.0",
                    "url": "https://www.mdbg.net/chinese/dictionary?page=cc-cedict",
                    "usage": "Nghĩa tiếng Anh, lượng từ (CL:), biến thể / xem thêm (see also)",
                },
                {
                    "name": "drkameleon/complete-hsk-vocabulary",
                    "version": "commit 7ac65bf1a6387d35f1ade478906172a19311c7f9",
                    "date": "2026-03-23T14:02:13Z",
                    "license": "MIT",
                    "url": "https://github.com/drkameleon/complete-hsk-vocabulary",
                    "usage": "Cấp HSK 2.0 (1–6), HSK 3.0 (1–9), từ loại, bộ thủ, tần suất",
                },
                {
                    "name": "ph0ngp/hanviet-pinyin-wordlist",
                    "version": "commit b9923df92c8b55f013001390e37cddd35e986dc1",
                    "date": "2024-12-02T23:52:57Z",
                    "license": "MIT",
                    "url": "https://github.com/ph0ngp/hanviet-pinyin-wordlist",
                    "usage": "Âm Hán Việt theo chữ phồn thể và âm tiết pinyin",
                },
            ],
            "license": "CC BY-SA 4.0 (kế thừa từ CC-CEDICT và CVDICT; thành phần HSK & Hán Việt theo MIT)",
            "files": {k: {"b": v["bytes"], "gz": v["gzipBytes"], "sha": v["sha256"][:16]} for k, v in sorted(file_stats.items())},
        }

        manifest_stat = write_json_and_measure(staging_dir / "manifest.json", manifest)
        summary.update(
            {
                "manifest_stat": manifest_stat,
                "with_vi": with_vi,
                "with_en": with_en,
                "with_hv": with_hv,
                "with_cl": with_cl,
                "with_h2": with_h2,
                "with_h3": with_h3,
                "total_raw": total_raw,
                "total_gz": total_gz,
                "file_count": len(file_stats),
                "max_gz_file": max_gz_file,
            }
        )

    run_safe_staged_build(
        out_dir,
        expected_subdir=None,
        expected_file_count=expected_file_count,
        expected_format="dondon-dict-v2",
        writer=write_staged,
        owned_subdirs=("shards", "idx"),
        max_gzip_bytes=MAX_GZIP_BYTES,
    )

    manifest_stat = summary["manifest_stat"]
    max_gz_file = summary["max_gz_file"]
    print(f"    manifest.json: {manifest_stat['bytes']:,} B raw / {manifest_stat['gzipBytes']:,} B gz")
    print(
        f"DONE! entries={len(final_entries):,}, with_vi={summary['with_vi']:,}, with_en={summary['with_en']:,}, "
        f"with_hv={summary['with_hv']:,}, with_cl={summary['with_cl']:,}, hsk2={summary['with_h2']:,}, hsk3={summary['with_h3']:,}"
    )
    print(
        f"Total data size: {summary['total_raw'] / (1024*1024):.2f} MB raw / {summary['total_gz'] / (1024*1024):.2f} MB gzipped "
        f"across {summary['file_count']} files"
    )
    print(f"Largest gzipped file: {max_gz_file[0]} = {max_gz_file[1] / 1024:.1f} KB gz")


if __name__ == "__main__":
    main()
