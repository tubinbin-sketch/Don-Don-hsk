import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, BookOpen, ChevronDown, ChevronRight, GraduationCap, Presentation, Square, Volume2 } from 'lucide-react';
import { PublicLayout, type PublicLayoutProps } from '../layout/Layouts';
import { Tabs, TabPanel } from '../ui/Tabs';
import { ProgressiveImage } from '../ProgressiveImage';
import { SheepLogo } from '../brand/SheepLogo';
import { cancelChineseSpeech, getSpeechGeneration, speakChineseAsync } from '../../utils/speech';
import './guide.css';

const audiences = [
  { id: 'tu-hoc', label: 'Tự học', icon: BookOpen },
  { id: 'vao-lop', label: 'Vào lớp', icon: GraduationCap },
  { id: 'giao-vien', label: 'Giáo viên', icon: Presentation },
] as const;
type Audience = typeof audiences[number]['id'];

interface Guide {
  illustration: string;
  word: string;
  pinyin: string;
  meaning: string;
  steps: readonly [title: string, detail: string, to: string][];
  help: [question: string, answer: string, link: string, to: string];
}

const guides: Record<Audience, Guide> = {
  'tu-hoc': {
    illustration: 'words/study', word: '学习', pinyin: 'xuéxí', meaning: 'học tập',
    steps: [
      ['Đặt mục tiêu mỗi ngày', 'Chọn cấp HSK, số từ và thời gian học trong Hồ sơ.', '/ho-so'],
      ['Học 15 phút mỗi ngày', 'Luyện âm, ôn từ, tập viết và hội thoại. Sau khi làm bài kiểm tra, chọn ôn lại những mục còn nhầm.', '/?muc=buoi-hoc'],
      ['Học từ mới', 'Nghe cách đọc, nhắc lại và xem từ trong câu ví dụ.', '/hoc'],
      ['Tìm từ bằng tranh', 'Chọn một chủ đề, rồi tìm bằng chữ Hán, pinyin hoặc nghĩa tiếng Việt. Bấm loa để nghe, bấm tranh để học.', '/?tranh=thu-vien'],
      ['Viết chữ Hán', 'Xem nét mẫu, tập tô rồi thử viết khi đã ẩn gợi ý.', '/viet-chu'],
      ['Ôn bằng thẻ nhớ', 'Đoán nghĩa trước khi lật thẻ. Từ khó sẽ được ôn lại sớm hơn.', '/flashcard'],
    ],
    help: ['Muốn học khi không có mạng?', 'Khi có Wi-Fi, vào Cài đặt và tải trước tranh hoặc phát âm. Chờ gói tải xong rồi mở lại trên cùng trình duyệt.', 'Tải nội dung ngoại tuyến', '/cai-dat#hoc-ngoai-tuyen'],
  },
  'vao-lop': {
    illustration: 'words/classroom', word: '教室', pinyin: 'jiàoshì', meaning: 'phòng học',
    steps: [
      ['Vào lớp bằng mã', 'Nhập mã lớp và mã học sinh do giáo viên gửi. Giữ riêng mã học sinh của bạn.', '/dang-nhap#vao-lop'],
      ['Xem bài học', 'Đọc từ, xem cách dùng và nghe từng câu mẫu.', '/hoc'],
      ['Luyện nghe và nói', 'Nghe một câu ngắn, đọc theo rồi thu âm để so sánh.', '/shadowing'],
      ['Nộp bài và xem nhận xét', 'Mở bài được giao, hoàn thành các câu hỏi rồi nhấn Nộp bài.', '/bai-tap'],
    ],
    help: ['Chưa thấy bài tập?', 'Kiểm tra xem bạn đã vào đúng lớp chưa. Nếu lớp chưa có bài mới, hãy hỏi giáo viên hoặc ôn lại từ trong lúc chờ.', 'Ôn từ bằng thẻ nhớ', '/flashcard'],
  },
  'giao-vien': {
    illustration: 'school_study', word: '老师', pinyin: 'lǎoshī', meaning: 'giáo viên',
    steps: [
      ['Đăng nhập giáo viên', 'Chọn tài khoản Google có email đã đăng ký dạy học.', '/dang-nhap#giao-vien'],
      ['Tạo lớp và cấp mã', 'Tạo lớp mới, thêm học viên rồi gửi mã cá nhân cho từng bạn.', '/giao-vien'],
      ['Soạn bài giảng', 'Chuẩn bị bộ từ, câu ví dụ và hình ảnh cho buổi học.', '/giao-vien/soan-bai'],
      ['In phiếu luyện viết', 'Mở In phiếu A4, chọn một từ hoặc cả bộ rồi in hay lưu PDF.', '/viet-chu'],
    ],
    help: ['Giao bài và chấm bài ở đâu?', 'Trong lớp, chọn Giao bài tập. Khi học viên nộp bài, mở Chấm bài để xem câu trả lời và gửi nhận xét.', 'Mở quản lý lớp', '/giao-vien'],
  },
};
const numerals = ['一', '二', '三', '四'];

function GuideWord({ guide }: { guide: Guide }) {
  const playback = useRef<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => () => {
    if (playback.current === getSpeechGeneration()) cancelChineseSpeech();
    playback.current = null;
  }, []);

  function listen() {
    if (playing) {
      if (playback.current === getSpeechGeneration()) cancelChineseSpeech();
      return;
    }
    setPlaying(true);
    setUnavailable(false);
    const pending = speakChineseAsync(guide.word, undefined, { onUnavailable: () => setUnavailable(true) });
    const id = getSpeechGeneration();
    playback.current = id;
    void pending.finally(() => {
      if (playback.current !== id) return;
      playback.current = null;
      setPlaying(false);
    });
  }

  return (
    <aside className="guide-word" aria-label="Thử nghe và tra từ">
      <ProgressiveImage src={`/illustrations/${guide.illustration}.webp`} width={768} height={480}
        alt="" loading="eager" className="guide-art" fallback={<SheepLogo className="size-16 bg-transparent!" />} />
      <div className="guide-caption">
        <div className="guide-pronunciation">
          <span lang="zh-Hans" className="font-hanzi">{guide.word}</span>
          <button type="button" aria-label={playing ? 'Dừng phát âm' : 'Nghe phát âm ' + guide.word}
            data-testid="guide-audio" onClick={listen}>
            {playing ? <Square size={17} fill="currentColor" aria-hidden="true" /> : <Volume2 size={21} aria-hidden="true" />}
          </button>
        </div>
        <p><span lang="zh-Latn">{guide.pinyin}</span> · {guide.meaning}</p>
        <Link to={'/tu-dien?q=' + encodeURIComponent(guide.word)} data-testid="guide-lookup">
          Tra từ này <ArrowRight size={16} aria-hidden="true" />
        </Link>
        {unavailable && <p role="status">Chưa phát được âm thanh. Hãy thử lại khi có mạng.</p>}
      </div>
    </aside>
  );
}

export function UserGuidePage(props: Omit<PublicLayoutProps, 'children'>) {
  const [params, setParams] = useSearchParams();
  const active = audiences.find(item => item.id === params.get('cho'))?.id ?? 'tu-hoc';
  const guide = guides[active];
  const [question, answer, action, href] = guide.help;
  function changeAudience(id: Audience) {
    const next = new URLSearchParams(params);
    if (id === 'tu-hoc') next.delete('cho');
    else next.set('cho', id);
    setParams(next, { replace: true, preventScrollReset: true });
  }

  return (
    <PublicLayout {...props}>
      <article className="study-guide">
        <header className="guide-title">
          <div>
            <p className="cn-eyebrow"><span lang="zh-Hans">使用指南</span><span aria-hidden="true">·</span>Hướng dẫn</p>
            <h1>Bắt đầu với <span>Don Don HSK</span></h1>
          </div>
          <Tabs items={audiences} activeId={active} onChange={changeAudience} label="Chọn hướng dẫn"
            className="guide-tabs" idPrefix="guide" testIdPrefix="guide-tab" scrollable={false} />
        </header>
        {audiences.map(({ id }) => (
          <TabPanel key={id} idPrefix="guide" id={id} hidden={active !== id}>
            {active === id && (
              <div className="guide-body">
                <GuideWord guide={guide} />
                <ol className="guide-steps" role="list" aria-label="Các bước thực hiện">
                  {guide.steps.map(([title, detail, to], index) => (
                    <li key={to}>
                      <Link to={to} data-testid={'guide-step-' + (index + 1)} aria-labelledby={'guide-title-' + index}
                        aria-describedby={'guide-detail-' + index}>
                        <span aria-hidden="true" lang="zh-Hans" className="guide-number">{numerals[index]}</span>
                        <span>
                          <strong id={'guide-title-' + index}>{title}</strong>
                          <span id={'guide-detail-' + index}>{detail}</span>
                        </span>
                        <ChevronRight size={19} aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ol>
                <details className="guide-help">
                  <summary>{question}<ChevronDown size={18} aria-hidden="true" /></summary>
                  <p>{answer}</p>
                  <Link to={href}>{action} <ArrowRight size={16} aria-hidden="true" /></Link>
                </details>
              </div>
            )}
          </TabPanel>
        ))}
      </article>
    </PublicLayout>
  );
}
