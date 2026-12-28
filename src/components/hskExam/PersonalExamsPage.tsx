import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RoomHeader } from '../ui/RoomHeader';
import { useReveal } from '../../hooks/useReveal';
import { ArrowLeft, ChevronRight, FileUp, Headphones, Loader2, Plus, Sparkles, Trash2, X } from 'lucide-react';
import {
  HSK_VERSIONS,
  PERSONAL_LEVELS,
  defaultRowsForLevel,
  expandRows,
  matchAudioFile,
  normalizeVersion,
  personalBookKey,
  type HskVersion,
  type PersonalLevel,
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
import { extractAudioFromZip, isAudioName, isZipFile } from '../../utils/zipReader';
import { BOOK_COLORS, BookCover, SHELF_BOOK_CLASS, ShelfSlot } from './HskBookCover';
import { invalidateSharedExams, useSharedExams } from './SharedExams';
import { saveSharedExams, uploadSharedExamFile } from '../../services/sharedExamApi';
import { openExamPdf } from '../../utils/examPdf';
import { SHARED_EXAM_FILE_TYPES, SHARED_EXAM_MAX_FILE_BYTES, type SharedExamInput } from '../../utils/sharedExam';

/**
 * Đến 3 MB: gửi kèm thẳng trong yêu cầu (base64 thành khoảng 4 MB).
 * Lớn hơn (đến 128 MB): tải lên Gemini từng phần 4 MB.
 * Vercel Functions từ chối thân yêu cầu lớn hơn khoảng 4,5 MB.
 */
const INLINE_MAX_BYTES = 3 * 1024 * 1024;
const UPLOAD_MAX_BYTES = 128 * 1024 * 1024;

/** Tải file lớn lên AI qua máy chủ theo từng phần; trả về chuỗi niêm phong để gọi đọc đề. */
async function uploadLargeFile(
  file: File,
  mimeType: string,
  headers: Record<string, string>,
  onProgress: (percent: number) => void
): Promise<string> {
  const startRes = await fetch('/api/hsk-exams/upload/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ name: file.name, mimeType, size: file.size }),
  });
  const start = (await startRes.json().catch(() => ({}))) as { session?: string; chunkSize?: number; error?: string };
  if (!startRes.ok || !start.session || !start.chunkSize) throw new Error(start.error || 'Chưa mở được phiên tải file lên AI.');
  for (let offset = 0; offset < file.size; offset += start.chunkSize) {
    const chunk = file.slice(offset, Math.min(file.size, offset + start.chunkSize));
    let res: Response | null = null;
    for (let attempt = 0; attempt < 2 && !res?.ok; attempt++) {
      res = await fetch(`/api/hsk-exams/upload/chunk?offset=${offset}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream', 'X-Upload-Session': start.session },
        body: chunk,
      });
    }
    const data = (await res!.json().catch(() => ({}))) as { done?: boolean; fileToken?: string; error?: string };
    if (!res!.ok) throw new Error(data.error || 'Gửi file lên AI bị gián đoạn.');
    onProgress(Math.round(((offset + chunk.size) / file.size) * 100));
    if (data.done && data.fileToken) return data.fileToken;
  }
  throw new Error('Gửi file lên AI chưa xong.');
}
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

interface Collection {
  /** Khóa sách: bộ đề + dạng đề (xem personalBookKey). */
  id: string;
  name: string;
  version: HskVersion;
  /** Cấp xuất hiện nhiều nhất trong sách; 0 khi chưa rõ. */
  level: PersonalLevel;
  exams: PersonalExam[];
}

const VERSION_SHELVES: { version: HskVersion; title: string }[] = [
  { version: '2.0', title: 'HSK 2.0' },
  { version: '3.0', title: 'HSK 3.0' },
  { version: '', title: 'Chưa rõ dạng đề' },
];

function levelLabel(level: PersonalLevel) {
  return level ? `cấp ${level}` : 'chưa rõ cấp';
}

/** Gom đề thành sách: mỗi bộ đề tải lên, tách theo dạng HSK 2.0 / 3.0. */
function groupByCollection(exams: PersonalExam[]): Collection[] {
  const groups = new Map<string, Collection>();
  for (const e of exams) {
    const key = personalBookKey(e);
    const g = groups.get(key) || { id: key, name: e.collectionName, version: e.version || '', level: 0, exams: [] };
    g.exams.push(e);
    groups.set(key, g);
  }
  for (const g of groups.values()) {
    g.exams.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name, 'vi', { numeric: true }));
    const counts = new Map<number, number>();
    for (const e of g.exams) if (e.level) counts.set(e.level, (counts.get(e.level) || 0) + 1);
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
    g.level = (top?.[0] ?? 0) as PersonalLevel;
  }
  return [...groups.values()];
}

/** Khu Đề cá nhân trên kệ sách: mỗi bộ đề đã tải lên là một cuốn sách. */
export function PersonalShelfSection() {
  const navigate = useNavigate();
  const { exams } = usePersonalExams();
  const groups = exams ? groupByCollection(exams) : [];
  return (
    <section aria-labelledby="personal-exams-heading" className="space-y-2" data-testid="personal-shelf">
      <div>
        <h2 id="personal-exams-heading" className="text-lg font-bold text-ink">Đề cá nhân</h2>
        <p className="text-sm text-ink-muted">Bộ đề và file nghe bạn tự tải lên, tự động xếp theo dạng HSK 2.0 hoặc HSK 3.0. Chỉ lưu trên máy này.</p>
      </div>
      {VERSION_SHELVES.map(({ version, title }) => {
        const books = groups.filter((g) => g.version === version);
        if (books.length === 0) return null;
        return (
          <div key={title} className="pt-2">
            <h3 className="text-sm font-bold text-ink-muted">{title}</h3>
            <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6" aria-label={`Đề cá nhân ${title}`}>
              {books.map((g) => (
                <ShelfSlot
                  key={g.id}
                  testId={`personal-book-${g.id}`}
                  onClick={() => navigate(`/luyen-tap/de-ca-nhan/bo/${g.id}`)}
                  ariaLabel={`${g.name}, ${title}, ${levelLabel(g.level)}, ${g.exams.length} đề`}
                >
                  <BookCover
                    level={g.level}
                    version={g.version}
                    label={g.name}
                    note={`${g.exams.length} đề`}
                    className={SHELF_BOOK_CLASS}
                  />
                </ShelfSlot>
              ))}
            </ul>
          </div>
        );
      })}
      <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 pt-2" aria-label="Thêm bộ đề cá nhân">
        <ShelfSlot
          testId="personal-add-book"
          onClick={() => navigate('/luyen-tap/de-ca-nhan')}
          ariaLabel={groups.length ? 'Thêm bộ đề cá nhân' : 'Tải đề lên · Đề cá nhân'}
        >
          <span
            aria-hidden="true"
            className={`flex aspect-[3/4] flex-col items-center justify-center gap-2 rounded-l-md rounded-r-xl border-2 border-dashed border-border-strong text-sm font-semibold text-ink-muted group-hover:border-primary group-hover:text-primary-text ${SHELF_BOOK_CLASS}`}
          >
            <Plus className="h-7 w-7" aria-hidden="true" />
            {groups.length ? 'Thêm bộ đề' : 'Tải đề lên'}
          </span>
        </ShelfSlot>
      </ul>
    </section>
  );
}

/** /luyen-tap/de-ca-nhan/bo/:collectionId: mở một bộ đề cá nhân như mở sách. */
export function PersonalBookPage({ collectionId }: { collectionId: string }) {
  const navigate = useNavigate();
  const { exams, reload } = usePersonalExams();
  // Liên kết cũ chỉ có mã bộ đề (trước khi tách sách theo dạng đề): mở cuốn đầu tiên của bộ đó.
  const books = exams ? groupByCollection(exams) : [];
  const group = books.find((g) => g.id === collectionId) || books.find((g) => g.id.startsWith(`${collectionId}~`));

  if (!exams) return <p className="p-6 text-sm text-ink-muted">Đang mở bộ đề…</p>;

  const remove = async (exam: PersonalExam) => {
    if (!window.confirm(`Xóa "${exam.name}" khỏi bộ đề?`)) return;
    await deletePersonalExam(exam.id);
    reload();
  };
  const removeAll = async () => {
    if (!group || !window.confirm(`Xóa cả cuốn "${group.name}" (${group.exams.length} đề và file nghe)?`)) return;
    for (const e of group.exams) await deletePersonalExam(e.id);
    navigate('/luyen-tap');
  };

  return (
    <div className="space-y-4 pb-16" data-testid="personal-book-page">
      <button
        type="button"
        onClick={() => navigate('/luyen-tap')}
        className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium text-ink-muted hover:bg-surface-2 hover:text-ink cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Kệ sách
      </button>
      {!group ? (
        <p className="text-sm text-ink">Không tìm thấy bộ đề này trên máy. Đề cá nhân chỉ lưu trên máy đã tải lên.</p>
      ) : (
        <div className="grid gap-6 md:grid-cols-[200px_1fr]">
          <div className="mx-auto w-40 md:w-full">
            <BookCover level={group.level} version={group.version} label={group.name} note={`${group.exams.length} đề`} className="w-full" />
          </div>
          <div
            className="lg-solid rounded-2xl border border-border bg-surface p-5 shadow-(--ds-shadow-card)"
            style={{ borderTop: `4px solid ${BOOK_COLORS[group.level]}` }}
          >
            <h1 className="text-xl font-extrabold text-ink">{group.name}</h1>
            <p className="text-sm text-ink-muted">
              Đề cá nhân · {group.version ? `HSK ${group.version}` : 'chưa rõ dạng đề'}
              {group.level ? ` · cấp ${group.level}` : ''} · {group.exams.length} đề
            </p>
            <ol className="mt-3 divide-y divide-border">
              {group.exams.map((e) => {
                const total = expandRows(e.rows).length;
                return (
                  <li key={e.id} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/luyen-tap/de-ca-nhan/${e.id}`)}
                      className="group flex min-w-0 flex-1 items-baseline gap-3 rounded-lg px-1 py-3 text-left hover:bg-surface-2 cursor-pointer"
                    >
                      <span className="truncate text-base font-semibold text-ink">{e.name}</span>
                      <span aria-hidden="true" className="flex-1 translate-y-[-3px] border-b-2 border-dotted border-border-strong" />
                      <span className="shrink-0 text-sm text-ink-muted">
                        {e.level ? `Cấp ${e.level} · ` : ''}
                        {total} câu
                      </span>
                      {e.audioFileId && <Headphones className="h-4 w-4 shrink-0 self-center text-primary" aria-label="Có file nghe" />}
                      <ChevronRight className="h-4 w-4 shrink-0 self-center text-ink-subtle group-hover:text-primary" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Xóa ${e.name}`}
                      onClick={() => remove(e)}
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-surface-2 hover:text-danger cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ol>
            <button
              type="button"
              onClick={removeAll}
              className="mt-4 inline-flex h-9 items-center gap-2 rounded-xl px-3 text-sm font-medium text-ink-muted hover:bg-surface-2 hover:text-danger cursor-pointer"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" /> Xóa cả cuốn này
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

interface DraftTest extends AnalyzedTest {
  key: string;
  audioName: string;
  manual?: boolean;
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

const SHARED_TYPES = new Set<string>(SHARED_EXAM_FILE_TYPES);

function sharedAudioType(file: File): string {
  return SHARED_TYPES.has(file.type) ? file.type : 'audio/mpeg';
}

function ExamFileField({ audio = false, disabled, selection, onChange }: {
  audio?: boolean;
  disabled: boolean;
  selection: string;
  onChange: (files: FileList | null) => void;
}) {
  const id = React.useId();
  const input = React.useRef<HTMLInputElement>(null);
  const Icon = audio ? Headphones : FileUp;
  const action = audio ? 'Chọn tệp nghe' : 'Chọn tệp đề';
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex gap-2">
        <label className="relative flex min-h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface-2 px-2 text-sm font-semibold text-ink hover:border-primary focus-within:outline-2 focus-within:outline-focus has-disabled:opacity-60">
          <Icon size={18} className="shrink-0 text-primary-text" aria-hidden="true"/>
          {action}
          <input ref={input} type="file" multiple={audio} disabled={disabled}
            accept={audio ? 'audio/*,.mp3,.zip,application/zip' : FILE_ACCEPT}
            data-testid={audio ? 'personal-audio-files' : 'personal-exam-file'}
            aria-describedby={id}
            onChange={event => {
              onChange(event.currentTarget.files);
              // The parent keeps the File objects, including extracted MP3s.
              // Clearing the input also lets the user pick a corrected file with the same name.
              event.currentTarget.value = '';
            }}
            className="absolute inset-0 h-full w-full min-w-0 cursor-pointer opacity-0 disabled:cursor-not-allowed"/>
        </label>
        {selection && <button type="button" disabled={disabled}
          aria-label={audio ? 'Bỏ tệp nghe' : 'Bỏ tệp đề'}
          className="grid w-11 shrink-0 cursor-pointer place-items-center rounded-xl border border-border text-ink-muted hover:bg-surface-2"
          onClick={() => { onChange(null); input.current?.focus(); }}>
          <X size={18}/>
        </button>}
      </div>
      <p id={id} role="status" className="text-sm text-ink-muted [overflow-wrap:anywhere]">
        {selection || (audio ? 'Không bắt buộc. Chọn các tệp MP3 hoặc một tệp ZIP.' : 'PDF, PNG, JPG, WebP hoặc TXT. Tối đa 128 MB.')}
      </p>
    </div>
  );
}

/**
 * Tải đề lên, AI tách đề, đặt tên và lưu.
 * - /luyen-tap/de-ca-nhan: lưu vào Đề cá nhân trên máy này.
 * - /luyen-tap/tai-de-hsk: giáo viên hoặc admin đăng lên kho đề HSK chung; mỗi đề được tách thành một file riêng.
 */
export function PersonalExamsPage({ target = 'personal' }: { target?: 'personal' | 'shared' }) {
  const shared = target === 'shared';
  useReveal([shared]);
  const sharedAccess = useSharedExams();
  const navigate = useNavigate();
  const [examFile, setExamFile] = useState<File | null>(null);
  const [audioFiles, setAudioFiles] = useState<File[]>([]);
  const [mode, setMode] = useState<'single' | 'multi'>('single');
  const [levelHint, setLevelHint] = useState<PersonalLevel>(0);
  const [versionHint, setVersionHint] = useState<HskVersion>('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [drafts, setDrafts] = useState<DraftTest[] | null>(null);
  const [collectionName, setCollectionName] = useState('');
  const [audioBusy, setAudioBusy] = useState(false);
  const [manualBusy, setManualBusy] = useState(false);
  const [pdfPages, setPdfPages] = useState<number | null>(null);
  /** Tiến độ gửi file lớn lên AI (%); null khi không gửi. */
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);

  const audioNames = audioFiles.map((f) => f.name);

  const makeDraft = (t: AnalyzedTest, i: number): DraftTest => ({
    ...t,
    version: t.version || versionHint,
    key: `${i}-${t.title}`,
    audioName: matchAudioFile(audioNames, t.audioFile, i),
  });

  const manualDraft = async (file: File, fallbackNotice = '') => {
    setManualBusy(true);
    try {
      const pdf = guessMime(file) === 'application/pdf'
        ? await openExamPdf(file, { keepProtectedOriginal: !shared })
        : null;
      const pageCount = pdf?.pageCount ?? 1;
      const version = normalizeVersion(versionHint, levelHint);
      const rows = defaultRowsForLevel(levelHint, version);
      setPdfPages(pageCount);
      setDrafts([{
        ...makeDraft({
          title: baseName(file.name),
          level: levelHint,
          version,
          startPage: 1,
          endPage: pageCount,
          rows,
          answers: expandRows(rows).map(() => null),
          audioFile: '',
        }, 0),
        manual: true,
      }]);
      setNotice([
        fallbackNotice,
        pdf?.protected ? 'PDF có bảo vệ. Đề cá nhân giữ nguyên file; trình xem PDF có thể yêu cầu mật khẩu.' : '',
      ].filter(Boolean).join(' '));
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Không tạo được phiếu trả lời.');
    } finally {
      setManualBusy(false);
    }
  };

  const analyze = async () => {
    if (!examFile) return;
    setNotice('');
    setCollectionName(baseName(examFile.name));
    const mimeType = guessMime(examFile);
    setBusy(true);
    setUploadPercent(null);
    try {
      if (examFile.size > UPLOAD_MAX_BYTES) {
        await manualDraft(examFile, 'File lớn hơn 128 MB nên hệ thống không tự đọc được. Bạn vẫn có thể lưu với phiếu mặc định hoặc tách file nhỏ hơn.');
        return;
      }
      const headers = await getAuthBearerHeaders();
      if (!hasAiCredentials(headers)) {
        await manualDraft(examFile, 'Cần đăng nhập để đọc đề tự động. Bạn vẫn có thể lưu với phiếu trả lời mặc định.');
        return;
      }
      const large = examFile.size > INLINE_MAX_BYTES;
      const fileToken = large
        ? await uploadLargeFile(examFile, mimeType, headers, setUploadPercent)
        : undefined;
      setUploadPercent(null);
      const res = await fetch('/api/hsk-exams/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          ...(fileToken
            ? { fileToken }
            : { file: { name: examFile.name, mimeType, dataBase64: await readAsBase64(examFile) } }),
          mode,
          levelHint,
          versionHint,
          audioNames,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { tests?: AnalyzedTest[]; error?: string };
      if (!res.ok || !data.tests?.length) throw new Error(data.error || 'Chưa đọc được file đề lúc này.');
      setDrafts(data.tests.map(makeDraft));
      if (mode === 'multi') setNotice(`Tìm thấy ${data.tests.length} đề. Kiểm tra tên, trang và file nghe rồi lưu.`);
    } catch (e) {
      await manualDraft(examFile, `${e instanceof Error ? e.message : 'Chưa đọc được file.'} Bạn vẫn có thể lưu với phiếu trả lời mặc định.`);
    } finally {
      setBusy(false);
      setUploadPercent(null);
    }
  };

  const updateDraft = (key: string, patch: Partial<DraftTest>) =>
    setDrafts((list) => list?.map((draft) => {
      if (draft.key !== key) return draft;
      const next = { ...draft, ...patch };
      if (next.manual && (next.level !== draft.level || next.version !== draft.version)) {
        next.rows = defaultRowsForLevel(next.level, next.version);
        next.answers = expandRows(next.rows).map(() => null);
      }
      return next;
    }) ?? null);

  const saveShared = async () => {
    if (!examFile || !drafts?.length) return;
    const examType = guessMime(examFile);
    if (!SHARED_TYPES.has(examType)) throw new Error('Kho đề HSK chung chỉ nhận file đề PDF hoặc ảnh.');
    const isPdf = examType === 'application/pdf';
    setNotice(isPdf ? 'Đang tách file đề theo từng đề…' : '');
    const pdf = isPdf ? await openExamPdf(examFile) : null;
    if (pdf) for (const d of drafts) pdf.validateRange(d.startPage, d.endPage);
    const audioIds = new Map<string, string>();
    const inputs: SharedExamInput[] = [];
    for (const [i, d] of drafts.entries()) {
      const name = d.title.trim() || `Đề số ${i + 1}`;
      setNotice(`Đang tải lên ${name} (${i + 1}/${drafts.length})…`);
      const part = pdf ? await pdf.slice(d.startPage, d.endPage) : examFile;
      if (part.size > SHARED_EXAM_MAX_FILE_BYTES) {
        throw new Error(`${name} nặng hơn 30 MB sau khi tách. Hãy kiểm tra lại khoảng trang.`);
      }
      const partName = isPdf ? `${baseName(examFile.name)}-${String(i + 1).padStart(2, '0')}.pdf` : examFile.name;
      const fileId = await uploadSharedExamFile(part, partName, examType);
      const audio = audioFiles.find((a) => a.name === d.audioName);
      let audioFileId = '';
      if (audio) {
        if (audio.size > SHARED_EXAM_MAX_FILE_BYTES) throw new Error(`File nghe ${audio.name} nặng hơn 30 MB.`);
        audioFileId = audioIds.get(audio.name) || (await uploadSharedExamFile(audio, audio.name, sharedAudioType(audio)));
        audioIds.set(audio.name, audioFileId);
      }
      inputs.push({
        name,
        level: d.level,
        version: d.level >= 7 ? '3.0' : d.version,
        fileId,
        fileName: partName,
        fileType: examType,
        audioFileId,
        audioName: audio?.name || '',
        rows: d.rows,
        answers: d.answers,
      });
    }
    setNotice('Đang lưu bộ đề…');
    await saveSharedExams(collectionName.trim() || baseName(examFile.name), inputs);
    invalidateSharedExams();
    const level = drafts[0]?.level || 0;
    navigate(level >= 1 && level <= 6 ? `/luyen-tap/sach/${level}` : '/luyen-tap');
  };

  const save = async () => {
    if (!examFile || !drafts?.length) return;
    if (drafts.some((d) => !Number.isInteger(d.startPage) || !Number.isInteger(d.endPage) ||
      d.startPage < 1 || d.endPage < d.startPage || (pdfPages !== null && d.endPage > pdfPages))) {
      setNotice(pdfPages
        ? `Chọn khoảng trang trong 1–${pdfPages}, với trang cuối không nhỏ hơn trang đầu.`
        : 'Hãy nhập số trang nguyên từ 1 trở lên; trang cuối không được nhỏ hơn trang đầu.');
      return;
    }
    setBusy(true);
    if (shared) {
      try {
        await saveShared();
      } catch (e) {
        setNotice(e instanceof Error ? `Không đăng được: ${e.message}` : 'Không đăng được đề.');
      } finally {
        setBusy(false);
      }
      return;
    }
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
          version: d.level >= 7 ? '3.0' : d.version,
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
      navigate(`/luyen-tap/de-ca-nhan/bo/${personalBookKey(records[0])}`);
    } catch (e) {
      setNotice(e instanceof Error ? `Không lưu được: ${e.message}` : 'Không lưu được đề.');
    } finally {
      setBusy(false);
    }
  };

  /** Nhận file nghe và file ZIP: giải nén ZIP ngay trên máy, lấy các file nghe bên trong. */
  const pickAudio = async (list: FileList | null) => {
    const picked = Array.from(list || []);
    setAudioBusy(true);
    try {
      const out: File[] = [];
      for (const f of picked) {
        if (isZipFile(f)) out.push(...(await extractAudioFromZip(f)));
        else if (isAudioName(f.name) || f.type.startsWith('audio/')) out.push(f);
      }
      const unique = [...new Map(out.map((f) => [f.name, f])).values()];
      setAudioFiles(unique);
      const zips = picked.filter(isZipFile).length;
      setNotice(
        zips && unique.length === 0
          ? 'Không tìm thấy file nghe (MP3…) trong file ZIP.'
          : zips
            ? `Đã giải nén ${unique.length} file nghe.`
            : ''
      );
    } catch (e) {
      setAudioFiles([]);
      setNotice(e instanceof Error ? `Không giải nén được: ${e.message}` : 'Không giải nén được file ZIP.');
    } finally {
      setAudioBusy(false);
    }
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

      <div className="space-y-2">
        <RoomHeader
          skill="exam"
          icon={FileUp}
          title={shared ? 'Tải đề HSK lên' : 'Thêm đề thi'}
          hanzi={shared ? '题库' : '我的试卷'}
          description={shared ? 'Kho đề thi HSK chung' : 'Đề riêng trên máy này'}
          testId="exam-upload-room-header"
        />
        <p className="text-sm text-ink-muted">
          {shared
            ? 'Đề bạn đăng sẽ xuất hiện trong kệ sách chung theo cấp HSK. Hãy chọn tài liệu bạn có quyền chia sẻ.'
            : 'Đề cá nhân được lưu trên thiết bị này. Nếu chọn đọc tự động, hệ thống sẽ gửi tệp đề và tên các tệp nghe đến máy chủ để phân tích.'}
        </p>
      </div>

      {shared && !sharedAccess.canUpload && (
        <p role="status" className="lg-solid rounded-2xl border border-border bg-surface p-5 text-sm text-ink-muted">
          {sharedAccess.loaded
            ? 'Chỉ giáo viên hoặc admin mới tải đề HSK chung lên được. Bạn vẫn có thể tải đề cho riêng mình ở mục Đề cá nhân.'
            : 'Đang kiểm tra quyền tải đề…'}
        </p>
      )}

      {/* Bước 1: chọn file */}
      {!drafts && (!shared || sharedAccess.canUpload) && (
        <div className="lg-solid space-y-4 rounded-2xl border border-border bg-surface p-4 sm:p-5">
          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
            <ExamFileField selection={examFile?.name ?? ''} disabled={busy || manualBusy}
              onChange={files => {
                setExamFile(files?.[0] ?? null);
                setPdfPages(null);
                setNotice('');
              }} />
            <ExamFileField audio disabled={busy || manualBusy || audioBusy} onChange={pickAudio}
              selection={audioBusy ? 'Đang giải nén…' : audioNames.length > 3
                ? audioNames.slice(0, 3).join(', ') + ' và ' + (audioNames.length - 3) + ' tệp khác'
                : audioNames.join(', ')} />
          </div>

          <fieldset disabled={busy || manualBusy} className="min-w-0 space-y-2">
            <legend className="text-sm font-medium text-ink">Số đề trong tệp</legend>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['single', 'Một đề'],
                  ['multi', 'Nhiều đề (tự tách và phân loại)'],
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1.5 text-sm font-medium text-ink">
              Dạng đề
              <select
                disabled={busy || manualBusy}
                value={versionHint}
                onChange={(e) => setVersionHint(e.target.value as HskVersion)}
                className={inputClass}
              >
                <option value="">Tự nhận diện</option>
                {HSK_VERSIONS.map((v) => (
                  <option key={v} value={v}>
                    HSK {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid min-w-0 gap-1.5 text-sm font-medium text-ink">
              Cấp HSK
              <select
                disabled={busy || manualBusy}
                value={levelHint}
                onChange={(e) => setLevelHint(Number(e.target.value) as PersonalLevel)}
                className={inputClass}
              >
                <option value={0}>Tự nhận diện</option>
                {PERSONAL_LEVELS.map((l) => (
                  <option key={l} value={l}>
                    Cấp {l}
                    {l >= 7 ? ' (HSK 3.0)' : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              data-testid="personal-analyze-btn"
              disabled={!examFile || busy || manualBusy || audioBusy}
              onClick={analyze}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileUp className="h-4 w-4" aria-hidden="true" />}
              {busy
                ? uploadPercent !== null
                  ? `Đang tải file lên… ${uploadPercent}%`
                  : 'Đang phân tích đề…'
                : mode === 'multi'
                  ? 'Đọc và tách đề tự động'
                  : 'Đọc đề tự động'}
            </button>
            <button
              type="button"
              disabled={!examFile || busy || manualBusy || audioBusy}
              onClick={() => {
                if (!examFile) return;
                setNotice('');
                setCollectionName(baseName(examFile.name));
                void manualDraft(examFile);
              }}
              className="min-h-11 rounded-xl border border-border-strong px-4 text-sm font-semibold text-ink hover:bg-surface-2 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              {manualBusy ? 'Đang chuẩn bị phiếu…' : 'Lưu phiếu trả lời thủ công'}
            </button>
          </div>
          {uploadPercent !== null && (
            <div
              role="progressbar"
              aria-label="Tiến độ tải file lên"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={uploadPercent}
              className="lg-solid h-2 w-full overflow-hidden rounded-full bg-surface-2"
            >
              <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${uploadPercent}%` }} />
            </div>
          )}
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
                      Dạng đề
                      <select
                        value={d.level >= 7 ? '3.0' : d.version}
                        disabled={d.level >= 7}
                        data-testid={`personal-draft-version-${i}`}
                        onChange={(e) => updateDraft(d.key, { version: e.target.value as HskVersion })}
                        className={inputClass}
                      >
                        <option value="">Chưa rõ</option>
                        {HSK_VERSIONS.map((v) => (
                          <option key={v} value={v}>
                            HSK {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-medium text-ink-muted">
                      Cấp
                      <select
                        value={d.level}
                        onChange={(e) => updateDraft(d.key, { level: Number(e.target.value) as PersonalLevel })}
                        className={inputClass}
                      >
                        <option value={0}>Chưa rõ</option>
                        {PERSONAL_LEVELS.map((l) => (
                          <option key={l} value={l}>
                            Cấp {l}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-medium text-ink-muted">
                      Từ trang
                      <input
                        type="number"
                        min={1}
                        max={pdfPages ?? undefined}
                        value={Number.isNaN(d.startPage) ? '' : d.startPage}
                        onChange={(e) => updateDraft(d.key, { startPage: e.currentTarget.valueAsNumber })}
                        className={`${inputClass} w-20`}
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-medium text-ink-muted">
                      Đến trang
                      <input
                        type="number"
                        min={1}
                        max={pdfPages ?? undefined}
                        value={Number.isNaN(d.endPage) ? '' : d.endPage}
                        onChange={(e) => updateDraft(d.key, { endPage: e.currentTarget.valueAsNumber })}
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
                    {d.manual && pdfPages !== null && examFile && guessMime(examFile) === 'application/pdf' ? `PDF ${pdfPages} trang · ` : ''}
                    {total} câu · {keyed > 0 ? `có đáp án ${keyed} câu` : shared ? 'chưa có đáp án' : 'chưa có đáp án (thêm được sau khi lưu)'}
                  </p>
                  {d.manual && d.version === '3.0' && d.level === 3 && (
                    <p className="mt-1 text-xs text-ink-muted">Câu 66–70 là câu viết: tự đối chiếu với đáp án tham khảo thay vì chấm đúng/sai tự động.</p>
                  )}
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
              {busy ? <Loader2 className="mr-2 inline h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              {shared ? `Đăng ${drafts.length} đề lên kho HSK` : 'Lưu vào Đề cá nhân'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setDrafts(null);
                setPdfPages(null);
                setNotice('');
              }}
              className="h-11 rounded-xl border border-border-strong px-4 text-sm font-semibold text-ink hover:bg-surface-2 cursor-pointer"
            >
              Chọn file khác
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
