import { ArrowRight, BookOpen, Headphones, Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { ModelDialog } from '../toys/ModelDialog';
import { cities } from '../toys/collection';
import { dayPlan } from '../../utils/dayPlan';
import { loadActivityTimes } from '../../utils/studyTime';
import { DEFAULT_LEARNING_PROFILE, loadUserLearningProfile, saveUserLearningProfile, type UserLearningProfile } from '../../utils/learningRecommendationEngine';
import { readTutorProgress } from '../../utils/tutorProgress';
import { tutorPlan } from '../../utils/tutorCoach';

type Props = { goal: number; minutes: number; level: number; focus: string; due: number; close: () => void };
export function DayPlan({ goal, minutes, level, focus, due, close }: Props) {
  const [error, setError] = useState(false);
  const history = readTutorProgress();
  const selected = history.selected?.level ?? level;
  const city = cities[selected - 1] ?? cities[0];
  const { skill }: { skill: string } = tutorPlan(history, selected, focus);
  const listening = skill === 'listening' || skill === 'speaking';
  const rows = dayPlan(goal, minutes, loadActivityTimes(), listening ? 'listening' : due || skill === 'vocabulary' ? 'words' : 'practice');
  const tasks = {
    words: due ? { title:'Ôn thẻ đến hạn', text:due + ' từ đang chờ ôn', path:'/flashcard', icon:Layers }
      : { title:'Ôn từ với gia sư', text:'Luyện theo trình độ HSK ' + selected, path:'/?muc=gia-su', icon:Layers },
    listening: { title:'Nghe và đáp', text:'Nhập vai ở ' + city.name, path:'/shadowing?city=' + city.model, icon:Headphones },
    practice: { title:'Vận dụng', text:'Học theo 5 bước với từ đang ôn', path:'/hoc?luyen=5', icon:BookOpen },
  };
  return <ModelDialog title="Kế hoạch hôm nay" close={close}>
    <div className="day-plan" data-testid="day-plan">
      <div className="day-plan-time">
        <strong>{minutes} / {goal} phút</strong>
        <span>{minutes >= goal ? 'Đã đạt mục tiêu' : 'Còn ' + (goal - minutes) + ' phút'}</span>
      </div>
      <progress className="study-progress" aria-label="Tiến độ thời gian học" value={Math.min(minutes,goal)} max={goal}/>
      <label>Mục tiêu mỗi ngày
        <select value={goal} onChange={event => {
          const n = Number(event.target.value);
          const option = ([5,10,15,20,30,45,60] as const).find(v => v === n);
          if (option) {
            const profile = loadUserLearningProfile();
            saveUserLearningProfile({
              dailyGoalMinutes: option,
              targetHskLevel: profile.updatedAt === DEFAULT_LEARNING_PROFILE.updatedAt
                ? selected as UserLearningProfile['targetHskLevel'] : profile.targetHskLevel,
            });
            setError(loadUserLearningProfile().dailyGoalMinutes !== option);
          }
        }}>
          {[5,10,15,20,30,45,60].map(n => <option value={n} key={n}>{n} phút</option>)}
        </select>
      </label>
      {error && <p role="alert">Trình duyệt chưa lưu được mục tiêu.</p>}
      <h3>{rows.length ? 'Gợi ý cho thời gian còn lại' : 'Bạn đã hoàn thành mục tiêu hôm nay!'}</h3>
      {rows.map(({activity, remaining}) => {
        const { icon: Icon, title, path, text } = tasks[activity];
        return <Link key={activity} to={path} replace>
          <Icon size={21}/><span><strong>{title}</strong><small>{text}</small></span>
          <b>{remaining} phút</b><ArrowRight size={16}/>
        </Link>;
      })}
      <Link className="day-quick" to="/?muc=buoi-hoc" replace>
        <BookOpen size={19}/><span><strong>Buổi học 15 phút</strong><small>Luyện âm, ôn từ, viết, hội thoại và kiểm tra</small></span><ArrowRight size={16}/>
      </Link>
      {rows.length > 0 && <Link className="day-quick" to="/?muc=gia-su&on=nghe" replace>
        <Headphones size={19}/><span><strong>Nghe nhanh</strong><small>Ôn tối đa 3 từ · khoảng 1 phút</small></span><ArrowRight size={16}/>
      </Link>}
      {!rows.length && <Link to="/?muc=tien-do" replace>Xem tiến độ tuần này <ArrowRight size={18}/></Link>}
      <p>Thời gian học trên máy này được tính khi bạn đang học với trang mở. Bạn có thể đổi bài bất cứ lúc nào.</p>
    </div>
  </ModelDialog>;
}
