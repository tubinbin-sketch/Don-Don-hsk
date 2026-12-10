import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  BookOpenCheck,
  Check,
  ChevronDown,
  GraduationCap,
  Layers,
  MessageCircle,
  PenTool,
  PlayCircle,
  Users,
  Video,
  Flame,
} from 'lucide-react';
import { PictureWordCard } from '../home/PictureWordCard';
import { ProgressiveImage } from '../ProgressiveImage';
import { useReveal } from '../../hooks/useReveal';
import { PublicLayout } from '../layout/Layouts';

export interface PublicLandingPageProps {
  onStartLearning: () => void;
  onOpenLogin: () => void;
  isSignedIn?: boolean;
}

const LEARNING_TOOLS = [
  {
    icon: BookOpenCheck,
    title: 'Từ điển và dịch câu',
    description: 'Tra chữ Hán, Pinyin, tiếng Việt hoặc dịch câu Trung – Việt.',
    route: '/tu-dien',
    action: 'Mở từ điển',
  },
  {
    icon: Layers,
    title: 'Flashcard',
    description: 'Lưu từ mới thành bộ thẻ và ôn lại theo lịch.',
    route: '/flashcard',
    action: 'Ôn từ vựng',
  },
  {
    icon: AudioLines,
    title: 'Nghe và đọc theo',
    description: 'Luyện nghe câu mẫu, đọc nhại và học qua video có phụ đề.',
    route: '/shadowing',
    action: 'Mở bài nghe',
  },
  {
    icon: PenTool,
    title: 'Tập viết chữ Hán',
    description: 'Luyện thứ tự nét và viết chữ trong ô tập viết.',
    route: '/viet-chu',
    action: 'Tập viết',
  },
  {
    icon: BookOpen,
    title: 'Bài luyện HSK',
    description: 'Làm bài theo cấp độ và xem lại những câu còn sai.',
    route: '/luyen-tap',
    action: 'Chọn bài luyện',
  },
  {
    icon: PlayCircle,
    title: 'Bài đọc và thơ',
    description: 'Đọc văn, thơ song ngữ có Pinyin và tra từ ngay trong bài.',
    route: '/van-hoc?muc=van-hoc',
    action: 'Xem nội dung',
  },
];

const HSK_LEVELS = [
  { level: 'HSK 1', title: 'Bắt đầu từ đầu', detail: 'Pinyin, thanh điệu và những câu giao tiếp đầu tiên.' },
  { level: 'HSK 2', title: 'Giao tiếp hằng ngày', detail: 'Từ vựng và hội thoại quen thuộc trong cuộc sống.' },
  { level: 'HSK 3', title: 'Mở rộng câu', detail: 'Đọc đoạn ngắn, luyện nghe và diễn đạt ý đầy đủ hơn.' },
  { level: 'HSK 4', title: 'Dùng tiếng Trung tự tin', detail: 'Từ vựng theo chủ đề, ngữ pháp và bài đọc dài hơn.' },
  { level: 'HSK 5', title: 'Đọc và diễn đạt', detail: 'Làm quen văn bản dài, thành ngữ và cách nêu ý kiến.' },
  { level: 'HSK 6', title: 'Nâng cao', detail: 'Luyện đọc hiểu, sắc thái từ và dạng đề nâng cao.' },
];

const FAQ_ITEMS = [
  {
    q: 'Có thể tự học mà chưa đăng ký lớp không?',
    a: 'Có. Bạn có thể dùng từ điển, dịch câu, Flashcard, bài nghe, tập viết và bài luyện HSK. Đăng nhập để lưu tiến độ và dùng các tính năng lớp học.',
  },
  {
    q: 'Trang dịch câu hỗ trợ những gì?',
    a: 'Bạn có thể dịch câu Trung – Việt, nghe phát âm và tra từng từ trong câu để hiểu cách dùng.',
  },
  {
    q: 'Tôi có thể học theo cấp độ HSK không?',
    a: 'Có. Chọn cấp độ phù hợp rồi dùng từ điển, nội dung luyện tập và công cụ ôn từ theo nhu cầu.',
  },
  {
    q: 'Giáo viên có thể tạo lớp không?',
    a: 'Giáo viên đăng nhập để tạo lớp, giao bài và xem bài nộp của học viên.',
  },
];

export function PublicLandingPage({
  onStartLearning,
  onOpenLogin,
  isSignedIn = false,
}: PublicLandingPageProps) {
  useReveal();
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);

  return (
    <PublicLayout
      onStartLearning={onStartLearning}
      onOpenLogin={onOpenLogin}
      isSignedIn={isSignedIn}
      className="public-landing"
    >
      <section className="academy-hero">
        <div className="academy-hero-inner">
          <div className="academy-hero-copy">
            <p className="academy-kicker">Tự học tiếng Trung · HSK 1–6</p>
            <h1>Tiếng Trung,<br /><span>gần hơn mỗi ngày.</span></h1>
            <p className="academy-intro">
              Bắt đầu từ một từ mới, một câu chuyện nhỏ. Cùng DonDon học qua tranh, luyện nghe và tìm nhịp học phù hợp với bạn.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" data-testid="landing-cta-start" onClick={onStartLearning} className="academy-start">
                Vào học ngay <ArrowRight size={17} />
              </button>
              <a href="#hoc-qua-tranh" className="academy-teacher-link">
                Thử học qua tranh <ChevronDown size={16} aria-hidden="true" />
              </a>
            </div>
          </div>
          <figure className="academy-hero-art">
            <div className="public-image-frame">
              <ProgressiveImage src="/illustrations/study-courtyard.webp" alt="Hai người bạn cùng học bên cuốn sách mở trong sân vườn, cạnh chú cừu DonDon và bộ trà xanh trắng." width="1280" height="800" loading="eager" fetchPriority="high" />
            </div>
            <figcaption><span lang="zh-Hans" className="font-hanzi">一起学习</span><span>yìqǐ xuéxí · cùng nhau học</span></figcaption>
          </figure>
        </div>
      </section>

      <section id="hoc-qua-tranh" className="public-picture-section mx-auto max-w-6xl px-4 sm:px-6">
        <div className="public-picture-copy reveal">
          <p className="academy-kicker">Học qua hình ảnh</p>
          <h2>Để mỗi từ mới<br />có một hình dung.</h2>
          <p>Nhìn tranh, nghe cách đọc rồi thử nhớ nghĩa. Một cách nhỏ để làm quen với chữ Hán trước khi dùng từ trong câu.</p>
          <p className="public-picture-hint">Bấm “Xem nghĩa” trên thẻ bên cạnh để thử. Bạn có thể đổi tranh hoặc mở từ điển để học thêm.</p>
          <Link to="/tu-dien" className="public-text-link">Khám phá từ điển <ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
        <div className="reveal" style={{ '--reveal-delay': '80ms' } as React.CSSProperties}>
          <PictureWordCard />
        </div>
      </section>

      <section id="tinh-nang" className="public-section mx-auto max-w-6xl px-4 sm:px-6">
        <div className="public-section-heading reveal">
          <h2>Công cụ học tập</h2>
          <p>Chọn một việc cần học rồi bắt đầu ngay.</p>
        </div>

        <div className="public-tools-grid">
          {LEARNING_TOOLS.map(({ icon: Icon, title, description, route, action }, index) => (
            <article key={title} className="public-tool reveal" style={{ '--reveal-delay': `${(index % 2) * 60}ms` } as React.CSSProperties}>
              <span className="public-tool-icon" aria-hidden="true"><Icon size={19} /></span>
              <h3>{title}</h3>
              <p>{description}</p>
              <Link to={route} className="public-text-link">
                {action}<ArrowRight size={15} aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="public-levels-section">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-14">
          <div className="public-section-heading reveal">
            <h2>Lộ trình HSK 1–6</h2>
            <p>Mỗi cấp độ tập trung vào những nội dung khác nhau.</p>
          </div>
          <ol className="public-levels-grid">
            {HSK_LEVELS.map((step) => (
              <li key={step.level} className="public-level reveal">
                <span>{step.level}</span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-14">
        <div className="public-teacher-block reveal">
          <div className="public-teacher-copy">
            <GraduationCap size={23} aria-hidden="true" />
            <h2>Dành cho giáo viên</h2>
            <p>Tạo lớp học, giao bài và theo dõi bài nộp của học viên trong một nơi.</p>
            <ul className="public-teacher-list">
              <li><Check size={17} aria-hidden="true" /> Tạo lớp và mời học viên bằng mã</li>
              <li><Check size={17} aria-hidden="true" /> Soạn bài và giao bài tập</li>
              <li><Check size={17} aria-hidden="true" /> Xem bài nộp, chấm và gửi nhận xét</li>
            </ul>
            <button type="button" onClick={onOpenLogin} className="public-outline-button">
              Đăng nhập khu vực giáo viên <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
          <div className="public-image-frame">
            <ProgressiveImage src="/illustrations/school_study.webp" alt="Cô giáo hướng dẫn học trò đọc sách bên cửa sổ sáng." width="800" height="500" />
          </div>
        </div>
      </section>

      <section className="public-study-together">
        <div className="public-together-inner mx-auto max-w-6xl px-4 sm:px-6">
          <div className="public-image-frame reveal">
            <ProgressiveImage src="/illustrations/friends_community.webp" alt="Ba người bạn trò chuyện và học cùng nhau tại một quán cà phê nhiều cây xanh." width="800" height="500" />
          </div>
          <div className="public-together-copy reveal">
            <h2>Học cùng bạn bè</h2>
            <p>Tạo phòng học để xem video, trò chuyện và giữ lịch học cùng nhau.</p>
            <Link to="/phong-hoc" className="public-outline-button">
              Vào phòng học <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <ul className="public-study-list">
            <li><Video size={18} aria-hidden="true" /><span><b>Xem chung</b><small>Cùng theo dõi video bài học</small></span></li>
            <li><MessageCircle size={18} aria-hidden="true" /><span><b>Trò chuyện</b><small>Trao đổi trong phòng học</small></span></li>
            <li><Flame size={18} aria-hidden="true" /><span><b>Giữ lịch học</b><small>Điểm danh cùng nhóm</small></span></li>
            <li><Users size={18} aria-hidden="true" /><span><b>Mời bạn bè</b><small>Chia sẻ mã phòng</small></span></li>
            </ul>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-14">
        <div className="public-section-heading reveal">
          <h2>Câu hỏi thường gặp</h2>
        </div>
        <div className="public-faq">
          {FAQ_ITEMS.map((item, index) => {
            const expanded = openFaqIndex === index;
            return (
              <div key={item.q}>
                <button type="button" aria-expanded={expanded} aria-controls={`landing-faq-${index}`} onClick={() => setOpenFaqIndex(expanded ? null : index)}>
                  <span>{item.q}</span>
                  <ChevronDown className={expanded ? 'rotate-180' : ''} size={18} aria-hidden="true" />
                </button>
                {expanded && <p id={`landing-faq-${index}`}>{item.a}</p>}
              </div>
            );
          })}
        </div>
      </section>

      <section className="public-final-cta">
        <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-9 sm:px-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2>Bắt đầu học hôm nay</h2>
            <p>Từ điển, bài nghe, Flashcard và bài luyện HSK đều sẵn sàng.</p>
          </div>
          <button type="button" onClick={onStartLearning} className="academy-start">
            Vào học ngay <ArrowRight size={17} aria-hidden="true" />
          </button>
        </div>
      </section>
    </PublicLayout>
  );
}
