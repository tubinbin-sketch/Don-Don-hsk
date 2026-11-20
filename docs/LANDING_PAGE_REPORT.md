# Báo cáo Trang Giới thiệu Công khai & SEO (Prompt 03)

## 1. Kiến trúc tuyến công khai (Public Routes)

Để không làm gián đoạn trải nghiệm vào học tức thì của người dùng hiện hữu tại `/`, toàn bộ tuyến giới thiệu và thông tin pháp lý được triển khai thành các trang độc lập sử dụng `PublicLayout` với code-splitting (lazy load):

| Đường dẫn | Component | Kích thước chunk (gzip) | Mục đích |
| :--- | :--- | :--- | :--- |
| `/gioi-thieu` | `PublicLandingPage` | `32.18 kB` (`6.67 kB`) | Trang đích giới thiệu sản phẩm EdTech DonDon HSK |
| `/bang-gia` | `PricingPage` | `18.02 kB` (`4.62 kB` gộp) | Bảng gói học tải động từ `GET /api/plans`, minh bạch trạng thái thanh toán |
| `/huong-dan` | `UserGuidePage` | Gộp chung `LegalAndGuidePages` | Hướng dẫn từng bước cho học viên tự học và giáo viên |
| `/dieu-khoan` | `TermsOfServicePage` | Gộp chung `LegalAndGuidePages` | Điều khoản dịch vụ, quy định tài khoản, quyền xuất/xóa dữ liệu |
| `/chinh-sach-rieng-tu` | `PrivacyPolicyPage` | `19.07 kB` (`5.03 kB`) | Chính sách bảo vệ dữ liệu cá nhân hiện hữu |

---

## 2. Cấu trúc nội dung Trang đích (`/gioi-thieu`)

Trang đích tuân thủ nghiêm nguyên tắc **trung thực 100%, không dùng đánh giá giả mạo, không phóng đại tính năng**:

1. **Hero Section**: Tiêu đề giá trị rõ ràng, nút CTA chính (`Bắt đầu học miễn phí`), CTA phụ (`Khám phá tính năng`) và thẻ xem trước Kế hoạch học hôm nay phản ánh đúng giao diện thật.
2. **Bento Grid — Trải nghiệm học toàn diện**: Từ điển HSK 1–6, Flashcard SRS SM-2, Luyện viết ô `米字格`, Shadowing nghe nói, Thư viện Ngữ pháp & Văn học và Luyện đề HSK.
3. **Khu vực Trợ giảng AI 咚咚 minh bạch**: Giải thích rõ khả năng AI hiện có (giải nghĩa ngữ cảnh, chữa bài viết, hỗ trợ chấm nháp có niêm phong) và nêu rõ giới hạn trung thực của tính năng luyện nói (chưa chấm điểm âm học chuyên sâu từng thanh điệu).
4. **Nền tảng Giáo viên & Lớp học**: Trình bày quy trình tạo lớp, soạn bài giảng, giao bài tập và giáo viên duyệt lại điểm AI chấm nháp.
5. **Lộ trình HSK 1–6 (sẵn sàng mở rộng HSK 3.0)**.
6. **Khối Nhận xét học viên**: Cố tình giữ `TESTIMONIALS_ENABLED = false` — **không hiển thị lời chứng thực giả mạo** khi chưa có dữ liệu xác thực từ người dùng thật.
7. **FAQ Accordion & CTA cuối trang**.

---

## 3. Triển khai SEO Kỹ thuật

- **Quản lý Meta động theo Route** (`src/utils/seoManager.ts`, hook `usePageSeo(location.pathname)` trong `src/App.tsx`):
  - Tự động cập nhật `document.title`, `meta[name="description"]`, `link[rel="canonical"]`, OpenGraph (`og:title`, `og:description`, `og:type`, `og:url`, `og:site_name`), Twitter Card (`twitter:title`, `twitter:description`).
  - Tự động gắn `<meta name="robots" content="noindex, nofollow">` cho toàn bộ tuyến riêng tư (`/giao-vien/*`, `/admin`, `/bai-tap/*`, `/ho-so`, `/cai-dat`).
  - Chèn động Schema.org JSON-LD (`WebApplication` và `Course`) qua DOM API thay vì inline `<script>` trong `index.html`, giúp giữ nguyên chính sách **Content Security Policy (CSP) nghiêm ngặt không cần `'unsafe-inline'`** (đã vượt qua kiểm thử `securityHeaders.test.ts`).
- **Tệp Crawl chuẩn hóa**:
  - `public/robots.txt`: Cho phép lập chỉ mục trang công khai, chặn `/admin`, `/giao-vien/`, `/bai-tap/`, `/ho-so`, `/cai-dat`, `/api/`, khai báo `Sitemap`.
  - `public/sitemap.xml`: Liệt kê các URL công khai chính (`/gioi-thieu`, `/tu-dien`, `/bang-gia`, `/huong-dan`, `/dieu-khoan`, `/chinh-sach-rieng-tu`).

---

## 4. Kết quả kiểm chứng

- Kiểm tra thực tế bằng `playwright-cli` trên `/gioi-thieu`:
  - `document.title`: `"DonDon HSK — Nền tảng học tiếng Trung HSK 1–6 thông minh & quản lý lớp học"`.
  - `hasCanonical: true`, `hasLdJson: true`, `overflow: false` trên cả `1440×900` và `390×844`.
- Kiểm tra trên `/ho-so` và `/admin`: xác nhận `meta[name="robots"] === "noindex, nofollow"`.
- Kiểm thử bảo mật CSP (`src/utils/securityHeaders.test.ts`): **PASS** (0 inline `<script>` trong `index.html`).
