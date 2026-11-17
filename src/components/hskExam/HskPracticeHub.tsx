import React, { useMemo } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BookOpenText, ChevronRight, Ear, Headphones, PenLine, Wrench } from 'lucide-react';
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

const LEVEL_KEY = 'hanmengyang_hsk_level_v1';
const SKILLS: { skill: HskSkill; icon: typeof Ear; note: string }[] = [
  { skill: 'listening', icon: Headphones, note: 'Nghe từ, câu và hội thoại, chọn hình hoặc đáp án.' },
  { skill: 'reading', icon: BookOpenText, note: 'Đọc câu, đoạn văn; chọn hình, điền từ, ghép câu.' },
  { skill: 'writing', icon: PenLine, note: 'Sắp xếp câu và viết chữ Hán theo pinyin.' },
];
const LEVEL_ZH = ['', '一级', '二级', '三级', '四级', '五级', '六级'];

function readLevel(param: string | null): HskLevel {
  const fromUrl = Number(param);
  if (HSK_LEVELS.includes(fromUrl as HskLevel)) return fromUrl as HskLevel;
  try {
    const saved = Number(localStorage.getItem(LEVEL_KEY));
    if (HSK_LEVELS.includes(saved as HskLevel)) return saved as HskLevel;
  } catch {
    // dùng mặc định
  }
  return 1;
}

/** /luyen-tap: Đề thi hỗn hợp và Luyện kỹ năng HSK. */
export function HskPracticeHub({ mode }: { mode: 'exam' | 'skill' }) {
  const navigate = useNavigate();
  const { examId, skill: skillParam } = useParams<{ examId?: string; skill?: string }>();
  const [params, setParams] = useSearchParams();
  const level = readLevel(params.get('cap'));

  const setLevel = (next: HskLevel) => {
    try {
      localStorage.setItem(LEVEL_KEY, String(next));
    } catch {
      // không lưu được thì chỉ đổi trên URL
    }
    setParams({ cap: String(next) }, { replace: true });
  };

  // Đang làm một đề hoặc một bộ luyện kỹ năng.
  if (mode === 'exam' && examId) {
    const exam = findExam(examId);
    if (exam) return <HskExamRunner key={exam.id} exam={exam} mode="exam" onBack={() => navigate(`/luyen-tap?cap=${exam.level}`)} />;
  }
  if (mode === 'skill' && skillParam && skillParam in SKILL_LABELS) {
    const practice = buildSkillPractice(HSK_EXAMS, level, skillParam as HskSkill, skillParam === 'writing' ? HSK_EXTRA_WRITING[level] : []);
    if (practice) {
      return (
        <HskExamRunner
          key={practice.id}
          exam={practice}
          mode="skill"
          onBack={() => navigate(`/luyen-tap/ky-nang?cap=${level}`)}
        />
      );
    }
  }

  return (
    <div className="space-y-5 pb-16" data-testid="hsk-practice-hub">
      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Kiểu luyện tập" className="lg-solid inline-grid grid-cols-2 rounded-xl bg-surface-2 p-1">
          {(
            [
              ['exam', 'Đề thi hỗn hợp', `/luyen-tap?cap=${level}`],
              ['skill', 'Luyện kỹ năng', `/luyen-tap/ky-nang?cap=${level}`],
            ] as const
          ).map(([value, label, href]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              data-testid={`hsk-mode-${value}`}
              onClick={() => navigate(href)}
              className={`h-10 rounded-lg px-4 text-sm font-semibold cursor-pointer transition-colors ${
                mode === value ? 'lg-solid bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-sm font-medium text-ink">
          Cấp
          <select
            data-testid="hsk-level-select"
            value={level}
            onChange={(e) => setLevel(Number(e.target.value) as HskLevel)}
            className="lg-solid h-10 rounded-xl border border-border-strong bg-surface px-3 text-sm font-semibold text-ink cursor-pointer"
          >
            {HSK_LEVELS.map((l) => (
              <option key={l} value={l}>
                HSK {l}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={() => navigate('/luyen-tap/ghep-cau')}
          className="ml-auto inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium text-ink-muted hover:bg-surface-2 hover:text-ink cursor-pointer"
        >
          <Wrench className="h-4 w-4" aria-hidden="true" /> Công cụ luyện tập khác
        </button>
      </div>

      {mode === 'exam' ? <ExamBook level={level} /> : <SkillGrid level={level} />}
    </div>
  );
}

function ExamBook({ level }: { level: HskLevel }) {
  const navigate = useNavigate();
  const exams = examsForLevel(level);
  const best = useMemo(() => loadBestScores(), []);
  return (
    <div className="grid gap-5 md:grid-cols-[220px_1fr]">
      {/* Bìa sách theo cấp */}
      <div
        aria-hidden="true"
        className="relative hidden md:flex h-72 flex-col justify-between overflow-hidden rounded-r-2xl rounded-l-md bg-primary p-5 text-on-primary shadow-(--ds-shadow-raised)"
      >
        <span className="absolute inset-y-0 left-0 w-3 bg-black/15" />
        <div className="pl-2">
          <p className="text-xs font-semibold opacity-80">Đề luyện</p>
          <p className="text-4xl font-extrabold leading-none mt-1">HSK {level}</p>
        </div>
        <div className="pl-2">
          <p lang="zh-CN" className="font-hanzi text-2xl">汉语水平考试</p>
          <p lang="zh-CN" className="font-hanzi text-lg opacity-90">{LEVEL_ZH[level]}</p>
        </div>
      </div>

      <div>
        <h2 className="text-lg font-bold text-ink">HSK {level} · Đề thi hỗn hợp</h2>
        <p className="text-sm text-ink-muted">
          Mỗi đề có đủ các phần như đề thi thật. Đề do nhóm 汉萌羊 HSK soạn theo cấu trúc đề HSK.
        </p>
        {exams.length === 0 ? (
          <div className="lg-solid mt-4 rounded-2xl border border-dashed border-border-strong bg-surface p-6 text-sm text-ink-muted">
            Đề HSK {level} đang được soạn. Hiện có đề cho HSK 1 và HSK 2.
          </div>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {exams.map((exam) => {
              const counts = exam.sections.map((s) => `${SKILL_LABELS[s.skill]} ${s.parts.reduce((n, p) => n + p.questions.length, 0)}`);
              const score = best[exam.id];
              return (
                <li key={exam.id}>
                  <button
                    type="button"
                    data-testid={`hsk-exam-${exam.id}`}
                    onClick={() => navigate(`/luyen-tap/de-thi/${exam.id}`)}
                    className="lg-solid group flex w-full items-center gap-4 rounded-2xl border border-border bg-surface p-4 text-left shadow-(--ds-shadow-flat) hover:border-primary cursor-pointer"
                  >
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary-soft text-lg font-extrabold text-primary-text">
                      {exam.number}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-semibold text-ink">{exam.title}</span>
                      <span className="block text-xs text-ink-muted">
                        {allQuestions(exam).length} câu · {exam.durationMin} phút · {counts.join(' · ')}
                      </span>
                      {score !== undefined && (
                        <span className="mt-1 block text-xs font-semibold text-ink">
                          Điểm cao nhất: {score}/{exam.maxScore}
                        </span>
                      )}
                    </span>
                    <ChevronRight className="h-5 w-5 text-ink-subtle group-hover:text-primary" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function SkillGrid({ level }: { level: HskLevel }) {
  const navigate = useNavigate();
  return (
    <div>
      <h2 className="text-lg font-bold text-ink">HSK {level} · Luyện kỹ năng</h2>
      <p className="text-sm text-ink-muted">Luyện riêng từng kỹ năng. Đáp án và giải thích hiện ngay sau mỗi câu (tắt được).</p>
      <ul className="mt-4 grid gap-3 sm:grid-cols-3">
        {SKILLS.map(({ skill, icon: Icon, note }) => {
          const set = buildSkillPractice(HSK_EXAMS, level, skill, skill === 'writing' ? HSK_EXTRA_WRITING[level] : []);
          const count = set ? allQuestions(set).length : 0;
          return (
            <li key={skill}>
              <button
                type="button"
                data-testid={`hsk-skill-${skill}`}
                disabled={!set}
                onClick={() => navigate(`/luyen-tap/ky-nang/${skill}?cap=${level}`)}
                className="lg-solid flex h-full w-full flex-col gap-3 rounded-2xl border border-border bg-surface p-4 text-left shadow-(--ds-shadow-flat) hover:border-primary disabled:opacity-60 disabled:hover:border-border cursor-pointer disabled:cursor-not-allowed"
              >
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary-soft text-primary-text">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-base font-semibold text-ink">{SKILL_LABELS[skill]}</span>
                  <span className="block text-xs text-ink-muted">{note}</span>
                </span>
                <span className="mt-auto text-xs font-semibold text-ink">
                  {set ? `${count} câu` : `HSK ${level} đang được soạn`}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
