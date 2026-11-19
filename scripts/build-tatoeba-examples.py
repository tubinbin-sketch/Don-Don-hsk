#!/usr/bin/env python3
"""Build sharded bilingual Chinese-Vietnamese example sentences from Tatoeba (CC BY 2.0 FR).

Verified open-licensed source:
  - Tatoeba (https://tatoeba.org/) — Creative Commons Attribution 2.0 France (CC BY 2.0 FR)
    Exports:
      * cmn_sentences.tsv.bz2
      * vie_sentences.tsv.bz2
      * cmn-vie_links.tsv.bz2
      * cmn-eng_links.tsv.bz2 & vie-eng_links.tsv.bz2 (for 1-hop verified Tatoeba translations)
      * cmn_transcriptions.tsv.bz2 (community-contributed Mandarin pinyin transcriptions)

Requirements enforced:
  - Preserves original Tatoeba sentence IDs (`cmnId`, `vieId`) for direct linking back to
    `https://tatoeba.org/en/sentences/show/<cmnId>` per CC BY 2.0 FR.
  - Shards sentences and inverted word/character indexes so every JSON file is < 100 KB gzipped.
  - Emits manifest.json with version, counts, checksums, and license metadata.
"""

from __future__ import annotations

import bz2
import gzip
import hashlib
import json
import re
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

_SCRIPT_DIR = str(Path(__file__).resolve().parent)
if _SCRIPT_DIR not in sys.path:
    sys.path.insert(0, _SCRIPT_DIR)
from dict_build_safety import run_safe_staged_build, validate_output_dir

SENTENCE_SHARD_COUNT = 32
INDEX_BUCKET_COUNT = 64
MAX_GZIP_BYTES = 100 * 1024
MAX_SENTENCES_PER_TERM = 8

HANZI_RUN_RE = re.compile(r"[\u3400-\u9fff]+")

# ---- Deterministic FNV-1a 32-bit hash (must match TypeScript fnv1a32Utf8) ---
def fnv1a32(text: str) -> int:
    h = 0x811C9DC5
    for b in text.encode("utf-8"):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


TONE_MAP = {
    "a": ["a", "ā", "á", "ǎ", "à", "a"],
    "e": ["e", "ē", "é", "ě", "è", "e"],
    "i": ["i", "ī", "í", "ǐ", "ì", "i"],
    "o": ["o", "ō", "ó", "ǒ", "ò", "o"],
    "u": ["u", "ū", "ú", "ǔ", "ù", "u"],
    "ü": ["ü", "ǖ", "ǘ", "ǚ", "ǜ", "ü"],
}
NUMERIC_SYL_RE = re.compile(r"([A-Za-züÜ]+|u:)([1-5])")


def numeric_syllable_to_tone(match: re.Match[str]) -> str:
    base_raw = match.group(1).replace("u:", "ü").replace("U:", "ü").replace("v", "ü")
    tone = int(match.group(2))
    if tone == 5 or tone < 1 or tone > 5:
        return base_raw
    low = base_raw.lower()
    idx = -1
    for v in ("a", "e"):
        p = low.find(v)
        if p != -1:
            idx = p
            break
    if idx == -1:
        p = low.find("ou")
        if p != -1:
            idx = p
    if idx == -1:
        for i in range(len(low) - 1, -1, -1):
            if low[i] in ("a", "e", "i", "o", "u", "ü"):
                idx = i
                break
    if idx == -1:
        return base_raw
    ch = base_raw[idx]
    marked = TONE_MAP.get(ch.lower(), [ch] * 6)[tone]
    if ch.isupper():
        marked = marked.upper()
    return base_raw[:idx] + marked + base_raw[idx + 1 :]


def format_transcription_pinyin(raw: str) -> str:
    if not raw:
        return ""
    # Replace numbered syllables like "wo3men5" -> "wǒmen"
    s = re.sub(r"([A-Za-z]+(?:u:)?[A-Za-z]*)([1-5])", lambda m: numeric_syllable_to_tone(m), raw)
    s = re.sub(r"\s+([,.!?;:，。！？；：])", r"\1", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def write_json_and_measure(path: Path, data: Any) -> dict[str, Any]:
    raw_bytes = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(raw_bytes)
    gz_bytes = gzip.compress(raw_bytes, compresslevel=6)
    sha256 = hashlib.sha256(raw_bytes).hexdigest()
    return {"bytes": len(raw_bytes), "gzipBytes": len(gz_bytes), "sha256": sha256}


def main() -> None:
    if len(sys.argv) < 3:
        print("Usage: build-tatoeba-examples.py <sources_dir> <out_dir> [dict_v2_dir]", file=sys.stderr)
        sys.exit(2)

    src_dir = Path(sys.argv[1])
    try:
        out_dir = validate_output_dir(Path(sys.argv[2]), expected_subdir="examples")
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(2)
    dict_v2_dir = Path(sys.argv[3]) if len(sys.argv) >= 4 else out_dir.parent

    # Optional: load known Chinese vocabulary words from dict v2 so our n-gram indexing
    # stays compact and high-signal (only indexing actual dictionary words + single chars).
    known_words: set[str] = set()
    if (dict_v2_dir / "manifest.json").exists():
        print("0/5 Loading known vocabulary set from dict v2 for precise word indexing...")
        for hz_file in sorted((dict_v2_dir / "idx").glob("hz-*.json")):
            data = json.loads(hz_file.read_text(encoding="utf-8"))
            known_words.update(data.keys())
        print(f"    Loaded {len(known_words):,} dictionary headwords")

    print("1/5 Loading Tatoeba cmn-vie direct & eng-bridged links...")
    direct_pairs: dict[int, int] = {}
    with bz2.open(src_dir / "cmn-vie_links.tsv.bz2", "rt", encoding="utf-8") as fh:
        for line in fh:
            parts = line.rstrip("\n").split("\t")
            if len(parts) == 2 and parts[0].isdigit() and parts[1].isdigit():
                c_id, v_id = int(parts[0]), int(parts[1])
                direct_pairs.setdefault(c_id, v_id)

    cmn_by_eng: dict[int, list[int]] = defaultdict(list)
    with bz2.open(src_dir / "cmn-eng_links.tsv.bz2", "rt", encoding="utf-8") as fh:
        for line in fh:
            parts = line.rstrip("\n").split("\t")
            if len(parts) == 2 and parts[0].isdigit() and parts[1].isdigit():
                cmn_by_eng[int(parts[1])].append(int(parts[0]))

    vie_by_eng: dict[int, list[int]] = defaultdict(list)
    with bz2.open(src_dir / "vie-eng_links.tsv.bz2", "rt", encoding="utf-8") as fh:
        for line in fh:
            parts = line.rstrip("\n").split("\t")
            if len(parts) == 2 and parts[0].isdigit() and parts[1].isdigit():
                vie_by_eng[int(parts[1])].append(int(parts[0]))

    # Merge direct links (priority) + 1-hop eng-bridged links
    cmn_to_vie: dict[int, tuple[int, bool]] = {}
    for eng_id, c_ids in cmn_by_eng.items():
        v_ids = vie_by_eng.get(eng_id)
        if not v_ids:
            continue
        v_id = v_ids[0]
        for c_id in c_ids:
            if c_id not in cmn_to_vie:
                cmn_to_vie[c_id] = (v_id, False)
    for c_id, v_id in direct_pairs.items():
        cmn_to_vie[c_id] = (v_id, True)

    needed_cmn = set(cmn_to_vie.keys())
    needed_vie = {v for v, _ in cmn_to_vie.values()}
    print(f"    Matched {len(needed_cmn):,} unique cmn sentences ({len(direct_pairs):,} direct)")

    print("2/5 Loading Mandarin & Vietnamese sentence texts...")
    cmn_texts: dict[int, str] = {}
    with bz2.open(src_dir / "cmn_sentences.tsv.bz2", "rt", encoding="utf-8") as fh:
        for line in fh:
            parts = line.rstrip("\n").split("\t")
            if len(parts) >= 3 and parts[0].isdigit():
                sid = int(parts[0])
                if sid in needed_cmn:
                    cmn_texts[sid] = parts[2].strip()

    vie_texts: dict[int, str] = {}
    with bz2.open(src_dir / "vie_sentences.tsv.bz2", "rt", encoding="utf-8") as fh:
        for line in fh:
            parts = line.rstrip("\n").split("\t")
            if len(parts) >= 3 and parts[0].isdigit():
                sid = int(parts[0])
                if sid in needed_vie:
                    vie_texts[sid] = parts[2].strip()

    print("3/5 Loading Mandarin pinyin transcriptions...")
    cmn_pinyin: dict[int, str] = {}
    trans_file = src_dir / "cmn_transcriptions.tsv.bz2"
    if trans_file.exists():
        with bz2.open(trans_file, "rt", encoding="utf-8") as fh:
            for line in fh:
                parts = line.rstrip("\n").split("\t")
                if len(parts) >= 5 and parts[0].isdigit():
                    sid = int(parts[0])
                    if sid in needed_cmn and parts[2] == "Latn" and sid not in cmn_pinyin:
                        py = format_transcription_pinyin(parts[4].strip())
                        if py:
                            cmn_pinyin[sid] = py

    print("4/5 Filtering clean learner-friendly pairs & building inverted index...")
    sentences: list[dict[str, Any]] = []
    seen_zh: set[str] = set()

    for c_id, (v_id, is_direct) in sorted(cmn_to_vie.items()):
        zh = cmn_texts.get(c_id, "").strip()
        vi = vie_texts.get(v_id, "").strip()
        if not zh or not vi:
            continue
        hanzi_chars = "".join(HANZI_RUN_RE.findall(zh))
        if len(hanzi_chars) < 2 or len(hanzi_chars) > 45:
            continue
        if zh in seen_zh:
            continue
        seen_zh.add(zh)

        rec: dict[str, Any] = {
            "id": c_id,
            "vid": v_id,
            "zh": zh,
            "vi": vi,
        }
        py = cmn_pinyin.get(c_id, "")
        if py:
            rec["py"] = py
        if is_direct:
            rec["d"] = 1
        sentences.append(rec)

    # Sort shorter, direct sentences first so learners see crisp natural examples
    sentences.sort(key=lambda r: (0 if r.get("d") else 1, len(r["zh"]), r["id"]))
    print(f"    Kept {len(sentences):,} clean Chinese-Vietnamese Tatoeba pairs")

    sentence_shards: list[dict[str, dict[str, Any]]] = [{} for _ in range(SENTENCE_SHARD_COUNT)]
    term_to_ids: dict[str, list[int]] = defaultdict(list)

    for rec in sentences:
        sid = rec["id"]
        sentence_shards[sid % SENTENCE_SHARD_COUNT][str(sid)] = rec

        # Extract all matching dictionary words (len 1..4) from Hanzi runs in this sentence
        found_terms: set[str] = set()
        for run in HANZI_RUN_RE.findall(rec["zh"]):
            n = len(run)
            for i in range(n):
                ch = run[i]
                found_terms.add(ch)
                for span in (2, 3, 4):
                    if i + span <= n:
                        sub = run[i : i + span]
                        if not known_words or sub in known_words:
                            found_terms.add(sub)
        for term in found_terms:
            lst = term_to_ids[term]
            if len(lst) < MAX_SENTENCES_PER_TERM:
                lst.append(sid)

    index_buckets: list[dict[str, list[int]]] = [{} for _ in range(INDEX_BUCKET_COUNT)]
    for term, ids in term_to_ids.items():
        b = fnv1a32(term) % INDEX_BUCKET_COUNT
        index_buckets[b][term] = ids

    print(f"    Indexed {len(term_to_ids):,} unique Chinese words/characters to Tatoeba examples")

    print("5/5 Writing sharded files & manifest.json into staging directory...")
    expected_file_count = SENTENCE_SHARD_COUNT + INDEX_BUCKET_COUNT
    summary: dict[str, Any] = {}

    def write_staged(staging_dir: Path) -> None:
        file_stats: dict[str, dict[str, Any]] = {}
        total_raw = 0
        total_gz = 0
        max_gz = ("", 0)

        def emit(rel_path: str, payload: Any) -> None:
            nonlocal total_raw, total_gz, max_gz
            stat = write_json_and_measure(staging_dir / rel_path, payload)
            file_stats[rel_path] = stat
            total_raw += stat["bytes"]
            total_gz += stat["gzipBytes"]
            if stat["gzipBytes"] > max_gz[1]:
                max_gz = (rel_path, stat["gzipBytes"])
            if stat["gzipBytes"] >= MAX_GZIP_BYTES:
                raise RuntimeError(f"File {rel_path} exceeded 100 KB gzip: {stat['gzipBytes']} B")

        for i, shard in enumerate(sentence_shards):
            emit(f"s-{i:03d}.json", shard)
        for i, bucket in enumerate(index_buckets):
            emit(f"idx-{i:03d}.json", bucket)

        master_hash = hashlib.sha256()
        for rel_path in sorted(file_stats.keys()):
            master_hash.update(f"{rel_path}:{file_stats[rel_path]['sha256']}\n".encode("utf-8"))
        checksum = master_hash.hexdigest()

        manifest = {
            "format": "dondon-tatoeba-v1",
            "version": f"1.0.0-{checksum[:10]}",
            "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "sentenceCount": len(sentences),
            "indexedTermCount": len(term_to_ids),
            "withPinyinCount": sum(1 for r in sentences if r.get("py")),
            "directLinkCount": sum(1 for r in sentences if r.get("d")),
            "checksum": checksum,
            "hashAlgo": "fnv1a32",
            "shards": {
                "sentences": {"count": SENTENCE_SHARD_COUNT, "pattern": "s-{i}.json", "pad": 3},
                "index": {"count": INDEX_BUCKET_COUNT, "pattern": "idx-{i}.json", "pad": 3},
            },
            "stats": {
                "totalFiles": len(file_stats),
                "totalBytes": total_raw,
                "totalGzipBytes": total_gz,
                "maxFileGzipBytes": max_gz[1],
                "maxFile": max_gz[0],
            },
            "source": {
                "name": "Tatoeba",
                "exportDate": "2026-11-14",
                "license": "CC BY 2.0 FR",
                "licenseUrl": "https://creativecommons.org/licenses/by/2.0/fr/",
                "url": "https://tatoeba.org/",
                "sentenceUrlTemplate": "https://tatoeba.org/en/sentences/show/{id}",
            },
            "files": {k: {"b": v["bytes"], "gz": v["gzipBytes"], "sha": v["sha256"][:16]} for k, v in sorted(file_stats.items())},
        }

        write_json_and_measure(staging_dir / "manifest.json", manifest)
        summary.update({"total_raw": total_raw, "total_gz": total_gz, "max_gz": max_gz})

    run_safe_staged_build(
        out_dir,
        expected_subdir="examples",
        expected_file_count=expected_file_count,
        expected_format="dondon-tatoeba-v1",
        writer=write_staged,
        owned_file_patterns=("s-*.json", "idx-*.json", "manifest.json"),
        max_gzip_bytes=MAX_GZIP_BYTES,
    )

    max_gz = summary["max_gz"]
    print(
        f"DONE Tatoeba! sentences={len(sentences):,}, indexed_terms={len(term_to_ids):,}, "
        f"raw={summary['total_raw']/1024:.1f} KB, gz={summary['total_gz']/1024:.1f} KB, max_gz={max_gz[1]/1024:.1f} KB ({max_gz[0]})"
    )


if __name__ == "__main__":
    main()
