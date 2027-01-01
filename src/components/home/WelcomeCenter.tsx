import React, { useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown, Clock3, Flame, MessageSquareText, Pencil, Shirt, Snowflake, Target, Volume2 } from 'lucide-react';
import type { VocabSlide } from '../../data/chineseData';
import type { DailyGoalTarget } from '../../utils/hskStudyHelpers';
import { speakChinese } from '../../utils/speech';
import { steps } from '../../utils/guidedStudy';
import { getLocalDayKey } from '../../utils/storageService';
import type { PandaMood } from '../brand/pandaMood';
import { DonDonCloset, usePassport } from '../toys/DonDonCloset';
import { outfits } from '../../utils/passport';

export interface WelcomeCenterProps {
  greeting: { vi: string; zh: string; pinyin: string };
  name: string;
  currentLevel: number | null;
  streakDays: number;
  freezeCards: number;
  activeDates?: string[];
  today?: string;
  reviewedToday: number;
  dailyGoal: DailyGoalTarget;
  onSelectGoal: (goal: DailyGoalTarget) => void;
  minutesToday?: number;
  goalMinutes?: number;
  openPlan?: () => void;
  stepIndex?: number;
  durationPicker?: React.ReactNode;
  primaryAction?: { label: string; onClick: () => void; description: string; minutes?: number; progress?: number };
  practiceWord?: () => void;
  mood?: PandaMood;
  lesson?: { slide: VocabSlide; position: number; total: number };
  onRename?: (name: string) => void;
  progressLink?: React.ReactNode;
  children?: React.ReactNode;
  shortcuts?: React.ReactNode;
}

const GOALS: DailyGoalTarget[] = [5, 10, 20];

function DailyProgress({ label, value, goal, unit }: { label: string; value: number; goal: number; unit: 'từ' | 'phút' }) {
  const current = Math.min(goal, Math.max(0, value));
  return (
    <div className="overview-track" role="progressbar" aria-label={label} aria-valuemin={0}
      aria-valuemax={goal} aria-valuenow={current} aria-valuetext={value + ' trên ' + goal + ' ' + unit}>
      <div style={{ transform: 'scaleX(' + current / goal + ')' }} />
    </div>
  );
}

function StudyGreeting({ greeting, name, onRename, primaryAction, durationPicker, mood, lesson, reviewedToday, dailyGoal }: WelcomeCenterProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const renameButton = useRef<HTMLButtonElement>(null);
  const [curious, setCurious] = useState(false);
  const { outfit } = usePassport();
  const dressed = outfit > 0 && outfits[outfit];
  const closeRename = () => {
    setDraft(null);
    requestAnimationFrame(() => renameButton.current?.focus());
  };
  const tip = reviewedToday >= dailyGoal || mood === 'winning'
    ? 'Bạn đã đạt mục tiêu ôn từ. Thử nói một câu với từ vừa học nhé!'
    : lesson?.slide.exampleHanzi ? 'Nghe câu mẫu rồi nhắc lại mà không nhìn pinyin nhé!'
    : 'Thử nghe từ hai lần rồi tự đọc trước khi xem nghĩa nhé!';

  return <header className="canal-hero" data-dressed={!!dressed}>
    {dressed ? <>
      <img className="canal-view" src="/illustrations/study-landscape.webp" width={1000} height={625}
        fetchPriority="high" alt="" />
      <img className="canal-coat" src={'/models/' + dressed.model + '.webp'} alt="" />
    </> : (
      <picture>
        <source media="(max-width: 760px)" srcSet="/illustrations/dondon-canal-small.webp"/>
        <img className="canal-view" src="/illustrations/dondon-canal.webp" width={2172} height={724}
          fetchPriority="high" alt="" />
      </picture>
    )}
    <div className="canal-copy">
      <button type="button" className="canal-greeting" aria-label={'Nghe lời chào ' + greeting.zh}
        onClick={() => speakChinese(greeting.zh, undefined, greeting.pinyin)}>
        <span className="font-hanzi" lang="zh-Hans">{greeting.zh}</span>
        <span lang="zh-Latn-pinyin">{greeting.pinyin}</span>
        <Volume2 size={18} aria-hidden="true"/>
      </button>
      <h1 id="welcome-center-heading">
        {greeting.vi}{name && ', ' + name}<span className="canal-ending">!
        {onRename && <button type="button" className="canal-rename" ref={renameButton} onClick={() => setDraft(name)}
          data-testid="home-edit-name-btn" aria-label="Đổi tên hiển thị" aria-expanded={draft !== null}>
          <Pencil size={15} aria-hidden="true"/>
        </button>}</span>
      </h1>
      {draft !== null && (
        <form className="overview-name" onSubmit={event => {
          event.preventDefault();
          if (draft.trim()) { onRename?.(draft.trim()); closeRename(); }
        }}>
          <input value={draft} autoFocus data-testid="home-name-input" aria-label="Tên hiển thị" maxLength={42}
            onKeyDown={e => { if (e.key === 'Escape') closeRename(); }} onChange={e => setDraft(e.target.value)} />
          <button disabled={!draft.trim()}>Lưu</button>
          <button type="button" onClick={closeRename}>Hủy</button>
        </form>
      )}
      {primaryAction && <>
        <p aria-live="polite">{primaryAction.description}</p>
        {primaryAction.progress !== undefined && (
          <div className="canal-progress" role="progressbar" aria-label="Tiến độ buổi học"
            aria-valuemin={0} aria-valuemax={5} aria-valuenow={Number(primaryAction.progress.toFixed(2))}
            aria-valuetext={primaryAction.progress === 5 ? 'Đã qua cả 5 phần' :
              'Phần ' + (Math.floor(primaryAction.progress) + 1) + '/5 · ' + primaryAction.description}>
            {[0,1,2,3,4].map(n => <span key={n}>
              <i style={{ transform: 'scaleX(' + Math.max(0, Math.min(1, primaryAction.progress! - n)) + ')' }}/>
            </span>)}
            <b aria-hidden="true">{Math.min(5, Math.floor(primaryAction.progress) + 1)}/5</b>
          </div>
        )}
        <div className="canal-start">
          <button type="button" data-testid="home-banner-cta-btn" onClick={primaryAction.onClick}>
            {primaryAction.label} <ArrowRight size={20} aria-hidden="true"/>
          </button>
          {durationPicker || (primaryAction.minutes && <span><Clock3 size={17} aria-hidden="true"/> {primaryAction.minutes} phút</span>)}
        </div>
      </>}
    </div>
    <button type="button" className="canal-mascot" aria-label="Gợi ý từ Don Don" aria-expanded={curious}
      onClick={() => setCurious(!curious)} onKeyDown={e => { if (e.key === 'Escape') setCurious(false); }}>
      {curious && <span role="status">{tip}</span>}
    </button>
  </header>;
}

export function studyWeek(today: string, activeDates: string[] = []) {
  // Parse at local noon, including weeks that cross a daylight-saving boundary.
  const date = new Date(today + 'T12:00:00');
  date.setDate(date.getDate() - (date.getDay() + 6) % 7);
  const active = new Set(activeDates);
  return ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(label => {
    const key = getLocalDayKey(date.getTime());
    const day = { label, date: date.getDate(), key, current: key === today, active: key <= today && active.has(key) };
    date.setDate(date.getDate() + 1);
    return day;
  });
}

function WeeklyGoals({ freezeCards, streakDays, reviewedToday, dailyGoal, onSelectGoal, today = getLocalDayKey(),
  activeDates, minutesToday, goalMinutes, openPlan, progressLink }: WelcomeCenterProps) {
  const [editingGoal, setEditingGoal] = useState(false);
  const goalButton = useRef<HTMLButtonElement>(null);
  const done = reviewedToday >= dailyGoal;
  const closeGoal = () => {
    setEditingGoal(false);
    goalButton.current?.focus();
  };
  return (
    <section className="overview-goals" aria-labelledby="goals-heading"
      onKeyDown={event => { if (editingGoal && event.key === 'Escape') closeGoal(); }}>
      <header>
        <h2 id="goals-heading">Tuần này</h2>
        {progressLink}
      </header>
      <ol className="study-week" aria-label="Ngày học trong tuần">
        {studyWeek(today, activeDates).map(day => (
          <li key={day.key} data-active={day.active} aria-current={day.current ? 'date' : undefined}>
            <span>{day.label}</span>
            <time dateTime={day.key}>
              {day.active ? <><Check size={17} aria-hidden="true"/><span className="sr-only">{day.date}, đã học</span></> : day.date}
            </time>
          </li>
        ))}
      </ol>
      {(streakDays > 0 || freezeCards > 0) && <div className="week-streak">
        {streakDays > 0 && <span data-testid="home-welcome-streak"><Flame size={16}/> {streakDays} ngày liên tiếp</span>}
        {freezeCards > 0 && <span><Snowflake size={16}/>{freezeCards} thẻ giữ chuỗi</span>}
      </div>}
      <div className="overview-target">
        <button type="button" ref={goalButton} aria-expanded={editingGoal} data-testid="home-edit-goal"
          title={(done ? 'Đã đạt mục tiêu từ hôm nay' : 'Mục tiêu từ ôn hôm nay') + ' · ' + reviewedToday + '/' + dailyGoal}
          onClick={() => setEditingGoal(!editingGoal)}>
          {done ? <Check size={18}/> : <Target size={18}/>}
          <span>{done ? 'Đã đạt mục tiêu' : 'Ôn từ'}</span>
          <strong data-testid="home-welcome-goal">{reviewedToday}/{dailyGoal} từ</strong>
          <span className="sr-only">Đổi mục tiêu từ ôn</span>
          <ChevronDown size={16} />
        </button>
        <DailyProgress label="Tiến độ mục tiêu từ ôn hôm nay" value={reviewedToday} goal={dailyGoal} unit="từ"/>
        {editingGoal && <div className="overview-goal-picker" role="group" aria-label="Chọn mục tiêu từ mỗi ngày">
          {GOALS.map(g => <button key={g} type="button" onClick={() => { onSelectGoal(g); closeGoal(); }}
            aria-pressed={g === dailyGoal} data-testid={'welcome-goal-btn-' + g}>{g} từ</button>)}
        </div>}
      </div>
      {typeof minutesToday === 'number' && !!goalMinutes && goalMinutes > 0 && <div className="overview-target overview-time">
        <button type="button" aria-haspopup="dialog" data-testid="home-day-plan" title="Kế hoạch hôm nay"
          onClick={() => { setEditingGoal(false); openPlan?.(); }}>
          {minutesToday >= goalMinutes ? <Check size={18}/> : <Clock3 size={18}/>}
          <span>Thời gian học</span><span className="sr-only">Kế hoạch hôm nay</span>
          <strong data-testid="home-welcome-minutes">{minutesToday}/{goalMinutes} phút</strong>
          <ChevronDown size={16}/>
        </button>
        <DailyProgress label="Tiến độ thời gian học hôm nay" value={minutesToday} goal={goalMinutes} unit="phút"/>
      </div>}
    </section>
  );
}

function LessonPreview({ lesson, currentLevel, stepIndex, practiceWord }: WelcomeCenterProps) {
  const [exampleId, setExampleId] = useState<string | null>(null);
  const slide = lesson?.slide;
  if (!slide || !lesson) return null;
  const hasExample = Boolean(slide.exampleHanzi?.trim());
  const exampleOpen = hasExample && exampleId === slide.id;
  const level = slide.hskLevel || (currentLevel ? 'HSK ' + currentLevel : '');
  return <section className="overview-lesson" aria-labelledby="word-heading">
    <header>
      <h2 id="word-heading">Từ đang học</h2>
      <span>{level && <b data-testid="home-welcome-level">{level}</b>} Từ {lesson.position}/{lesson.total}</span>
    </header>
    <div className="lesson-main">
      <div className="overview-word" data-testid="home-lesson-word">
        <span className="font-hanzi" lang="zh-Hans" data-single={Array.from(slide.hanzi).length === 1}>{slide.hanzi}</span>
        <div>
          <div className="overview-reading">
            <span lang="zh-Latn-pinyin">{slide.pinyin}</span>
            <button type="button" onClick={() => speakChinese(slide.hanzi, undefined, slide.pinyin)}
              aria-label={'Nghe phát âm ' + slide.hanzi}><Volume2 size={19}/></button>
          </div>
          <p>{slide.meaning}</p>
        </div>
      </div>
      <div className="lesson-actions">
        {hasExample && <button type="button" className="overview-example-toggle" aria-expanded={exampleOpen}
          aria-controls="overview-example" onClick={() => setExampleId(exampleOpen ? null : slide.id)}>
          <MessageSquareText size={17} aria-hidden="true"/> Câu mẫu
        </button>}
        {practiceWord && <button type="button" onClick={practiceWord} data-testid="home-practice-word">
          Luyện từ <ArrowRight size={17} aria-hidden="true"/>
        </button>}
      </div>
    </div>
    {hasExample && (
      <div className="overview-example" id="overview-example" hidden={!exampleOpen}>
        <div className="overview-reading">
          <span lang="zh-Hans" className="font-hanzi">{slide.exampleHanzi}</span>
          <button type="button" aria-label="Nghe câu mẫu" onClick={() => speakChinese(slide.exampleHanzi)}>
            <Volume2 size={18}/>
          </button>
        </div>
        {slide.examplePinyin && <p lang="zh-Latn-pinyin">{slide.examplePinyin}</p>}
        {slide.exampleMeaning && <p>{slide.exampleMeaning}</p>}
      </div>
    )}
    {stepIndex !== undefined && (
      <ol className="overview-steps" aria-label="Các bước luyện từ">
        {steps.map((step, index) => (
          <li key={step} aria-current={index === stepIndex ? 'step' : undefined} data-done={index < stepIndex}>
            <span className="overview-step-number">Bước {index + 1}/{steps.length} · </span>{step}
          </li>
        ))}
      </ol>
    )}
  </section>;
}

export function ClosetButton() {
  const [open, setOpen] = useState(false);
  const { coins } = usePassport();
  return <>
    <button type="button" className="overview-closet" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <Shirt size={18} aria-hidden="true"/> Tủ đồ <span>{coins} xu</span>
    </button>
    {open && <DonDonCloset close={() => setOpen(false)}/>}
  </>;
}

export function WelcomeCenter(props: WelcomeCenterProps) {
  return (
    <section className="home-board" data-testid="home-welcome-center" aria-labelledby="welcome-center-heading">
      <StudyGreeting {...props}/>
      {props.children}
      <WeeklyGoals {...props}/>
      <LessonPreview {...props}/>
      {props.shortcuts}
    </section>
  );
}
