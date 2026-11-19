#!/usr/bin/env python3
"""Rebuild public/dict/v2/manifest.json from the shard and index files already on disk.

Use this when the data files exist but manifest.json is missing or empty, and the
source files (CVDICT.u8, cedict_ts.u8, ...) for build-dictionary-v2.py are not at hand.
The manifest has the same shape as the one build-dictionary-v2.py writes. The version
and checksum use the same algorithm, so the same data gives the same version.

Usage:
  python3 scripts/rebuild-dict-v2-manifest.py public/dict/v2
"""
from __future__ import annotations

import gzip
import hashlib
import importlib.util
import json
import sys
from datetime import datetime, timezone
from pathlib import Path


def load_build_module() -> object:
    path = Path(__file__).with_name("build-dictionary-v2.py")
    spec = importlib.util.spec_from_file_location("build_dictionary_v2", path)
    module = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(module)
    return module


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit("Usage: rebuild-dict-v2-manifest.py <dict_v2_dir>")
    out_dir = Path(sys.argv[1])
    build = load_build_module()

    groups = {
        "entries": ("shards/e-{i}.json", build.ENTRY_SHARD_COUNT),
        "hz": ("idx/hz-{i}.json", build.HZ_BUCKET_COUNT),
        "py": ("idx/py-{i}.json", build.PY_BUCKET_COUNT),
        "hv": ("idx/hv-{i}.json", build.HV_BUCKET_COUNT),
        "vi": ("idx/vi-{i}.json", build.VI_BUCKET_COUNT),
        "en": ("idx/en-{i}.json", build.EN_BUCKET_COUNT),
    }

    file_stats: dict[str, dict[str, object]] = {}
    for pattern, count in groups.values():
        for i in range(count):
            rel = pattern.replace("{i}", f"{i:03d}")
            path = out_dir / rel
            if not path.is_file() or path.stat().st_size == 0:
                sys.exit(f"Missing or empty data file: {rel}")
            raw = path.read_bytes()
            file_stats[rel] = {
                "bytes": len(raw),
                "gzipBytes": len(gzip.compress(raw, compresslevel=6)),
                "sha256": hashlib.sha256(raw).hexdigest(),
            }

    entries: list[dict] = []
    for i in range(build.ENTRY_SHARD_COUNT):
        shard = json.loads((out_dir / f"shards/e-{i:03d}.json").read_text(encoding="utf-8"))
        entries.extend(shard.values() if isinstance(shard, dict) else shard)

    master_hash = hashlib.sha256()
    for rel in sorted(file_stats):
        master_hash.update(f"{rel}:{file_stats[rel]['sha256']}\n".encode("utf-8"))
    dataset_sha256 = master_hash.hexdigest()

    total_raw = sum(int(s["bytes"]) for s in file_stats.values())
    total_gz = sum(int(s["gzipBytes"]) for s in file_stats.values())
    max_file = max(file_stats.items(), key=lambda kv: int(kv[1]["gzipBytes"]))

    def count(field: str) -> int:
        return sum(1 for e in entries if e.get(field))

    manifest = {
        "format": "dondon-dict-v2",
        "version": f"2.0.0-{dataset_sha256[:10]}",
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "entryCount": len(entries),
        "checksum": dataset_sha256,
        "hashAlgo": "fnv1a32",
        "shards": {
            name: {"count": cnt, "pattern": pattern, "pad": 3} for name, (pattern, cnt) in groups.items()
        },
        "stats": {
            "withVietnamese": count("vi"),
            "withEnglish": count("en"),
            "withHanViet": count("hv"),
            "withClassifiers": count("cl"),
            "withHsk2": count("h2"),
            "withHsk3": count("h3"),
            "totalFiles": len(file_stats),
            "totalBytes": total_raw,
            "totalGzipBytes": total_gz,
            "maxFileGzipBytes": max_file[1]["gzipBytes"],
            "maxFile": max_file[0],
        },
        # Same source list as build-dictionary-v2.py; versions follow src/data/dictionary/NOTICE.md.
        "sources": [
            {
                "name": "ph0ngp/CVDICT",
                "version": "v1.0.1 (commit c379d909e308343a247e51619f7839a2060a271c)",
                "date": "2024-12-02T17:46:19Z",
                "license": "CC BY-SA 4.0",
                "url": "https://github.com/ph0ngp/CVDICT",
                "usage": "Nghĩa tiếng Việt (dịch từ CC-CEDICT)",
            },
            {
                "name": "MDBG CC-CEDICT",
                "version": "v1.0",
                "date": "2026-11-19",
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
        "files": {
            k: {"b": v["bytes"], "gz": v["gzipBytes"], "sha": str(v["sha256"])[:16]}
            for k, v in sorted(file_stats.items())
        },
    }

    stat = build.write_json_and_measure(out_dir / "manifest.json", manifest)
    print(
        f"manifest.json: entries={len(entries):,}, files={len(file_stats)}, "
        f"version={manifest['version']}, {stat['bytes']:,} B raw / {stat['gzipBytes']:,} B gz"
    )


if __name__ == "__main__":
    main()
