import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Flame,
  MessageCircle,
  Users,
  Video,
  AudioLines,
  BookOpen,
  BookOpenCheck,
  Brain,
  CheckCircle2,
  ChevronDown,
  GraduationCap,
  Layers,
  PenTool,
  PlayCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { PublicLayout } from '../layout/Layouts';
import { PandaMascot } from '../brand/PandaMascot';
import type { SkillKey } from '../brand/skillAccent';
import { useReveal } from '../../hooks/useReveal';

export interface PublicLandingPageProps {
  onStartLearning: () => void;
  onOpenLogin: () => void;
  isSignedIn?: boolean;
}

/**
 * Cờ tính năng Đánh giá học viên:
 * Chỉ bật khi hệ thống đã có nhận xét thực tế được người dùng đồng ý công khai.
 * Tuyệt đối không hiển thị testimonial giả lập.
 */
const TESTIMONIALS_ENABLED = false;

const LEARNING_EXPERIENCE_ITEMS = [
  {
    code: '01',
    skill: 'vocab' as SkillKey,
    hanzi: '记',
    title: 'Từ vựng & Flashcard SRS',
    description:
      'Ghi nhớ từ vựng HSK 1–6 theo thuật toán lặp lại ngắt quãng SM-2, tự động gom từ hay nhầm vào sổ lỗi để ôn đúng thời điểm.',
    route: '/flashcard',
    cta: 'Mở Flashcard',
    icon: Layers,
    spanTwo: true,
  },
  {
    code: '02',
    skill: 'write' as SkillKey,
    hanzi: '写',
    title: 'Luyện viết chữ Hán 米字格',
    description:
      'Tập viết đúng thứ tự nét trên lưới ô chữ 米字格 tương tác, xem phân tách bộ thủ và cấu trúc Hán tự.',
    route: '/viet-chu',
    cta: 'Luyện viết nét',
    icon: PenTool,
    spanTwo: false,
  },
  {
    code: '03',
    skill: 'listen' as SkillKey,
    hanzi: '听',
    title: 'Nghe, Nói & Shadowing',
    description:
      'Luyện nghe hiểu và đọc đuổi từng câu theo cấp độ HSK, điều chỉnh tốc độ giọng đọc và tra từ ngay trong ngữ cảnh.',
    route: '/shadowing',
    cta: 'Mở Shadowing',
    icon: AudioLines,
    spanTwo: false,
  },
  {
    code: '04',
    skill: 'read' as SkillKey,
    hanzi: '读',
    title: 'Đọc hiểu, Video & Văn học Trung Hoa',
    description:
      'Học qua bài đọc phân cấp, video tiếng Trung có phụ đề song ngữ, thơ Đường và thành ngữ kinh điển kèm giải thích văn hóa.',
    route: '/shadowing?che-do=video',
    cta: 'Khám phá bài học',
    icon: PlayCircle,
    spanTwo: true,
  },
  {
    code: '05',
    skill: 'grammar' as SkillKey,
    hanzi: '典',
    title: 'Từ điển HSK & Ngữ pháp thực hành',
    description:
      'Tra cứu nhanh theo chữ Hán, Pinyin hoặc tiếng Việt, luyện ghép câu ngữ pháp và bộ đề mô phỏng HSK 1–6.',
    route: '/tu-dien',
    cta: 'Tra từ điển HSK',
    icon: BookOpenCheck,
    spanTwo: false,
  },
  {
    code: '06',
    skill: 'exam' as SkillKey,
    hanzi: '考',
    title: 'Luyện đề HSK 1–6 có hệ thống',
    description:
      'Tách riêng từng kỹ năng Nghe – Đọc – Viết và hỗ trợ lưu bộ đề cá nhân để ôn tập sát kỳ thi thực tế.',
    route: '/luyen-tap',
    cta: 'Vào kho luyện đề',
    icon: BookOpen,
    spanTwo: false,
  },
];

const HSK_PATH_LEVELS = [
  {
    level: 'HSK 1',
    hanzi: '入门',
    band: 'Sơ cấp nền tảng',
    focus: 'Phát âm Pinyin, 4 thanh điệu, từ vựng giao tiếp cơ bản và quy tắc bút thuận.',
  },
  {
    level: 'HSK 2',
    hanzi: '基础',
    band: 'Giao tiếp hằng ngày',
    focus: 'Cấu trúc câu thường nhật, hội thoại mua sắm – học tập – đi lại và luyện nghe ngắn.',
  },
  {
    level: 'HSK 3',
    hanzi: '初级',
    band: 'Sơ trung cấp',
    focus: 'Câu chữ 把/被, bổ ngữ kết quả, đọc hiểu đoạn văn ngắn và luyện Shadowing trôi chảy.',
  },
  {
    level: 'HSK 4',
    hanzi: '中级',
    band: 'Trung cấp thực dụng',
    focus: 'Liên từ phức hợp, viết đoạn văn ngắn, phân biệt từ đồng nghĩa và đọc báo đơn giản.',
  },
  {
    level: 'HSK 5',
    hanzi: '中高级',
    band: 'Trung cao cấp',
    focus: 'Đọc văn bản dài, thành ngữ (成语), trình bày quan điểm và làm đề thi chuẩn áp lực thời gian.',
  },
  {
    level: 'HSK 6',
    hanzi: '高级',
    band: 'Nâng cao & Học thuật',
    focus: 'Tổng hợp văn bản, sắc thái ngữ nghĩa tinh tế, văn học Trung Hoa và chuẩn bị lộ trình HSK 3.0.',
  },
];

const HERO_FLOATERS: { hanzi: string; skill: SkillKey; pos: string; tilt: string; dur: string; delay: string }[] = [
  { hanzi: '听', skill: 'listen', pos: '-left-4 top-10', tilt: '-6deg', dur: '6s', delay: '0s' },
  { hanzi: '说', skill: 'grammar', pos: '-right-3 top-24', tilt: '5deg', dur: '7s', delay: '-2s' },
  { hanzi: '读', skill: 'read', pos: '-left-6 bottom-16', tilt: '4deg', dur: '6.5s', delay: '-1s' },
  { hanzi: '写', skill: 'write', pos: '-right-5 -bottom-3', tilt: '-5deg', dur: '7.5s', delay: '-3s' },
];

const HERO_PLAN = [
  { title: 'Ôn Flashcard SRS', sub: 'Lặp lại ngắt quãng từ sắp quên', mins: '8 phút', skill: 'vocab' as SkillKey, icon: Layers, meter: '72%' },
  { title: 'Luyện viết chữ 学 · 习', sub: 'Kiểm tra đúng thứ tự nét trên ô 米字格', mins: '5 phút', skill: 'write' as SkillKey, icon: PenTool, meter: '45%' },
  { title: 'Nghe & Shadowing hội thoại', sub: 'Tăng phản xạ nghe hiểu câu bản xứ', mins: '7 phút', skill: 'listen' as SkillKey, icon: AudioLines, meter: '30%' },
];

const LEVEL_SKILLS: SkillKey[] = ['vocab', 'listen', 'read', 'write', 'grammar', 'exam'];

const FAQ_ITEMS = [
  {
    q: 'Tôi có thể bắt đầu học miễn phí trên DonDon HSK mà chưa cần đăng ký lớp học không?',
    a: 'Có. Bạn có thể tự học ngay lập tức với từ điển HSK 1–6, Flashcard SRS, luyện viết chữ Hán 米字格, Shadowing và luyện đề. Khi muốn đồng bộ đa thiết bị hoặc vào lớp học của giáo viên, bạn chỉ cần đăng nhập.',
  },
  {
    q: 'Trợ giảng AI 墩墩 hỗ trợ những gì và có thay thế giáo viên không?',
    a: 'Trợ giảng AI 墩墩 giúp giải thích từ vựng theo ngữ cảnh, gợi ý collocation bản xứ, chữa bài viết và chấm nháp câu tự luận trong bài tập. Với lớp học, giáo viên luôn là người kiểm duyệt và quyết định điểm số cuối cùng.',
  },
  {
    q: 'Tính năng luyện nói AI hiện tại hoạt động như thế nào?',
    a: 'Hệ thống hỗ trợ nghe câu mẫu, đọc đuổi Shadowing và nhận diện nội dung lời nói qua trình duyệt. Hiện tại nền tảng chưa chấm điểm âm học chuyên sâu từng thanh điệu và luôn thông báo rõ giới hạn này cho người học.',
  },
  {
    q: 'Giáo viên dùng DonDon HSK để quản lý lớp học như thế nào?',
    a: 'Giáo viên đã được cấp quyền có thể tạo lớp học kèm mã tham gia, soạn slide từ vựng, giao bài tập trắc nghiệm lẫn tự luận, dùng AI hỗ trợ chấm nháp có niêm phong bảo mật và duyệt điểm trước khi trả kết quả cho học viên.',
  },
  {
    q: 'Dữ liệu học tập của tôi có được bảo vệ và xuất ra được không?',
    a: 'Có. Bạn có thể xuất toàn bộ tiến độ học tập dưới dạng tệp JSON hoặc đặt lại dữ liệu cục bộ ngay trong trang Cài đặt, đồng thời áp dụng quy định bảo vệ dữ liệu minh bạch trong Chính sách quyền riêng tư.',
  },
];

export function PublicLandingPage({
  onStartLearning,
  onOpenLogin,
  isSignedIn = false,
}: PublicLandingPageProps) {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  useReveal();

  return (
    <PublicLayout
      onStartLearning={onStartLearning}
      onOpenLogin={onOpenLogin}
      isSignedIn={isSignedIn}
    >
      {/* 1. HERO SECTION */}
      <section className="landing-hero relative overflow-hidden border-b border-border bg-surface">
        <span aria-hidden="true" lang="zh-CN" className="cn-watermark -right-10 -top-6 text-[22rem] hidden lg:block">学</span>
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:py-20">
          <div className="relative space-y-6 lg:col-span-7">
            <p className="cn-eyebrow">
              <span lang="zh-CN">汉语水平考试</span>
              <span aria-hidden="true">·</span>
              <span>HSK 1–6 cho học sinh &amp; giáo viên</span>
            </p>

            <div className="space-y-2">
              <p lang="zh-CN" className="font-hanzi text-2xl font-bold tracking-[0.2em] text-primary-text sm:text-3xl">
                学而时习之，不亦说乎
              </p>
              <p className="text-xs italic text-ink-subtle">
                Xué ér shí xí zhī, bù yì yuè hū — Học rồi thường xuyên ôn luyện, chẳng phải vui sao? (《论语》)
              </p>
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-5xl leading-[1.12]">
              Học tiếng Trung mỗi ngày —{' '}
              <span className="skill-gradient-text">từ chữ Hán đầu tiên</span> đến chứng chỉ HSK.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg">
              Một nơi cho cả lớp: học sinh luyện 词汇 · 听说 · 读写 · 考试 với Flashcard SRS, ô 米字格,
              Shadowing và trợ giảng AI 墩墩; giáo viên soạn bài, giao bài và chấm điểm ngay trên cùng nền tảng.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                data-testid="landing-cta-start"
                onClick={onStartLearning}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-primary px-6 text-base font-bold text-on-primary hover:bg-primary-hover transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>开始学习 · Bắt đầu học miễn phí</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>

              <a
                href="#tinh-nang"
                className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-border-strong bg-surface px-5 text-base font-semibold text-ink hover:bg-surface-2 transition-colors whitespace-nowrap"
              >
                Khám phá tính năng
              </a>

              <button
                type="button"
                onClick={onOpenLogin}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-4 text-base font-semibold text-primary-text hover:bg-primary-soft transition-colors cursor-pointer whitespace-nowrap"
              >
                <GraduationCap className="h-4 w-4" aria-hidden="true" />
                <span>Tôi là giáo viên</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 text-xs font-medium text-ink-muted">
              <span>Lộ trình HSK 1–6 sẵn sàng mở rộng HSK 3.0</span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span>Chữ Hán · Pinyin · Nghĩa Việt song song</span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span>Cài đặt PWA dùng mượt trên điện thoại</span>
            </div>
          </div>

          {/* Product Preview Card — grounded in real DonDon HSK UI */}
          <div className="relative lg:col-span-5">
            {HERO_FLOATERS.map((f) => (
              <span
                key={f.hanzi}
                aria-hidden="true"
                lang="zh-CN"
                data-skill={f.skill}
                className={`skill-chip skill-float absolute z-10 hidden h-12 w-12 font-hanzi text-2xl font-bold shadow-(--ds-shadow-card) ring-2 ring-surface sm:grid ${f.pos}`}
                style={{ '--tilt': f.tilt, '--float-dur': f.dur, '--float-delay': f.delay } as React.CSSProperties}
              >
                {f.hanzi}
              </span>
            ))}
            <div className="relative rounded-3xl border border-border bg-canvas p-5 sm:p-6 shadow-(--ds-shadow-card)">
              <div className="flex items-center justify-between gap-3 border-b border-border pb-4">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-10 w-10 place-items-center rounded-2xl bg-tint-violet" aria-hidden="true">
                    <PandaMascot className="h-8 w-8" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-ink">
                      <span lang="zh-CN" className="font-hanzi text-primary-text">今日计划</span> · Kế hoạch hôm nay
                    </p>
                    <p className="text-xs text-ink-muted">Mục tiêu HSK 2 · 20 phút/ngày</p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-primary-text tabular-nums">
                  3 chặng ngắn
                </span>
              </div>

              <div className="mt-4 space-y-2.5">
                {HERO_PLAN.map((row) => {
                  const RowIcon = row.icon;
                  return (
                    <div
                      key={row.title}
                      data-skill={row.skill}
                      className="reveal rounded-2xl border border-border bg-surface p-3.5"
                    >
                      <div className="flex items-center gap-3">
                        <span className="skill-chip h-9 w-9 shrink-0 !rounded-xl" aria-hidden="true">
                          <RowIcon className="h-[18px] w-[18px]" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-ink">{row.title}</p>
                          <p className="text-xs text-ink-muted">{row.sub}</p>
                        </div>
                        <span className="skill-text text-xs font-semibold tabular-nums whitespace-nowrap">{row.mins}</span>
                      </div>
                      <div className="skill-meter mt-2.5" aria-hidden="true">
                        <span style={{ '--meter': row.meter } as React.CSSProperties} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex items-center justify-between rounded-2xl bg-primary-soft/70 px-4 py-3 text-xs font-semibold text-primary-text">
                <span>Trợ giảng AI 墩墩 sẵn sàng giải đáp ngữ pháp</span>
                <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. LEARNING EXPERIENCE — Asymmetric Bento Grid */}
      <section id="tinh-nang" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="max-w-2xl space-y-2">
          <p className="cn-eyebrow">
            <span lang="zh-CN">四项技能</span>
            <span aria-hidden="true">·</span>
            <span>Nghe – Nói – Đọc – Viết</span>
          </p>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            Mọi kỹ năng tiếng Trung được kết nối thành một mạch học liền mạch
          </h2>
          <p className="text-sm sm:text-base text-ink-muted">
            Tra một từ mới trong từ điển, thêm ngay vào bộ thẻ Flashcard, tập viết nét trên ô 米字格 và
            luyện nghe câu ví dụ mà không cần chuyển qua nhiều công cụ rời rạc.
          </p>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {LEARNING_EXPERIENCE_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <article
                key={item.code}
                data-skill={item.skill}
                style={{ '--reveal-delay': `${idx * 70}ms` } as React.CSSProperties}
                className={`skill-card reveal overflow-hidden flex flex-col justify-between rounded-2xl border border-border bg-surface p-6 ${
                  item.spanTwo ? 'md:col-span-2' : 'md:col-span-1'
                }`}
              >
                <span aria-hidden="true" lang="zh-CN" className="cn-watermark -right-3 -bottom-6 text-[9rem]">{item.hanzi}</span>
                <div className="relative">
                  <div className="flex items-center justify-between gap-2">
                    <span lang="zh-CN" className="skill-chip skill-card-icon h-11 w-11 font-hanzi text-xl font-bold">{item.hanzi}</span>
                    <span className="skill-chip h-9 w-9 !rounded-full" aria-hidden="true">
                      <Icon className="h-[18px] w-[18px]" />
                    </span>
                  </div>
                  <h3 className="mt-3 text-lg font-bold text-ink">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                    {item.description}
                  </p>
                </div>

                <div className="relative mt-5">
                  <Link
                    to={item.route}
                    className="skill-text group inline-flex items-center gap-1.5 text-sm font-semibold hover:underline"
                  >
                    <span>{item.cta}</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3. AI LEARNING SECTION — Transparent & Honest */}
      <section className="border-y border-border bg-surface">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 sm:px-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <p className="cn-eyebrow">
              <span lang="zh-CN">墩墩老师</span>
              <span aria-hidden="true">·</span>
              <span>AI thực dụng, minh bạch</span>
            </p>
            <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
              Trợ giảng AI 墩墩 hỗ trợ đúng việc học, không hứa hẹn quá khả năng
            </h2>
            <p className="text-sm sm:text-base leading-relaxed text-ink-muted">
              Toàn bộ yêu cầu AI đều chạy qua máy chủ bảo vệ hạn mức, lọc dữ liệu an toàn và ưu tiên
              độ chính xác sư phạm tiếng Trung cho người Việt.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
            <div data-skill="vocab" className="skill-card reveal overflow-hidden rounded-2xl border border-border bg-canvas p-5">
              <span aria-hidden="true" lang="zh-CN" className="cn-watermark -right-2 -bottom-4 text-[6rem]">师</span>
              <span className="skill-chip skill-card-icon relative h-10 w-10" aria-hidden="true"><Brain className="h-5 w-5" /></span>
              <h3 className="relative mt-3 text-base font-bold text-ink">Gia sư Hán ngữ theo trình độ</h3>
              <p className="relative mt-1.5 text-sm text-ink-muted">
                Giải thích bản chất từ vựng, cụm collocation bản xứ, phân biệt từ dễ nhầm và trả lời ngắn gọn bằng tiếng Việt.
              </p>
            </div>

            <div data-skill="write" className="skill-card reveal overflow-hidden rounded-2xl border border-border bg-canvas p-5">
              <span aria-hidden="true" lang="zh-CN" className="cn-watermark -right-2 -bottom-4 text-[6rem]">改</span>
              <span className="skill-chip skill-card-icon relative h-10 w-10" aria-hidden="true"><PenTool className="h-5 w-5" /></span>
              <h3 className="relative mt-3 text-base font-bold text-ink">Chấm bài viết &amp; Câu tự luận</h3>
              <p className="relative mt-1.5 text-sm text-ink-muted">
                Phân tích lỗi ngữ pháp, gợi ý câu sửa tự nhiên và niêm phong kết quả chấm bài phía máy chủ chống chỉnh sửa điểm.
              </p>
            </div>

            <div data-skill="listen" className="skill-card reveal overflow-hidden rounded-2xl border border-border bg-canvas p-5">
              <span aria-hidden="true" lang="zh-CN" className="cn-watermark -right-2 -bottom-4 text-[6rem]">说</span>
              <span className="skill-chip skill-card-icon relative h-10 w-10" aria-hidden="true"><AudioLines className="h-5 w-5" /></span>
              <h3 className="relative mt-3 text-base font-bold text-ink">Hỗ trợ luyện nói có ghi chú rõ ràng</h3>
              <p className="relative mt-1.5 text-sm text-ink-muted">
                Nhận xét cấu trúc câu và độ khớp nội dung từ bản ghi lời nói; minh bạch giới hạn chưa chấm thanh điệu âm học chuyên sâu.
              </p>
            </div>

            <div data-skill="exam" className="skill-card reveal overflow-hidden rounded-2xl border border-border bg-canvas p-5">
              <span aria-hidden="true" lang="zh-CN" className="cn-watermark -right-2 -bottom-4 text-[6rem]">据</span>
              <span className="skill-chip skill-card-icon relative h-10 w-10" aria-hidden="true"><ShieldCheck className="h-5 w-5" /></span>
              <h3 className="relative mt-3 text-base font-bold text-ink">Đề xuất học tập dựa trên dữ liệu thật</h3>
              <p className="relative mt-1.5 text-sm text-ink-muted">
                Bộ máy xác định tự tính lịch ôn SRS và phân tích từ hay sai trực tiếp từ tiến độ thực của bạn trước khi gọi AI.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. TEACHER PLATFORM SECTION */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="rounded-3xl border border-border bg-surface p-6 sm:p-10">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="space-y-4 lg:col-span-7">
              <div className="cn-eyebrow">
                <GraduationCap className="h-4 w-4" aria-hidden="true" />
                <span lang="zh-CN">老师空间</span>
                <span aria-hidden="true">·</span>
                <span>Giáo viên &amp; Trung tâm</span>
              </div>
              <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                Soạn giảng, giao bài tập và chấm duyệt học viên trên một bảng điều khiển
              </h2>
              <p className="text-sm sm:text-base leading-relaxed text-ink-muted">
                Tạo lớp học bằng mã tham gia ngắn gọn, bảo vệ đáp án hoàn toàn ở phía máy chủ, xem
                nhanh danh sách bài chờ duyệt và theo dõi tiến độ từng học viên mà vẫn đảm bảo quyền riêng tư giữa các bạn cùng lớp.
              </p>

              <ul className="grid gap-2.5 sm:grid-cols-2 text-sm text-ink">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                  <span>Studio soạn slide từ vựng kèm nét viết &amp; audio</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                  <span>Tự chấm trắc nghiệm, AI chấm nháp tự luận</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                  <span>Giáo viên duyệt, sửa điểm &amp; ghi nhận xét riêng</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                  <span>Quản lý lớp học, lưu trữ lớp &amp; gửi thông báo</span>
                </li>
              </ul>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border-strong bg-canvas px-4 text-sm font-semibold text-ink hover:bg-surface-2 cursor-pointer"
                >
                  <span>Đăng nhập khu vực Giáo viên</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="space-y-3 lg:col-span-5">
              <div className="rounded-2xl border border-border bg-canvas p-4">
                <p className="text-xs font-semibold text-ink-subtle">Quy trình lớp học chuẩn</p>
                <ol className="mt-3 space-y-2.5 text-sm text-ink">
                  <li className="flex gap-2.5">
                    <span className="font-bold text-primary-text tabular-nums">1.</span>
                    <span>Giáo viên tạo lớp và chia sẻ mã tham gia cho học viên.</span>
                  </li>
                  <li className="flex gap-2.5">
                    <span className="font-bold text-primary-text tabular-nums">2.</span>
                    <span>Soạn bài giảng hoặc tạo bài tập (đáp án lưu bảo mật trên server).</span>
                  </li>
                  <li className="flex gap-2.5">
                    <span className="font-bold text-primary-text tabular-nums">3.</span>
                    <span>Học viên nộp bài, nhận điểm trắc nghiệm tức thì và nhận xét AI nháp.</span>
                  </li>
                  <li className="flex gap-2.5">
                    <span className="font-bold text-primary-text tabular-nums">4.</span>
                    <span>Giáo viên duyệt bài, điều chỉnh điểm và trả phản hồi chính thức.</span>
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. LEARNING PATH HSK 1-6 */}
      <section className="border-y border-border bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="max-w-2xl space-y-2">
            <p className="cn-eyebrow">
              <span lang="zh-CN">学习路线</span>
              <span aria-hidden="true">·</span>
              <span>Lộ trình chuẩn hóa</span>
            </p>
            <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
              Từ nền tảng HSK 1 đến nâng cao HSK 6, sẵn sàng mở rộng HSK 3.0
            </h2>
          </div>

          <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {HSK_PATH_LEVELS.map((step, idx) => (
              <li
                key={step.level}
                data-skill={LEVEL_SKILLS[idx]}
                style={{ '--reveal-delay': `${idx * 80}ms` } as React.CSSProperties}
                className="skill-card reveal cn-panel overflow-hidden rounded-2xl bg-canvas p-5 space-y-2"
              >
                <div className="flex items-center gap-3">
                  <span lang="zh-CN" aria-hidden="true" className="skill-chip skill-card-icon h-10 w-10 shrink-0 font-hanzi text-lg font-bold">
                    {'一二三四五六'[idx]}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-base font-extrabold text-ink">{step.level}</h3>
                    <p className="skill-text text-xs font-semibold">
                      <span lang="zh-CN" className="font-hanzi">{step.hanzi}</span> · {step.band}
                    </p>
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-ink-muted">{step.focus}</p>
                <div className="skill-meter" aria-hidden="true">
                  <span style={{ '--meter': `${Math.round(((idx + 1) / HSK_PATH_LEVELS.length) * 100)}%` } as React.CSSProperties} />
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 5b. STUDY TOGETHER */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" data-testid="landing-studyroom">
        <div className="grid items-center gap-8 overflow-hidden rounded-[2rem] border border-border bg-gradient-to-br from-primary-soft via-surface to-surface p-6 sm:p-10 lg:grid-cols-2">
          <div className="space-y-4">
            <p className="cn-eyebrow"><span lang="zh-CN" className="font-hanzi">一起学</span> · Học cùng bạn bè</p>
            <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">Rủ bạn vào phòng học, giữ chuỗi mỗi ngày</h2>
            <p className="text-sm sm:text-base text-ink-muted">Tạo phòng bằng mã 6 ký tự, cùng xem video tiếng Trung, nhắn tin và điểm danh để chuỗi học không bị đứt.</p>
            <button type="button" onClick={onStartLearning} className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-primary px-6 font-bold text-on-primary hover:bg-primary-hover transition-colors">Tạo phòng học <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
          </div>
          <ul className="grid grid-cols-2 gap-3">
            {[
              { Icon: Video, t: 'Xem chung', d: 'Chiếu video YouTube cho cả phòng' },
              { Icon: MessageCircle, t: 'Trò chuyện', d: 'Chat realtime khi học' },
              { Icon: Flame, t: 'Chuỗi ngày', d: 'Điểm danh giữ lửa cả nhóm' },
              { Icon: Users, t: 'Mời bạn', d: 'Chỉ cần gửi mã phòng' },
            ].map(({ Icon, t, d }) => (
              <li key={t} className="rounded-2xl border border-border bg-surface p-4 shadow-(--ds-shadow-card)">
                <Icon className="h-6 w-6 text-primary-text" aria-hidden="true" />
                <p className="mt-2 font-bold text-ink">{t}</p>
                <p className="text-xs text-ink-muted">{d}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 6. TESTIMONIALS — Intentionally hidden until real consented user reviews exist */}
      {TESTIMONIALS_ENABLED && <section aria-label="Cảm nhận học viên" />}

      {/* 7. FAQ SECTION */}
      <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <div className="text-center space-y-2">
          <p className="cn-eyebrow justify-center">
            <span lang="zh-CN">常见问题</span>
            <span aria-hidden="true">·</span>
            <span>Câu hỏi thường gặp</span>
          </p>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            Giải đáp nhanh trước khi bắt đầu
          </h2>
        </div>

        <div className="mt-8 divide-y divide-border rounded-2xl border border-border bg-surface">
          {FAQ_ITEMS.map((item, idx) => {
            const expanded = openFaqIndex === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpenFaqIndex(expanded ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm sm:text-base font-bold text-ink hover:bg-surface-2/60 transition-colors cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-ink-muted transition-transform ${
                      expanded ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {expanded && (
                  <div className="px-5 pb-4 text-sm leading-relaxed text-ink-muted">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Final Conversion Banner */}
        <div className="cn-hero relative mt-12 overflow-hidden rounded-3xl p-8 text-center">
          <PandaMascot className="skill-float mx-auto mb-3 h-16 w-16" />
          <p lang="zh-CN" className="font-hanzi text-lg font-bold tracking-[0.2em] text-primary-text">
            千里之行，始于足下
          </p>
          <p className="mb-3 text-xs italic text-ink-subtle">
            Hành trình ngàn dặm bắt đầu từ một bước chân (《道德经》)
          </p>
          <h2 className="text-xl sm:text-2xl font-extrabold text-ink">
            Sẵn sàng bắt đầu buổi học tiếng Trung đầu tiên hôm nay?
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm sm:text-base text-ink-muted">
            Trải nghiệm ngay từ điển HSK 1–6, Flashcard SRS và phòng luyện viết chữ Hán miễn phí.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onStartLearning}
              className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-primary px-6 text-base font-bold text-on-primary hover:bg-primary-hover transition-colors cursor-pointer"
            >
              <span>Bắt đầu học miễn phí</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <Link
              to="/bang-gia"
              className="inline-flex min-h-12 items-center rounded-2xl border border-border-strong bg-canvas px-5 text-sm font-semibold text-ink hover:bg-surface-2"
            >
              Xem các gói học &amp; lớp học
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
