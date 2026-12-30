import { PersonalPlan } from './PersonalPlan';
import { ClosetButton } from './WelcomeCenter';
import { cities } from '../toys/collection';
import { Link } from 'react-router-dom';
import { ArrowRight, AudioLines, Check, ChevronRight, GraduationCap, Sparkles } from 'lucide-react';
import type { DailyQuestId, DailyQuestItem } from '../../utils/storageService';
import { lastSevenDays } from '../../utils/dashboardSummary';
import { loadStudyTimeLog, studyMinutesOn } from '../../utils/studyTime';

const PRACTICE = {
  flashcard_10: { title: 'Ôn Flashcard', short: 'Ôn thẻ', unit: 'thẻ' },
  writing_3: { title: 'Luyện viết chữ Hán', short: 'Viết chữ', unit: 'chữ' },
  shadowing_2: { title: 'Nghe và nhắc lại', short: 'Nghe nói', unit: 'câu' },
};

export function TodayPlanCard({ quests, dueCount, xp, onOpen, extra }: {
  extra?: boolean;
  quests: DailyQuestItem[];
  dueCount: number;
  xp: number;
  onOpen: (id: DailyQuestId) => void;
}) {
  const completed = quests.filter(quest => quest.completed).length;
  return (
    <section className="overview-practice" data-testid="home-daily-quests-card" aria-labelledby="practice-heading">
      <header>
        <h2 id="practice-heading">{extra ? 'Luyện tập thêm' : 'Luyện tập hôm nay'}</h2>
        <span data-testid="home-daily-quests-xp">
          {completed}/{quests.length} bài{xp > 0 && ` · +${xp} XP`}
        </span>
      </header>
      <ul>
        {quests.map(quest => {
          const { title, short, unit } = PRACTICE[quest.id];
          return (
            <li key={quest.id} data-activity={quest.id}>
              <button type="button" data-testid={`daily-quest-${quest.id}`} onClick={() => onOpen(quest.id)}
                title={`${quest.subtitle} · +${quest.xpReward} XP`}>
                <span className="overview-symbol" aria-hidden="true"/>
                <span className="overview-action">
                  <span className="sr-only">{title}</span>
                  <span aria-hidden="true">{short}</span>
                </span>
                {quest.completed
                  ? <span className="overview-complete" data-testid={`daily-quest-check-${quest.id}`}><Check size={16}/> Đã xong</span>
                  : <span className="overview-quest-count">{quest.current}/{quest.target} {unit}</span>}
                <span className="overview-quest-meter" aria-hidden="true">
                  <span style={{ width: Math.min(100, quest.current * 100 / quest.target) + '%' }}/>
                </span>
                {quest.id === 'flashcard_10' && dueCount > 0 && <small data-testid="smart-review-due">{dueCount} từ đến hạn ôn</small>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function StudyShortcuts({ dueCount, hasMistakes }: { dueCount: number; hasMistakes: boolean }) {
  return <nav className="study-shortcuts" aria-label="Công cụ học tập">
    <Link to="/?muc=gia-su" className="overview-tutor" data-testid="home-tutor-link">
      <Sparkles size={21} aria-hidden="true" />
      <span>
        <strong>Gia sư cá nhân</strong>
        <small>{hasMistakes ? 'Ôn từ hay nhầm' : 'Ôn từ'} · AI chữa câu</small>
      </span>
      <ChevronRight size={18} aria-hidden="true" />
    </Link>
    <Link to="/luyen-tap/phan-xa-thanh" data-testid="home-tone-practice">
      <AudioLines size={19} aria-hidden="true"/> Luyện thanh điệu
      <ChevronRight size={16} aria-hidden="true"/>
    </Link>
    <div className="study-placement">
      <GraduationCap size={19} aria-hidden="true"/>
      <PersonalPlan due={dueCount} compact/>
    </div>
    <ClosetButton/>
  </nav>;
}

export function CityPreview({ level }: { level: number }) {
  const city = cities[level - 1] || cities[0];
  return <section className="study-city">
    <Link className="city-tour" to={'/shadowing?city=' + city.model} data-testid="home-city">
    <img loading="lazy" src={'/models/' + city.model + '.webp'} alt="" width="220" height="148"/>
    <span>Hội thoại 3D</span>
    <strong>Đến {city.name}</strong>
    <span className="city-action">Nhập vai <ArrowRight size={17} aria-hidden="true"/></span>
    </Link>
    <Link className="city-scenes" to="/?muc=hoi-thoai" data-testid="home-dialogue">
      4 tình huống hằng ngày <ChevronRight size={17} aria-hidden="true"/>
    </Link>
  </section>;
}

export function StudyWeek({ activeDates, weeklyGoal }: { activeDates?: string[]; weeklyGoal: number }) {
  const log = loadStudyTimeLog();
  const week = lastSevenDays(activeDates).map(day => ({
    ...day, minutes: studyMinutesOn(log, day.key), active: day.active || log[day.key] > 0,
  }));
  if (!week.some(d => d.active)) return null;
  const minutes = week.reduce((sum, day) => sum + day.minutes, 0);
  const before = new Date();
  before.setDate(before.getDate() - 7);
  const past = lastSevenDays(activeDates, before).reduce((sum, d) => sum + studyMinutesOn(log, d.key), 0);
  const diff = minutes - past;
  const remaining = weeklyGoal - week.filter(d => d.active).length;
  const maxMinutes = Math.max(1, ...week.map(day => day.minutes));
  return (
    <section className="rounded-2xl border border-border bg-surface p-5 lg:col-span-2">
      <h2 className="text-sm font-semibold">7 ngày qua · {minutes} phút · {week.filter(d => d.active).length} ngày có học</h2>
      <ol className="mt-2 grid grid-cols-7 gap-1.5" aria-label="Hoạt động 7 ngày qua" data-testid="today-plan-week">
        {week.map(d => (
          <li key={d.key} className="flex flex-col items-center gap-1" aria-current={d.isToday ? 'date' : undefined}>
            <span aria-hidden="true" className="text-xs text-ink-muted tabular-nums">{d.minutes || '–'}</span>
            <span className="week-track" aria-hidden="true">
              <span style={{ height: d.active ? `max(4px, ${100 * d.minutes / maxMinutes}%)` : 0 }} />
            </span>
            <span className={d.isToday ? 'text-xs font-bold text-ink' : 'text-xs text-ink-muted'}>{d.label}</span>
            <time dateTime={d.key} className="sr-only">{d.key.split('-').reverse().join('/')}, {d.active ? 'đã học' : 'chưa học'}, {d.minutes} phút</time>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-sm text-ink-muted">
        {past > 0 ? (diff ? (diff > 0 ? 'Tăng ' : 'Giảm ') + Math.abs(diff) + ' phút so với 7 ngày trước. ' : 'Thời lượng bằng 7 ngày trước. ') : ''}
        {remaining > 0 ? 'Còn ' + remaining + ' ngày học để đạt mục tiêu ' + weeklyGoal + ' ngày mỗi tuần.' : 'Đã đạt mục tiêu ' + weeklyGoal + ' ngày học mỗi tuần.'}
      </p>
    </section>
  );
}
