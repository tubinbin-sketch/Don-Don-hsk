#!/usr/bin/env python3
"""Kiểm thử toàn diện cơ chế ghi an toàn cho 3 script từ điển và scripts/check-dict-data.py."""

from __future__ import annotations

import bz2
import gzip
import hashlib
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from typing import Any

SCRIPTS_DIR = Path(__file__).resolve().parent
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import dict_build_safety as safety

# Load check-dict-data.py module dynamically (hyphenated filename)
import importlib.util

_chk_spec = importlib.util.spec_from_file_location("check_dict_data", SCRIPTS_DIR / "check-dict-data.py")
assert _chk_spec and _chk_spec.loader
check_mod = importlib.util.module_from_spec(_chk_spec)
_chk_spec.loader.exec_module(check_mod)


def _write_json_stat(path: Path, payload: Any) -> dict[str, Any]:
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(raw)
    return {
        "b": len(raw),
        "gz": len(gzip.compress(raw, compresslevel=6)),
        "sha": hashlib.sha256(raw).hexdigest()[:16],
        "full_sha": hashlib.sha256(raw).hexdigest(),
    }


def _build_synthetic_sources(src_root: Path) -> dict[str, Path]:
    """Tạo bộ dữ liệu nguồn tối giản để chạy trực tiếp cả 3 CLI script vào thư mục tạm."""
    src_root.mkdir(parents=True, exist_ok=True)

    # 1. complete.min.json
    complete = [
        {
            "s": "你好",
            "l": ["n1", "o1"],
            "p": ["n"],
            "r": "亻",
            "q": 10,
            "f": [{"t": "你好", "i": {"y": "nǐ hǎo", "n": "ni3 hao3"}, "m": ["hello"], "c": []}],
        },
        {
            "s": "电脑",
            "l": ["n1", "o1"],
            "p": ["n"],
            "r": "田",
            "q": 25,
            "f": [{"t": "電腦", "i": {"y": "diàn nǎo", "n": "dian4 nao3"}, "m": ["computer"], "c": ["台"]}],
        },
    ]
    complete_path = src_root / "complete.min.json"
    complete_path.write_text(json.dumps(complete, ensure_ascii=False), encoding="utf-8")

    # 2. CVDICT.u8
    cvdict_path = src_root / "CVDICT.u8"
    cvdict_path.write_text(
        "#! version=1.0.1\n"
        "#! date=2024-12-02T17:46:19Z\n"
        "你好 你好 [ni3 hao3] /xin chào/\n"
        "電腦 电脑 [dian4 nao3] /máy tính/\n",
        encoding="utf-8",
    )

    # 3. cedict_ts.u8
    cedict_path = src_root / "cedict_ts.u8"
    cedict_path.write_text(
        "#! version=1\n"
        "#! subversion=0\n"
        "#! date=2026-11-19\n"
        "你好 你好 [ni3 hao3] /hello/hi/\n"
        "電腦 电脑 [dian4 nao3] /computer/CL:臺|台[tai2]/\n",
        encoding="utf-8",
    )

    # 4. hanviet.csv
    hanviet_path = src_root / "hanviet.csv"
    hanviet_path.write_text(
        "char,pinyin,hanviet\n"
        "你,ni3,nhĩ\n"
        "好,hao3,hảo\n"
        "電,dian4,điện\n"
        "腦,nao3,não\n",
        encoding="utf-8",
    )

    # 5. Tatoeba bz2 files
    tatoeba_dir = src_root / "tatoeba"
    tatoeba_dir.mkdir(parents=True, exist_ok=True)
    with bz2.open(tatoeba_dir / "cmn-vie_links.tsv.bz2", "wt", encoding="utf-8") as fh:
        fh.write("1001\t2001\n1002\t2002\n")
    with bz2.open(tatoeba_dir / "cmn-eng_links.tsv.bz2", "wt", encoding="utf-8") as fh:
        fh.write("")
    with bz2.open(tatoeba_dir / "vie-eng_links.tsv.bz2", "wt", encoding="utf-8") as fh:
        fh.write("")
    with bz2.open(tatoeba_dir / "cmn_sentences.tsv.bz2", "wt", encoding="utf-8") as fh:
        fh.write("1001\tcmn\t你好，很高兴认识你。\n1002\tcmn\t我每天用电脑学习。\n")
    with bz2.open(tatoeba_dir / "vie_sentences.tsv.bz2", "wt", encoding="utf-8") as fh:
        fh.write("2001\tvie\tXin chào, rất vui được gặp bạn.\n2002\tvie\tTôi dùng máy tính học mỗi ngày.\n")
    with bz2.open(tatoeba_dir / "cmn_transcriptions.tsv.bz2", "wt", encoding="utf-8") as fh:
        fh.write("1001\tcmn\tLatn\tuser\tni3 hao3\n1002\tcmn\tLatn\tuser\two3 mei3 tian1 yong4 dian4 nao3 xue2 xi2\n")

    # 6. Make Me a Hanzi dictionary.txt
    mmh_path = src_root / "mmh_dictionary.txt"
    mmh_lines = [
        json.dumps(
            {
                "character": "好",
                "definition": "good",
                "pinyin": ["hǎo"],
                "decomposition": "⿰女子",
                "etymology": {"type": "ideographic", "hint": "woman and child"},
                "radical": "女",
                "matches": [[0], [0], [0], [1], [1], [1]],
            },
            ensure_ascii=False,
        ),
        json.dumps(
            {
                "character": "电",
                "definition": "electricity",
                "pinyin": ["diàn"],
                "decomposition": "⿻日乚",
                "radical": "田",
                "matches": [[0], [0], [0], [0], [1]],
            },
            ensure_ascii=False,
        ),
    ]
    mmh_path.write_text("\n".join(mmh_lines) + "\n", encoding="utf-8")

    return {
        "complete": complete_path,
        "cvdict": cvdict_path,
        "cedict": cedict_path,
        "hanviet": hanviet_path,
        "tatoeba": tatoeba_dir,
        "mmh": mmh_path,
    }


def _hash_tree(directory: Path) -> dict[str, str]:
    out: dict[str, str] = {}
    for p in sorted(directory.rglob("*")):
        if p.is_file():
            rel = p.relative_to(directory).as_posix()
            out[rel] = hashlib.sha256(p.read_bytes()).hexdigest()
    return out


class TestDictBuildSafety(unittest.TestCase):
    def test_no_build_script_uses_rmtree(self) -> None:
        for script_name in (
            "build-dictionary-v2.py",
            "build-tatoeba-examples.py",
            "build-hanzi-decomp.py",
        ):
            code = (SCRIPTS_DIR / script_name).read_text(encoding="utf-8")
            self.assertNotIn("rmtree", code, f"{script_name} không được phép gọi rmtree")

    def test_path_validation_rejects_wrong_targets(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            # Valid paths
            self.assertEqual(
                safety.validate_output_dir(root / "public/dict/v2", None),
                (root / "public/dict/v2").resolve(),
            )
            self.assertEqual(
                safety.validate_output_dir(root / "public/dict/v2/examples", "examples"),
                (root / "public/dict/v2/examples").resolve(),
            )
            self.assertEqual(
                safety.validate_output_dir(root / "public/dict/v2/hanzi", "hanzi"),
                (root / "public/dict/v2/hanzi").resolve(),
            )

            # Invalid paths must be rejected
            invalid_cases = [
                (root / "something-else", None),
                (root / "public/dict", None),
                (root / "public/dict/v1", None),
                (root / "public/dict/v2/examples", None),
                (root / "public/dict/v2", "examples"),
                (root / "public/dict/v2/hanzi", "examples"),
                (root / "public/dict/v2/examples", "hanzi"),
                (root / "public/dict/v2/other", "hanzi"),
            ]
            for bad_path, subdir in invalid_cases:
                with self.assertRaises(ValueError, msg=f"Phải từ chối {bad_path} (subdir={subdir})"):
                    safety.validate_output_dir(bad_path, subdir)

            # Real CLI calls must exit non-zero immediately without creating target dir
            bad_target = root / "danger_dir"
            res1 = subprocess.run(
                [sys.executable, str(SCRIPTS_DIR / "build-dictionary-v2.py"), "a", "b", "c", "d", str(bad_target)],
                capture_output=True,
                text=True,
            )
            self.assertNotEqual(res1.returncode, 0)
            self.assertFalse(bad_target.exists())

            res2 = subprocess.run(
                [sys.executable, str(SCRIPTS_DIR / "build-tatoeba-examples.py"), str(root), str(bad_target)],
                capture_output=True,
                text=True,
            )
            self.assertNotEqual(res2.returncode, 0)
            self.assertFalse(bad_target.exists())

            res3 = subprocess.run(
                [sys.executable, str(SCRIPTS_DIR / "build-hanzi-decomp.py"), str(root / "x"), str(bad_target)],
                capture_output=True,
                text=True,
            )
            self.assertNotEqual(res3.returncode, 0)
            self.assertFalse(bad_target.exists())

    def test_end_to_end_three_scripts_preserve_sibling_directories_and_pass_checker(self) -> None:
        """Chạy thật cả 3 CLI script vào bản sao tạm public/dict/v2 và xác minh không xóa lẫn nhau."""
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            sources = _build_synthetic_sources(root / "src")
            v2_dir = root / "public" / "dict" / "v2"
            examples_dir = v2_dir / "examples"
            hanzi_dir = v2_dir / "hanzi"

            # 1. Build cả 3 phần lần đầu
            r_v2 = subprocess.run(
                [
                    sys.executable,
                    str(SCRIPTS_DIR / "build-dictionary-v2.py"),
                    str(sources["complete"]),
                    str(sources["cvdict"]),
                    str(sources["cedict"]),
                    str(sources["hanviet"]),
                    str(v2_dir),
                ],
                capture_output=True,
                text=True,
            )
            self.assertEqual(r_v2.returncode, 0, f"build-dictionary-v2 failed:\n{r_v2.stderr}\n{r_v2.stdout}")

            r_tat = subprocess.run(
                [
                    sys.executable,
                    str(SCRIPTS_DIR / "build-tatoeba-examples.py"),
                    str(sources["tatoeba"]),
                    str(examples_dir),
                    str(v2_dir),
                ],
                capture_output=True,
                text=True,
            )
            self.assertEqual(r_tat.returncode, 0, f"build-tatoeba-examples failed:\n{r_tat.stderr}\n{r_tat.stdout}")

            r_hz = subprocess.run(
                [
                    sys.executable,
                    str(SCRIPTS_DIR / "build-hanzi-decomp.py"),
                    str(sources["mmh"]),
                    str(hanzi_dir),
                ],
                capture_output=True,
                text=True,
            )
            self.assertEqual(r_hz.returncode, 0, f"build-hanzi-decomp failed:\n{r_hz.stderr}\n{r_hz.stdout}")

            # 2. Kiểm tra check-dict-data.py ĐẠT
            ok, errors, _ = check_mod.check_dict_data(v2_dir)
            self.assertTrue(ok, f"check-dict-data.py phải đạt nhưng báo lỗi: {errors}")

            # Đặt sentinel files không thuộc phạm vi xóa của từng script
            sentinel_root = v2_dir / "keep-custom.txt"
            sentinel_root.write_text("do-not-delete-root", encoding="utf-8")
            sentinel_ex = examples_dir / "keep-note.txt"
            sentinel_ex.write_text("do-not-delete-examples", encoding="utf-8")
            sentinel_hz = hanzi_dir / "keep-note.txt"
            sentinel_hz.write_text("do-not-delete-hanzi", encoding="utf-8")

            examples_snapshot = _hash_tree(examples_dir)
            hanzi_snapshot = _hash_tree(hanzi_dir)

            # 3. CHẠY LẠI build-dictionary-v2.py → examples/, hanzi/, keep-custom.txt phải CÒN NGUYÊN 100%
            r_v2_again = subprocess.run(
                [
                    sys.executable,
                    str(SCRIPTS_DIR / "build-dictionary-v2.py"),
                    str(sources["complete"]),
                    str(sources["cvdict"]),
                    str(sources["cedict"]),
                    str(sources["hanviet"]),
                    str(v2_dir),
                ],
                capture_output=True,
                text=True,
            )
            self.assertEqual(r_v2_again.returncode, 0, r_v2_again.stderr)
            self.assertEqual(_hash_tree(examples_dir), examples_snapshot, "examples/ bị thay đổi khi chạy build-dictionary-v2!")
            self.assertEqual(_hash_tree(hanzi_dir), hanzi_snapshot, "hanzi/ bị thay đổi khi chạy build-dictionary-v2!")
            self.assertEqual(sentinel_root.read_text(encoding="utf-8"), "do-not-delete-root")

            # 4. CHẠY LẠI build-tatoeba-examples.py → shards/, idx/, hanzi/, keep-note.txt còn nguyên
            shards_snapshot = _hash_tree(v2_dir / "shards")
            idx_snapshot = _hash_tree(v2_dir / "idx")
            r_tat_again = subprocess.run(
                [
                    sys.executable,
                    str(SCRIPTS_DIR / "build-tatoeba-examples.py"),
                    str(sources["tatoeba"]),
                    str(examples_dir),
                    str(v2_dir),
                ],
                capture_output=True,
                text=True,
            )
            self.assertEqual(r_tat_again.returncode, 0, r_tat_again.stderr)
            self.assertEqual(_hash_tree(v2_dir / "shards"), shards_snapshot)
            self.assertEqual(_hash_tree(v2_dir / "idx"), idx_snapshot)
            self.assertEqual(_hash_tree(hanzi_dir), hanzi_snapshot)
            self.assertEqual(sentinel_ex.read_text(encoding="utf-8"), "do-not-delete-examples")

            # 5. CHẠY LẠI build-hanzi-decomp.py → shards/, idx/, examples/, keep-note.txt còn nguyên
            examples_snapshot_2 = _hash_tree(examples_dir)
            r_hz_again = subprocess.run(
                [
                    sys.executable,
                    str(SCRIPTS_DIR / "build-hanzi-decomp.py"),
                    str(sources["mmh"]),
                    str(hanzi_dir),
                ],
                capture_output=True,
                text=True,
            )
            self.assertEqual(r_hz_again.returncode, 0, r_hz_again.stderr)
            self.assertEqual(_hash_tree(v2_dir / "shards"), shards_snapshot)
            self.assertEqual(_hash_tree(v2_dir / "idx"), idx_snapshot)
            self.assertEqual(_hash_tree(examples_dir), examples_snapshot_2)
            self.assertEqual(sentinel_hz.read_text(encoding="utf-8"), "do-not-delete-hanzi")

            # 6. Không còn sót thư mục tạm .staging-* hay .backup-* nào
            for parent in (v2_dir.parent, v2_dir):
                leftovers = [p.name for p in parent.iterdir() if ".staging-" in p.name or ".backup-" in p.name]
                self.assertEqual(leftovers, [], f"Còn sót thư mục tạm tại {parent}: {leftovers}")

    def test_failure_mid_write_leaves_existing_data_untouched(self) -> None:
        """Nếu lỗi giữa chừng (ngoại lệ, file rỗng, vượt 100 KB gzip, thiếu file) thì dữ liệu cũ còn nguyên."""
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            hanzi_dir = root / "public" / "dict" / "v2" / "hanzi"
            hanzi_dir.mkdir(parents=True, exist_ok=True)
            (hanzi_dir / "c-000.json").write_text('{"old":1}', encoding="utf-8")
            (hanzi_dir / "radicals.json").write_text('{"radicals":[]}', encoding="utf-8")
            (hanzi_dir / "manifest.json").write_text('{"format":"dondon-hanzi-v1","old":true}', encoding="utf-8")
            before = _hash_tree(hanzi_dir)

            # Case A: Exception raised mid-write
            def fail_writer(staging: Path) -> None:
                (staging / "c-000.json").write_text('{"new":2}', encoding="utf-8")
                raise RuntimeError("Mô phỏng lỗi ghi đĩa giữa chừng")

            with self.assertRaises(RuntimeError):
                safety.run_safe_staged_build(
                    hanzi_dir,
                    expected_subdir="hanzi",
                    expected_file_count=2,
                    expected_format="dondon-hanzi-v1",
                    writer=fail_writer,
                    owned_file_patterns=("c-*.json", "radicals.json", "manifest.json"),
                )
            self.assertEqual(_hash_tree(hanzi_dir), before)

            # Case B: Empty file in staging
            def empty_file_writer(staging: Path) -> None:
                (staging / "c-000.json").write_bytes(b"")
                st = _write_json_stat(staging / "radicals.json", {"radicals": []})
                manifest = {
                    "format": "dondon-hanzi-v1",
                    "files": {
                        "c-000.json": {"b": 0, "gz": 20, "sha": hashlib.sha256(b"").hexdigest()[:16]},
                        "radicals.json": {"b": st["b"], "gz": st["gz"], "sha": st["sha"]},
                    },
                }
                (staging / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")

            with self.assertRaises(RuntimeError):
                safety.run_safe_staged_build(
                    hanzi_dir,
                    expected_subdir="hanzi",
                    expected_file_count=2,
                    expected_format="dondon-hanzi-v1",
                    writer=empty_file_writer,
                    owned_file_patterns=("c-*.json", "radicals.json", "manifest.json"),
                )
            self.assertEqual(_hash_tree(hanzi_dir), before)

            # Case C: File exceeds 100 KB gzip limit (random incompressible hex payload)
            def oversized_writer(staging: Path) -> None:
                import os

                huge = {"blob": os.urandom(110 * 1024).hex()}
                st0 = _write_json_stat(staging / "c-000.json", huge)
                st1 = _write_json_stat(staging / "radicals.json", {"radicals": []})
                manifest = {
                    "format": "dondon-hanzi-v1",
                    "files": {
                        "c-000.json": {"b": st0["b"], "gz": st0["gz"], "sha": st0["sha"]},
                        "radicals.json": {"b": st1["b"], "gz": st1["gz"], "sha": st1["sha"]},
                    },
                }
                (staging / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")

            with self.assertRaises(RuntimeError):
                safety.run_safe_staged_build(
                    hanzi_dir,
                    expected_subdir="hanzi",
                    expected_file_count=2,
                    expected_format="dondon-hanzi-v1",
                    writer=oversized_writer,
                    owned_file_patterns=("c-*.json", "radicals.json", "manifest.json"),
                )
            self.assertEqual(_hash_tree(hanzi_dir), before)

            leftovers = [p.name for p in hanzi_dir.parent.iterdir() if ".staging-" in p.name or ".backup-" in p.name]
            self.assertEqual(leftovers, [])

    def test_check_dict_data_detects_missing_dir_empty_file_and_bad_checksum(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            sources = _build_synthetic_sources(root / "src")
            v2_dir = root / "public" / "dict" / "v2"

            subprocess.run(
                [sys.executable, str(SCRIPTS_DIR / "build-dictionary-v2.py"), str(sources["complete"]), str(sources["cvdict"]), str(sources["cedict"]), str(sources["hanviet"]), str(v2_dir)],
                check=True,
                capture_output=True,
            )
            subprocess.run(
                [sys.executable, str(SCRIPTS_DIR / "build-tatoeba-examples.py"), str(sources["tatoeba"]), str(v2_dir / "examples"), str(v2_dir)],
                check=True,
                capture_output=True,
            )
            subprocess.run(
                [sys.executable, str(SCRIPTS_DIR / "build-hanzi-decomp.py"), str(sources["mmh"]), str(v2_dir / "hanzi")],
                check=True,
                capture_output=True,
            )

            # 1. Valid baseline passes
            ok, errs, _ = check_mod.check_dict_data(v2_dir)
            self.assertTrue(ok, errs)

            # 2. Corrupted checksum detected
            shard0 = v2_dir / "shards" / "e-000.json"
            orig_bytes = shard0.read_bytes()
            shard0.write_bytes(orig_bytes + b" ")
            ok, errs, _ = check_mod.check_dict_data(v2_dir)
            self.assertFalse(ok)
            self.assertTrue(any("shards/e-000.json" in e for e in errs), errs)
            shard0.write_bytes(orig_bytes)

            # 3. Empty file detected
            empty_f = v2_dir / "hanzi" / "c-000.json"
            orig_hz = empty_f.read_bytes()
            empty_f.write_bytes(b"")
            ok, errs, _ = check_mod.check_dict_data(v2_dir)
            self.assertFalse(ok)
            self.assertTrue(any("rỗng" in e for e in errs), errs)
            empty_f.write_bytes(orig_hz)

            # 4. Missing required directory detected
            import shutil

            shutil.rmtree(v2_dir / "examples")
            ok, errs, _ = check_mod.check_dict_data(v2_dir)
            self.assertFalse(ok)
            self.assertTrue(any("examples/" in e for e in errs), errs)


if __name__ == "__main__":
    unittest.main()
