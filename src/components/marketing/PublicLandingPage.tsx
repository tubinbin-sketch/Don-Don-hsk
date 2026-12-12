import React, { useEffect, useState } from 'react';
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
import { PictureWordCard, type PictureWordCardProps } from '../home/PictureWordCard';
import { ProgressiveImage } from '../ProgressiveImage';
import { SheepLogo } from '../brand/SheepLogo';
import { useReveal } from '../../hooks/useReveal';
import { PublicLayout } from '../layout/Layouts';

export interface PublicLandingPageProps extends PictureWordCardProps {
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
    title: 'Văn và thơ song ngữ',
    description: 'Đọc văn, thơ song ngữ có Pinyin và tra từ ngay trong bài.',
    route: '/van-hoc?muc=van-hoc',
    action: 'Đọc văn và thơ',
  },
];

const HSK_LEVELS = [
  { level: 'HSK 1', title: 'Giới thiệu bản thân', detail: 'Nói mình là ai, có gì và đang ở đâu với 是, 有 và 在.' },
  { level: 'HSK 2', title: 'So sánh và kể chuyện', detail: 'So sánh với 比 và kể trải nghiệm đã qua với 过.' },
  { level: 'HSK 3', title: 'Mở rộng câu', detail: 'Dùng 把 và 被 để diễn tả tác động của một hành động.' },
  { level: 'HSK 4', title: 'Nối các ý', detail: 'Nêu thêm ý với 不但…而且… và đặt điều kiện với 只要…就…' },
  { level: 'HSK 5', title: 'Trình bày quan điểm', detail: 'Giải thích nguyên nhân và cân nhắc lựa chọn với 与其…不如…' },
  { level: 'HSK 6', title: 'Diễn đạt sắc thái', detail: 'Nhấn mạnh lập luận với 何况 và nêu hệ quả với 因此.' },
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
  slides, onAddSlides,
}: PublicLandingPageProps) {
  useReveal();
  useEffect(() => {
    if (window.location.hash === '#hoc-qua-tranh') {
      document.getElementById('hoc-qua-tranh')?.scrollIntoView({ behavior: 'instant' });
    }
  }, []);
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
            <h1>Học tiếng Trung<br /><span>qua hình ảnh</span></h1>
            <p className="academy-intro">
              Thử sức với 100 từ qua tranh, nghe câu mẫu và lưu từ để ôn lại. Bạn có thể bắt đầu ngay, không cần đăng nhập.
            </p>
            <div className="academy-actions">
              <a href="#hoc-qua-tranh" className="academy-start">
                Học thử qua tranh <ChevronDown size={17} aria-hidden="true" />
              </a>
              <button type="button" data-testid="landing-cta-start" onClick={onStartLearning} className="public-text-link">
                Vào học ngay <ArrowRight size={17} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
        <picture className="academy-hero-art">
          <source media="(max-width: 760px)" srcSet="/illustrations/riverside-tram-small.webp" />
          <ProgressiveImage src="/illustrations/riverside-tram.webp"
            alt="Cừu DonDon vẫy chào từ chuyến tàu điện đỏ chạy dọc bờ sông qua phố cổ."
            width={1983} height={793} loading="eager" fetchPriority="high"
            fallback={<SheepLogo className="h-28 w-28" />} />
        </picture>
      </section>

      <div id="hoc-qua-tranh" className="public-picture-section reveal mx-auto max-w-6xl px-4 sm:px-6">
        <PictureWordCard showcase slides={slides} onAddSlides={onAddSlides} />
      </div>

      <section id="tinh-nang" className="public-section mx-auto max-w-6xl px-4 sm:px-6">
        <div className="public-section-heading reveal">
          <h2>Công cụ học tập</h2>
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
            <p>Chọn cấp độ để học mẫu câu, nghe ví dụ và tra từ ngay trong bài.</p>
          </div>
          <ol className="public-levels-grid">
            {HSK_LEVELS.map((step, index) => (
              <li key={step.level} className="public-level reveal">
                <Link to={`/van-hoc?hsk=${index + 1}`}>
                  <span>{step.level}</span>
                  <div>
                    <h3>{step.title}</h3>
                    <p>{step.detail}</p>
                  </div>
                  <ArrowRight size={17} aria-hidden="true" />
                </Link>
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
              {isSignedIn ? 'Vào bảng học tập' : 'Đăng nhập khu vực giáo viên'} <ArrowRight size={16} aria-hidden="true" />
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
                <p hidden={!expanded} id={`landing-faq-${index}`}>{item.a}</p>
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
