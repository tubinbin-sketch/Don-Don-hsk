import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, FileText, Headphones, Loader2, Sparkles, Trash2, Upload } from 'lucide-react';
import { HSK_LEVELS, type HskLevel } from '../../utils/hskExam';
import {
  defaultRowsForLevel,
  expandRows,
  matchAudioFile,
  type AnalyzedTest,
  type PersonalExam,
} from '../../utils/personalExam';
import {
  deletePersonalExam,
  listPersonalExams,
  newId,
  savePersonalExams,
  type StoredFile,
} from '../../services/personalExamStore';
import { getAuthBearerHeaders, hasAiCredentials } from '../../utils/chineseEngine';

const ANALYZE_MAX_BYTES = 14 * 1024 * 1024;
const FILE_ACCEPT = '.pdf,application/pdf,image/png,image/jpeg,image/webp,.txt,text/plain';

/** Đọc danh sách Đề cá nhân, gom theo bộ đề. */
export function usePersonalExams() {
  const [exams, setExams] = useState<PersonalExam[] | null>(null);
  const [error, setError] = useState('');
  const reload = useCallback(() => {
    listPersonalExams()
      .then((list) => {
        setExams(list);
        setError('');
      })
      .catch((e: unknown) => {
        setExams([]);
        setError(e instanceof Error ? e.message : 'Không đọc được Đề cá nhân trên máy này.');
      });
  }, []);
  useEffect(reload, [reload]);
  return { exams, error, reload };
}

function groupByCollection(exams: PersonalExam[]) {
  const groups = new Map<string, { name: string; exams: PersonalExam[] }>();
  for (const e of exams) {
    const g = groups.get(e.collectionId) || { name: e.collectionName, exams: [] };
    g.exams.push(e);
    groups.set(e.collectionId, g);
  }
  for (const g of groups.values()) g.exams.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name, 'vi', { numeric: true }));
  return [...groups.entries()];
}

/** Khu Đề cá nhân trên kệ sách: xem nhanh các bộ đề đã tải lên. */
export function PersonalShelfSection() {
  const navigate = useNavigate();
  const { exams } = usePersonalExams();
  const groups = exams ? groupByCollection(exams) : [];
  return (
    <section aria-labelledby="personal-exams-heading" className="space-y-3" data-testid="personal-shelf">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="personal-exams-heading" className="text-lg font-bold text-ink">Đề cá nhân</h2>
          <p className="text-sm text-ink-muted">Đề và file nghe bạn tự tải lên. Chỉ lưu trên máy này.</p>
        </div>
        <button
          type="button"
          data-testid="personal-upload-open"
          onClick={() => navigate('/luyen-tap/de-ca-nhan')}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
        >
          <Upload className="h-4 w-4" aria-hidden="true" /> Tải đề lên
        </button>
      </div>
      {groups.length === 0 ? (
        <p className="lg-solid rounded-2xl border border-dashed border-border-strong bg-surface p-5 text-sm text-ink-muted">
          Chưa có đề nào. Tải file đề PDF hoặc ảnh, kèm file MP3 phần nghe nếu có.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map(([id, g]) => (
            <li key={id} className="lg-solid rounded-2xl border border-border bg-surface p-4">
              <p className="font-semibold text-ink">{g.name}</p>
              <p className="text-xs text-ink-muted">{g.exams.length} đề</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {g.exams.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => navigate(`/luyen-tap/de-ca-nhan/${e.id}`)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border-strong px-3 text-sm text-ink hover:bg-surface-2 cursor-pointer"
                  >
                    {e.audioFileId && <Headphones className="h-3.5 w-3.5 text-primary" aria-label="Có file nghe" />}
                    {e.name}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

interface DraftTest extends AnalyzedTest {
  key: string;
  audioName: string;
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function guessMime(file: File): string {
  if (file.type) return file.type;
  const ext = file.name.split('.').pop()?.toLowerCase();
  return ext === 'pdf' ? 'application/pdf' : ext === 'txt' ? 'text/plain' : '';
}

function baseName(name: string) {
  return name.replace(/\.[^.]+$/, '').trim() || 'Bộ đề';
}

/** /luyen-tap/de-ca-nhan: tải đề lên, AI tách đề, đặt tên và lưu; danh sách đề đã lưu. */
export function PersonalExamsPage() {
  const navigate = useNavigate();
  const { exams, error: listError, reload } = usePersonalExams();
  const [examFile, setExamFile] = useState<File | null>(null);
  const [audioFiles, setAudioFiles] = useState<File[]>([]);
  const [mode, setMode] = useState<'single' | 'multi'>('single');
  const [levelHint, setLevelHint] = useState<HskLevel | 0>(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [drafts, setDrafts] = useState<DraftTest[] | null>(null);
  const [collectionName, setCollectionName] = useState('');

  const audioNames = audioFiles.map((f) => f.name);

  const makeDraft = (t: AnalyzedTest, i: number): DraftTest => ({
    ...t,
    key: `${i}-${t.title}`,
    audioName: matchAudioFile(audioNames, t.audioFile, i),
  });

  const manualDraft = () => {
    const rows = defaultRowsForLevel(levelHint);
    const count = expandRows(rows).length;
    setDrafts([
      makeDraft(
        {
          title: examFile ? baseName(examFile.name) : 'Đề số 1',
          level: levelHint,
          startPage: 1,
          endPage: 1,
          rows,
          answers: Array.from({ length: count }, () => null),
          audioFile: '',
        },
        0
      ),
    ]);
  };

  const analyze = async () => {
    if (!examFile) return;
    setNotice('');
    setCollectionName(baseName(examFile.name));
    const mimeType = guessMime(examFile);
    if (examFile.size > ANALYZE_MAX_BYTES) {
      setNotice('File lớn hơn 14 MB nên AI không đọc được. Bạn vẫn lưu được đề với phiếu trả lời mặc định, hoặc tách file nhỏ hơn.');
      manualDraft();
      return;
    }
    const headers = await getAuthBearerHeaders();
    if (!hasAiCredentials(headers)) {
      setNotice('Cần đăng nhập để AI đọc đề. Bạn vẫn lưu được đề với phiếu trả lời mặc định.');
      manualDraft();
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/hsk-exams/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          file: { name: examFile.name, mimeType, dataBase64: await readAsBase64(examFile) },
          mode,
          levelHint,
          audioNames,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { tests?: AnalyzedTest[]; error?: string };
      if (!res.ok || !data.tests?.length) throw new Error(data.error || 'AI chưa đọc được file đề lúc này.');
      setDrafts(data.tests.map(makeDraft));
      if (mode === 'multi') setNotice(`AI tìm thấy ${data.tests.length} đề. Kiểm tra tên, trang và file nghe rồi lưu.`);
    } catch (e) {
      setNotice(`${e instanceof Error ? e.message : 'AI chưa đọc được file.'} Bạn vẫn lưu được đề với phiếu trả lời mặc định.`);
      manualDraft();
    } finally {
      setBusy(false);
    }
  };

  const updateDraft = (key: string, patch: Partial<DraftTest>) =>
    setDrafts((list) => (list ? list.map((d) => (d.key === key ? { ...d, ...patch } : d)) : list));

  const save = async () => {
    if (!examFile || !drafts?.length) return;
    setBusy(true);
    try {
      const collectionId = newId('col');
      const fileRecord: StoredFile = {
        id: newId('file'),
        name: examFile.name,
        type: guessMime(examFile),
        size: examFile.size,
        blob: examFile,
      };
      const usedAudio = new Map<string, StoredFile>();
      for (const d of drafts) {
        const f = audioFiles.find((a) => a.name === d.audioName);
        if (f && !usedAudio.has(f.name)) {
          usedAudio.set(f.name, { id: newId('audio'), name: f.name, type: f.type || 'audio/mpeg', size: f.size, blob: f });
        }
      }
      const now = Date.now();
      const records: PersonalExam[] = drafts.map((d, i) => {
        const audio = usedAudio.get(d.audioName);
        return {
          id: newId('pe'),
          collectionId,
          collectionName: collectionName.trim() || baseName(examFile.name),
          name: d.title.trim() || `Đề số ${i + 1}`,
          level: d.level,
          fileId: fileRecord.id,
          fileName: fileRecord.name,
          fileType: fileRecord.type,
          startPage: d.startPage,
          endPage: Math.max(d.startPage, d.endPage),
          audioFileId: audio?.id,
          audioName: audio?.name,
          rows: d.rows,
          answers: d.answers,
          createdAt: now,
          order: i,
        };
      });
      await savePersonalExams([fileRecord, ...usedAudio.values()], records);
      setDrafts(null);
      setExamFile(null);
      setAudioFiles([]);
      setNotice(`Đã lưu ${records.length} đề vào Đề cá nhân.`);
      reload();
    } catch (e) {
      setNotice(e instanceof Error ? `Không lưu được: ${e.message}` : 'Không lưu được đề.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (exam: PersonalExam) => {
    if (!window.confirm(`Xóa "${exam.name}" khỏi Đề cá nhân?`)) return;
    await deletePersonalExam(exam.id);
    reload();
  };

  const inputClass =
    'lg-solid h-10 rounded-xl border border-border-strong bg-surface px-3 text-sm text-ink';

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-16" data-testid="personal-exams-page">
      <button
        type="button"
        onClick={() => navigate('/luyen-tap')}
        className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium text-ink-muted hover:bg-surface-2 hover:text-ink cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Kệ sách
      </button>

      <div>
        <h1 className="text-2xl font-extrabold text-ink">Đề cá nhân</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Tải file đề (PDF hoặc ảnh) và file nghe MP3. File nằm trên máy này; AI chỉ đọc file đề để tách đề và lấy đáp án.
        </p>
      </div>

      {/* Bước 1: chọn file */}
      {!drafts && (
        <div className="lg-solid space-y-4 rounded-2xl border border-border bg-surface p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
              File đề
              <input
                type="file"
                accept={FILE_ACCEPT}
                data-testid="personal-exam-file"
                onChange={(e) => setExamFile(e.target.files?.[0] || null)}
                className="text-sm text-ink-muted file:mr-3 file:h-9 file:rounded-lg file:border-0 file:bg-primary-soft file:px-3 file:font-semibold file:text-primary-text"
              />
              <span className="text-xs font-normal text-ink-muted">PDF, PNG, JPG hoặc TXT. AI đọc được file đến 14 MB.</span>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
              File nghe (MP3, không bắt buộc)
              <input
                type="file"
                accept="audio/*,.mp3"
                multiple
                data-testid="personal-audio-files"
                onChange={(e) => setAudioFiles(Array.from(e.target.files || []))}
                className="text-sm text-ink-muted file:mr-3 file:h-9 file:rounded-lg file:border-0 file:bg-primary-soft file:px-3 file:font-semibold file:text-primary-text"
              />
              <span className="text-xs font-normal text-ink-muted">Chọn được nhiều file, mỗi đề một file.</span>
            </label>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-ink">File này có</legend>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['single', 'Một đề'],
                  ['multi', 'Nhiều đề (AI tách và phân loại)'],
                ] as const
              ).map(([value, label]) => (
                <label
                  key={value}
                  className={`inline-flex min-h-10 items-center gap-2 rounded-xl border px-3 text-sm cursor-pointer ${
                    mode === value ? 'border-primary bg-primary-soft text-ink' : 'border-border-strong text-ink'
                  }`}
                >
                  <input
                    type="radio"
                    name="upload-mode"
                    value={value}
                    checked={mode === value}
                    onChange={() => setMode(value)}
                    className="accent-[var(--token-primary)]"
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          <label className="inline-flex items-center gap-2 text-sm font-medium text-ink">
            Cấp HSK
            <select
              value={levelHint}
              onChange={(e) => setLevelHint(Number(e.target.value) as HskLevel | 0)}
              className={inputClass}
            >
              <option value={0}>Để AI nhận ra</option>
              {HSK_LEVELS.map((l) => (
                <option key={l} value={l}>
                  HSK {l}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="personal-analyze-btn"
              disabled={!examFile || busy}
              onClick={analyze}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
              {busy ? 'AI đang đọc đề…' : mode === 'multi' ? 'Đọc và tách đề bằng AI' : 'Đọc đề bằng AI'}
            </button>
            <button
              type="button"
              disabled={!examFile || busy}
              onClick={() => {
                setCollectionName(examFile ? baseName(examFile.name) : '');
                manualDraft();
              }}
              className="h-11 rounded-xl border border-border-strong px-4 text-sm font-semibold text-ink hover:bg-surface-2 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              Lưu không cần AI
            </button>
          </div>
        </div>
      )}

      {notice && (
        <p role="status" className="rounded-xl bg-surface-2 lg-solid px-4 py-3 text-sm text-ink">
          {notice}
        </p>
      )}

      {/* Bước 2: kiểm tra, đặt tên và lưu */}
      {drafts && (
        <div className="lg-solid space-y-4 rounded-2xl border border-border bg-surface p-5" data-testid="personal-review">
          <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
            Tên bộ đề
            <input
              value={collectionName}
              onChange={(e) => setCollectionName(e.target.value)}
              className={`${inputClass} max-w-md`}
            />
          </label>
          <ol className="space-y-3">
            {drafts.map((d, i) => {
              const total = expandRows(d.rows).length;
              const keyed = d.answers.filter(Boolean).length;
              return (
                <li key={d.key} className="rounded-xl border border-border p-3">
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs font-medium text-ink-muted">
                      Tên đề {i + 1}
                      <input
                        value={d.title}
                        data-testid={`personal-draft-name-${i}`}
                        onChange={(e) => updateDraft(d.key, { title: e.target.value })}
                        className={`${inputClass} text-ink`}
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-medium text-ink-muted">
                      Cấp
                      <select
                        value={d.level}
                        onChange={(e) => updateDraft(d.key, { level: Number(e.target.value) as HskLevel | 0 })}
                        className={inputClass}
                      >
                        <option value={0}>Chưa rõ</option>
                        {HSK_LEVELS.map((l) => (
                          <option key={l} value={l}>
                            HSK {l}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-medium text-ink-muted">
                      Từ trang
                      <input
                        type="number"
                        min={1}
                        value={d.startPage}
                        onChange={(e) => updateDraft(d.key, { startPage: Math.max(1, Number(e.target.value) || 1) })}
                        className={`${inputClass} w-20`}
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-medium text-ink-muted">
                      Đến trang
                      <input
                        type="number"
                        min={1}
                        value={d.endPage}
                        onChange={(e) => updateDraft(d.key, { endPage: Math.max(1, Number(e.target.value) || 1) })}
                        className={`${inputClass} w-20`}
                      />
                    </label>
                    {audioNames.length > 0 && (
                      <label className="flex min-w-40 flex-col gap-1 text-xs font-medium text-ink-muted">
                        File nghe
                        <select
                          value={d.audioName}
                          onChange={(e) => updateDraft(d.key, { audioName: e.target.value })}
                          className={inputClass}
                        >
                          <option value="">Không có</option>
                          {audioNames.map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {drafts.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Bỏ ${d.title}`}
                        onClick={() => setDrafts((list) => (list ? list.filter((x) => x.key !== d.key) : list))}
                        className="grid h-10 w-10 place-items-center rounded-xl text-ink-muted hover:bg-surface-2 hover:text-danger cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <p className="mt-2 text-xs text-ink-muted">
                    {total} câu · {keyed > 0 ? `có đáp án ${keyed} câu` : 'chưa có đáp án (thêm được sau khi lưu)'}
                  </p>
                </li>
              );
            })}
          </ol>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="personal-save-btn"
              disabled={busy}
              onClick={save}
              className="h-11 rounded-xl bg-primary px-5 text-sm font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
            >
              Lưu vào Đề cá nhân
            </button>
            <button
              type="button"
              onClick={() => setDrafts(null)}
              className="h-11 rounded-xl border border-border-strong px-4 text-sm font-semibold text-ink hover:bg-surface-2 cursor-pointer"
            >
              Chọn file khác
            </button>
          </div>
        </div>
      )}

      {/* Danh sách đã lưu */}
      <section aria-labelledby="saved-personal-heading" className="space-y-3">
        <h2 id="saved-personal-heading" className="text-lg font-bold text-ink">Đề đã lưu</h2>
        {listError && <p className="text-sm text-danger">{listError}</p>}
        {exams && exams.length === 0 && <p className="text-sm text-ink-muted">Chưa có đề nào.</p>}
        {exams &&
          groupByCollection(exams).map(([id, g]) => (
            <div key={id} className="lg-solid rounded-2xl border border-border bg-surface p-4">
              <p className="font-semibold text-ink">{g.name}</p>
              <ul className="mt-2 divide-y divide-border">
                {g.exams.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 py-2">
                    <FileText className="h-4 w-4 shrink-0 text-ink-subtle" aria-hidden="true" />
                    <button
                      type="button"
                      onClick={() => navigate(`/luyen-tap/de-ca-nhan/${e.id}`)}
                      className="min-w-0 flex-1 truncate text-left text-sm font-medium text-ink hover:text-primary-text cursor-pointer"
                    >
                      {e.name}
                      <span className="ml-2 text-xs font-normal text-ink-muted">
                        {e.level ? `HSK ${e.level} · ` : ''}
                        {expandRows(e.rows).length} câu
                        {e.audioName ? ' · có file nghe' : ''}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Xóa ${e.name}`}
                      onClick={() => remove(e)}
                      className="grid h-9 w-9 place-items-center rounded-lg text-ink-muted hover:bg-surface-2 hover:text-danger cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
      </section>
    </div>
  );
}
