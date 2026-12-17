/** The evidence is an exact extract so the reader can listen to the line in context. */
export interface ReadingCheck {
  prompt: string;
  options: [string, string, string];
  correct: 0 | 1 | 2;
  evidence: string;
}

function check(prompt: string, options: ReadingCheck['options'], correct: ReadingCheck['correct'], evidence: string): ReadingCheck {
  return { prompt, options, correct, evidence };
}

export const READING_CHECKS: Record<string, ReadingCheck> = {
  'truyen-xiao-mao-mai-yu': check('Mèo con mang theo bao nhiêu tiền?', ['Mười tệ', 'Năm tệ', 'Một tệ'], 1, '小猫只有五块钱'),
  'truyen-mi-lu': check('Vì sao người kể chuyện phải hỏi đường?', ['Điện thoại hết pin', 'Trời tối quá', 'Bản đồ bị mất'], 0, '手机没电了'),
  'hoi-thoai-lam-quen': check('Minh Minh đang học tiếng Trung ở đâu?', ['Thượng Hải', 'Hà Nội', 'Bắc Kinh'], 2, '在北京学汉语'),
  'hoi-thoai-mua-trai-cay': check('Người mua trả tổng cộng bao nhiêu?', ['Năm tệ', 'Mười tệ', 'Mười lăm tệ'], 1, '一共十块'),
  'hoi-thoai-goi-mon': check('Khách gọi đồ uống gì?', ['Hai cốc nước', 'Một cốc sữa', 'Hai tách trà'], 2, '两杯茶'),
  'doan-van-tet-nguyen-dan': check('Cả nhà làm gì vào tối giao thừa?', ['Ăn cơm đoàn viên', 'Đi mua đồ Tết', 'Đi chúc Tết'], 0, '全家人一起吃团圆饭'),
  'doan-van-di-xe-dap': check('Ngoài rèn luyện sức khỏe, đạp xe còn có lợi ích gì?', ['Luôn đến nơi sớm hơn', 'Thân thiện với môi trường', 'Không cần đường riêng'], 1, '另一方面也更环保'),
  'tho-tinh-da-tu': check('Ánh trăng ban đầu khiến nhà thơ ngỡ là gì?', ['Tuyết trên núi', 'Nước trong sân', 'Sương phủ mặt đất'], 2, '疑是地上霜'),
  'tho-xuan-hieu': check('Khi tỉnh giấc, nhà thơ nghe âm thanh nào khắp nơi?', ['Tiếng chim hót', 'Tiếng chuông chùa', 'Tiếng người gọi'], 0, '处处闻啼鸟'),
  'tho-dang-quan-tuoc-lau': check('Muốn nhìn xa hơn, nhà thơ khuyên làm gì?', ['Đi xuôi theo sông', 'Lên thêm một tầng lầu', 'Chờ mặt trời mọc'], 1, '更上一层楼'),
  'tho-man-nong': check('Câu cuối nhắc ta nghĩ đến điều gì khi ăn cơm?', ['Mùa gặt sắp đến', 'Hương vị gạo mới', 'Công sức làm ra từng hạt gạo'], 2, '粒粒皆辛苦'),
  'tho-tuyet-cu-do-phu': check('Nhìn qua cửa sổ, nhà thơ thấy gì?', ['Tuyết trên núi phía tây', 'Thuyền đậu bên cửa', 'Trăng trên mặt nước'], 0, '窗含西岭千秋雪'),
  'tu-bo-toan-tu-truong-giang': check('Hai người ở cách xa nhau vẫn có chung điều gì?', ['Cùng một mái nhà', 'Cùng uống nước Trường Giang', 'Cùng một con thuyền'], 1, '共饮长江水'),
  'tu-thuy-dieu-ca-dau': check('Trong câu cuối, người cách xa nghìn dặm cùng ngắm gì?', ['Dòng sông', 'Ngọn núi', 'Vầng trăng'], 2, '千里共婵娟'),
  'thanh-ngu-thu-chu-dai-tu': check('Điều gì xảy ra khi người nông dân chỉ ngồi đợi thỏ?', ['Ruộng bị bỏ hoang', 'Thỏ kéo đến nhiều hơn', 'Cây mọc thành rừng'], 0, '庄稼荒了'),
  'thanh-ngu-khac-chu-cau-kiem': check('Vì sao dấu khắc không còn chỉ đúng chỗ cũ?', ['Dấu khắc bị xóa', 'Thuyền đã di chuyển', 'Trời quá tối'], 1, '船一直在走'),
  'van-xuoi-sang-mua-thu': check('Người kể cầm gì khi nhìn mưa qua cửa kính?', ['Một cuốn sách', 'Một cành lá', 'Một tách trà nóng'], 2, '一杯热茶'),
  'lit-yong-e': check('Chi tiết nào của con ngỗng được tả bằng màu đỏ?', ['Đôi chân', 'Bộ lông', 'Cái cổ'], 0, '红掌拨清波'),
  'lit-jiang-xue': check('Ông lão đang làm gì giữa trời tuyết?', ['Đi tìm đường', 'Một mình câu cá', 'Chờ người qua sông'], 1, '独钓寒江雪'),
  'lit-xiang-si': check('Hình ảnh nào gợi nỗi nhớ trong bài thơ?', ['Lá phong', 'Hoa đào', 'Hạt đậu đỏ'], 2, '红豆生南国'),
  'lit-you-zi-yin': check('Vì sao người mẹ khâu áo thật kỹ?', ['Lo con lâu ngày mới về', 'Muốn con kịp buổi chợ', 'Sợ trời sắp mưa'], 0, '意恐迟迟归'),
  'lit-wang-lushan-pubu': check('Dòng thác được ví với hình ảnh nào?', ['Tấm lụa nhuộm tím', 'Dải Ngân Hà từ trời đổ xuống', 'Mây trắng ôm đỉnh núi'], 1, '疑是银河落九天'),
  'lit-huanghelou-song-menghaoran': check('Khi cánh buồm khuất bóng, trước mắt nhà thơ còn lại gì?', ['Lầu Hoàng Hạc', 'Cánh chim bay', 'Dòng Trường Giang'], 2, '唯见长江'),
  'lit-feng-qiao-ye-bo': check('Tiếng chuông vọng tới thuyền khách lúc nào?', ['Nửa đêm', 'Bình minh', 'Giữa trưa'], 0, '夜半钟声'),
  'lit-wang-yang-bu-lao': check('Người nuôi cừu sửa chuồng khi nào?', ['Ngay khi được khuyên', 'Sau khi mất thêm một con', 'Trước khi mất con đầu tiên'], 1, '他这才把洞补好'),
  'lit-jing-di-zhi-wa': check('Lời kể của rùa biển giúp ếch hiểu ra điều gì?', ['Giếng sâu hơn biển', 'Rùa cũng sống dưới giếng', 'Thế giới mình biết còn quá nhỏ'], 2, '自己看到的天地太小了'),
  'lit-zi-xiang-mao-dun': check('Vì sao người bán hàng không trả lời được?', ['Hai lời quảng cáo mâu thuẫn nhau', 'Ông quên giá hàng', 'Ông không nghe thấy câu hỏi'], 0, '他回答不出来'),
  'lit-sai-weng-shi-ma': check('Vài tháng sau, con ngựa đi lạc trở về thế nào?', ['Một mình', 'Dẫn theo một con ngựa tốt', 'Cùng người hàng xóm'], 1, '马带着一匹好马回来了'),
  'lit-lunyu-xue-er': check('Ôn điều cũ giúp ta làm được gì?', ['Đi xa hơn', 'Có nhiều bạn hơn', 'Hiểu thêm điều mới'], 2, '温故而知新'),
  'lit-xun-yin-zhe': check('Theo lời chú bé, thầy đã đi đâu?', ['Đi hái thuốc', 'Đi thăm bạn', 'Đi xuống chợ'], 0, '言师采药去'),
  'lit-tao-hua-yuan-opening': check('Người đánh cá bất ngờ gặp gì dọc con suối?', ['Một ngôi chùa', 'Một rừng hoa đào', 'Một cây cầu đá'], 1, '忽逢桃花林'),
  'hen-gio-goi-dien': check('Khi Bắc Kinh là tám giờ, Hà Nội là mấy giờ?', ['Bảy giờ', 'Tám giờ', 'Chín giờ'], 0, '河内现在七点'),
  'coc-cua-ai': check('Chiếc cốc to là của ai?', ['Một học sinh', 'Chị của bạn học', 'Cô Vương'], 2, '是王老师的'),
  'ao-do-tren-anh': check('Người chị mua áo màu gì?', ['Màu đỏ', 'Màu trắng', 'Màu xanh'], 1, '她买了一件白的'),
  'chuyen-tau-buoi-sang': check('Cuối cùng khách mua vé chuyến nào?', ['Chín giờ sáng', 'Mười giờ sáng', 'Mười giờ rưỡi sáng'], 2, '那我买十点半的'),
  'nhan-hang-o-ky-tuc-xa': check('Người nhận nhờ để hàng ở đâu?', ['Cửa hàng ngay cổng ký túc xá', 'Phòng học', 'Cổng trường bên cạnh'], 0, '放在宿舍门口的商店里'),
  'doi-sach-cu': check('Sau khi đổi sách, người kể nhận được gì?', ['Sách giới thiệu Hà Nội', 'Truyện tiếng Trung', 'Bản đồ các quán ăn'], 1, '他用一本中文故事书换了我的书'),
  'doi-lich-phong-van': check('Vì sao Trần An xin phỏng vấn sớm hơn?', ['Trường vừa báo lịch thi', 'Phải đón người thân', 'Có một buổi họp'], 0, '下午有场考试'),
  'hen-nhau-ngay-mua': check('Khi mưa tạnh, người bạn đã vẽ xong cảnh gì?', ['Bãi biển', 'Quán cà phê', 'Cả cây cầu'], 2, '画完了整座桥'),
  'phu-de-cho-bo-phim': check('Phần phụ đề ban đầu đã bỏ sót chi tiết gì?', ['Tên nhân vật', 'Tiếng chuông và tiếng gõ cửa', 'Lời thoại của cô bé'], 1, '门铃响了，接着有人用力敲门'),
  'ban-do-quan-an': check('Nhóm đã thêm ảnh gì để khách dễ tìm ra quán?', ['Cổng sắt xanh nhà bên', 'Biển hiệu của quán', 'Tô phở đặc biệt'], 0, '隔壁那扇蓝色的铁门'),
  'luu-giu-tieng-rao': check('Âm thanh nào vừa vang lên đã khiến mẹ mỉm cười?', ['Tiếng rao bán xôi', 'Tiếng bơm xe', 'Tiếng xe máy'], 1, '修车铺的打气声刚响'),
  'mot-dong-y-kien': check('Vì sao đợt khảo sát đầu dễ bỏ sót ý kiến sinh viên ở xa?', ['Phiếu không có chỗ góp ý', 'Phiếu chỉ gửi cho lớp trưởng', 'Phiếu chỉ phát cho người đến thư viện buổi tối'], 2, '向晚间到馆的读者发放了问卷'),
};
