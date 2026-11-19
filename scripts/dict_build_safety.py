#!/usr/bin/env python3
"""Safe path validation, staging, verification, and atomic scoped replacement for dict v2 build scripts.

Rules enforced:
1. Refuse any output directory that is not strictly `.../public/dict/v2` (or its expected child
   `.../public/dict/v2/examples`, `.../public/dict/v2/hanzi`).
2. Never call `shutil.rmtree` on a shared or target output directory.
3. Write all newly generated files into a private sibling staging directory first, verify file
   count, non-empty files, < 100 KB gzip limit, valid JSON, and manifest checksums, and only then
   replace the exact owned targets (with automatic rollback if replacement fails).
"""

from __future__ import annotations

import fnmatch
import gzip
import hashlib
import json
import os
import shutil
import uuid
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Callable, Iterator

MAX_GZIP_BYTES = 100 * 1024  # Hard limit: < 100 KB gzipped per file


def validate_output_dir(out_dir: Path, expected_subdir: str | None = None) -> Path:
    """Validate that `out_dir` points to `.../public/dict/v2` (or a specific child subdir).

    Raises ValueError if the path is unsafe or points elsewhere, preventing accidental deletion.
    """
    if not str(out_dir).strip():
        raise ValueError("Đường dẫn thư mục đích rỗng.")

    if out_dir.is_symlink():
        raise ValueError(f"Từ chối chạy: thư mục đích không được là symlink ({out_dir}).")

    resolved = out_dir.resolve()
    parts = resolved.parts

    if expected_subdir is None:
        if len(parts) < 3 or parts[-3:] != ("public", "dict", "v2"):
            raise ValueError(
                f"Từ chối chạy: thư mục đích '{out_dir}' (resolved: '{resolved}') "
                "phải kết thúc đúng bằng 'public/dict/v2'."
            )
    else:
        if len(parts) < 4 or parts[-4:] != ("public", "dict", "v2", expected_subdir):
            raise ValueError(
                f"Từ chối chạy: thư mục đích '{out_dir}' (resolved: '{resolved}') "
                f"phải kết thúc đúng bằng 'public/dict/v2/{expected_subdir}'."
            )

    return resolved


def _safe_cleanup_temp_dir(path: Path) -> None:
    """Remove ONLY private temporary staging/backup directories created by this module."""
    if not path.exists():
        return
    name = path.name
    if not (name.startswith(".") and (".staging-" in name or ".backup-" in name)):
        raise RuntimeError(f"Refusing to remove non-temporary directory: {path}")
    shutil.rmtree(path)


def verify_staged_dataset(
    staging_dir: Path,
    expected_file_count: int,
    expected_format: str,
    max_gzip_bytes: int = MAX_GZIP_BYTES,
) -> dict[str, Any]:
    """Validate a staged output directory completely before touching the live destination."""
    manifest_path = staging_dir / "manifest.json"
    if not manifest_path.is_file():
        raise RuntimeError("Thư mục tạm thiếu manifest.json.")

    manifest_raw = manifest_path.read_bytes()
    if len(manifest_raw) == 0:
        raise RuntimeError("manifest.json trong thư mục tạm bị rỗng.")
    manifest_gz = len(gzip.compress(manifest_raw, compresslevel=6))
    if manifest_gz >= max_gzip_bytes:
        raise RuntimeError(
            f"manifest.json vượt quá giới hạn {max_gzip_bytes} B gzip ({manifest_gz} B)."
        )

    manifest = json.loads(manifest_raw.decode("utf-8"))
    if manifest.get("format") != expected_format:
        raise RuntimeError(
            f"Sai định dạng manifest: kỳ vọng '{expected_format}', nhận '{manifest.get('format')}'."
        )

    files_map = manifest.get("files")
    if not isinstance(files_map, dict):
        raise RuntimeError("manifest.json thiếu bảng 'files' hợp lệ.")

    if len(files_map) != expected_file_count:
        raise RuntimeError(
            f"Số file trong manifest không khớp: kỳ vọng {expected_file_count}, thực tế {len(files_map)}."
        )

    actual_files = sorted(
        p.relative_to(staging_dir).as_posix()
        for p in staging_dir.rglob("*")
        if p.is_file() and p.relative_to(staging_dir).as_posix() != "manifest.json"
    )
    expected_rel_paths = sorted(files_map.keys())
    if actual_files != expected_rel_paths:
        missing = sorted(set(expected_rel_paths) - set(actual_files))
        extra = sorted(set(actual_files) - set(expected_rel_paths))
        raise RuntimeError(
            f"Danh sách file trong thư mục tạm không khớp manifest "
            f"(thiếu: {missing[:5]}, dư: {extra[:5]})."
        )

    master_hash = hashlib.sha256()
    for rel_path in expected_rel_paths:
        meta = files_map[rel_path]
        fpath = staging_dir / rel_path
        if not fpath.is_file():
            raise RuntimeError(f"Thiếu file trong thư mục tạm: {rel_path}")
        raw = fpath.read_bytes()
        if len(raw) == 0:
            raise RuntimeError(f"File bị rỗng (0 byte) trong thư mục tạm: {rel_path}")
        if len(raw) != meta.get("b"):
            raise RuntimeError(
                f"Kích thước raw không khớp ở {rel_path}: {len(raw)} != {meta.get('b')}"
            )
        gz_len = len(gzip.compress(raw, compresslevel=6))
        if gz_len >= max_gzip_bytes:
            raise RuntimeError(
                f"File {rel_path} vượt giới hạn {max_gzip_bytes} B gzip ({gz_len} B)."
            )
        # Ensure valid JSON
        json.loads(raw.decode("utf-8"))
        full_sha = hashlib.sha256(raw).hexdigest()
        if full_sha[:16] != meta.get("sha"):
            raise RuntimeError(f"Checksum không khớp ở {rel_path}.")
        master_hash.update(f"{rel_path}:{full_sha}\n".encode("utf-8"))

    if manifest.get("checksum") and manifest["checksum"] != master_hash.hexdigest():
        raise RuntimeError("Checksum tổng của manifest.json không khớp nội dung file.")

    return manifest


def _matches_any(name: str, patterns: tuple[str, ...]) -> bool:
    return any(fnmatch.fnmatch(name, pat) for pat in patterns)


def commit_owned_subdirs_and_manifest(
    staging_dir: Path,
    out_dir: Path,
    owned_subdirs: tuple[str, ...],
    owned_files: tuple[str, ...] = ("manifest.json",),
) -> None:
    """Atomically swap ONLY `owned_subdirs` and `owned_files` inside a shared `out_dir`.

    Never deletes or modifies any sibling directories/files (e.g. `examples/`, `hanzi/`).
    Rolls back automatically if an error occurs mid-swap.
    """
    out_dir.mkdir(parents=True, exist_ok=True)
    backup_dir = out_dir.parent / f".{out_dir.name}.backup-{os.getpid()}-{uuid.uuid4().hex[:8]}"
    backup_dir.mkdir(parents=True, exist_ok=False)

    moved_old_dirs: list[str] = []
    moved_old_files: list[str] = []
    placed_new_dirs: list[str] = []
    placed_new_files: list[str] = []

    try:
        # 1. Backup existing owned subdirs & files
        for sub in owned_subdirs:
            dst = out_dir / sub
            if dst.exists():
                os.replace(dst, backup_dir / sub)
                moved_old_dirs.append(sub)
        for fname in owned_files:
            dst = out_dir / fname
            if dst.exists():
                os.replace(dst, backup_dir / fname)
                moved_old_files.append(fname)

        # 2. Move new staged subdirs & files into place
        for sub in owned_subdirs:
            src = staging_dir / sub
            if not src.is_dir():
                raise RuntimeError(f"Thiếu thư mục con '{sub}' trong thư mục tạm.")
            os.replace(src, out_dir / sub)
            placed_new_dirs.append(sub)
        for fname in owned_files:
            src = staging_dir / fname
            if not src.is_file():
                raise RuntimeError(f"Thiếu file '{fname}' trong thư mục tạm.")
            os.replace(src, out_dir / fname)
            placed_new_files.append(fname)
    except Exception:
        # Roll back: remove newly placed owned items and restore backups
        for fname in placed_new_files:
            p = out_dir / fname
            if p.exists():
                p.unlink()
        for sub in placed_new_dirs:
            p = out_dir / sub
            if p.exists():
                shutil.rmtree(p)
        for fname in moved_old_files:
            b = backup_dir / fname
            if b.exists():
                os.replace(b, out_dir / fname)
        for sub in moved_old_dirs:
            b = backup_dir / sub
            if b.exists():
                os.replace(b, out_dir / sub)
        raise
    finally:
        _safe_cleanup_temp_dir(backup_dir)


def commit_owned_files_by_patterns(
    staging_dir: Path,
    out_dir: Path,
    owned_patterns: tuple[str, ...],
) -> None:
    """Atomically replace ONLY top-level files matching `owned_patterns` inside `out_dir`.

    Never uses `shutil.rmtree(out_dir)` and never touches unrelated files or subdirectories.
    Rolls back automatically if an error occurs mid-swap.
    """
    out_dir.mkdir(parents=True, exist_ok=True)
    backup_dir = out_dir.parent / f".{out_dir.name}.backup-{os.getpid()}-{uuid.uuid4().hex[:8]}"
    backup_dir.mkdir(parents=True, exist_ok=False)

    staged_files = sorted(p.name for p in staging_dir.iterdir() if p.is_file())
    for name in staged_files:
        if not _matches_any(name, owned_patterns):
            raise RuntimeError(
                f"File '{name}' trong thư mục tạm không thuộc phạm vi sở hữu {owned_patterns}."
            )

    existing_owned = sorted(
        p.name
        for p in out_dir.iterdir()
        if p.is_file() and _matches_any(p.name, owned_patterns)
    )

    moved_old: list[str] = []
    placed_new: list[str] = []

    try:
        # 1. Move existing owned files to backup
        for name in existing_owned:
            os.replace(out_dir / name, backup_dir / name)
            moved_old.append(name)

        # 2. Move new staged files into out_dir
        for name in staged_files:
            os.replace(staging_dir / name, out_dir / name)
            placed_new.append(name)
    except Exception:
        # Roll back
        for name in placed_new:
            p = out_dir / name
            if p.exists():
                p.unlink()
        for name in moved_old:
            b = backup_dir / name
            if b.exists():
                os.replace(b, out_dir / name)
        raise
    finally:
        _safe_cleanup_temp_dir(backup_dir)


@contextmanager
def staged_output_dir(out_dir: Path) -> Iterator[Path]:
    """Create a sibling temporary staging directory next to `out_dir` and always clean it up."""
    out_dir.parent.mkdir(parents=True, exist_ok=True)
    staging = out_dir.parent / f".{out_dir.name}.staging-{os.getpid()}-{uuid.uuid4().hex[:8]}"
    staging.mkdir(parents=True, exist_ok=False)
    try:
        yield staging
    finally:
        _safe_cleanup_temp_dir(staging)


def run_safe_staged_build(
    out_dir: Path,
    *,
    expected_subdir: str | None,
    expected_file_count: int,
    expected_format: str,
    writer: Callable[[Path], None],
    owned_subdirs: tuple[str, ...] | None = None,
    owned_file_patterns: tuple[str, ...] | None = None,
    max_gzip_bytes: int = MAX_GZIP_BYTES,
) -> dict[str, Any]:
    """End-to-end safe build transaction: validate path -> stage -> verify -> scoped swap."""
    resolved_out = validate_output_dir(out_dir, expected_subdir=expected_subdir)
    with staged_output_dir(resolved_out) as staging:
        writer(staging)
        manifest = verify_staged_dataset(
            staging,
            expected_file_count=expected_file_count,
            expected_format=expected_format,
            max_gzip_bytes=max_gzip_bytes,
        )
        if owned_subdirs is not None:
            commit_owned_subdirs_and_manifest(
                staging,
                resolved_out,
                owned_subdirs=owned_subdirs,
                owned_files=("manifest.json",),
            )
        elif owned_file_patterns is not None:
            commit_owned_files_by_patterns(
                staging,
                resolved_out,
                owned_patterns=owned_file_patterns,
            )
        else:
            raise ValueError("Phải chỉ định owned_subdirs hoặc owned_file_patterns.")
    return manifest
