#!/usr/bin/env python3
"""Build sharded Hanzi radical, stroke-count, and decomposition database from Make Me a Hanzi.

Verified open-licensed source:
  - skishore/makemeahanzi (`dictionary.txt`, commit bddc96d41bef78427ed0e034e9f7e31d71fd1b92, 2026-03-08)
  - License: GNU Lesser General Public License v3 or later (LGPL-3.0-or-later)
    Derived from Unicode Unihan and CJKlib (verified in COPYING & LGPL).

Outputs into <out_dir> (e.g. public/dict/v2/hanzi):
  - manifest.json       Version, char count, radical count, checksums, license metadata.
  - c-000.json .. c-063.json  Per-character decomposition, radical, exact stroke count, etymology (< 100 KB gz).
  - radicals.json       Compact radical -> stroke-grouped character list for Radical + Stroke lookup (< 100 KB gz).
"""

from __future__ import annotations

import gzip
import hashlib
import json
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

_SCRIPT_DIR = str(Path(__file__).resolve().parent)
if _SCRIPT_DIR not in sys.path:
    sys.path.insert(0, _SCRIPT_DIR)
from dict_build_safety import run_safe_staged_build, validate_output_dir

CHAR_SHARD_COUNT = 64
MAX_GZIP_BYTES = 100 * 1024


def fnv1a32(text: str) -> int:
    h = 0x811C9DC5
    for b in text.encode("utf-8"):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


def write_json_and_measure(path: Path, data: Any) -> dict[str, Any]:
    raw_bytes = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(raw_bytes)
    gz_bytes = gzip.compress(raw_bytes, compresslevel=6)
    sha256 = hashlib.sha256(raw_bytes).hexdigest()
    return {"bytes": len(raw_bytes), "gzipBytes": len(gz_bytes), "sha256": sha256}


def main() -> None:
    if len(sys.argv) < 3:
        print("Usage: build-hanzi-decomp.py <mmh_dictionary.txt> <out_dir>", file=sys.stderr)
        sys.exit(2)

    mmh_path = Path(sys.argv[1])
    try:
        out_dir = validate_output_dir(Path(sys.argv[2]), expected_subdir="hanzi")
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(2)

    char_shards: list[dict[str, dict[str, Any]]] = [{} for _ in range(CHAR_SHARD_COUNT)]
    by_radical: dict[str, dict[int, list[str]]] = defaultdict(lambda: defaultdict(list))
    stroke_counts: dict[str, int] = {}
    total_chars = 0

    with mmh_path.open("r", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            obj = json.loads(line)
            ch = (obj.get("character") or "").strip()
            if not ch or len(ch) != 1:
                continue
            rad = (obj.get("radical") or "").strip()
            dec = (obj.get("decomposition") or "").strip()
            matches = obj.get("matches") or []
            sc = len(matches) if isinstance(matches, list) and len(matches) > 0 else 0
            py = [p.strip() for p in (obj.get("pinyin") or []) if p and p.strip()]
            defn = (obj.get("definition") or "").strip()
            etym = obj.get("etymology") or {}

            entry: dict[str, Any] = {}
            if rad:
                entry["r"] = rad
            if sc > 0:
                entry["s"] = sc
                stroke_counts[ch] = sc
            if dec and dec != "？":
                entry["d"] = dec
            if py:
                entry["p"] = py[:3]
            if defn:
                entry["m"] = defn[:120]
            if isinstance(etym, dict) and etym:
                et_out: dict[str, str] = {}
                if etym.get("type"):
                    et_out["t"] = str(etym["type"])
                if etym.get("semantic"):
                    et_out["sem"] = str(etym["semantic"])
                if etym.get("phonetic"):
                    et_out["pho"] = str(etym["phonetic"])
                if etym.get("hint"):
                    et_out["h"] = str(etym["hint"])[:160]
                if et_out:
                    entry["e"] = et_out

            b = fnv1a32(ch) % CHAR_SHARD_COUNT
            char_shards[b][ch] = entry
            total_chars += 1

            if rad and sc > 0 and "\u3400" <= ch <= "\u9fff":
                by_radical[rad][sc].append(ch)

    # Build compact radicals index sorted by radical stroke count
    radicals_list: list[dict[str, Any]] = []
    for rad, groups in by_radical.items():
        rad_strokes = stroke_counts.get(rad, 0)
        # Compact string per stroke count (e.g. {"6": "好如妇..."}) saves huge bytes
        compact_groups = {str(sc): "".join(sorted(chars)) for sc, chars in sorted(groups.items())}
        total_in_rad = sum(len(v) for v in groups.values())
        radicals_list.append(
            {
                "r": rad,
                "rs": rad_strokes,
                "n": total_in_rad,
                "g": compact_groups,
            }
        )
    radicals_list.sort(key=lambda item: (item["rs"] or 99, -item["n"], item["r"]))

    expected_file_count = CHAR_SHARD_COUNT + 1  # c-000..c-063 + radicals.json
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

        for i, shard in enumerate(char_shards):
            emit(f"c-{i:03d}.json", shard)
        emit("radicals.json", {"radicals": radicals_list})

        master_hash = hashlib.sha256()
        for rel_path in sorted(file_stats.keys()):
            master_hash.update(f"{rel_path}:{file_stats[rel_path]['sha256']}\n".encode("utf-8"))
        checksum = master_hash.hexdigest()

        manifest = {
            "format": "dondon-hanzi-v1",
            "version": f"1.0.0-{checksum[:10]}",
            "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "charCount": total_chars,
            "radicalCount": len(radicals_list),
            "checksum": checksum,
            "hashAlgo": "fnv1a32",
            "shards": {
                "chars": {"count": CHAR_SHARD_COUNT, "pattern": "c-{i}.json", "pad": 3},
                "radicals": "radicals.json",
            },
            "stats": {
                "totalFiles": len(file_stats),
                "totalBytes": total_raw,
                "totalGzipBytes": total_gz,
                "maxFileGzipBytes": max_gz[1],
                "maxFile": max_gz[0],
            },
            "source": {
                "name": "skishore/makemeahanzi (dictionary.txt)",
                "version": "commit bddc96d41bef78427ed0e034e9f7e31d71fd1b92",
                "date": "2026-03-08",
                "license": "LGPL-3.0-or-later",
                "licenseUrl": "https://www.gnu.org/licenses/lgpl-3.0.en.html",
                "url": "https://github.com/skishore/makemeahanzi",
                "derivedFrom": "Unicode Unihan & CJKlib",
            },
            "files": {k: {"b": v["bytes"], "gz": v["gzipBytes"], "sha": v["sha256"][:16]} for k, v in sorted(file_stats.items())},
        }

        write_json_and_measure(staging_dir / "manifest.json", manifest)
        summary.update({"total_raw": total_raw, "total_gz": total_gz, "max_gz": max_gz})

    run_safe_staged_build(
        out_dir,
        expected_subdir="hanzi",
        expected_file_count=expected_file_count,
        expected_format="dondon-hanzi-v1",
        writer=write_staged,
        owned_file_patterns=("c-*.json", "radicals.json", "manifest.json"),
        max_gzip_bytes=MAX_GZIP_BYTES,
    )

    max_gz = summary["max_gz"]
    print(
        f"DONE Hanzi! chars={total_chars:,}, radicals={len(radicals_list)}, "
        f"raw={summary['total_raw']/1024:.1f} KB, gz={summary['total_gz']/1024:.1f} KB, max_gz={max_gz[1]/1024:.1f} KB ({max_gz[0]})"
    )


if __name__ == "__main__":
    main()
