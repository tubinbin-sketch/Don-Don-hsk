import { examSnapshot, rememberPractice, tutorKey } from '../../utils/tutorProgress';
import { Link } from 'react-router-dom';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronDown, Clock, RotateCcw, Volume2, X } from 'lucide-react';
import {
  SKILL_LABELS,
  allQuestions,
  isAnswerCorrect,
  isAnswered,
  saveBestScore,
  scoreExam,
  type ExamResult,
  type HskAnswer,
  type HskExam,
  type HskQuestion,
} from '../../utils/hskExam';
import { cancelChineseSpeech, speakChinese } from '../../utils/speech';
import { HskPicture } from './HskPicture';

const INSTANT_KEY = 'hanmengyang_hsk_instant_answer_v1';

function loadInstant(): boolean {
  try {
    return localStorage.getItem(INSTANT_KEY) === '1';
  } catch {
    return false;
  }
}

/** Đọc lời nghe: bỏ nhãn 男：/女： để giọng máy không đọc chúng, ngắt nghỉ giữa các lượt. */
function speechText(q: HskQuestion): string {
  const body = (q.audioZh || '').replace(/(男|女)：/g, '，');
  return q.questionZh ? `${body}。${q.questionZh.replace('问：', '问，')}` : body;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function HskExamRunner({
  exam,
  mode,
  onBack,
}: {
  exam: HskExam;
  /** 'exam': đề thi (có giờ, chấm điểm theo thang đề). 'skill': luyện kỹ năng. */
  mode: 'exam' | 'skill';
  onBack: () => void;
}) {
  const questions = useMemo(() => allQuestions(exam), [exam]);
  const numberOf = useMemo(() => new Map(questions.map((q, i) => [q.id, i + 1])), [questions]);
  const [answers, setAnswers] = useState<Record<string, HskAnswer>>({});
  /** Câu đã khóa (đã chấm ngay) trong chế độ hiện đáp án ngay. */
  const [locked, setLocked] = useState<Record<string, boolean>>({});
  const [instant, setInstant] = useState<boolean>(() => (mode === 'skill' ? true : loadInstant()));
  const [result, setResult] = useState<ExamResult | null>(null);
  const [onlyWrong, setOnlyWrong] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(exam.durationMin * 60);
  const topRef = useRef<HTMLDivElement>(null);

  const owner = useRef(tutorKey());
  const sawAnswers = useRef(instant);
  const recorded = useRef(false);
  const submitted = result !== null;
  const timed = mode === 'exam' && !instant && exam.durationMin > 0;
  const answeredCount = questions.filter((q) => isAnswered(q, answers[q.id])).length;

  useEffect(() => () => cancelChineseSpeech(), []);

  useEffect(() => {
    if (!timed || submitted) return;
    const end = Date.now() + secondsLeft * 1000;
    const tick = () => setSecondsLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    const id = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [timed, submitted]);

  useEffect(() => {
    if (timed && !submitted && secondsLeft === 0) submit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft]);

  const toggleInstant = (next: boolean) => {
    if (next) sawAnswers.current = true;
    setInstant(next);
    try {
      localStorage.setItem(INSTANT_KEY, next ? '1' : '0');
    } catch {
      // Không lưu được thì chỉ áp dụng lần này.
    }
  };

  const setAnswer = (q: HskQuestion, value: HskAnswer, lockNow: boolean) => {
    if (submitted || locked[q.id]) return;
    setAnswers((prev) => ({ ...prev, [q.id]: value }));
    if (instant && lockNow) setLocked((prev) => ({ ...prev, [q.id]: true }));
  };

  function submit() {
    cancelChineseSpeech();
    const r = scoreExam(exam, answers);
    setResult(r);
    // Only use independent, timed full mocks with sufficient attempts as evidence.
    if (!recorded.current && timed && !sawAnswers.current && exam.source === 'original' &&
        questions.length > 0 && answeredCount >= questions.length * .8) {
      recorded.current = true;
      rememberPractice(owner.current, examSnapshot(exam.id, exam.level, r));
    }
    if (mode === 'exam') saveBestScore(exam.id, r.score);
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const restart = () => {
    owner.current = tutorKey();
    sawAnswers.current = instant;
    recorded.current = false;
    setAnswers({});
    setLocked({});
    setResult(null);
    setOnlyWrong(false);
    setSecondsLeft(exam.durationMin * 60);
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const PartHeading = mode === 'exam' ? 'h3' : 'h2';
  const reveal = (q: HskQuestion) => submitted || (instant && locked[q.id]);

  return (
    <div ref={topRef} className="mx-auto max-w-3xl space-y-4 pb-16 scroll-mt-24" data-testid="hsk-exam-runner">
      <div className={`lg-solid ${submitted ? '' : 'sticky top-[72px] lg:top-[88px] z-10'} rounded-2xl border border-border bg-surface px-4 py-3 shadow-(--ds-shadow-card)`}>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Quay lại danh sách đề"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ink-muted hover:bg-surface-2 hover:text-ink cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-32 flex-1">
            <h1 className="truncate text-base font-bold text-ink">
              {exam.title.includes('HSK ' + exam.level) ? exam.title : 'HSK ' + exam.level + ' · ' + exam.title}
            </h1>
            <p className="text-xs text-ink-muted">
              {submitted ? 'Đã chấm' : `Đã làm ${answeredCount}/${questions.length} câu`}
            </p>
          </div>
          {timed && !submitted && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-semibold tabular-nums ${
                secondsLeft < 300 ? 'bg-danger/10 text-danger' : 'bg-surface-2 text-ink'
              }`}
              aria-label={`Thời gian còn lại ${formatTime(secondsLeft)}`}
            >
              <Clock className="h-4 w-4" aria-hidden="true" />
              {formatTime(secondsLeft)}
            </span>
          )}
          {!submitted && (
            <label className="inline-flex min-h-11 max-sm:mr-auto items-center gap-2 text-sm text-ink cursor-pointer select-none">
              <input
                type="checkbox"
                role="switch"
                data-testid="hsk-instant-toggle"
                checked={instant}
                onChange={(e) => toggleInstant(e.target.checked)}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className="relative h-6 w-11 rounded-full bg-border-strong transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-focus after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5"
              />
              Hiện đáp án ngay
            </label>
          )}
          {!submitted ? (
            <button
              type="button"
              data-testid="hsk-submit-btn"
              onClick={submit}
              className="h-11 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
            >
              Nộp bài
            </button>
          ) : (
            <button
              type="button"
              onClick={restart}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-border-strong px-4 text-sm font-semibold text-ink hover:bg-surface-2 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" /> Làm lại
            </button>
          )}
        </div>
      </div>

      {result && mode === 'exam' && <ExamReview result={result} exam={exam} answers={answers}/>}
      {result && <ResultCard result={result} mode={mode} onlyWrong={onlyWrong} onToggleOnlyWrong={setOnlyWrong} />}

      {exam.sections.map((section) => (
        <section key={section.skill + section.parts[0]?.id} className="space-y-4" aria-label={SKILL_LABELS[section.skill]}>
          {mode === 'exam' && (
            <h2 className="px-1 text-lg font-bold text-ink">
              {SKILL_LABELS[section.skill]} <span lang="zh-CN" className="font-hanzi text-ink-muted">· {section.skill === 'listening' ? '听力' : section.skill === 'reading' ? '阅读' : '书写'}</span>
            </h2>
          )}
          {section.parts.map((part) => {
            const visible = part.questions.filter(
              (q) => !(submitted && onlyWrong && isAnswerCorrect(q, answers[q.id]))
            );
            if (visible.length === 0) return null;
            return (
              <div key={part.id} className="lg-solid rounded-2xl border border-border bg-surface p-4 sm:p-5 space-y-4">
                <div>
                  <PartHeading className="text-sm font-bold text-ink">{part.title}</PartHeading>
                  <p className="text-sm text-ink-muted">{part.instructionVi}</p>
                </div>
                {visible.map((q) => (
                  <QuestionCard
                    key={q.id}
                    q={q}
                    number={numberOf.get(q.id) || 0}
                    answer={answers[q.id]}
                    reveal={reveal(q)}
                    disabled={submitted || !!locked[q.id]}
                    instant={instant && !submitted}
                    onAnswer={(v, lockNow) => setAnswer(q, v, lockNow)}
                  />
                ))}
              </div>
            );
          })}
        </section>
      ))}

      {!submitted && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={submit}
            className="h-11 rounded-xl bg-primary px-6 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
          >
            Nộp bài và xem kết quả
          </button>
        </div>
      )}
    </div>
  );
}

function ResultCard({
  result,
  mode,
  onlyWrong,
  onToggleOnlyWrong,
}: {
  result: ExamResult;
  mode: 'exam' | 'skill';
  onlyWrong: boolean;
  onToggleOnlyWrong: (v: boolean) => void;
}) {
  return (
    <div
      data-testid="hsk-result-card"
      role="status"
      className="lg-solid rounded-2xl border border-border bg-surface p-5 shadow-(--ds-shadow-card)"
    >
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div>
          <p className="text-sm text-ink-muted">{mode === 'exam' ? 'Tổng điểm' : 'Số câu đúng'}</p>
          <p className="text-4xl font-extrabold tabular-nums text-ink">
            {mode === 'exam' ? result.score : result.correct}
            <span className="text-lg font-semibold text-ink-muted">
              /{mode === 'exam' ? result.maxScore : result.total}
            </span>
          </p>
        </div>
        {mode === 'exam' && (
          <span
            className={`mb-1 rounded-full px-3 py-1 text-sm font-semibold ${
              result.passed ? 'bg-success/15 text-success' : 'bg-danger/10 text-danger'
            }`}
          >
            {result.passed ? `Đạt (từ ${result.passScore} điểm)` : `Chưa đạt (cần ${result.passScore} điểm)`}
          </span>
        )}
      </div>
      {mode === 'exam' && (
        <div className="mt-4 grid grid-cols-2 gap-3">
          {result.bySkill.map((s) => (
            <div key={s.skill} className="rounded-xl bg-surface-2 lg-solid px-3 py-2">
              <p className="text-xs text-ink-muted">{SKILL_LABELS[s.skill]}</p>
              <p className="text-lg font-bold tabular-nums text-ink">
                {s.score}/{s.maxScore}
                <span className="ml-2 text-xs font-medium text-ink-muted">
                  {s.correct}/{s.total} câu đúng
                </span>
              </p>
            </div>
          ))}
        </div>
      )}
      <label className="mt-4 inline-flex items-center gap-2 text-sm text-ink cursor-pointer">
        <input
          type="checkbox"
          checked={onlyWrong}
          onChange={(e) => onToggleOnlyWrong(e.target.checked)}
          className="h-4 w-4 accent-[var(--token-primary)]"
        />
        Chỉ xem câu sai
      </label>
    </div>
  );
}

function QuestionCard({
  q,
  number,
  answer,
  reveal,
  disabled,
  instant,
  onAnswer,
}: {
  q: HskQuestion;
  number: number;
  answer: HskAnswer;
  reveal: boolean;
  disabled: boolean;
  instant: boolean;
  onAnswer: (value: HskAnswer, lockNow: boolean) => void;
}) {
  const correct = reveal ? isAnswerCorrect(q, answer) : null;
  return (
    <div
      data-testid={`hsk-q-${q.id}`}
      className={`rounded-xl border p-3 sm:p-4 ${
        correct === null ? 'border-border' : correct ? 'border-success/50 bg-success/5' : 'border-danger/40 bg-danger/5'
      }`}
    >
      <div className="flex items-start gap-3">
        <span className="grid h-7 min-w-7 shrink-0 place-items-center rounded-lg bg-surface-2 lg-solid px-1.5 text-xs font-bold tabular-nums text-ink">
          {number}
        </span>
        <div className="min-w-0 flex-1 space-y-3">
          {q.audioZh && (
            <button
              type="button"
              onClick={() => speakChinese(speechText(q))}
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-border-strong px-3 text-sm font-medium text-ink hover:bg-surface-2 cursor-pointer"
            >
              <Volume2 className="h-4 w-4 text-primary" aria-hidden="true" /> Nghe
            </button>
          )}
          {(q.picture || q.stemZh) && (
            <div className="flex flex-wrap items-center gap-4">
              {q.picture && <HskPicture name={q.picture} size="lg" />}
              {q.stemZh && (
                <div>
                  <p lang="zh-CN" className="font-hanzi text-xl leading-relaxed text-ink">{q.stemZh}</p>
                  {q.stemPinyin && <p className="text-sm text-ink-muted">{q.stemPinyin}</p>}
                </div>
              )}
            </div>
          )}
          {q.questionZh && (q.skill !== 'listening' || reveal) && (
            <p lang="zh-CN" className="font-hanzi text-base text-ink">{q.questionZh}</p>
          )}

          <AnswerInput q={q} answer={answer} reveal={reveal} disabled={disabled} instant={instant} onAnswer={onAnswer} />

          {reveal && <Feedback q={q} correct={!!correct} />}
        </div>
      </div>
    </div>
  );
}

function AnswerInput({
  q,
  answer,
  reveal,
  disabled,
  instant,
  onAnswer,
}: {
  q: HskQuestion;
  answer: HskAnswer;
  reveal: boolean;
  disabled: boolean;
  instant: boolean;
  onAnswer: (value: HskAnswer, lockNow: boolean) => void;
}) {
  const optionClass = (selected: boolean, isRight: boolean) => {
    if (reveal && isRight) return 'border-success bg-success/10 text-ink';
    if (reveal && selected && !isRight) return 'border-danger bg-danger/10 text-ink';
    if (selected) return 'border-primary bg-primary-soft text-ink';
    return 'border-border-strong hover:bg-surface-2 text-ink';
  };

  if (q.kind === 'judge') {
    return (
      <div role="radiogroup" aria-label="Đúng hay sai" className="flex gap-2">
        {[true, false].map((v) => (
          <button
            key={String(v)}
            type="button"
            role="radio"
            aria-checked={answer === v}
            disabled={disabled}
            onClick={() => onAnswer(v, true)}
            className={`inline-flex h-11 min-w-28 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors cursor-pointer disabled:cursor-default ${optionClass(answer === v, q.answer === v)}`}
          >
            {v ? <Check className="h-4 w-4" aria-hidden="true" /> : <X className="h-4 w-4" aria-hidden="true" />}
            {v ? 'Đúng' : 'Sai'}
          </button>
        ))}
      </div>
    );
  }

  if (q.kind === 'choice') {
    const hasPictures = q.options.some((o) => o.picture);
    return (
      <div
        role="radiogroup"
        aria-label="Chọn đáp án"
        className={hasPictures ? 'grid grid-cols-3 sm:grid-cols-6 gap-2' : 'grid gap-2 sm:grid-cols-2'}
      >
        {q.options.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={answer === o.id}
            disabled={disabled}
            onClick={() => onAnswer(o.id, true)}
            className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors cursor-pointer disabled:cursor-default ${
              hasPictures ? 'flex-col justify-center' : ''
            } ${optionClass(answer === o.id, q.answer === o.id)}`}
          >
            <span className="text-sm font-bold text-ink-muted">{o.id}</span>
            {o.picture && <HskPicture name={o.picture} size="sm" />}
            {o.zh && (
              <span className="min-w-0">
                <span lang="zh-CN" className="block font-hanzi text-base text-ink">{o.zh}</span>
                {o.pinyin && <span className="block text-xs text-ink-muted">{o.pinyin}</span>}
              </span>
            )}
          </button>
        ))}
      </div>
    );
  }

  if (q.kind === 'order') {
    const built = Array.isArray(answer) ? answer : [];
    const used = new Map<string, number>();
    for (const t of built) used.set(t, (used.get(t) || 0) + 1);
    const pool = q.tokens.filter((t) => {
      const n = used.get(t) || 0;
      if (n > 0) {
        used.set(t, n - 1);
        return false;
      }
      return true;
    });
    return (
      <div className="space-y-2">
        <div
          aria-label="Câu đang ghép"
          className="flex min-h-12 flex-wrap items-center gap-2 rounded-xl border border-dashed border-border-strong p-2"
        >
          {built.length === 0 && <span className="text-sm text-ink-subtle">Bấm các cụm bên dưới theo thứ tự</span>}
          {built.map((t, i) => (
            <button
              key={`${t}-${i}`}
              type="button"
              disabled={disabled}
              onClick={() => onAnswer(built.filter((_, j) => j !== i), false)}
              lang="zh-CN"
              className="rounded-lg bg-primary-soft px-3 py-1.5 font-hanzi text-base text-ink cursor-pointer disabled:cursor-default"
            >
              {t}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {pool.map((t, i) => (
            <button
              key={`${t}-${i}`}
              type="button"
              disabled={disabled}
              onClick={() => onAnswer([...built, t], false)}
              lang="zh-CN"
              className="rounded-lg border border-border-strong px-3 py-1.5 font-hanzi text-base text-ink hover:bg-surface-2 cursor-pointer disabled:cursor-default"
            >
              {t}
            </button>
          ))}
        </div>
        {instant && !disabled && (
          <button
            type="button"
            disabled={built.length !== q.tokens.length}
            onClick={() => onAnswer(built, true)}
            className="h-9 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-50 cursor-pointer disabled:cursor-default"
          >
            Kiểm tra
          </button>
        )}
      </div>
    );
  }

  // typing
  const value = typeof answer === 'string' ? answer : '';
  return (
    <div className="space-y-2">
      <p className="text-base text-ink">
        <span className="text-ink-muted">Pinyin:</span> <strong>{q.stemPinyin}</strong>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          lang="zh-CN"
          value={value}
          disabled={disabled}
          aria-label={`Viết chữ Hán cho ${q.stemPinyin}`}
          onChange={(e) => onAnswer(e.target.value, false)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && instant && value.trim()) onAnswer(value, true);
          }}
          className="lg-solid h-11 w-48 rounded-xl border border-border-strong bg-surface px-3 font-hanzi text-lg text-ink"
        />
        {instant && !disabled && (
          <button
            type="button"
            disabled={!value.trim()}
            onClick={() => onAnswer(value, true)}
            className="h-11 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-50 cursor-pointer disabled:cursor-default"
          >
            Kiểm tra
          </button>
        )}
      </div>
    </div>
  );
}

function Feedback({ q, correct }: { q: HskQuestion; correct: boolean }) {
  const rightAnswer =
    q.kind === 'judge'
      ? q.answer
        ? 'Đúng'
        : 'Sai'
      : q.kind === 'choice'
        ? (() => {
            const o = q.options.find((x) => x.id === q.answer);
            return `${q.answer}${o?.zh ? ` · ${o.zh}` : ''}`;
          })()
        : q.answers[0];
  return (
    <div className="space-y-1.5">
      <p className={`text-sm font-semibold ${correct ? 'text-success' : 'text-danger'}`}>
        {correct ? 'Chính xác.' : 'Chưa đúng.'} Đáp án: <span lang="zh-CN">{rightAnswer}</span>
      </p>
      <details className="group rounded-lg bg-surface-2 lg-solid">
        <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-medium text-ink">
          Xem giải thích
          <ChevronDown className="h-4 w-4 text-ink-muted transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="space-y-1.5 px-3 pb-3 text-sm text-ink">
          {q.audioZh && (
            <p>
              <span className="text-ink-muted">Lời nghe: </span>
              <span lang="zh-CN" className="font-hanzi">{q.audioZh}</span>
              {q.questionZh && <span lang="zh-CN" className="font-hanzi"> {q.questionZh}</span>}
            </p>
          )}
          <p>{q.explanationVi}</p>
        </div>
      </details>
    </div>
  );
}

function ExamReview({ result, exam, answers }: { result: ExamResult; exam: HskExam; answers: Record<string, HskAnswer> }) {
  const weak = result.bySkill.filter(s => s.correct < s.total)
    .sort((a, b) => a.correct / a.total - b.correct / b.total)[0];
  if (!weak) return null;
  const skipped = allQuestions(exam).filter(q => !isAnswered(q, answers[q.id])).length;
  return <div className="rounded-2xl bg-surface p-4 border border-border" data-testid="exam-review">
    <p>Bạn sai {result.total - result.correct - skipped} câu và bỏ trống {skipped} câu.
      Phần cần ôn trước là {SKILL_LABELS[weak.skill].toLowerCase()} ({weak.correct}/{weak.total} câu đúng).</p>
    <Link className="study-btn mt-3" to={'/luyen-tap/sach/' + exam.level + '/' + weak.skill}>Luyện {SKILL_LABELS[weak.skill].toLowerCase()} HSK {exam.level}</Link>
  </div>;
}
