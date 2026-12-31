import React, { useCallback, useEffect, useState } from 'react';
import { auth, onAuthStateChanged, type User } from '../../firebase';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Headphones, Trash2, Upload } from 'lucide-react';
import { deleteSharedExam, fetchSharedExamFile, listSharedExams, type SharedExamList } from '../../services/sharedExamApi';
import { sharedExamAsPersonal, type SharedExam } from '../../utils/sharedExam';
import { PersonalExamRunner } from './PersonalExamRunner';

const EMPTY: SharedExamList = { exams: [], canUpload: false, uid: '', isAdmin: false };
// Keep both permissions and in-flight requests scoped to the Firebase session.
const lists = new WeakMap<User, Promise<SharedExamList>>();

async function loadShared(force = false): Promise<SharedExamList> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user || user.isAnonymous) return EMPTY;
  const cached = lists.get(user);
  if (cached && !force) return cached;
  const request = listSharedExams().then(data =>
    auth.currentUser === user && data.uid === user.uid ? data : EMPTY
  ).catch(() => EMPTY);
  lists.set(user, request);
  const result = await request;
  if (result === EMPTY && lists.get(user) === request) lists.delete(user);
  return result;
}

export function invalidateSharedExams() {
  if (auth.currentUser) lists.delete(auth.currentUser);
}

export function useSharedExams() {
  const [data, setData] = useState<SharedExamList | null>(null);
  const reload = useCallback(async (force = true) => {
    const user = auth.currentUser;
    const next = await loadShared(force);
    if (auth.currentUser === user) setData(next);
  }, []);
  useEffect(() => onAuthStateChanged(auth, user => {
    setData(null);
    if (!user || user.isAnonymous) setData(EMPTY);
    else void reload(false);
  }), [reload]);
  const current = data?.uid === auth.currentUser?.uid ? data : EMPTY;
  return { ...(current ?? EMPTY), loaded: data !== null, reload };
}

/** Nút "Tải đề HSK lên": chỉ hiện với giáo viên và admin. */
export function SharedUploadButton({ canUpload }: { canUpload: boolean }) {
  const navigate = useNavigate();
  if (!canUpload) return null;
  return (
    <button
      type="button"
      data-testid="shared-upload-open"
      onClick={() => navigate('/luyen-tap/tai-de-hsk')}
      className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-ink hover:border-primary cursor-pointer"
    >
      <Upload className="h-4 w-4" aria-hidden="true" /> Tải đề HSK lên
    </button>
  );
}

/** Mục "Đề do giáo viên thêm" trong một cuốn sách HSK. */
export function SharedExamsForLevel({ level }: { level: number }) {
  const navigate = useNavigate();
  const { exams, canUpload, uid, isAdmin, loaded, reload } = useSharedExams();
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const list = exams.filter((e) => e.level === level);
  if (!loaded || list.length === 0) return null;

  const remove = async (exam: SharedExam) => {
    if (!window.confirm(`Xóa "${exam.name}" khỏi kho đề HSK chung? Mọi người sẽ không thấy đề này nữa.`)) return;
    setBusyId(exam.id);
    setError('');
    try {
      await deleteSharedExam(exam.id);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không xóa được đề.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <section className="mt-6" aria-labelledby={`shared-level-${level}`} data-testid="shared-exams-level">
      <h2 id={`shared-level-${level}`} className="text-base font-bold text-ink">
        Đề do giáo viên thêm
      </h2>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
      <ol className="mt-2 divide-y divide-border">
        {list.map((exam) => {
          const canDelete = canUpload && (isAdmin || exam.createdBy === uid);
          return (
            <li key={exam.id} className="flex items-center gap-1">
              <button
                type="button"
                data-testid={`shared-exam-${exam.id}`}
                onClick={() => navigate(`/luyen-tap/de-chung/${exam.id}`)}
                className="group flex min-w-0 flex-1 items-baseline gap-3 rounded-lg px-1 py-3 text-left hover:bg-surface-2 cursor-pointer"
              >
                <span className="truncate text-base font-semibold text-ink">{exam.name}</span>
                <span aria-hidden="true" className="flex-1 translate-y-[-3px] border-b-2 border-dotted border-border-strong" />
                <span className="flex shrink-0 items-center gap-2 text-sm text-ink-muted">
                  <span className="hidden sm:inline">{exam.collectionName}</span>
                  {exam.audioFileId && <Headphones className="h-4 w-4" aria-label="Có file nghe" />}
                </span>
                <ChevronRight className="h-4 w-4 self-center text-ink-subtle group-hover:text-primary" aria-hidden="true" />
              </button>
              {canDelete && (
                <button
                  type="button"
                  aria-label={`Xóa ${exam.name}`}
                  disabled={busyId === exam.id}
                  onClick={() => void remove(exam)}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-surface-2 hover:text-danger disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** /luyen-tap/de-chung/:examId: làm một đề HSK chung bằng màn làm bài của đề cá nhân. */
export function SharedExamRunnerPage({ examId, onBack }: { examId: string; onBack: (level?: number) => void }) {
  const [level, setLevel] = useState<number | undefined>();
  const load = useCallback(async () => {
    const { exams } = await loadShared(true);
    const exam = exams.find((e) => e.id === examId);
    if (!exam) return { exam: null };
    setLevel(exam.level);
    const [file, audio] = await Promise.all([
      fetchSharedExamFile(exam.fileId, exam.fileName),
      exam.audioFileId ? fetchSharedExamFile(exam.audioFileId, exam.audioName) : Promise.resolve(undefined),
    ]);
    return { exam: sharedExamAsPersonal(exam), file, audio };
  }, [examId]);
  return <PersonalExamRunner examId={examId} load={load} readOnlyKey onBack={() => onBack(level)} />;
}
