import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Headphones, Loader2, Plus, Trash2, Upload, X } from 'lucide-react';
import {
  CLASS_EXAM_MAX_FILE_BYTES,
  CLASS_EXAM_PRESETS,
  classExamAsPersonal,
  matchExamFiles,
  presetAnswers,
  type ClassExam,
  type ClassExamInput,
  type MatchedTest,
} from '../../utils/classExam';
import { defaultRowsForLevel, type PersonalLevel } from '../../utils/personalExam';
import { extractAudioFromZip, isZipFile } from '../../utils/zipReader';
import {
  deleteClassExam,
  fetchClassExamFile,
  listClassExams,
  saveClassExams,
  uploadClassExamFile,
} from '../../services/classExamApi';
import { PersonalExamRunner } from './PersonalExamRunner';

export interface ClassExamViewer {
  classId?: string;
  role?: string;
}

function usableClassId(classId?: string): string | null {
  return classId && !classId.startsWith('demo-') ? classId : null;
}

function useClassExams(classId: string | null) {
  const [exams, setExams] = useState<ClassExam[] | null>(null);
  const [role, setRole] = useState<'teacher' | 'student'>('student');
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    if (!classId) return;
    try {
      const data = await listClassExams(classId);
      setExams(data.exams);
      setRole(data.role);
      setError('');
    } catch (err) {
      setExams([]);
      setError(err instanceof Error ? err.message : 'Không tải được đề của lớp.');
    }
  }, [classId]);
  useEffect(() => {
    reload();
  }, [reload]);
  return { exams, role, error, reload };
}

function formatSize(bytes: number) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Kệ "Đề của lớp" trên trang Luyện tập: học viên làm đề, giáo viên thêm và xóa đề. */
export function ClassExamsSection({ classId: rawClassId }: ClassExamViewer) {
  const classId = usableClassId(rawClassId);
  const navigate = useNavigate();
  const { exams, role, error, reload } = useClassExams(classId);
  const [uploaderOpen, setUploaderOpen] = useState(false);
  const [busyId, setBusyId] = useState('');

  const collections = useMemo(() => {
    const map = new Map<string, { name: string; exams: ClassExam[] }>();
    (exams || []).forEach((e) => {
      const entry = map.get(e.collectionId) || { name: e.collectionName, exams: [] };
      entry.exams.push(e);
      map.set(e.collectionId, entry);
    });
    return [...map.entries()].map(([id, v]) => ({ id, ...v }));
  }, [exams]);

  if (!classId) return null;
  const isTeacher = role === 'teacher';
  if (!isTeacher && exams && exams.length === 0 && !error) return null;

  const remove = async (exam: ClassExam) => {
    if (!window.confirm(`Xóa "${exam.name}" khỏi lớp? Học viên sẽ không làm đề này được nữa.`)) return;
    setBusyId(exam.id);
    try {
      await deleteClassExam(classId, exam.id);
      await reload();
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Không xóa được đề.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <section aria-labelledby="class-exams-heading" className="space-y-3" data-testid="class-exams">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="class-exams-heading" className="text-lg font-bold text-ink">Đề của lớp</h2>
          <p className="text-sm text-ink-muted">
            {isTeacher
              ? 'Đề và file nghe bạn tải lên cho lớp. Chỉ bạn và học viên trong lớp mở được.'
              : 'Đề giáo viên giao cho lớp, có file nghe và chấm điểm ngay.'}
          </p>
        </div>
        {isTeacher && !uploaderOpen && (
          <button
            type="button"
            data-testid="class-exam-add"
            onClick={() => setUploaderOpen(true)}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> Thêm bộ đề cho lớp
          </button>
        )}
      </div>

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      {isTeacher && uploaderOpen && (
        <ClassExamUploader
          classId={classId}
          onClose={() => setUploaderOpen(false)}
          onSaved={async () => {
            setUploaderOpen(false);
            await reload();
          }}
        />
      )}

      {exams === null ? (
        <p className="text-sm text-ink-muted">Đang tải đề của lớp…</p>
      ) : collections.length === 0 ? (
        isTeacher && !uploaderOpen && <p className="text-sm text-ink-muted">Lớp chưa có đề nào.</p>
      ) : (
        collections.map((c) => (
          <div key={c.id} className="lg-solid rounded-2xl border border-border bg-surface p-4">
            <h3 className="text-sm font-bold text-ink">
              {c.name} <span className="font-normal text-ink-muted">· {c.exams.length} đề</span>
            </h3>
            <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {c.exams.map((e) => (
                <li key={e.id} className="flex items-stretch gap-1">
                  <button
                    type="button"
                    data-testid={`class-exam-${e.id}`}
                    onClick={() => navigate(`/luyen-tap/de-lop/${encodeURIComponent(classId)}/${encodeURIComponent(e.id)}`)}
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-border-strong px-3 py-2 text-left text-sm font-semibold text-ink hover:border-primary hover:bg-surface-2 cursor-pointer"
                  >
                    <span className="truncate font-hanzi">{e.name}</span>
                    {e.audioFileId && <Headphones className="ml-auto h-4 w-4 shrink-0 text-ink-muted" aria-label="Có file nghe" />}
                  </button>
                  {isTeacher && (
                    <button
                      type="button"
                      onClick={() => remove(e)}
                      disabled={busyId === e.id}
                      aria-label={`Xóa ${e.name}`}
                      className="grid w-9 shrink-0 place-items-center rounded-xl text-ink-muted hover:bg-surface-2 hover:text-danger disabled:opacity-50 cursor-pointer"
                    >
                      {busyId === e.id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Trash2 className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}

function ClassExamUploader({
  classId,
  onClose,
  onSaved,
}: {
  classId: string;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const [presetId, setPresetId] = useState(CLASS_EXAM_PRESETS[0]?.id || '');
  const preset = CLASS_EXAM_PRESETS.find((p) => p.id === presetId);
  const [collectionName, setCollectionName] = useState(preset?.collectionName || '');
  const [level, setLevel] = useState<PersonalLevel>(preset?.level || 1);
  const [files, setFiles] = useState<File[]>([]);
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const { tests, unmatchedAudio } = useMemo(() => matchExamFiles(files), [files]);
  const tooBig = files.filter((f) => f.size > CLASS_EXAM_MAX_FILE_BYTES);

  const choosePreset = (id: string) => {
    setPresetId(id);
    const p = CLASS_EXAM_PRESETS.find((x) => x.id === id);
    if (p) {
      setCollectionName(p.collectionName);
      setLevel(p.level);
    }
  };

  const addFiles = async (list: FileList | null) => {
    if (!list) return;
    setReading(true);
    setError('');
    try {
      const next: File[] = [];
      for (const f of Array.from(list)) {
        if (isZipFile(f)) next.push(...(await extractAudioFromZip(f)));
        else next.push(f);
      }
      setFiles((prev) => {
        const names = new Set(prev.map((f) => f.name));
        return [...prev, ...next.filter((f) => !names.has(f.name))];
      });
    } catch {
      setError('Không đọc được file ZIP. Hãy giải nén rồi chọn các file MP3.');
    } finally {
      setReading(false);
    }
  };

  const testName = (t: MatchedTest) => (preset ? preset.testName(t.number) : `Đề ${t.number}`);

  const save = async () => {
    if (tests.length === 0 || tooBig.length > 0) return;
    setSaving(true);
    setError('');
    try {
      const inputs: ClassExamInput[] = [];
      for (const [i, t] of tests.entries()) {
        setProgress(`Đang tải lên ${testName(t)} (${i + 1}/${tests.length})…`);
        const fileId = await uploadClassExamFile(classId, t.pdf);
        const audioFileId = t.audio ? await uploadClassExamFile(classId, t.audio) : '';
        inputs.push({
          name: testName(t),
          level,
          version: preset?.version || '2.0',
          fileId,
          fileName: t.pdf.name,
          fileType: 'application/pdf',
          audioFileId,
          audioName: t.audio?.name || '',
          rows: defaultRowsForLevel(level, preset?.version || '2.0'),
          answers: presetAnswers(preset, t.number),
        });
      }
      setProgress('Đang lưu bộ đề…');
      await saveClassExams(classId, collectionName.trim() || 'Bộ đề của lớp', inputs);
      setProgress('');
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được bộ đề lên.');
      setProgress('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="lg-solid space-y-4 rounded-2xl border border-border bg-surface p-4" data-testid="class-exam-uploader">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-ink">Thêm bộ đề cho lớp</h3>
          <p className="text-sm text-ink-muted">
            Chọn các file đề PDF (mỗi đề một file) và file nghe MP3 hoặc file ZIP chứa MP3. Đề và file nghe có cùng số
            trong tên file được ghép với nhau, vd <span className="font-mono">HSK1-de-03.pdf</span> với{' '}
            <span className="font-mono">（一级）3.mp3</span>.
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Đóng" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-ink-muted hover:bg-surface-2 cursor-pointer">
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block font-semibold text-ink">Đáp án có sẵn</span>
          <select
            value={presetId}
            onChange={(e) => choosePreset(e.target.value)}
            className="lg-solid h-10 w-full rounded-xl border border-border-strong bg-surface px-3 text-ink"
          >
            {CLASS_EXAM_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
            <option value="">Không có (thêm đáp án sau)</option>
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-semibold text-ink">Tên bộ đề</span>
          <input
            value={collectionName}
            onChange={(e) => setCollectionName(e.target.value)}
            maxLength={160}
            className="lg-solid h-10 w-full rounded-xl border border-border-strong bg-surface px-3 text-ink"
          />
        </label>
      </div>

      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-border-strong p-6 text-center text-sm text-ink-muted hover:border-primary">
        <Upload className="h-6 w-6" aria-hidden="true" />
        <span className="font-semibold text-ink">{reading ? 'Đang đọc file…' : 'Chọn file đề và file nghe'}</span>
        <span>PDF, MP3, M4A hoặc ZIP. Mỗi file tối đa {formatSize(CLASS_EXAM_MAX_FILE_BYTES)}.</span>
        <input
          type="file"
          multiple
          accept=".pdf,application/pdf,audio/*,.mp3,.m4a,.zip"
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = '';
          }}
          className="sr-only"
        />
      </label>

      {tests.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-ink-muted">
              <tr>
                <th className="py-1 pr-3 font-semibold">Đề</th>
                <th className="py-1 pr-3 font-semibold">File đề</th>
                <th className="py-1 pr-3 font-semibold">File nghe</th>
                <th className="py-1 font-semibold">Đáp án</th>
              </tr>
            </thead>
            <tbody>
              {tests.map((t) => {
                const hasKey = presetAnswers(preset, t.number).length > 0;
                return (
                  <tr key={t.pdf.name} className="border-t border-border">
                    <td className="py-1.5 pr-3 font-hanzi font-semibold text-ink">{testName(t)}</td>
                    <td className="py-1.5 pr-3 text-ink">{t.pdf.name} <span className="text-ink-muted">({formatSize(t.pdf.size)})</span></td>
                    <td className={`py-1.5 pr-3 ${t.audio ? 'text-ink' : 'text-danger'}`}>{t.audio ? t.audio.name : 'Chưa có'}</td>
                    <td className={`py-1.5 ${hasKey ? 'text-success' : 'text-ink-muted'}`}>{hasKey ? 'Có' : 'Chưa có'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {unmatchedAudio.length > 0 && (
            <p className="mt-2 text-xs text-ink-muted">
              File nghe chưa ghép được: {unmatchedAudio.map((a) => a.name).join(', ')}.
            </p>
          )}
        </div>
      )}

      {tooBig.length > 0 && (
        <p role="alert" className="text-sm text-danger">
          File quá {formatSize(CLASS_EXAM_MAX_FILE_BYTES)}: {tooBig.map((f) => f.name).join(', ')}. Hãy nén nhỏ hoặc tách file.
        </p>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {progress && <p role="status" className="text-sm text-ink">{progress}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="class-exam-save"
          onClick={save}
          disabled={saving || tests.length === 0 || tooBig.length > 0}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          Tải {tests.length || ''} đề lên lớp
        </button>
        {files.length > 0 && !saving && (
          <button type="button" onClick={() => setFiles([])} className="h-10 rounded-xl px-3 text-sm font-semibold text-ink-muted hover:bg-surface-2 cursor-pointer">
            Chọn lại
          </button>
        )}
      </div>
    </div>
  );
}

/** /luyen-tap/de-lop/:classId/:examId: làm một đề của lớp. */
export function ClassExamRunnerPage({ classId, examId, onBack }: { classId: string; examId: string; onBack: () => void }) {
  const load = useCallback(async () => {
    const { exams } = await listClassExams(classId);
    const exam = exams.find((e) => e.id === examId);
    if (!exam) return { exam: null };
    const [file, audio] = await Promise.all([
      fetchClassExamFile(classId, exam.fileId, exam.fileName),
      exam.audioFileId ? fetchClassExamFile(classId, exam.audioFileId, exam.audioName) : Promise.resolve(undefined),
    ]);
    return { exam: classExamAsPersonal(exam), file, audio };
  }, [classId, examId]);
  return <PersonalExamRunner examId={examId} load={load} readOnlyKey onBack={onBack} />;
}
