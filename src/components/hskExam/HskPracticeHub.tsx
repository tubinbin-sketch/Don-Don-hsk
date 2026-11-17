import React, { useMemo } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BookOpenText, ChevronRight, Headphones, PenLine, Wrench } from 'lucide-react';
import {
  HSK_LEVELS,
  SKILL_LABELS,
  allQuestions,
  buildSkillPractice,
  loadBestScores,
  type HskLevel,
  type HskSkill,
} from '../../utils/hskExam';
import { HSK_EXAMS, HSK_EXTRA_WRITING, examsForLevel, findExam } from '../../data/hskExams';
import { HskExamRunner } from './HskExamRunner';
import { PersonalExamRunner } from './PersonalExamRunner';
import { PersonalExamsPage, PersonalShelfSection } from './PersonalExamsPage';

export type HskHubView = 'shelf' | 'book' | 'exam' | 'skill' | 'personal';

/** Màu bìa từng cấp. Chữ trắng trên các màu này đạt tương phản AA (≥ 4.5:1). */
const BOOK_COLORS: Record<HskLevel, string> = {
  1: '#C8456B',
  2: '#B85E1E',
  3: '#1F7F60',
  4: '#22679E',
  5: '#4B4BC4',
  6: '#7E3354',
};
const LEVEL_HANZI = ['', '一', '二', '三', '四', '五', '六'];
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
  return buildSkillPractice(HSK_EXAMS, level, skill, skill === 'writing' ? HSK_EXTRA_WRITING[level] : []);
}

/** /luyen-tap: kệ sách HSK 1–6. Bấm một cuốn để mở đề thi hỗn hợp và luyện kỹ năng của cấp đó. */
export function HskPracticeHub({ view }: { view: HskHubView }) {
  const navigate = useNavigate();
  const { examId, level: levelParam, skill: skillParam, personalId } = useParams<{
    examId?: string;
    level?: string;
    skill?: string;
    personalId?: string;
  }>();
  const level = parseLevel(levelParam);

  if (view === 'personal') {
    return personalId ? (
      <PersonalExamRunner key={personalId} examId={personalId} onBack={() => navigate('/luyen-tap/de-ca-nhan')} />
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
  const navigate = useNavigate();
  return (
    <div className="space-y-6 pb-16" data-testid="hsk-shelf">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">Kệ sách luyện thi HSK</h1>
          <p className="mt-1 max-w-xl text-sm text-ink-muted">
            Mỗi cuốn là một cấp. Mở sách để làm đề thi hỗn hợp hoặc luyện riêng Nghe, Đọc, Viết.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/luyen-tap/ghep-cau')}
          className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium text-ink-muted hover:bg-surface-2 hover:text-ink cursor-pointer"
        >
          <Wrench className="h-4 w-4" aria-hidden="true" /> Công cụ luyện tập khác
        </button>
      </div>

      <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6" aria-label="Các cuốn sách HSK">
        {HSK_LEVELS.map((level) => {
          const count = examsForLevel(level).length;
          return (
            <li key={level} className="flex flex-col">
              <button
                type="button"
                data-testid={`hsk-book-${level}`}
                onClick={() => navigate(`/luyen-tap/sach/${level}`)}
                aria-label={`HSK ${level}: ${count > 0 ? `${count} đề` : 'đang soạn đề'}`}
                className="group flex flex-1 items-end justify-center px-3 pt-4 cursor-pointer focus-visible:outline-none"
              >
                <BookCover
                  level={level}
                  note={count > 0 ? `${count} đề` : 'Đang soạn'}
                  className="w-full max-w-[160px] transition-transform duration-200 motion-safe:group-hover:-translate-y-2.5 motion-safe:group-hover:-rotate-2 group-focus-visible:ring-4 group-focus-visible:ring-focus"
                />
              </button>
              {/* Mặt kệ: các đoạn nối liền nhau thành một tấm gỗ mỗi hàng */}
              <span
                aria-hidden="true"
                className="mt-0 block h-3 bg-border-strong shadow-[0_6px_10px_-6px_rgb(0_0_0/0.35)]"
              />
            </li>
          );
        })}
      </ul>

      <PersonalShelfSection />
    </div>
  );
}

function BookCover({ level, note, className = '' }: { level: HskLevel; note?: string; className?: string }) {
  const hasExams = examsForLevel(level).length > 0;
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: BOOK_COLORS[level] }}
      className={`relative flex aspect-[3/4] flex-col justify-between overflow-hidden rounded-l-md rounded-r-xl p-3 pl-5 text-left text-white shadow-(--ds-shadow-raised) ${className}`}
    >
      {/* gáy sách */}
      <span className="absolute inset-y-0 left-0 w-2.5 bg-black/20" />
      <span className="absolute inset-y-0 left-2.5 w-px bg-white/25" />
      {/* dải ruy băng đánh dấu cho cấp đã có đề */}
      {hasExams && <span className="absolute -top-0.5 right-4 h-9 w-3 bg-white/85 [clip-path:polygon(0_0,100%_0,100%_100%,50%_78%,0_100%)]" />}

      <span>
        <span className="block text-[11px] font-semibold tracking-wide opacity-85">HSK</span>
        <span className="block text-3xl font-extrabold leading-none">{level}</span>
      </span>

      {/* chữ số Hán trong ô điền chữ 田字格 */}
      <span className="relative mx-auto grid aspect-square w-[58%] place-items-center rounded-sm border-2 border-white/70">
        <span className="absolute inset-x-0 top-1/2 border-t border-dashed border-white/45" />
        <span className="absolute inset-y-0 left-1/2 border-l border-dashed border-white/45" />
        <span lang="zh-CN" className="relative font-hanzi text-4xl leading-none">
          {LEVEL_HANZI[level]}
        </span>
      </span>

      <span>
        <span lang="zh-CN" className="block font-hanzi text-xs opacity-90">汉语水平考试</span>
        {note && <span className="mt-0.5 block text-xs font-semibold">{note}</span>}
      </span>
    </span>
  );
}

function BookPage({ level }: { level: HskLevel }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const tab: 'exam' | 'skill' = params.get('muc') === 'ky-nang' ? 'skill' : 'exam';
  const exams = examsForLevel(level);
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
          <BookCover level={level} note={exams.length > 0 ? `${exams.length} đề` : 'Đang soạn'} className="w-full" />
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
              <p className="mt-5 text-sm text-ink-muted">
                Đề HSK {level} đang được soạn. Thầy cô hoặc bạn có thể tự tải đề lên ở mục Đề cá nhân.
              </p>
            ) : (
              <>
                <p className="mt-4 text-sm text-ink-muted">Mục lục · mỗi đề có đủ các phần như đề thi thật.</p>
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
