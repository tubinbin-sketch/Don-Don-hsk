import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  BookOpenCheck,
  Check,
  ChevronDown,
  Flame,
  GraduationCap,
  Layers,
  MessageCircle,
  PenTool,
  PlayCircle,
  Search,
  Users,
  Video,
} from 'lucide-react';
import { PictureWordCard, type PictureWordCardProps } from '../home/PictureWordCard';
import { ProgressiveImage } from '../ProgressiveImage';
import { SheepLogo } from '../brand/SheepLogo';
import { useHeroParallax, usePointerFlashlight } from '../../hooks/usePointerFlashlight';
import { useReveal } from '../../hooks/useReveal';
import { lookupDestination } from '../../utils/lookupIntent';
import { PublicLayout } from '../layout/Layouts';

export interface PublicLandingPageProps extends PictureWordCardProps {
  onStartLearning: () => void;
  onOpenLogin: () => void;
  isSignedIn?: boolean;
}

const QUICK_SEARCH_SUGGESTIONS = [
  { hanzi: '你好', meaning: 'xin chào' },
  { hanzi: '温暖', meaning: 'ấm áp' },
  { hanzi: '咖啡', meaning: 'cà phê' },
  { hanzi: '坚持', meaning: 'kiên trì' },
];

const DAILY_RHYTHM = [
  {
    numeral: '一',
    duration: '5 phút đầu',
    title: 'Nhìn tranh & hiểu gốc chữ',
    detail: 'Gặp từ mới qua hình ảnh đời thực, âm Hán Việt và chiết tự bộ thủ để hiểu rõ nghĩa ngay lần đầu.',
  },
  {
    numeral: '二',
    duration: '5 phút giữa',
    title: 'Nghe chuẩn & luyện đúng nét',
    detail: 'Nghe câu ví dụ, đọc nhại theo video phụ đề song ngữ rồi tập viết tay ngay trong ô 米字格.',
  },
  {
    numeral: '三',
    duration: '5 phút cuối',
    title: 'Ôn thẻ đúng lúc sắp quên',
    detail: 'Thẻ Flashcard tự sắp lịch lặp lại theo trí nhớ của bạn để kiến thức bám sâu mà không quá tải.',
  },
];

const FEATURED_TOOLS = [
  {
    id: 'dictionary',
    icon: BookOpenCheck,
    kicker: 'Tra cứu & dịch câu',
    title: 'Từ điển Hán Việt & dịch câu song ngữ',
    description:
      'Tra bằng chữ Hán, Pinyin hoặc nghĩa tiếng Việt; xem chiết tự bộ thủ, âm Hán Việt, lượng từ, ví dụ có giọng đọc và dịch cả câu.',
    route: '/tu-dien',
    action: 'Mở từ điển',
  },
  {
    id: 'writing',
    icon: PenTool,
    kicker: 'Luyện nét bút thuận',
    title: 'Tập viết chữ Hán trên ô 米字格',
    description:
      'Xem thứ tự từng nét chuẩn, tập tô theo đường dẫn và tự viết kiểm tra ngay trên điện thoại hoặc máy tính bảng.',
    route: '/viet-chu',
    action: 'Tập viết chữ Hán',
  },
] as const;

const COMPACT_TOOLS = [
  {
    icon: Layers,
    title: 'Flashcard lặp lại ngắt quãng',
    description: 'Nhắc ôn đúng nhịp trí nhớ, kèm tranh minh họa, phiên âm và phát âm chuẩn trên từng thẻ.',
    route: '/flashcard',
    action: 'Ôn từ vựng',
  },
  {
    icon: AudioLines,
    title: 'Video song ngữ & Shadowing',
    description: 'Xem video có phụ đề chữ Hán – Pinyin – Việt đồng bộ, bấm từng chữ để tra và luyện đọc nhại.',
    route: '/shadowing',
    action: 'Mở bài nghe',
  },
  {
    icon: BookOpen,
    title: 'Luyện đề & bài tập HSK 1–6',
    description: 'Làm bài luyện theo từng cấp độ, tải đề cá nhân lên làm trực tiếp và xem lại các câu dễ nhầm.',
    route: '/luyen-tap',
    action: 'Chọn bài luyện',
  },
  {
    icon: PlayCircle,
    title: 'Đọc hiểu, văn & thơ song ngữ',
    description: 'Đọc truyện ngắn theo cấp độ và thơ Đường có Pinyin, chạm bất kỳ chữ nào để xem nghĩa ngay.',
    route: '/van-hoc?muc=van-hoc',
    action: 'Đọc văn và thơ',
  },
];

const HSK_LEVELS = [
  {
    level: 'HSK 1',
    hanzi: '一级',
    target: 'Nhập môn · ~500 từ',
    title: 'Chào hỏi & giới thiệu',
    detail: 'Nói mình là ai, có gì và đang ở đâu với 是, 有 và 在.',
  },
  {
    level: 'HSK 2',
    hanzi: '二级',
    target: 'Sơ cấp · ~1.270 từ',
    title: 'So sánh & kể trải nghiệm',
    detail: 'Giao tiếp sinh hoạt hằng ngày, so sánh với 比 và kể việc đã qua với 过.',
  },
  {
    level: 'HSK 3',
    hanzi: '三级',
    target: 'Sơ trung · ~2.245 từ',
    title: 'Mở rộng cấu trúc câu',
    detail: 'Dùng câu chữ 把, 被 để diễn đạt tác động và kết quả hành động.',
  },
  {
    level: 'HSK 4',
    hanzi: '四级',
    target: 'Trung cấp · ~3.245 từ',
    title: 'Nối ý & lập luận mạch lạc',
    detail: 'Trình bày điều kiện và tăng tiến với 不但…而且… và 只要…就…',
  },
  {
    level: 'HSK 5',
    hanzi: '五级',
    target: 'Trung cao · ~4.316 từ',
    title: 'Thảo luận & nêu quan điểm',
    detail: 'Đọc báo, xem phim và cân nhắc lựa chọn với 与其…不如…',
  },
  {
    level: 'HSK 6',
    hanzi: '六级',
    target: 'Cao cấp · ~5.456 từ',
    title: 'Diễn đạt sắc thái tự nhiên',
    detail: 'Nhấn mạnh lập luận với 何况, nêu hệ quả với 因此 và dùng thành ngữ.',
  },
];

const FAQ_ITEMS = [
  {
    q: 'Có mất phí hay bắt buộc phải tạo tài khoản không?',
    a: 'Bạn có thể học thử qua tranh, tra từ điển, dịch câu, tập viết chữ Hán, ôn Flashcard và luyện nghe ngay mà không cần đăng nhập. Đăng nhập giúp đồng bộ tiến độ giữa các thiết bị và tham gia lớp học.',
  },
  {
    q: 'Nội dung bám theo chuẩn HSK 2.0 hay HSK 3.0?',
    a: 'Kho từ vựng, bộ đề và lộ trình trên DonDon HSK được chuẩn hóa theo khung HSK 1–6 (cập nhật theo HSK 3.0), đồng thời tương thích tốt với giáo trình Hán ngữ và HSK tiêu chuẩn.',
  },
  {
    q: 'Có dùng được trên điện thoại hoặc khi không có mạng không?',
    a: 'Có. Bạn có thể thêm DonDon HSK ra màn hình chính ngay từ trình duyệt điện thoại để mở nhanh, tra từ điển và ôn Flashcard ngay cả khi mạng yếu hoặc ngoại tuyến.',
  },
  {
    q: 'Trang từ điển và dịch câu hỗ trợ những gì?',
    a: 'Bạn có thể tra bằng chữ Hán, Pinyin hoặc nghĩa tiếng Việt; xem âm Hán Việt, phân tách bộ thủ, câu ví dụ có phát âm và dịch cả đoạn câu Trung – Việt.',
  },
  {
    q: 'Giáo viên có thể tạo lớp và giao bài không?',
    a: 'Có. Giáo viên đăng nhập để tạo lớp, mời học viên bằng mã lớp, soạn bài giảng, giao bài tập từ ngân hàng HSK hoặc đề riêng và xem bài nộp, chấm điểm, gửi nhận xét tập trung tại một nơi.',
  },
];

export function PublicLandingPage({
  onStartLearning,
  onOpenLogin,
  isSignedIn = false,
  slides,
  onAddSlides,
}: PublicLandingPageProps) {
  const navigate = useNavigate();
  const [quickQuery, setQuickQuery] = useState('');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  useReveal();
  usePointerFlashlight();
  useHeroParallax();

  useEffect(() => {
    if (window.location.hash === '#hoc-qua-tranh') {
      document.getElementById('hoc-qua-tranh')?.scrollIntoView({ behavior: 'instant' });
    }
  }, []);

  const handleQuickSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const { path, state } = lookupDestination(quickQuery);
    navigate(path, { state });
  };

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
            <p className="academy-eyebrow">
              <span lang="zh-Hans" className="font-hanzi">汉萌羊</span>
              <span aria-hidden="true">·</span>
              <span>Tự học HSK 1–6 · Không cần đăng nhập</span>
            </p>
            <h1>
              Học tiếng Trung
              <span>nhớ lâu hơn nhờ hình ảnh &amp; ngữ cảnh</span>
            </h1>
            <p className="academy-intro">
              Nhìn tranh nhớ từ, tra từ điển kèm chiết tự và âm Hán Việt, luyện nét chữ{' '}
              <span className="whitespace-nowrap font-hanzi" lang="zh-Hans">米字格</span> và nghe đọc theo video song ngữ. Mở ra là học được ngay.
            </p>

            <form
              onSubmit={handleQuickSearch}
              className="academy-quick-search"
              data-flashlight
              role="search"
              aria-label="Tra cứu và dịch nhanh"
            >
              <span className="fl-overlay" aria-hidden="true" />
              <Search size={17} aria-hidden="true" className="academy-quick-search-icon" />
              <input
                type="search"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Từ, câu hoặc link video…"
                title="Tra chữ Hán, pinyin, dịch câu hoặc dán link video"
                aria-label="Nhập từ, câu hoặc liên kết video"
              />
              <button type="submit">Tra cứu</button>
            </form>

            <div className="academy-quick-chips" aria-label="Từ gợi ý tra nhanh">
              <span>Thử ngay:</span>
              {QUICK_SEARCH_SUGGESTIONS.map((item, idx) => (
                <React.Fragment key={item.hanzi}>
                  {idx > 0 && <span className="academy-quick-sep" aria-hidden="true">·</span>}
                  <Link
                    to={`/tu-dien?q=${encodeURIComponent(item.hanzi)}`}
                    className="academy-quick-chip"
                  >
                    <strong lang="zh-Hans" className="font-hanzi">{item.hanzi}</strong>
                    <span>{item.meaning}</span>
                  </Link>
                </React.Fragment>
              ))}
            </div>

            <div className="academy-actions">
              <button
                type="button"
                data-testid="landing-cta-start"
                onClick={onStartLearning}
                className="academy-start"
              >
                Vào học ngay <ArrowRight size={17} aria-hidden="true" />
              </button>
              <a href="#hoc-qua-tranh" className="public-text-link">
                Học thử qua tranh <ChevronDown size={17} aria-hidden="true" />
              </a>
            </div>

            <ul className="academy-proof" aria-label="Điểm nổi bật">
              <li>
                <strong>HSK 1–6</strong>
                <span>lộ trình rõ từng cấp</span>
              </li>
              <li>
                <strong>5.400+</strong>
                <span>từ vựng kèm âm Hán Việt</span>
              </li>
              <li>
                <strong>Ngoại tuyến</strong>
                <span>tra từ &amp; ôn thẻ mọi lúc</span>
              </li>
            </ul>
          </div>
        </div>
        <picture className="academy-hero-art">
          <source media="(max-width: 760px)" srcSet="/illustrations/riverside-tram-small.webp" />
          <ProgressiveImage
            src="/illustrations/riverside-tram.webp"
            alt="Cừu DonDon vẫy chào từ chuyến tàu điện đỏ chạy dọc bờ sông qua phố cổ."
            width={1983}
            height={793}
            loading="eager"
            fetchPriority="high"
            fallback={<SheepLogo className="h-28 w-28" />}
          />
        </picture>
      </section>

      <div id="hoc-qua-tranh" className="public-picture-section reveal mx-auto max-w-6xl px-4 sm:px-6">
        <PictureWordCard showcase slides={slides} onAddSlides={onAddSlides} />
      </div>

      <section className="public-rhythm-section" aria-labelledby="rhythm-heading">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
          <div className="public-section-heading public-section-heading--split reveal">
            <div>
              <p className="public-kicker">
                <span lang="zh-Hans" className="font-hanzi">每日一刻钟</span>
                <span aria-hidden="true">·</span>
                <span>Nhịp học nhẹ nhàng</span>
              </p>
              <h2 id="rhythm-heading">15 phút mỗi ngày để tiếng Trung thấm tự nhiên</h2>
            </div>
            <p>
              Không cần ghi chép rời rạc trên nhiều ứng dụng. Mỗi buổi học gói gọn trong ba chặng rõ ràng từ nhìn, nghe đến viết và ôn lại.
            </p>
          </div>

          <ol className="public-rhythm-grid">
            {DAILY_RHYTHM.map((step) => (
              <li key={step.numeral} className="public-rhythm-step reveal">
                <div className="public-rhythm-head">
                  <span lang="zh-Hans" className="public-rhythm-seal font-hanzi" aria-hidden="true">
                    {step.numeral}
                  </span>
                  <span className="public-rhythm-duration">{step.duration}</span>
                </div>
                <h3>{step.title}</h3>
                <p>{step.detail}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="tinh-nang" className="public-section mx-auto max-w-6xl px-4 sm:px-6">
        <div className="public-section-heading reveal">
          <p className="public-kicker">
            <span lang="zh-Hans" className="font-hanzi">学习工具</span>
            <span aria-hidden="true">·</span>
            <span>Không gian tự học</span>
          </p>
          <h2>Trọn bộ công cụ tự học HSK 1–6</h2>
          <p>Kết hợp tra từ, nhớ hình, luyện viết tay, nghe nói và làm đề trong cùng một không gian gọn nhẹ.</p>
        </div>

        <div className="public-bento-featured">
          {FEATURED_TOOLS.map(({ id, icon: Icon, kicker, title, description, route, action }) => (
            <article key={id} className="public-bento-hero depth-card reveal" data-flashlight>
              <span className="fl-overlay" aria-hidden="true" />
              <div className="public-bento-copy">
                <span className="public-bento-kicker">
                  <Icon size={15} aria-hidden="true" />
                  {kicker}
                </span>
                <h3>{title}</h3>
                <p>{description}</p>
                <Link to={route} className="public-text-link">
                  {action}
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
              {id === 'dictionary' ? (
                <div className="public-specimen public-specimen--dict" aria-hidden="true">
                  <div className="public-specimen-word">
                    <span lang="zh-Hans" className="font-hanzi">学习</span>
                    <span>xuéxí</span>
                  </div>
                  <div className="public-specimen-meta">Hán Việt: HỌC TẬP · HSK 1</div>
                  <p className="public-specimen-example" lang="zh-Hans">
                    我每天学习中文。
                  </p>
                  <p className="public-specimen-meaning">Mỗi ngày tôi đều học tiếng Trung.</p>
                </div>
              ) : (
                <div className="public-specimen public-specimen--mizige" aria-hidden="true">
                  <div className="public-mizige-box">
                    <span lang="zh-Hans" className="font-hanzi">永</span>
                  </div>
                  <div className="public-mizige-caption">
                    <span>5 nét cơ bản</span>
                    <span>Bộ 水 · Thủy</span>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>

        <div className="public-tools-grid">
          {COMPACT_TOOLS.map(({ icon: Icon, title, description, route, action }, index) => (
            <article
              key={title}
              className="public-tool depth-card reveal"
              data-flashlight
              style={{ '--reveal-delay': `${(index % 2) * 60}ms` } as React.CSSProperties}
            >
              <span className="fl-overlay" aria-hidden="true" />
              <span className="public-tool-icon" aria-hidden="true">
                <Icon size={19} />
              </span>
              <h3>{title}</h3>
              <p>{description}</p>
              <Link to={route} className="public-text-link">
                {action}
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="public-levels-section">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <div className="public-section-heading reveal">
            <p className="public-kicker">
              <span lang="zh-Hans" className="font-hanzi">六级路径</span>
              <span aria-hidden="true">·</span>
              <span>Từ nhập môn đến thành thạo</span>
            </p>
            <h2>Lộ trình HSK 1–6 rõ ràng</h2>
            <p>Chọn đúng cấp độ hiện tại để học mẫu câu trọng tâm, nghe phát âm chuẩn và tra từ ngay trong bài.</p>
          </div>
          <ol className="public-levels-grid">
            {HSK_LEVELS.map((step, index) => (
              <li key={step.level} className="public-level depth-card reveal" data-flashlight>
                <span className="fl-overlay" aria-hidden="true" />
                <Link to={`/van-hoc?hsk=${index + 1}`}>
                  <div className="public-level-badge">
                    <span>{step.level}</span>
                    <small lang="zh-Hans" className="font-hanzi" aria-hidden="true">
                      {step.hanzi}
                    </small>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="public-level-meta tabular-nums">{step.target}</div>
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

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
        <div className="public-teacher-block reveal">
          <div className="public-teacher-copy">
            <p className="public-kicker">
              <GraduationCap size={16} aria-hidden="true" />
              <span>Không gian giảng dạy</span>
            </p>
            <h2>Dành cho giáo viên &amp; lớp học</h2>
            <p>Tạo lớp học, giao bài và theo dõi tiến độ từng học viên trong một bảng điều khiển gọn gàng, rõ ràng.</p>
            <ul className="public-teacher-list">
              <li>
                <Check size={17} aria-hidden="true" /> Tạo lớp và mời học viên tham gia bằng mã mời ngắn gọn
              </li>
              <li>
                <Check size={17} aria-hidden="true" /> Soạn bài giảng, chia sẻ bộ từ vựng và giao bài tập theo trình độ
              </li>
              <li>
                <Check size={17} aria-hidden="true" /> Xem bài nộp, chấm điểm, sửa câu và gửi nhận xét trực tiếp
              </li>
            </ul>
            <button
              type="button"
              onClick={isSignedIn ? onStartLearning : onOpenLogin}
              className="public-outline-button"
            >
              {isSignedIn ? 'Vào bảng học tập' : 'Đăng nhập khu vực giáo viên'}{' '}
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
          <div className="public-image-frame depth-frame reveal" data-flashlight>
            <span className="fl-overlay" aria-hidden="true" />
            <ProgressiveImage
              src="/illustrations/school_study.webp"
              alt="Cô giáo hướng dẫn học trò đọc sách bên cửa sổ sáng."
              width="800"
              height="500"
            />
          </div>
        </div>
      </section>

      <section className="public-study-together">
        <div className="public-together-inner mx-auto max-w-6xl px-4 sm:px-6">
          <div className="public-image-frame depth-frame reveal" data-flashlight>
            <span className="fl-overlay" aria-hidden="true" />
            <ProgressiveImage
              src="/illustrations/friends_community.webp"
              alt="Ba người bạn trò chuyện và học cùng nhau tại một quán cà phê nhiều cây xanh."
              width="800"
              height="500"
            />
          </div>
          <div className="public-together-copy reveal">
            <p className="public-kicker">
              <Users size={16} aria-hidden="true" />
              <span>Học có bạn đồng hành</span>
            </p>
            <h2>Học cùng bạn bè</h2>
            <p>Tạo phòng học chung để cùng xem video bài giảng, trao đổi từ vựng và duy trì chuỗi ngày học đều đặn.</p>
            <ul className="public-study-list">
              <li>
                <Video size={18} aria-hidden="true" />
                <span>
                  <b>Xem chung</b>
                  <small>Cùng theo dõi video bài học</small>
                </span>
              </li>
              <li>
                <MessageCircle size={18} aria-hidden="true" />
                <span>
                  <b>Trò chuyện</b>
                  <small>Trao đổi ngay trong phòng học</small>
                </span>
              </li>
              <li>
                <Flame size={18} aria-hidden="true" />
                <span>
                  <b>Giữ lịch học</b>
                  <small>Điểm danh duy trì chuỗi cùng nhóm</small>
                </span>
              </li>
              <li>
                <Users size={18} aria-hidden="true" />
                <span>
                  <b>Mời bạn bè</b>
                  <small>Chia sẻ mã phòng chỉ với 1 chạm</small>
                </span>
              </li>
            </ul>
            <Link to="/phong-hoc" className="public-outline-button">
              Vào phòng học <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-14 sm:px-6 sm:py-16">
        <div className="public-section-heading reveal">
          <p className="public-kicker">
            <span lang="zh-Hans" className="font-hanzi">常见问答</span>
            <span aria-hidden="true">·</span>
            <span>Giải đáp nhanh</span>
          </p>
          <h2>Câu hỏi thường gặp</h2>
        </div>
        <div className="public-faq">
          {FAQ_ITEMS.map((item, index) => {
            const expanded = openFaqIndex === index;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={`landing-faq-${index}`}
                  onClick={() => setOpenFaqIndex(expanded ? null : index)}
                >
                  <span>{item.q}</span>
                  <ChevronDown className={expanded ? 'rotate-180' : ''} size={18} aria-hidden="true" />
                </button>
                <p hidden={!expanded} id={`landing-faq-${index}`}>
                  {item.a}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-14 sm:px-6 sm:pb-16">
        <div className="public-final-cta">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-xl">
              <p className="public-kicker">
                <span lang="zh-Hans" className="font-hanzi">开始学习</span>
                <span aria-hidden="true">·</span>
                <span>Mở web là học ngay</span>
              </p>
              <h2>Bắt đầu buổi học tiếng Trung đầu tiên hôm nay</h2>
              <p>Từ điển HSK 1–6, luyện viết 米字格, Flashcard và video song ngữ đều sẵn sàng miễn phí.</p>
            </div>
            <div className="public-final-actions">
              <button type="button" onClick={onStartLearning} className="academy-start">
                Vào học ngay <ArrowRight size={17} aria-hidden="true" />
              </button>
              {isSignedIn ? (
                <Link to="/tu-dien" className="public-outline-button">
                  Mở từ điển
                </Link>
              ) : (
                <button type="button" onClick={onOpenLogin} className="public-outline-button">
                  Đăng nhập lưu tiến độ
                </button>
              )}
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
