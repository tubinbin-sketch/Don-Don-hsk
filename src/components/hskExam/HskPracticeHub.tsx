import { RoomHeader } from '../ui/RoomHeader';
import { useReveal } from '../../hooks/useReveal';
import React, { useMemo } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BookOpenText, ChevronRight, ExternalLink, GraduationCap, Headphones, PenLine, Upload } from 'lucide-react';
import {
  HSK_LEVELS,
  SKILL_LABELS,
  allQuestions,
  buildSkillPractice,
  loadBestScores,
  type HskLevel,
  type HskSkill,
} from '../../utils/hskExam';
import { PRACTICE_EXAMS, HSK_EXTRA_WRITING, examsForLevel, findExam } from '../../data/hskExams';
import { HskExamRunner } from './HskExamRunner';
import { BOOK_COLORS, BookCover, LEVEL_HANZI, SHELF_BOOK_CLASS, ShelfSlot } from './HskBookCover';
import { PersonalExamRunner } from './PersonalExamRunner';
import { PersonalBookPage, PersonalExamsPage, PersonalShelfSection } from './PersonalExamsPage';
import { SharedExamRunnerPage, SharedExamsForLevel, SharedUploadButton, useSharedExams } from './SharedExams';

export type HskHubView = 'shelf' | 'book' | 'exam' | 'skill' | 'personal' | 'shared' | 'shared-upload';

const SKILLS: { skill: HskSkill; icon: typeof Headphones; note: string }[] = [
  { skill: 'listening', icon: Headphones, note: 'Nghe từ, câu và hội thoại, chọn hình hoặc đáp án.' },
  { skill: 'reading', icon: BookOpenText, note: 'Đọc câu, đoạn văn; chọn hình, điền từ, ghép câu.' },
  { skill: 'writing', icon: PenLine, note: 'Sắp xếp câu và viết chữ Hán theo pinyin.' },
];

function parseLevel(value: string | undefined): HskLevel | null {
  const n = Number(value);
  return HSK_LEVELS.includes(n as HskLevel) ? (n as HskLevel) : null;
}

function skillSet(level: HskLevel, skill: HskSkill) {
  return buildSkillPractice(PRACTICE_EXAMS, level, skill, skill === 'writing' ? HSK_EXTRA_WRITING[level] : []);
}

/** /luyen-tap: kệ sách HSK 1–6. Bấm một cuốn để mở đề thi hỗn hợp và luyện kỹ năng của cấp đó. */
export function HskPracticeHub({ view }: { view: HskHubView }) {
  const navigate = useNavigate();
  const { examId, level: levelParam, skill: skillParam, personalId, collectionId } = useParams<{
    examId?: string;
    level?: string;
    skill?: string;
    personalId?: string;
    collectionId?: string;
  }>();
  const level = parseLevel(levelParam);

  if (view === 'shared' && examId) {
    return (
      <SharedExamRunnerPage
        key={examId}
        examId={examId}
        onBack={(lv) => navigate(lv && lv >= 1 && lv <= 6 ? `/luyen-tap/sach/${lv}` : '/luyen-tap')}
      />
    );
  }
  if (view === 'shared-upload') return <PersonalExamsPage target="shared" />;

  if (view === 'personal') {
    if (collectionId) return <PersonalBookPage key={collectionId} collectionId={collectionId} />;
    return personalId ? (
      <PersonalExamRunner
        key={personalId}
        examId={personalId}
        onBack={(col) => navigate(col ? `/luyen-tap/de-ca-nhan/bo/${col}` : '/luyen-tap')}
      />
    ) : (
      <PersonalExamsPage />
    );
  }

  if (view === 'exam' && examId) {
    const exam = findExam(examId);
    if (exam) {
      return (
        <HskExamRunner key={exam.id} exam={exam} mode="exam" onBack={() => navigate(`/luyen-tap/sach/${exam.level}`)} />
      );
    }
  }
  if (view === 'skill' && level && skillParam && skillParam in SKILL_LABELS) {
    const practice = skillSet(level, skillParam as HskSkill);
    if (practice) {
      return (
        <HskExamRunner
          key={practice.id}
          exam={practice}
          mode="skill"
          onBack={() => navigate(`/luyen-tap/sach/${level}?muc=ky-nang`)}
        />
      );
    }
  }
  if ((view === 'book' || view === 'skill') && level) return <BookPage level={level} />;
  return <Shelf />;
}

function Shelf() {
  useReveal();
  const navigate = useNavigate();
  const shared = useSharedExams();
  return (
    <div className="space-y-6 pb-16" data-testid="hsk-shelf">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <RoomHeader
          skill="exam"
          icon={GraduationCap}
          title="Kệ sách luyện thi HSK"
          hanzi="考试"
          description="HSK 1–2 có đề đủ thời lượng. HSK 3–6 có đề rút gọn. Bạn cũng có thể luyện riêng nghe, đọc hoặc viết."
          testId="hsk-shelf-room-header"
        />
        <div className="flex flex-wrap gap-2">
        <SharedUploadButton canUpload={shared.canUpload} />
        <button
          type="button"
          data-testid="personal-upload-open"
          onClick={() => navigate('/luyen-tap/de-ca-nhan')}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
        >
          <Upload className="h-4 w-4" aria-hidden="true" /> Tải đề cá nhân lên
        </button>
        </div>
      </div>

      <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6" aria-label="Các cuốn sách HSK">
        {HSK_LEVELS.map((level) => {
          const count = examsForLevel(level).length + shared.exams.filter((e) => e.level === level).length;
          return (
            <ShelfSlot
              key={level}
              testId={`hsk-book-${level}`}
              onClick={() => navigate(`/luyen-tap/sach/${level}`)}
              ariaLabel={`HSK ${level}: ${count > 0 ? `${count} đề` : 'đang soạn đề'}`}
            >
              <BookCover level={level} version="2.0" ribbon={count > 0} note={count > 0 ? `${count} đề` : 'Đang soạn'} className={SHELF_BOOK_CLASS} />
            </ShelfSlot>
          );
        })}
      </ul>

      <section aria-labelledby="hsk3-resources" className="lg-solid rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <h2 id="hsk3-resources" className="text-base font-bold text-ink">Đề mẫu HSK 3.0 chính thức</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Xem cấu trúc mới hoặc làm thử trên trang của CTI. Các đề có sẵn trên kệ phía trên vẫn theo dạng HSK 2.0.
        </p>
        <div className="mt-2 flex flex-wrap gap-x-5">
          <a href="https://www.chinesetest.cn/HSK" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary-text underline underline-offset-4">
            Đề mẫu và đề cương <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          <a href="https://hsk3demo-intl.chinesetest.cn/?p=9999903" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary-text underline underline-offset-4">
            Thi thử HSK 3.0 <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </section>

      <PersonalShelfSection />
    </div>
  );
}

function BookPage({ level }: { level: HskLevel }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const tab: 'exam' | 'skill' = params.get('muc') === 'ky-nang' ? 'skill' : 'exam';
  const exams = examsForLevel(level);
  const sharedCount = useSharedExams().exams.filter((e) => e.level === level).length;
  const total = exams.length + sharedCount;
  const best = useMemo(() => loadBestScores(), []);
  const tabs = [
    ['exam', 'Đề thi hỗn hợp', `/luyen-tap/sach/${level}`],
    ['skill', 'Luyện kỹ năng', `/luyen-tap/sach/${level}?muc=ky-nang`],
  ] as const;

  return (
    <div className="space-y-4 pb-16" data-testid="hsk-book-page">
      <button
        type="button"
        onClick={() => navigate('/luyen-tap')}
        className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium text-ink-muted hover:bg-surface-2 hover:text-ink cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Kệ sách
      </button>

      <div className="grid gap-6 md:grid-cols-[200px_1fr]">
        <div className="mx-auto w-40 md:w-full">
          <BookCover level={level} version="2.0" ribbon={total > 0} note={total > 0 ? `${total} đề` : 'Đang soạn'} className="w-full" />
          {exams[0] && (
            <p className="mt-3 text-center text-xs text-ink-muted md:text-left">
              Mỗi đề {exams[0].durationMin} phút, đạt từ {exams[0].passScore}/{exams[0].maxScore} điểm.
            </p>
          )}
        </div>

        {/* trang sách mở */}
        <div
          className="lg-solid rounded-2xl border border-border bg-surface p-5 shadow-(--ds-shadow-card)"
          style={{ borderTop: `4px solid ${BOOK_COLORS[level]}` }}
        >
          <h1 className="text-xl font-extrabold text-ink">
            HSK {level} <span lang="zh-CN" className="font-hanzi font-normal text-ink-muted">· {LEVEL_HANZI[level]}级</span>
          </h1>

          <div role="tablist" aria-label="Nội dung sách" className="mt-3 flex gap-1 border-b border-border">
            {tabs.map(([value, label, href]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                data-testid={`hsk-book-tab-${value}`}
                onClick={() => navigate(href, { replace: true })}
                className={`-mb-px h-10 border-b-2 px-3 text-sm font-semibold cursor-pointer ${
                  tab === value ? 'border-primary text-ink' : 'border-transparent text-ink-muted hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === 'exam' ? (
            exams.length === 0 ? (
              <>
                {sharedCount === 0 && (
                  <p className="mt-5 text-sm text-ink-muted">
                    Đề HSK {level} đang được soạn. Bạn có thể tự tải đề lên ở mục Đề cá nhân.
                  </p>
                )}
                <SharedExamsForLevel level={level} />
              </>
            ) : (
              <>
                <p className="mt-4 text-sm text-ink-muted">{level > 2 ? 'Bài luyện 9 câu do DonDon biên soạn. Điểm chỉ dùng để tự đánh giá.' : 'Đề hỗn hợp theo cấu trúc HSK 2.0.'}</p>
                <ol className="mt-2 divide-y divide-border">
                  {exams.map((exam) => {
                    const score = best[exam.id];
                    const counts = exam.sections
                      .map((s) => `${SKILL_LABELS[s.skill]} ${s.parts.reduce((n, p) => n + p.questions.length, 0)}`)
                      .join(', ');
                    return (
                      <li key={exam.id}>
                        <button
                          type="button"
                          data-testid={`hsk-exam-${exam.id}`}
                          onClick={() => navigate(`/luyen-tap/de-thi/${exam.id}`)}
                          className="group flex w-full items-baseline gap-3 rounded-lg px-1 py-3 text-left hover:bg-surface-2 cursor-pointer"
                        >
                          <span className="text-base font-semibold text-ink">{exam.title}</span>
                          <span aria-hidden="true" className="flex-1 translate-y-[-3px] border-b-2 border-dotted border-border-strong" />
                          <span className="text-sm text-ink-muted">
                            {allQuestions(exam).length} câu · {exam.durationMin} phút
                            <span className="hidden sm:inline"> · {counts}</span>
                            {score !== undefined && (
                              <span className="ml-2 font-semibold text-ink">Cao nhất {score}/{exam.maxScore}</span>
                            )}
                          </span>
                          <ChevronRight className="h-4 w-4 self-center text-ink-subtle group-hover:text-primary" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ol>
                <SharedExamsForLevel level={level} />
              </>
            )
          ) : (
            <ul className="mt-4 grid gap-3 sm:grid-cols-3">
              {SKILLS.map(({ skill, icon: Icon, note }) => {
                const set = skillSet(level, skill);
                return (
                  <li key={skill}>
                    <button
                      type="button"
                      data-testid={`hsk-skill-${skill}`}
                      disabled={!set}
                      onClick={() => navigate(`/luyen-tap/sach/${level}/${skill}`)}
                      className="flex h-full w-full flex-col gap-3 rounded-xl border border-border p-4 text-left hover:border-primary disabled:opacity-60 disabled:hover:border-border cursor-pointer disabled:cursor-not-allowed"
                    >
                      <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary-soft text-primary-text">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span>
                        <span className="block text-base font-semibold text-ink">{SKILL_LABELS[skill]}</span>
                        <span className="block text-xs text-ink-muted">{note}</span>
                      </span>
                      <span className="mt-auto text-xs font-semibold text-ink">
                        {set ? `${allQuestions(set).length} câu` : 'Đang soạn'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
