import React, { useRef, useState } from 'react';
import { ArrowRight, BookOpen, Check, ChevronDown, Clock, Flame, MessageSquareText, Pencil, Shirt, Snowflake, Target, Volume2 } from 'lucide-react';
import type { VocabSlide } from '../../data/chineseData';
import type { DailyGoalTarget } from '../../utils/hskStudyHelpers';
import { speakChinese } from '../../utils/speech';
import { steps } from '../../utils/guidedStudy';
import type { PandaMood } from '../brand/pandaMood';
import { DonDonCloset, usePassport } from '../toys/DonDonCloset';
import { outfits } from '../../utils/passport';
import { ProgressiveImage } from '../ProgressiveImage';

export interface WelcomeCenterProps {
  greeting: { vi: string; zh: string; pinyin: string };
  name: string;
  currentLevel: number | null;
  streakDays: number;
  freezeCards: number;
  reviewedToday: number;
  dailyGoal: DailyGoalTarget;
  onSelectGoal: (goal: DailyGoalTarget) => void;
  minutesToday?: number;
  goalMinutes?: number;
  openPlan?: () => void;
  stepIndex?: number;
  primaryAction?: { label: string; onClick: () => void };
  mood?: PandaMood;
  lesson?: { slide: VocabSlide; position: number; total: number };
  onRename?: (name: string) => void;
  progressLink?: React.ReactNode;
}

const GOALS: DailyGoalTarget[] = [5, 10, 20];

function DailyProgress({ label, value, goal, unit }: { label: string; value: number; goal: number; unit: 'từ' | 'phút' }) {
  const current = Math.min(goal, Math.max(0, value));
  return (
    <div className="overview-track" role="progressbar" aria-label={label} aria-valuemin={0}
      aria-valuemax={goal} aria-valuenow={current} aria-valuetext={`${value} trên ${goal} ${unit}`}>
      <div style={{ transform: 'scaleX(' + current / goal + ')' }} />
    </div>
  );
}

export function WelcomeCenter({
  greeting, name, currentLevel, streakDays, freezeCards, reviewedToday, dailyGoal,
  stepIndex, onSelectGoal, minutesToday, goalMinutes, openPlan, primaryAction, mood, lesson, onRename, progressLink,
}: WelcomeCenterProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [exampleId, setExampleId] = useState<string | null>(null);
  const [closet, setCloset] = useState(false);
  const passport = usePassport();
  const [curious, setCurious] = useState(false);
  const [editingGoal, setEditingGoal] = useState(false);
  const goalButton = useRef<HTMLButtonElement>(null);
  const renameButton = useRef<HTMLButtonElement>(null);
  const showMinutes = typeof minutesToday === 'number' && typeof goalMinutes === 'number' && goalMinutes > 0;
  const done = reviewedToday >= dailyGoal;
  const pose = curious ? 'think' : done || mood === 'winning' || mood === 'cheering' ? 'cheer'
    : reviewedToday || minutesToday || mood === 'studying' ? 'study' : 'hello';
  const slide = lesson?.slide;
  const hasExample = Boolean(slide?.exampleHanzi?.trim());
  const exampleOpen = hasExample && exampleId === slide?.id;
  const level = slide?.hskLevel || (currentLevel ? 'HSK ' + currentLevel : '');
  const stackWord = slide && (Array.from(slide.hanzi).length > 1 || slide.pinyin.length > 7 || slide.meaning.length > 16);
  const position = lesson && `Từ ${lesson.position}/${lesson.total}`;
  const closeRename = () => {
    setDraft(null);
    requestAnimationFrame(() => renameButton.current?.focus());
  };
  const closeGoal = () => {
    setEditingGoal(false);
    goalButton.current?.focus();
  };

  return (
    <section data-testid="home-welcome-center" aria-labelledby="welcome-center-heading">
      <header className="overview-heading">
        <div className="min-w-0">
          <h1 id="welcome-center-heading">
            {greeting.vi}{name && ', ' + name}
            {onRename && (
              <button type="button" className="overview-rename" ref={renameButton} onClick={() => setDraft(name)}
                data-testid="home-edit-name-btn" aria-label="Đổi tên hiển thị" aria-expanded={draft !== null}>
                <Pencil size={15} />
              </button>
            )}
          </h1>
          <div className="overview-greeting">
            <p><span lang="zh-Hans" className="font-hanzi">{greeting.zh}</span> · <span lang="zh-Latn-pinyin">{greeting.pinyin}</span></p>
            {streakDays > 0 && <span data-testid="home-welcome-streak"><Flame size={16}/> {streakDays} ngày liên tiếp</span>}
            {freezeCards > 0 && <span title="Thẻ giữ chuỗi"><Snowflake size={16}/><span className="sr-only">Thẻ giữ chuỗi</span>{freezeCards}</span>}
          </div>
        </div>
        <div className="overview-actions">
          <button type="button" className="overview-closet" aria-haspopup="dialog"
            title={'Tủ đồ · ' + passport.coins + ' xu'} aria-label={'Tủ đồ · ' + passport.coins + ' xu'}
            onClick={() => setCloset(true)}>
            <Shirt size={18} aria-hidden="true"/><span>Tủ đồ</span><span>{passport.coins} xu</span>
          </button>
          {progressLink}
        </div>
      </header>
      {closet && <DonDonCloset close={() => setCloset(false)}/>}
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

      <div className="overview-lesson">
        <div className="overview-scene" data-stack={stackWord}>
          <div className="overview-copy">
            <h2>
              <span className="overview-subject"><BookOpen size={18} aria-hidden="true" /> Bài học hôm nay</span>
              {level && <span className="overview-level" data-testid="home-welcome-level">{level}</span>}
              {position && <span className="overview-position">{position}</span>}
            </h2>
            {slide && lesson ? (
              <div className="overview-word" data-testid="home-lesson-word">
                <span className="font-hanzi" lang="zh-Hans" data-single={Array.from(slide.hanzi).length === 1}>{slide.hanzi}</span>
                <div>
                  <div className="overview-reading">
                    <span lang="zh-Latn-pinyin">{slide.pinyin}</span>
                    <button type="button" onClick={() => speakChinese(slide.hanzi)} aria-label={'Nghe phát âm ' + slide.hanzi}>
                      <Volume2 size={19}/>
                    </button>
                  </div>
                  <p>{slide.meaning}</p>
                </div>
              </div>
            ) : <p className="my-5">Thêm từ đầu tiên vào bộ từ của bạn.</p>}
          </div>
          <div className="overview-route">
            {stepIndex !== undefined && (
              <ol className="overview-steps" aria-label="Các bước luyện từ">
                {steps.map((step, index) => (
                  <li key={step} aria-current={index === stepIndex ? 'step' : undefined} data-done={index < stepIndex}>
                    <span className="overview-step-number">Bước {index + 1}/{steps.length} · </span>{step}
                  </li>
                ))}
              </ol>
            )}
            <div className="overview-start">
              {primaryAction && <button type="button" data-testid="home-banner-cta-btn" onClick={primaryAction.onClick}>
                {primaryAction.label} <ArrowRight size={18} aria-hidden="true"/>
              </button>}
              {slide && hasExample && (
                <button type="button" className="overview-example-toggle" aria-expanded={exampleOpen}
                  aria-controls="overview-example" onClick={() => setExampleId(exampleOpen ? null : slide.id)}>
                  <MessageSquareText size={17} aria-hidden="true"/> Câu mẫu
                </button>
              )}
            </div>
          </div>
          <button type="button" className="overview-mascot" data-dressed={passport.outfit > 0} onClick={() => setCurious(!curious)}
            aria-label="Gợi ý từ DonDon" aria-expanded={curious}>
            <ProgressiveImage src={passport.outfit && !curious ? '/models/' + outfits[passport.outfit].model + '.webp' : `/illustrations/words/${pose}.webp`} alt="" loading="eager" fetchPriority="high" />
          </button>
        </div>
        {slide && hasExample && (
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
        {curious && <p className="overview-tip" role="status">{hasExample
          ? 'Thử nghe câu mẫu rồi nhắc lại trước khi xem nghĩa nhé.'
          : 'Mỗi ngày luyện vài từ, bạn sẽ nhớ lâu hơn.'}</p>}
        <div className="overview-goals" onKeyDown={event => { if (editingGoal && event.key === 'Escape') closeGoal(); }}>
          <div className="overview-metrics">
            <div className="overview-target">
              <button type="button" ref={goalButton} aria-expanded={editingGoal} data-testid="home-edit-goal"
                title={done ? 'Đã đạt mục tiêu từ hôm nay' : `Mục tiêu từ ôn hôm nay · ${reviewedToday}/${dailyGoal}`}
                onClick={() => setEditingGoal(!editingGoal)}>
                {done ? <Check size={18}/> : <Target size={18}/>}
                <span className="overview-target-label">{done ? 'Đã đạt' : 'Ôn từ'}</span>
                <span data-testid="home-welcome-goal">{reviewedToday}/{dailyGoal} từ</span>
                <span className="sr-only">{done ? 'Đã đạt mục tiêu từ hôm nay. ' : ''}Đổi mục tiêu từ ôn</span>
                <ChevronDown size={16} />
              </button>
              <DailyProgress label="Tiến độ mục tiêu từ ôn hôm nay" value={reviewedToday} goal={dailyGoal} unit="từ"/>
            </div>
            {showMinutes && <div className="overview-target overview-time">
              <button type="button" aria-haspopup="dialog" data-testid="home-day-plan"
                title="Kế hoạch hôm nay" onClick={() => { setEditingGoal(false); openPlan?.(); }}>
                {minutesToday >= goalMinutes ? <Check size={18}/> : <Clock size={18}/>}
                <span className="overview-target-label">Thời gian học</span>
                <span className="sr-only">Kế hoạch hôm nay · </span>
                <span data-testid="home-welcome-minutes">{minutesToday}/{goalMinutes} phút</span>
                <ChevronDown size={16}/>
              </button>
              <DailyProgress label="Tiến độ thời gian học hôm nay" value={minutesToday} goal={goalMinutes} unit="phút"/>
            </div>}
          </div>
          {editingGoal && <div className="overview-goal-picker" role="group" aria-label="Chọn mục tiêu từ mỗi ngày">
            <span>Mục tiêu mỗi ngày</span>
            {GOALS.map(g => (
              <button key={g} type="button" onClick={() => { onSelectGoal(g); closeGoal(); }}
                aria-pressed={g === dailyGoal} data-testid={`welcome-goal-btn-${g}`}>{g} từ</button>
            ))}
          </div>}
        </div>
      </div>
    </section>
  );
}
