# Báo cáo Triển khai Design System & UI/UX (Prompt 02)

## 1. Tóm tắt phạm vi thực hiện

Dựa trên nền tảng hiện hữu của **DonDon HSK**, toàn bộ hệ thống giao diện đã được chuẩn hóa theo kiến trúc Design System mà **không làm gián đoạn bất kỳ tính năng học tập hay lớp học nào đang hoạt động**:

1. **Bổ sung 4 thành phần nền tảng (UI Primitives)** vào `src/components/ui/`:
   - `Dropdown.tsx` (hỗ trợ bàn phím và đóng khi click ngoài).
   - `ConfirmDialog.tsx` (xác nhận bắt buộc trước hành động nguy hiểm).
   - `Breadcrumbs.tsx` (điều hướng phân cấp chuẩn ngữ nghĩa).
   - `PageHeader.tsx` (chuẩn hóa tiêu đề, mô tả và cụm hành động chính cho từng trang).
   - Xuất đồng bộ qua `src/components/ui/index.ts`.
2. **Xây dựng 5 Layout thống nhất** trong `src/components/layout/Layouts.tsx`:
   - `PublicLayout`, `StudentLayout`, `TeacherLayout`, `AdminLayout`, `AuthLayout`.
3. **Bổ sung khu vực Hồ sơ & Cài đặt cá nhân** (`src/components/ProfileSettingsPage.tsx`, route `/ho-so` và `/cai-dat`):
   - Tự động lưu (autosave) mục tiêu HSK 1–6, quỹ thời gian học mỗi ngày (10–60 phút) và nhóm kỹ năng ưu tiên.
   - Bộ chọn chủ đề Sáng / Tối / Ngọc bích / Hồng dịu / Xanh trời đồng bộ ngay lập tức.
   - Công cụ quyền riêng tư: xuất dữ liệu học tập cục bộ `.json` và đặt lại tiến độ cục bộ có `ConfirmDialog` bảo vệ.
4. **Cập nhật thanh điều hướng** (`src/App.tsx`):
   - Bổ sung mục `Ngữ pháp & Văn học` (`/van-hoc`) và `Hồ sơ & Mục tiêu` (`/ho-so`) vào sidebar theo nhóm rõ ràng (`Học tập`, `Lớp học & Cá nhân`, `Giảng dạy`).

---

## 2. Kết quả kiểm chứng trên trình duyệt thật (Chromium / Playwright)

Đã kiểm tra trực tiếp giao diện đã dựng trên `http://localhost:3000` qua `playwright-cli` (headless Chromium) và bộ E2E `npm run test:e2e`:

| Màn hình | Viewport | Tràn ngang (`scrollWidth > innerWidth`) | Lỗi Console | Ghi nhận kiểm định |
| :--- | :--- | :---: | :---: | :--- |
| `/gioi-thieu` | `1440×900` | Không (`1440 === 1440`) | 0 | Header 3 vùng rõ ràng, phân cấp Hero và thẻ xem trước gọn gàng |
| `/gioi-thieu` | `390×844` | Không (`390 === 390`) | 0 | Đã ẩn dấu `·` thừa khi xuống dòng trên màn hình nhỏ |
| `/` (Tổng quan) | `1440×900` | Không | 0 | Toàn bộ thẻ cũ + `IntelligentLearningPanel` hiển thị mượt, giữ nguyên `data-testid` |
| `/van-hoc` | `1440×900` | Không | 0 | Breadcrumbs, `PageHeader`, `Tabs` có đếm số, đọc thơ Đường và nút phát âm rõ ràng |
| `/ho-so` | `1440×900` | Không | 0 | Bố cục 2 cột cân đối, autosave mục tiêu HSK, 5 chủ đề màu, xuất JSON & đặt lại dữ liệu |
| `/bang-gia` | `1440×900` | Không | 0 | Lưới 4 gói SaaS tải từ `/api/plans`, biểu ngữ minh bạch cổng thanh toán |
| `/admin` | `1440×900` | Không | 0 | Cổng bảo vệ Super Admin hiển thị sạch, `robots="noindex, nofollow"` |

---

## 3. Các cải tiến UX đã xử lý sau vòng đánh giá ảnh chụp

- **Vòng 1 phát hiện**: Các dấu ngăn `·` trong dòng tin cậy dưới nút CTA của `/gioi-thieu` bị treo cuối dòng khi màn hình hẹp (`390px`), và route `/van-hoc` chưa có tiêu đề SEO riêng.
- **Đã khắc phục và kiểm chứng lại ở Vòng 2**: Thêm `hidden sm:inline` cho dấu ngăn trên mobile và cấu hình tiêu đề/mô tả SEO riêng cho `/van-hoc` trong `src/utils/seoManager.ts`.
