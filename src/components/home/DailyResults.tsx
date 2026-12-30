import { ArrowRight, AudioLines, BookOpen, Check, ChevronDown, ChevronRight, RotateCcw, Volume2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { VocabSlide } from '../../data/chineseData';
import { speakChinese } from '../../utils/speech';
import { sessionReview, type DailyRun, type ReviewItem } from '../../utils/dailySessionState';
import { modelForSound } from '../arena/soundPairs';

type Props = {
  run: DailyRun;
  slides: VocabSlide[];
  restart: () => void;
  retry: (items: ReviewItem[]) => void;
};

function Correction({ item: { task, resolved, reverse }, slides }: { item: ReviewItem; slides: VocabSlide[] }) {
  const row = task.type === 'sound' ? modelForSound(task.sound) : slides.find(s => s.id === task.id);
  if (!row) return null;
  const pinyin = 'reading' in row ? row.reading : row.pinyin;
  const label = task.type === 'sound' ? task.sound.kind === 'pair' ? 'Phân biệt âm' : 'Thanh điệu'
    : reverse ? 'Chọn chữ' : 'Chọn nghĩa';
  const Skill = task.type === 'sound' ? AudioLines : BookOpen;
  return <li className="recap-item">
    <div className="recap-term">
      <small><Skill size={14} aria-hidden="true"/>{label}</small>
      <div><b className="font-hanzi" lang="zh-Hans">{row.hanzi}</b> <span lang="zh-Latn-pinyin">{pinyin}</span></div>
      <p>{row.meaning}</p>
    </div>
    {resolved && <Check size={18} className="recap-done" aria-label="Đã sửa đúng"/>}
    <button type="button" aria-label={'Nghe ' + row.hanzi + ' ' + pinyin}
      onClick={() => speakChinese(row.hanzi, undefined, pinyin)}><Volume2 size={19}/></button>
  </li>;
}

export function DailyResults({ run, slides, restart, retry }: Props) {
  const { total, correct, skipped, items, pending } = sessionReview(run);
  const resolved = items.filter(row => row.resolved);
  const answers = run.turns ?? [];
  const spoken = answers.length === 2 && run.results[run.ids.length + run.sounds.length + 1] === 'practice';
  return <div className="daily-recap" data-testid="daily-finish">
    <div className="recap-score">
      <div className="recap-art">
        <img alt="" src="/illustrations/words/cheer.webp" width="315" height="186"/>
        <div>
          <h2>{total ? 'Số câu đúng' : 'Đã kết thúc lượt học'}</h2>
          {!!total && <strong>{correct}<span>/{total}</span></strong>}
        </div>
      </div>
      <div className="recap-copy">
        <h3>{pending.length ? 'Còn ' + pending.length + ' mục cần ôn'
          : resolved.length ? 'Bạn đã sửa hết lỗi!' : correct === total && total ? 'Bạn đã trả lời đúng tất cả!' : 'Cùng luyện thêm nhé!'}</h3>
        {pending.length > 0 && <p>Luyện lại đúng phần còn nhầm. Điểm ban đầu được giữ nguyên.</p>}
        {!!skipped && <p>Đã bỏ qua {skipped} lượt. Những lượt này không tính điểm.</p>}
        {spoken && <p>Hội thoại (tính riêng) · {answers.filter(x => x === 'hit').length}/{answers.length} lượt đúng</p>}
        {pending.length > 0 ?
          <button type="button" className="daily-next" data-testid="repair-start" onClick={() => retry(pending)}>
            Ôn lại {pending.length} mục <ArrowRight size={18}/>
          </button> : <Link className="daily-next" to="/" replace>Về trang chủ <ArrowRight size={18}/></Link>}
      </div>
    </div>
    <div className="recap-actions">
      {!!pending.length && <section aria-label="Mục cần ôn">
        <h3>Nghe lại trước khi ôn</h3>
        <ul>{pending.map(item => <Correction key={item.index} item={item} slides={slides}/>)}</ul>
      </section>}
      {!!resolved.length && <details className="recap-resolved">
        <summary><Check size={18}/> Đã sửa đúng {resolved.length} mục <ChevronDown size={16}/></summary>
        <ul>{resolved.map(item => <Correction key={item.index} item={item} slides={slides}/>)}</ul>
      </details>}
      <nav aria-label="Sau buổi học">
        <Link to="/?muc=gia-su">Ôn cùng gia sư <ChevronRight size={17}/></Link>
        <button type="button" onClick={restart}>Học lượt mới <RotateCcw size={16}/></button>
        {!!pending.length && <Link to="/" replace>Về trang chủ <ChevronRight size={17}/></Link>}
      </nav>
    </div>
  </div>;
}
