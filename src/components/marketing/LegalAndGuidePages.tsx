import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Info } from 'lucide-react';
import { PublicLayout } from '../layout/Layouts';

interface ServerPlanInfo {
  id: string;
  nameVi: string;
  audienceVi: string;
  monthlyPriceVnd: number;
  billingNoteVi: string;
  aiDailyQuota: number;
  maxClasses: number;
  maxStudentsPerClass: number;
  highlights: string[];
}

const FALLBACK_PUBLIC_PLANS: ServerPlanInfo[] = [
  {
    id: 'free',
    nameVi: 'Tự học Miễn phí',
    audienceVi: 'Dành cho người mới bắt đầu và tự học HSK',
    monthlyPriceVnd: 0,
    billingNoteVi: 'Miễn phí vĩnh viễn',
    aiDailyQuota: 20,
    maxClasses: 0,
    maxStudentsPerClass: 0,
    highlights: [
      'Từ điển HSK 1–6, thứ tự nét viết 米字格 và Flashcard SRS',
      'Luyện nghe Shadowing, bài đọc và đề luyện tập cơ bản',
      'Tham gia lớp học bằng mã mời của giáo viên',
    ],
  },
  {
    id: 'pro',
    nameVi: 'Học viên Pro',
    audienceVi: 'Dành cho học viên ôn thi HSK chuyên sâu',
    monthlyPriceVnd: 99000,
    billingNoteVi: 'Cấu hình thanh toán kích hoạt khi triển khai cổng chính thức',
    aiDailyQuota: 120,
    maxClasses: 0,
    maxStudentsPerClass: 0,
    highlights: [
      'Lượt hỏi đáp cùng trợ giảng 墩墩 và chữa bài viết mở rộng',
      'Lưu trữ không giới hạn bộ đề cá nhân & phân tích điểm yếu',
      'Ưu tiên tốc độ xử lý đề tải lên và đồng bộ đám mây',
    ],
  },
  {
    id: 'teacher',
    nameVi: 'Giáo viên',
    audienceVi: 'Dành cho giáo viên dạy kèm & lớp học trực tuyến',
    monthlyPriceVnd: 249000,
    billingNoteVi: 'Cấu hình thanh toán kích hoạt khi triển khai cổng chính thức',
    aiDailyQuota: 250,
    maxClasses: 10,
    maxStudentsPerClass: 60,
    highlights: [
      'Tối đa 10 lớp học hoạt động, mỗi lớp tối đa 60 học viên',
      'Không gian soạn giảng, giao bài tập và gợi ý chấm nháp tự luận',
      'Báo cáo tỷ lệ nộp bài và phân tích câu sai chung của lớp',
    ],
  },
  {
    id: 'school',
    nameVi: 'Trung tâm / Trường học',
    audienceVi: 'Dành cho tổ chức đào tạo nhiều giáo viên',
    monthlyPriceVnd: 990000,
    billingNoteVi: 'Liên hệ kích hoạt mô hình đa tổ chức (Multi-tenant)',
    aiDailyQuota: 1000,
    maxClasses: 100,
    maxStudentsPerClass: 200,
    highlights: [
      'Cô lập dữ liệu theo tổ chức (Organization → Teachers → Classes)',
      'Phân quyền quản trị tổ chức và nhật ký kiểm toán hành động',
      'Hỗ trợ thiết lập cổng thanh toán nội địa & hóa đơn doanh nghiệp',
    ],
  },
];

function formatVnd(amount: number): string {
  if (amount <= 0) return '0 đ';
  return `${amount.toLocaleString('vi-VN')} đ / tháng`;
}

export function PricingPage({
  onStartLearning,
  onOpenLogin,
  isSignedIn,
}: {
  onStartLearning: () => void;
  onOpenLogin: () => void;
  isSignedIn?: boolean;
}) {
  const [plans, setPlans] = useState<ServerPlanInfo[]>(FALLBACK_PUBLIC_PLANS);
  const [paymentLive, setPaymentLive] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/plans')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (Array.isArray(data.plans) && data.plans.length > 0) {
          setPlans(data.plans);
        }
        setPaymentLive(Boolean(data.paymentGatewayConfigured));
      })
      .catch(() => {
        // Giữ danh mục mặc định nếu chưa có kết nối API
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <PublicLayout
      onStartLearning={onStartLearning}
      onOpenLogin={onOpenLogin}
      isSignedIn={isSignedIn}
    >
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="max-w-2xl space-y-2">
          <p className="cn-eyebrow">
            <span lang="zh-CN">学习套餐</span>
            <span aria-hidden="true">·</span>
            <span>Gói học minh bạch</span>
          </p>
          <h1 className="font-serif text-3xl sm:text-5xl font-semibold tracking-tight text-ink">
            Chọn gói phù hợp cho tự học, giáo viên hoặc trung tâm
          </h1>
          <p className="text-sm sm:text-base text-ink-muted">
            Mọi hạn mức học tập và quyền sử dụng gói được đồng bộ rõ ràng theo tài khoản của bạn.
          </p>
        </div>

        {!paymentLive && (
          <div className="mt-6 flex items-start gap-3 rounded-2xl border border-border bg-surface p-4 text-sm text-ink-muted">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <p>
              Cổng thanh toán trực tuyến đang ở chế độ chờ cấu hình môi trường thực tế (sandbox/production).
              Hiện tại bạn có thể sử dụng ngay gói <strong className="text-ink">Tự học Miễn phí</strong> hoặc liên hệ quản trị viên để cấp quyền giáo viên.
            </p>
          </div>
        )}

        <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {plans.map((plan) => (
            <article
              key={plan.id}
              className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-6"
            >
              <div>
                <h2 className="text-lg font-extrabold text-ink">{plan.nameVi}</h2>
                <p className="mt-1 text-xs text-ink-muted">{plan.audienceVi}</p>
                <p className="mt-4 text-2xl font-extrabold tabular-nums text-ink">
                  {formatVnd(plan.monthlyPriceVnd)}
                </p>
                <p className="mt-1 text-xs text-ink-subtle">{plan.billingNoteVi}</p>

                <dl className="mt-4 space-y-1.5 border-y border-border py-3 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-ink-muted">Lượt hỏi 墩墩 &amp; chữa bài / ngày</dt>
                    <dd className="font-bold tabular-nums text-ink">{plan.aiDailyQuota} lượt</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-ink-muted">Số lớp học tối đa</dt>
                    <dd className="font-bold tabular-nums text-ink">
                      {plan.maxClasses > 0 ? `${plan.maxClasses} lớp` : 'Tham gia lớp'}
                    </dd>
                  </div>
                </dl>

                <ul className="mt-4 space-y-2 text-xs sm:text-sm text-ink-muted">
                  {plan.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6">
                {plan.id === 'free' ? (
                  <button
                    type="button"
                    onClick={onStartLearning}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
                  >
                    <span>Bắt đầu ngay</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenLogin}
                    className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-border-strong bg-canvas px-4 text-sm font-semibold text-ink hover:bg-surface-2 cursor-pointer"
                  >
                    {paymentLive ? 'Đăng ký gói' : 'Đăng nhập / Liên hệ kích hoạt'}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      </div>
    </PublicLayout>
  );
}

export function TermsOfServicePage({
  onStartLearning,
  onOpenLogin,
  isSignedIn,
}: {
  onStartLearning: () => void;
  onOpenLogin: () => void;
  isSignedIn?: boolean;
}) {
  return (
    <PublicLayout
      onStartLearning={onStartLearning}
      onOpenLogin={onOpenLogin}
      isSignedIn={isSignedIn}
    >
      <article className="mx-auto max-w-3xl px-4 py-14 sm:px-6 space-y-8">
        <header className="space-y-2 border-b border-border pb-6">
          <p className="cn-eyebrow"><span lang="zh-CN">服务条款</span><span aria-hidden="true">·</span><span>Pháp lý</span></p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-ink">Điều khoản sử dụng &amp; Chính sách dịch vụ</h1>
          <p className="text-sm text-ink-muted">Cập nhật lần cuối: 2026 · Áp dụng cho nền tảng Don Don HSK.</p>
        </header>

        <section className="space-y-2 text-base leading-relaxed text-ink-muted">
          <h2 className="text-lg font-bold text-ink">1. Phạm vi dịch vụ và tài khoản</h2>
          <p>
            Don Don HSK cung cấp công cụ học tiếng Trung HSK 1–6 (từ điển, Flashcard SRS, luyện viết nét chữ Hán,
            Shadowing, luyện đề, trợ giảng AI) và không gian quản lý lớp học. Người dùng chịu trách nhiệm bảo mật
            thông tin đăng nhập và không sử dụng hệ thống để tấn công, vượt hạn mức AI hoặc trích xuất trái phép đáp án lớp học.
          </p>
        </section>

        <section className="space-y-2 text-base leading-relaxed text-ink-muted">
          <h2 className="text-lg font-bold text-ink">2. Chính sách gói đăng ký và hoàn tiền</h2>
          <p>
            Khi các gói trả phí được kích hoạt qua cổng thanh toán chính thức, mọi giao dịch được xác thực phía máy chủ
            bằng chữ ký webhook hợp lệ. Don Don HSK không lưu trữ số thẻ thanh toán hay mã bảo mật CVV của người dùng.
            Người dùng có quyền yêu cầu hủy gia hạn trước chu kỳ tiếp theo hoặc đề nghị hỗ trợ hoàn tiền trong vòng 7 ngày
            nếu xảy ra lỗi kỹ thuật từ hệ thống khiến không thể sử dụng dịch vụ đã mua.
          </p>
        </section>

        <section className="space-y-2 text-base leading-relaxed text-ink-muted">
          <h2 className="text-lg font-bold text-ink">3. Nội dung học tập và tính minh bạch AI</h2>
          <p>
            Nội dung tự biên soạn hoặc do trợ giảng AI gợi ý chỉ phục vụ tham khảo học tập, không phải tài liệu đề thi
            chính thức của tổ chức khảo thí HSK. Kết quả chấm tự luận bằng AI trong lớp học luôn mang tính gợi ý để giáo viên duyệt lại.
          </p>
        </section>

        <section className="space-y-2 text-base leading-relaxed text-ink-muted">
          <h2 className="text-lg font-bold text-ink">4. Quyền xuất và xóa dữ liệu</h2>
          <p>
            Người dùng có thể xuất bản sao dữ liệu học tập cục bộ (.json) hoặc đặt lại tiến độ trong mục{' '}
            <Link to="/cai-dat" className="font-semibold text-primary hover:underline">Cài đặt</Link>.
            Để xóa hoàn toàn dữ liệu đồng bộ đám mây (Firebase Auth &amp; Firestore), vui lòng xem hướng dẫn tại{' '}
            <Link to="/chinh-sach-rieng-tu" className="font-semibold text-primary hover:underline">
              Chính sách quyền riêng tư
            </Link>
            .
          </p>
        </section>
      </article>
    </PublicLayout>
  );
}
