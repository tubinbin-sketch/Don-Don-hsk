#!/usr/bin/env python3
"""Kiểm tra toàn vẹn dữ liệu từ điển trong public/dict/v2/.

Báo lỗi (mã thoát != 0) khi:
  1. Thiếu một trong các thư mục bắt buộc: shards/, idx/, examples/, hanzi/.
  2. Có bất kỳ file nào bị rỗng (0 byte) trong public/dict/v2/.
  3. Thiếu manifest.json hoặc số file, kích thước, gzip (< 100 KB), checksum không khớp
     manifest tương ứng (v2 chính, examples/, hanzi/).
  4. Có file dữ liệu bị thiếu hoặc dư thừa (orphan) so với manifest.

Cách chạy:
  python3 scripts/check-dict-data.py [public/dict/v2]
"""

from __future__ import annotations

import fnmatch
import gzip
import hashlib
import json
import sys
from pathlib import Path
from typing import Any

MAX_GZIP_BYTES = 100 * 1024
REQUIRED_SUBDIRS = ("shards", "idx", "examples", "hanzi")


def _expected_paths_from_manifest(manifest: dict[str, Any]) -> set[str]:
    shards = manifest.get("shards")
    if not isinstance(shards, dict):
        return set()
    expected: set[str] = set()
    for spec in shards.values():
        if isinstance(spec, str):
            expected.add(spec)
        elif isinstance(spec, dict) and "count" in spec and "pattern" in spec:
            pad = int(spec.get("pad", 3))
            pattern = str(spec["pattern"])
            count = int(spec["count"])
            for i in range(count):
                expected.add(pattern.replace("{i}", f"{i:0{pad}d}"))
    return expected


def _verify_manifest_scope(
    scope_name: str,
    base_dir: Path,
    expected_format: str,
    disk_files: set[str],
    errors: list[str],
) -> dict[str, Any] | None:
    manifest_path = base_dir / "manifest.json"
    if not manifest_path.is_file():
        errors.append(f"[{scope_name}] Thiếu file manifest: {manifest_path}")
        return None

    raw_manifest = manifest_path.read_bytes()
    if len(raw_manifest) == 0:
        errors.append(f"[{scope_name}] File manifest bị rỗng (0 byte): {manifest_path}")
        return None

    try:
        manifest = json.loads(raw_manifest.decode("utf-8"))
    except Exception as exc:
        errors.append(f"[{scope_name}] manifest.json lỗi cú pháp JSON: {exc}")
        return None

    if manifest.get("format") != expected_format:
        errors.append(
            f"[{scope_name}] Sai format manifest: kỳ vọng '{expected_format}', nhận '{manifest.get('format')}'."
        )

    files_map = manifest.get("files")
    if not isinstance(files_map, dict) or len(files_map) == 0:
        errors.append(f"[{scope_name}] manifest.json thiếu bảng 'files' hợp lệ.")
        return None

    stats_total = (manifest.get("stats") or {}).get("totalFiles")
    if stats_total is not None and stats_total != len(files_map):
        errors.append(
            f"[{scope_name}] stats.totalFiles ({stats_total}) != len(files) ({len(files_map)})."
        )

    expected_from_shards = _expected_paths_from_manifest(manifest)
    manifest_keys = set(files_map.keys())
    if expected_from_shards and expected_from_shards != manifest_keys:
        missing_keys = sorted(expected_from_shards - manifest_keys)
        extra_keys = sorted(manifest_keys - expected_from_shards)
        errors.append(
            f"[{scope_name}] Danh sách 'files' trong manifest không khớp 'shards' "
            f"(thiếu: {missing_keys[:5]}, dư: {extra_keys[:5]})."
        )

    missing_on_disk = sorted(manifest_keys - disk_files)
    extra_on_disk = sorted(disk_files - manifest_keys)
    if missing_on_disk:
        errors.append(
            f"[{scope_name}] Thiếu {len(missing_on_disk)} file trên đĩa so với manifest "
            f"(vd: {missing_on_disk[:5]})."
        )
    if extra_on_disk:
        errors.append(
            f"[{scope_name}] Dư {len(extra_on_disk)} file trên đĩa không có trong manifest "
            f"(vd: {extra_on_disk[:5]})."
        )

    master_hash = hashlib.sha256()
    checked = 0
    for rel_path in sorted(manifest_keys):
        meta = files_map[rel_path]
        fpath = base_dir / rel_path
        if not fpath.is_file():
            continue
        raw = fpath.read_bytes()
        if len(raw) == 0:
            errors.append(f"[{scope_name}] File bị rỗng (0 byte): {rel_path}")
            continue
        if len(raw) != meta.get("b"):
            errors.append(
                f"[{scope_name}] Sai kích thước raw ở {rel_path}: đĩa={len(raw)} B, manifest={meta.get('b')} B."
            )
        gz_len = len(gzip.compress(raw, compresslevel=6))
        if gz_len >= MAX_GZIP_BYTES:
            errors.append(
                f"[{scope_name}] File {rel_path} vượt giới hạn 100 KB gzip ({gz_len} B)."
            )
        full_sha = hashlib.sha256(raw).hexdigest()
        if full_sha[:16] != meta.get("sha"):
            errors.append(
                f"[{scope_name}] Sai checksum SHA-256 ở {rel_path}: đĩa={full_sha[:16]}, manifest={meta.get('sha')}."
            )
        master_hash.update(f"{rel_path}:{full_sha}\n".encode("utf-8"))
        checked += 1

    if checked == len(manifest_keys) and manifest.get("checksum"):
        if master_hash.hexdigest() != manifest["checksum"]:
            errors.append(
                f"[{scope_name}] Checksum tổng không khớp manifest: "
                f"đĩa={master_hash.hexdigest()[:16]}..., manifest={str(manifest['checksum'])[:16]}..."
            )

    return {
        "scope": scope_name,
        "version": manifest.get("version", ""),
        "files": len(manifest_keys),
        "checked": checked,
    }


def check_dict_data(root_dir: Path) -> tuple[bool, list[str], list[dict[str, Any]]]:
    """Kiểm tra toàn bộ public/dict/v2/. Trả về (ok, errors, summaries)."""
    errors: list[str] = []
    summaries: list[dict[str, Any]] = []

    if not root_dir.is_dir():
        return False, [f"Không tìm thấy thư mục dữ liệu từ điển: {root_dir}"], []

    # 1. Kiểm tra đủ 4 thư mục con bắt buộc
    for sub in REQUIRED_SUBDIRS:
        sub_path = root_dir / sub
        if not sub_path.is_dir():
            errors.append(f"Thiếu thư mục bắt buộc: {sub}/ ({sub_path})")

    # 2. Kiểm tra không có file rỗng ở bất kỳ đâu trong root_dir
    for p in sorted(root_dir.rglob("*")):
        if p.is_file() and p.stat().st_size == 0:
            rel = p.relative_to(root_dir).as_posix()
            errors.append(f"Phát hiện file rỗng (0 byte): {rel}")

    # 3. Kiểm tra phạm vi chính: shards/ + idx/ + manifest.json
    main_disk_files: set[str] = set()
    for sub in ("shards", "idx"):
        sub_dir = root_dir / sub
        if sub_dir.is_dir():
            for p in sub_dir.rglob("*.json"):
                if p.is_file():
                    main_disk_files.add(p.relative_to(root_dir).as_posix())
    main_summary = _verify_manifest_scope(
        "dict-v2",
        root_dir,
        "dondon-dict-v2",
        main_disk_files,
        errors,
    )
    if main_summary:
        summaries.append(main_summary)

    # 4. Kiểm tra phạm vi examples/ (Tatoeba)
    examples_dir = root_dir / "examples"
    if examples_dir.is_dir():
        ex_disk_files = {
            p.name
            for p in examples_dir.iterdir()
            if p.is_file()
            and (fnmatch.fnmatch(p.name, "s-*.json") or fnmatch.fnmatch(p.name, "idx-*.json"))
        }
        ex_summary = _verify_manifest_scope(
            "examples",
            examples_dir,
            "dondon-tatoeba-v1",
            ex_disk_files,
            errors,
        )
        if ex_summary:
            summaries.append(ex_summary)

    # 5. Kiểm tra phạm vi hanzi/ (Make Me a Hanzi)
    hanzi_dir = root_dir / "hanzi"
    if hanzi_dir.is_dir():
        hz_disk_files = {
            p.name
            for p in hanzi_dir.iterdir()
            if p.is_file()
            and (fnmatch.fnmatch(p.name, "c-*.json") or p.name == "radicals.json")
        }
        hz_summary = _verify_manifest_scope(
            "hanzi",
            hanzi_dir,
            "dondon-hanzi-v1",
            hz_disk_files,
            errors,
        )
        if hz_summary:
            summaries.append(hz_summary)

    return len(errors) == 0, errors, summaries


def main() -> None:
    root_dir = Path(sys.argv[1]) if len(sys.argv) >= 2 else Path("public/dict/v2")
    ok, errors, summaries = check_dict_data(root_dir)
    if ok:
        print(f"OK: Dữ liệu từ điển tại '{root_dir}' toàn vẹn 100%.")
        for item in summaries:
            print(
                f"  - {item['scope']}: {item['checked']}/{item['files']} file khớp kích thước, "
                f"gzip < 100 KB và checksum (version={item['version']})"
            )
        sys.exit(0)

    print(f"ERROR: Phát hiện {len(errors)} lỗi toàn vẹn dữ liệu tại '{root_dir}':", file=sys.stderr)
    for err in errors[:30]:
        print(f"  - {err}", file=sys.stderr)
    if len(errors) > 30:
        print(f"  ... và còn {len(errors) - 30} lỗi khác.", file=sys.stderr)
    sys.exit(1)


if __name__ == "__main__":
    main()
