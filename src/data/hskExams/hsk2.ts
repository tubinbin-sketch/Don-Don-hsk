/**
 * Đề luyện HSK 2 do nhóm 汉萌羊 HSK tự soạn theo cấu trúc đề HSK 2:
 * Nghe 35 câu (4 phần), Đọc 25 câu (4 phần), khoảng 55 phút, 200 điểm, đạt 120.
 * Không chép từ đề thi thật.
 */
import type { HskExam, HskPart } from '../../utils/hskExam';
import { choice, judge, order, pics, textOptions, typing } from './builders';

const L1 = 'Nghe một câu, xem hình. Hình khớp với câu thì chọn Đúng, không khớp thì chọn Sai.';
const L2 = 'Nghe đoạn hội thoại, chọn hình phù hợp. Có một hình thừa.';
const L3 = 'Nghe đoạn hội thoại ngắn và câu hỏi, chọn câu trả lời đúng.';
const L4 = 'Nghe đoạn hội thoại dài hơn và câu hỏi, chọn câu trả lời đúng.';
const R1 = 'Đọc câu, chọn hình phù hợp. Có một hình thừa.';
const R2 = 'Chọn từ thích hợp điền vào chỗ trống. Có một từ thừa.';
const R3 = 'Đọc đoạn văn. Câu có dấu ★ đúng với đoạn văn thì chọn Đúng, không đúng thì chọn Sai.';
const R4 = 'Chọn câu đáp phù hợp với từng câu. Có một câu thừa.';

const o3 = (a: string, b: string, c: string) => textOptions(`A|${a}`, `B|${b}`, `C|${c}`);

// ---------------------------------------------------------------- Đề số 1
const e1l2a = pics('eye', 'ticket', 'run', 'egg', 'rain', 'sleep');
const e1l2b = pics('bus', 'newspaper', 'fish', 'cake', 'music', 'hospital');
const e1r1 = pics('plane', 'eat', 'call', 'read', 'run', 'gift');
const e1r2 = textOptions('A|贵|guì', 'B|一起|yìqǐ', 'C|因为|yīnwèi', 'D|准备|zhǔnbèi', 'E|告诉|gàosu', 'F|已经|yǐjīng');
const e1r4a = textOptions('A|没关系，你下次早点儿来。', 'B|我觉得红色的更好看。', 'C|他去医院看病了。', 'D|坐出租车去吧，快一点儿。', 'E|是的，我们是大学同学。', 'F|我找了一个下午，还是没找到。');
const e1r4b = textOptions('A|太好了，我也想去看看。', 'B|不用了，我自己去就可以。', 'C|我每天晚上都看一个小时。', 'D|因为昨天晚上我睡得太晚了。', 'E|好的，我已经准备好了。', 'F|他说今天不能来上课了。');

const exam1: HskExam = {
  id: 'hsk2-de-1',
  level: 2,
  number: 1,
  title: 'Đề số 1',
  durationMin: 55,
  maxScore: 200,
  passScore: 120,
  source: 'original',
  sections: [
    {
      skill: 'listening',
      parts: [
        {
          id: 'l1', title: 'Phần 1', instructionVi: L1,
          questions: [
            judge('h2e1-01', 'listening', { audioZh: '我每天早上跑步。', picture: 'run', answer: true, explanationVi: '跑步 (pǎobù) là "chạy bộ".' }),
            judge('h2e1-02', 'listening', { audioZh: '他正在看报纸呢。', picture: 'tv', answer: false, explanationVi: '报纸 (bàozhǐ) là "báo giấy", còn hình là tivi.' }),
            judge('h2e1-03', 'listening', { audioZh: '外面下雪了，很冷。', picture: 'snow', answer: true, explanationVi: '下雪 (xià xuě) là "tuyết rơi".' }),
            judge('h2e1-04', 'listening', { audioZh: '这是我送给你的生日礼物。', picture: 'gift', answer: true, explanationVi: '礼物 (lǐwù) là "quà".' }),
            judge('h2e1-05', 'listening', { audioZh: '我们坐船去吧。', picture: 'train', answer: false, explanationVi: '船 (chuán) là "thuyền", còn hình là tàu hỏa.' }),
            judge('h2e1-06', 'listening', { audioZh: '妈妈在洗衣服。', picture: 'cake', answer: false, explanationVi: '洗衣服 là "giặt quần áo", còn hình là cái bánh.' }),
            judge('h2e1-07', 'listening', { audioZh: '我的手表找不到了。', picture: 'watch', answer: true, explanationVi: '手表 (shǒubiǎo) là "đồng hồ đeo tay".' }),
            judge('h2e1-08', 'listening', { audioZh: '你看，那些花多漂亮！', picture: 'flower', answer: true, explanationVi: '花 (huā) là "hoa".' }),
            judge('h2e1-09', 'listening', { audioZh: '他每天坐公共汽车上班。', picture: 'bike', answer: false, explanationVi: '公共汽车 là "xe buýt", còn hình là xe đạp.' }),
            judge('h2e1-10', 'listening', { audioZh: '我想喝杯牛奶。', picture: 'milk', answer: true, explanationVi: '牛奶 (niúnǎi) là "sữa bò".' }),
          ],
        },
        {
          id: 'l2a', title: 'Phần 2 (câu 11–15)', instructionVi: L2,
          questions: [
            choice('h2e1-11', 'listening', { audioZh: '男：你怎么了？女：我眼睛有点儿不舒服。', options: e1l2a, answer: 'A', explanationVi: '眼睛 (yǎnjing) là "mắt".' }),
            choice('h2e1-12', 'listening', { audioZh: '女：这是我们的票，你拿好。男：好的，我们几点进去？', options: e1l2a, answer: 'B', explanationVi: '票 (piào) là "vé".' }),
            choice('h2e1-13', 'listening', { audioZh: '男：外面要下雨了，你别出去了。女：好，那我在家看书吧。', options: e1l2a, answer: 'E', explanationVi: '要下雨了 "sắp mưa rồi".' }),
            choice('h2e1-14', 'listening', { audioZh: '女：你每天早上都运动吗？男：是，我每天跑步一个小时。', options: e1l2a, answer: 'C', explanationVi: '跑步 là "chạy bộ".' }),
            choice('h2e1-15', 'listening', { audioZh: '男：早饭你想吃什么？女：一个鸡蛋，一杯牛奶。', options: e1l2a, answer: 'D', explanationVi: '鸡蛋 (jīdàn) là "trứng gà". Hình người ngủ là hình thừa.' }),
          ],
        },
        {
          id: 'l2b', title: 'Phần 2 (câu 16–20)', instructionVi: L2,
          questions: [
            choice('h2e1-16', 'listening', { audioZh: '女：你听，她唱歌唱得真好！男：是啊，她是我们班唱得最好的。', options: e1l2b, answer: 'E', explanationVi: '唱歌 (chàng gē) là "hát".' }),
            choice('h2e1-17', 'listening', { audioZh: '男：这条鱼是你做的吗？女：对，你吃吃看。', options: e1l2b, answer: 'C', explanationVi: '鱼 (yú) là "cá".' }),
            choice('h2e1-18', 'listening', { audioZh: '女：生日快乐！这是给你的。男：谢谢！', options: e1l2b, answer: 'D', explanationVi: '生日快乐 "chúc mừng sinh nhật", hợp với hình bánh sinh nhật.' }),
            choice('h2e1-19', 'listening', { audioZh: '男：你病了，去医院看看吧。女：好，我下午就去。', options: e1l2b, answer: 'F', explanationVi: '医院 là "bệnh viện".' }),
            choice('h2e1-20', 'listening', { audioZh: '女：公共汽车来了，我们快走吧。男：好，等等我。', options: e1l2b, answer: 'A', explanationVi: '公共汽车 là "xe buýt". Hình tờ báo là hình thừa.' }),
          ],
        },
        {
          id: 'l3', title: 'Phần 3', instructionVi: L3,
          questions: [
            choice('h2e1-21', 'listening', { audioZh: '女：你哥哥做什么工作？男：他是医生，在北京的一家医院工作。', questionZh: '问：哥哥是做什么的？', options: o3('老师|lǎoshī', '医生|yīshēng', '服务员|fúwùyuán'), answer: 'B', explanationVi: 'Câu trả lời: 他是医生 "anh ấy là bác sĩ".' }),
            choice('h2e1-22', 'listening', { audioZh: '男：这件衣服多少钱？女：三百五十块。', questionZh: '问：衣服多少钱？', options: o3('三百零五块|sānbǎi líng wǔ kuài', '三百五十块|sānbǎi wǔshí kuài', '五百三十块|wǔbǎi sānshí kuài'), answer: 'B', explanationVi: '三百五十 là 350; 三百零五 là 305.' }),
            choice('h2e1-23', 'listening', { audioZh: '女：你什么时候回来？男：下个星期五。', questionZh: '问：男的什么时候回来？', options: o3('这个星期五|zhège xīngqīwǔ', '下个星期五|xià ge xīngqīwǔ', '下个星期四|xià ge xīngqīsì'), answer: 'B', explanationVi: '下个星期五 "thứ Sáu tuần sau".' }),
            choice('h2e1-24', 'listening', { audioZh: '男：你喜欢什么运动？女：我最喜欢游泳。', questionZh: '问：女的喜欢什么运动？', options: o3('跑步|pǎobù', '踢足球|tī zúqiú', '游泳|yóuyǒng'), answer: 'C', explanationVi: '游泳 (yóuyǒng) là "bơi".' }),
            choice('h2e1-25', 'listening', { audioZh: '女：今天的天气怎么样？男：比昨天冷多了，你多穿点儿衣服。', questionZh: '问：今天天气怎么样？', options: o3('比昨天热|bǐ zuótiān rè', '比昨天冷|bǐ zuótiān lěng', '和昨天一样|hé zuótiān yíyàng'), answer: 'B', explanationVi: '比昨天冷多了 "lạnh hơn hôm qua nhiều".' }),
            choice('h2e1-26', 'listening', { audioZh: '男：你的汉语说得真好！女：哪里，我才学了一年。', questionZh: '问：女的学了多长时间汉语？', options: o3('一个月|yí ge yuè', '半年|bàn nián', '一年|yì nián'), answer: 'C', explanationVi: '我才学了一年 "tôi mới học có một năm".' }),
            choice('h2e1-27', 'listening', { audioZh: '女：从这儿到机场远吗？男：不远，坐出租车二十分钟就到了。', questionZh: '问：坐出租车到机场要多长时间？', options: o3('十分钟|shí fēnzhōng', '二十分钟|èrshí fēnzhōng', '一个小时|yí ge xiǎoshí'), answer: 'B', explanationVi: '二十分钟 "hai mươi phút".' }),
            choice('h2e1-28', 'listening', { audioZh: '男：我找了一个上午，也没找到我的手机。女：你看看，是不是在桌子上？', questionZh: '问：男的在找什么？', options: o3('手表|shǒubiǎo', '手机|shǒujī', '钱|qián'), answer: 'B', explanationVi: '没找到我的手机 "không tìm thấy điện thoại của tôi".' }),
            choice('h2e1-29', 'listening', { audioZh: '女：你姐姐有孩子吗？男：有，一个儿子，今年三岁了。', questionZh: '问：姐姐的孩子几岁了？', options: o3('两岁|liǎng suì', '三岁|sān suì', '五岁|wǔ suì'), answer: 'B', explanationVi: '今年三岁了 "năm nay ba tuổi".' }),
            choice('h2e1-30', 'listening', { audioZh: '男：明天我们一起去看电影，好吗？女：对不起，明天我要上课。', questionZh: '问：女的明天要做什么？', options: o3('看电影|kàn diànyǐng', '上课|shàng kè', '去旅游|qù lǚyóu'), answer: 'B', explanationVi: '明天我要上课 "ngày mai tôi phải lên lớp".' }),
          ],
        },
        {
          id: 'l4', title: 'Phần 4', instructionVi: L4,
          questions: [
            choice('h2e1-31', 'listening', { audioZh: '女：你好，我想去火车站，坐几路公共汽车？男：坐8路就可以。女：要坐多长时间？男：半个小时左右。', questionZh: '问：女的要去哪儿？', options: o3('机场|jīchǎng', '火车站|huǒchēzhàn', '医院|yīyuàn'), answer: 'B', explanationVi: 'Câu đầu: 我想去火车站 "tôi muốn đến ga tàu".' }),
            choice('h2e1-32', 'listening', { audioZh: '男：你今天怎么来得这么晚？女：路上车太多了。男：下次早点儿出门吧。女：好的，我知道了。', questionZh: '问：女的为什么来晚了？', options: o3('起床晚了|qǐ chuáng wǎn le', '路上车多|lùshang chē duō', '下雨了|xià yǔ le'), answer: 'B', explanationVi: '路上车太多了 "trên đường đông xe quá".' }),
            choice('h2e1-33', 'listening', { audioZh: '女：这个房间怎么样？男：很大，也很干净。女：一个月三千块。男：有点儿贵，有便宜一点儿的吗？', questionZh: '问：男的觉得房间怎么样？', options: o3('太小|tài xiǎo', '不干净|bù gānjìng', '有点儿贵|yǒudiǎnr guì'), answer: 'C', explanationVi: 'Anh ấy khen phòng rộng, sạch, nhưng nói 有点儿贵 "hơi đắt".' }),
            choice('h2e1-34', 'listening', { audioZh: '男：服务员，我要一杯咖啡。女：好的，您还要别的吗？男：再要一个蛋糕。', questionZh: '问：他们最可能在哪儿？', options: o3('商店|shāngdiàn', '咖啡店|kāfēi diàn', '学校|xuéxiào'), answer: 'B', explanationVi: 'Gọi 服务员 và gọi cà phê, bánh, nên đang ở quán cà phê.' }),
            choice('h2e1-35', 'listening', { audioZh: '女：你在看什么呢？男：明天的考试题。女：别看了，已经十二点了，快睡觉吧。', questionZh: '问：现在几点了？', options: o3('十点|shí diǎn', '十一点|shíyī diǎn', '十二点|shí\'èr diǎn'), answer: 'C', explanationVi: '已经十二点了 "đã 12 giờ rồi".' }),
          ],
        },
      ],
    },
    {
      skill: 'reading',
      parts: [
        {
          id: 'r1', title: 'Phần 1', instructionVi: R1,
          questions: [
            choice('h2e1-36', 'reading', { stemZh: '每天早上运动对身体很好。', stemPinyin: 'Měi tiān zǎoshang yùndòng duì shēntǐ hěn hǎo.', options: e1r1, answer: 'E', explanationVi: '运动 "vận động", hợp với hình chạy bộ.' }),
            choice('h2e1-37', 'reading', { stemZh: '我的飞机是下午三点的。', stemPinyin: 'Wǒ de fēijī shì xiàwǔ sān diǎn de.', options: e1r1, answer: 'A', explanationVi: '飞机 là "máy bay".' }),
            choice('h2e1-38', 'reading', { stemZh: '这是送给你的，希望你喜欢。', stemPinyin: 'Zhè shì sòng gěi nǐ de, xīwàng nǐ xǐhuan.', options: e1r1, answer: 'F', explanationVi: '送给你 "tặng bạn", hợp với hình hộp quà.' }),
            choice('h2e1-39', 'reading', { stemZh: '他正在给朋友打电话呢。', stemPinyin: 'Tā zhèngzài gěi péngyou dǎ diànhuà ne.', options: e1r1, answer: 'C', explanationVi: '打电话 là "gọi điện thoại".' }),
            choice('h2e1-40', 'reading', { stemZh: '菜都准备好了，快来吃饭吧。', stemPinyin: 'Cài dōu zhǔnbèi hǎo le, kuài lái chī fàn ba.', options: e1r1, answer: 'B', explanationVi: '吃饭 là "ăn cơm". Hình quyển sách là hình thừa.' }),
          ],
        },
        {
          id: 'r2', title: 'Phần 2', instructionVi: R2,
          questions: [
            choice('h2e1-41', 'reading', { stemZh: '这个手机太（　　）了，我不买了。', stemPinyin: 'Zhège shǒujī tài (　) le, wǒ bù mǎi le.', options: e1r2, answer: 'A', explanationVi: '太贵了 "đắt quá", nên không mua.' }),
            choice('h2e1-42', 'reading', { stemZh: '他（　　）回家了，你明天再来吧。', stemPinyin: 'Tā (　) huí jiā le, nǐ míngtiān zài lái ba.', options: e1r2, answer: 'F', explanationVi: '已经…了 "đã… rồi".' }),
            choice('h2e1-43', 'reading', { stemZh: '我们（　　）去吃饭吧。', stemPinyin: 'Wǒmen (　) qù chī fàn ba.', options: e1r2, answer: 'B', explanationVi: '一起 "cùng nhau" đứng trước động từ.' }),
            choice('h2e1-44', 'reading', { stemZh: '（　　）下雨，所以我没去跑步。', stemPinyin: '(　) xià yǔ, suǒyǐ wǒ méi qù pǎobù.', options: e1r2, answer: 'C', explanationVi: 'Cặp 因为…所以… "vì… nên…".' }),
            choice('h2e1-45', 'reading', { stemZh: '你能（　　）我他的电话号码吗？', stemPinyin: 'Nǐ néng (　) wǒ tā de diànhuà hàomǎ ma?', options: e1r2, answer: 'E', explanationVi: '告诉 + người + việc: "nói cho ai biết điều gì". 准备 là từ thừa.' }),
          ],
        },
        {
          id: 'r3', title: 'Phần 3', instructionVi: R3,
          questions: [
            judge('h2e1-46', 'reading', { stemZh: '我今天下午要去机场接朋友，所以不能和你们一起去看电影了。', questionZh: '★ 他下午要去看电影。', answer: false, explanationVi: 'Anh ấy đi sân bay đón bạn nên 不能…去看电影 "không đi xem phim được".' }),
            judge('h2e1-47', 'reading', { stemZh: '我家离公司很近，走路十分钟就到了，所以我每天走路去上班。', questionZh: '★ 他家离公司不远。', answer: true, explanationVi: '离公司很近 "gần công ty", tức là không xa.' }),
            judge('h2e1-48', 'reading', { stemZh: '这家饭店的菜很好吃，也不贵，所以每天来这儿吃饭的人很多。', questionZh: '★ 这家饭店的菜很贵。', answer: false, explanationVi: 'Đoạn văn nói 也不贵 "cũng không đắt".' }),
            judge('h2e1-49', 'reading', { stemZh: '小王的汉语说得很好，因为他在中国学习了三年。', questionZh: '★ 小王在中国学过汉语。', answer: true, explanationVi: '他在中国学习了三年 "anh ấy đã học ở Trung Quốc ba năm".' }),
            judge('h2e1-50', 'reading', { stemZh: '明天是妹妹的生日，我想送她一个手表，她一定会很高兴。', questionZh: '★ 他想送妹妹一个蛋糕。', answer: false, explanationVi: 'Quà định tặng là 手表 "đồng hồ", không phải bánh.' }),
          ],
        },
        {
          id: 'r4a', title: 'Phần 4 (câu 51–55)', instructionVi: R4,
          questions: [
            choice('h2e1-51', 'reading', { stemZh: '你认识他吗？', options: e1r4a, answer: 'E', explanationVi: 'Hỏi có quen không, đáp "đúng vậy, chúng tôi là bạn đại học".' }),
            choice('h2e1-52', 'reading', { stemZh: '对不起，我来晚了。', options: e1r4a, answer: 'A', explanationVi: 'Xin lỗi đến muộn, đáp 没关系 "không sao".' }),
            choice('h2e1-53', 'reading', { stemZh: '你的手机找到了吗？', options: e1r4a, answer: 'F', explanationVi: 'Hỏi đã tìm thấy chưa, đáp "tìm cả buổi chiều vẫn chưa thấy".' }),
            choice('h2e1-54', 'reading', { stemZh: '我们怎么去机场？', options: e1r4a, answer: 'D', explanationVi: '怎么去 hỏi phương tiện, đáp "đi taxi cho nhanh".' }),
            choice('h2e1-55', 'reading', { stemZh: '你看，这两件衣服哪件好？', options: e1r4a, answer: 'B', explanationVi: 'Hỏi chọn cái nào, đáp "tôi thấy cái màu đỏ đẹp hơn". Câu C là câu thừa.' }),
          ],
        },
        {
          id: 'r4b', title: 'Phần 4 (câu 56–60)', instructionVi: R4,
          questions: [
            choice('h2e1-56', 'reading', { stemZh: '你今天怎么这么累？', options: e1r4b, answer: 'D', explanationVi: 'Hỏi vì sao mệt, đáp bằng 因为 "vì tối qua ngủ muộn quá".' }),
            choice('h2e1-57', 'reading', { stemZh: '你看书看得多吗？', options: e1r4b, answer: 'C', explanationVi: 'Đáp "tối nào tôi cũng đọc một tiếng".' }),
            choice('h2e1-58', 'reading', { stemZh: '我下个星期去上海旅游。', options: e1r4b, answer: 'A', explanationVi: 'Nghe bạn đi du lịch, đáp "hay quá, tôi cũng muốn đi xem".' }),
            choice('h2e1-59', 'reading', { stemZh: '要我送你去火车站吗？', options: e1r4b, answer: 'B', explanationVi: 'Từ chối lời đề nghị: 不用了，我自己去就可以.' }),
            choice('h2e1-60', 'reading', { stemZh: '王老师给你打电话说什么了？', options: e1r4b, answer: 'F', explanationVi: 'Hỏi thầy nói gì, đáp "thầy nói hôm nay không đến dạy được". Câu E là câu thừa.' }),
          ],
        },
      ],
    },
  ],
};

// ---------------------------------------------------------------- Đề số 2
const e2l2a = pics('plane', 'cake', 'tea', 'shopping', 'sleep', 'watch');
const e2l2b = pics('bike', 'school', 'call', 'flower', 'hospital', 'music');
const e2r1 = pics('bus', 'milk', 'rain', 'shopping', 'read', 'sleep');
const e2r2 = textOptions('A|可能|kěnéng', 'B|介绍|jièshào', 'C|便宜|piányi', 'D|希望|xīwàng', 'E|第一|dì-yī', 'F|但是|dànshì');
const e2r4a = textOptions('A|他去上海旅游了。', 'B|对，就在学校旁边。', 'C|别着急，我帮你一起找。', 'D|我觉得很好看。', 'E|是的，我们已经认识三年了。', 'F|不用谢，这是我应该做的。');
const e2r4b = textOptions('A|我要一碗面条。', 'B|六点半，我们还有时间。', 'C|他身体不太好，在家休息呢。', 'D|是啊，比昨天冷多了。', 'E|因为我想去中国工作。', 'F|那我们明天再去吧。');

const exam2: HskExam = {
  id: 'hsk2-de-2',
  level: 2,
  number: 2,
  title: 'Đề số 2',
  durationMin: 55,
  maxScore: 200,
  passScore: 120,
  source: 'original',
  sections: [
    {
      skill: 'listening',
      parts: [
        {
          id: 'l1', title: 'Phần 1', instructionVi: L1,
          questions: [
            judge('h2e2-01', 'listening', { audioZh: '我们一起去游泳吧。', picture: 'run', answer: false, explanationVi: '游泳 là "bơi", còn hình là chạy bộ.' }),
            judge('h2e2-02', 'listening', { audioZh: '我的猫喜欢在沙发上睡觉。', picture: 'cat', answer: true, explanationVi: 'Câu nói về 猫 "con mèo".' }),
            judge('h2e2-03', 'listening', { audioZh: '他在火车站等朋友。', picture: 'train', answer: true, explanationVi: '火车站 là "ga tàu hỏa".' }),
            judge('h2e2-04', 'listening', { audioZh: '这些鸡蛋是今天早上买的。', picture: 'egg', answer: true, explanationVi: '鸡蛋 là "trứng gà".' }),
            judge('h2e2-05', 'listening', { audioZh: '你看，外面的雪多大啊！', picture: 'sun', answer: false, explanationVi: '雪 là "tuyết", còn hình là trời nắng.' }),
            judge('h2e2-06', 'listening', { audioZh: '我今天想吃面条。', picture: 'fish', answer: false, explanationVi: '面条 (miàntiáo) là "mì", còn hình là con cá.' }),
            judge('h2e2-07', 'listening', { audioZh: '弟弟正在看电视。', picture: 'tv', answer: true, explanationVi: '看电视 là "xem tivi".' }),
            judge('h2e2-08', 'listening', { audioZh: '请把门开一下。', picture: 'door', answer: true, explanationVi: '门 (mén) là "cửa".' }),
            judge('h2e2-09', 'listening', { audioZh: '我买了一个新电脑。', picture: 'computer', answer: true, explanationVi: '电脑 là "máy tính".' }),
            judge('h2e2-10', 'listening', { audioZh: '这是我女儿，她今年两岁。', picture: 'baby', answer: true, explanationVi: 'Con gái hai tuổi, hợp với hình em bé.' }),
          ],
        },
        {
          id: 'l2a', title: 'Phần 2 (câu 11–15)', instructionVi: L2,
          questions: [
            choice('h2e2-11', 'listening', { audioZh: '男：你喝咖啡还是茶？女：咖啡吧，谢谢。', options: e2l2a, answer: 'C', explanationVi: 'Chủ đề đồ uống, chọn hình tách đồ uống.' }),
            choice('h2e2-12', 'listening', { audioZh: '女：你几点的飞机？男：晚上八点的。', options: e2l2a, answer: 'A', explanationVi: '飞机 là "máy bay".' }),
            choice('h2e2-13', 'listening', { audioZh: '男：别看电视了，已经很晚了。女：好，我现在就去睡觉。', options: e2l2a, answer: 'E', explanationVi: '去睡觉 "đi ngủ".' }),
            choice('h2e2-14', 'listening', { audioZh: '女：这块手表真漂亮，多少钱？男：两千块。', options: e2l2a, answer: 'F', explanationVi: '手表 là "đồng hồ đeo tay".' }),
            choice('h2e2-15', 'listening', { audioZh: '男：周末你做什么了？女：我和妈妈去买东西了。', options: e2l2a, answer: 'D', explanationVi: '买东西 "mua sắm". Hình bánh là hình thừa.' }),
          ],
        },
        {
          id: 'l2b', title: 'Phần 2 (câu 16–20)', instructionVi: L2,
          questions: [
            choice('h2e2-16', 'listening', { audioZh: '女：你在给谁打电话？男：给我哥哥。', options: e2l2b, answer: 'C', explanationVi: '打电话 là "gọi điện thoại".' }),
            choice('h2e2-17', 'listening', { audioZh: '男：这些花是送给谁的？女：送给我的老师。', options: e2l2b, answer: 'D', explanationVi: '花 là "hoa".' }),
            choice('h2e2-18', 'listening', { audioZh: '女：你的自行车是新买的吗？男：是的，昨天刚买的。', options: e2l2b, answer: 'A', explanationVi: '自行车 (zìxíngchē) là "xe đạp".' }),
            choice('h2e2-19', 'listening', { audioZh: '男：你喜欢听什么歌？女：我喜欢听中国歌。', options: e2l2b, answer: 'F', explanationVi: '听歌 "nghe nhạc".' }),
            choice('h2e2-20', 'listening', { audioZh: '女：孩子们都去上学了吗？男：是的，七点半就走了。', options: e2l2b, answer: 'B', explanationVi: '上学 "đi học". Hình bệnh viện là hình thừa.' }),
          ],
        },
        {
          id: 'l3', title: 'Phần 3', instructionVi: L3,
          questions: [
            choice('h2e2-21', 'listening', { audioZh: '男：你家离这儿远吗？女：不远，走路五分钟就到。', questionZh: '问：女的家离这儿多远？', options: o3('很远|hěn yuǎn', '走路五分钟|zǒulù wǔ fēnzhōng', '坐车五分钟|zuò chē wǔ fēnzhōng'), answer: 'B', explanationVi: '走路五分钟就到 "đi bộ năm phút là tới".' }),
            choice('h2e2-22', 'listening', { audioZh: '女：你昨天为什么没来上课？男：我生病了。', questionZh: '问：男的为什么没去上课？', options: o3('生病了|shēng bìng le', '起晚了|qǐ wǎn le', '去旅游了|qù lǚyóu le'), answer: 'A', explanationVi: '生病了 "bị ốm".' }),
            choice('h2e2-23', 'listening', { audioZh: '男：这个西瓜多少钱一斤？女：两块五。', questionZh: '问：西瓜多少钱一斤？', options: o3('两块|liǎng kuài', '两块五|liǎng kuài wǔ', '五块|wǔ kuài'), answer: 'B', explanationVi: '两块五 là 2,5 tệ.' }),
            choice('h2e2-24', 'listening', { audioZh: '女：你妹妹会说汉语吗？男：会说一点儿，她在学校学过。', questionZh: '问：妹妹的汉语怎么样？', options: o3('说得很好|shuō de hěn hǎo', '会说一点儿|huì shuō yìdiǎnr', '不会说|bú huì shuō'), answer: 'B', explanationVi: '会说一点儿 "biết nói một chút".' }),
            choice('h2e2-25', 'listening', { audioZh: '男：我们几点在门口见？女：九点吧，别晚了。', questionZh: '问：他们几点见？', options: o3('八点|bā diǎn', '九点|jiǔ diǎn', '十点|shí diǎn'), answer: 'B', explanationVi: '九点 "chín giờ".' }),
            choice('h2e2-26', 'listening', { audioZh: '女：您找谁？男：我找张经理，他在吗？', questionZh: '问：男的要找谁？', options: o3('张老师|Zhāng lǎoshī', '张医生|Zhāng yīshēng', '张经理|Zhāng jīnglǐ'), answer: 'C', explanationVi: '张经理 "giám đốc Trương".' }),
            choice('h2e2-27', 'listening', { audioZh: '男：今天是几号？女：二十六号，后天就是你的生日了。', questionZh: '问：男的的生日是几号？', options: o3('二十六号|èrshíliù hào', '二十七号|èrshíqī hào', '二十八号|èrshíbā hào'), answer: 'C', explanationVi: 'Hôm nay ngày 26, 后天 "ngày kia" là ngày 28.' }),
            choice('h2e2-28', 'listening', { audioZh: '女：这道题你会做吗？男：会，我来告诉你。', questionZh: '问：男的要做什么？', options: o3('告诉女的怎么做题|gàosu nǚ de zěnme zuò tí', '去上课|qù shàng kè', '问老师|wèn lǎoshī'), answer: 'A', explanationVi: '我来告诉你 "để tôi chỉ cho bạn".' }),
            choice('h2e2-29', 'listening', { audioZh: '男：你觉得这个菜怎么样？女：很好吃，就是有点儿贵。', questionZh: '问：女的觉得菜怎么样？', options: o3('不好吃|bù hǎochī', '好吃但有点儿贵|hǎochī dàn yǒudiǎnr guì', '很便宜|hěn piányi'), answer: 'B', explanationVi: '很好吃，就是有点儿贵 "rất ngon, chỉ có điều hơi đắt".' }),
            choice('h2e2-30', 'listening', { audioZh: '女：你每天几点起床？男：六点，因为我要去跑步。', questionZh: '问：男的为什么六点起床？', options: o3('要去上班|yào qù shàng bān', '要去跑步|yào qù pǎobù', '要做早饭|yào zuò zǎofàn'), answer: 'B', explanationVi: '因为我要去跑步 "vì tôi phải đi chạy bộ".' }),
          ],
        },
        {
          id: 'l4', title: 'Phần 4', instructionVi: L4,
          questions: [
            choice('h2e2-31', 'listening', { audioZh: '男：你好，请问有房间吗？女：有，您要住几天？男：三天。女：好的，一天四百块。', questionZh: '问：男的要住几天？', options: o3('一天|yì tiān', '三天|sān tiān', '四天|sì tiān'), answer: 'B', explanationVi: 'Anh ấy trả lời 三天 "ba ngày"; 四百块 là giá một ngày.' }),
            choice('h2e2-32', 'listening', { audioZh: '女：你看见我的手机了吗？男：没有，你再找找。女：啊，在我的包里。男：你总是这样。', questionZh: '问：手机在哪儿？', options: o3('桌子上|zhuōzi shang', '包里|bāo li', '椅子上|yǐzi shang'), answer: 'B', explanationVi: '在我的包里 "ở trong túi của tôi".' }),
            choice('h2e2-33', 'listening', { audioZh: '男：这次考试你考得怎么样？女：不太好，题太多了。男：没关系，下次努力。女：谢谢你。', questionZh: '问：女的考得怎么样？', options: o3('很好|hěn hǎo', '不太好|bú tài hǎo', '没参加|méi cānjiā'), answer: 'B', explanationVi: '不太好 "không tốt lắm".' }),
            choice('h2e2-34', 'listening', { audioZh: '女：你们公司离家远吗？男：很远，开车要一个小时。女：那你每天几点出门？男：七点。', questionZh: '问：男的每天开车上班要多长时间？', options: o3('半个小时|bàn ge xiǎoshí', '一个小时|yí ge xiǎoshí', '两个小时|liǎng ge xiǎoshí'), answer: 'B', explanationVi: '开车要一个小时 "lái xe mất một tiếng".' }),
            choice('h2e2-35', 'listening', { audioZh: '男：下午我们去打篮球吧。女：下午可能会下雨。男：那我们去看电影吧。女：好主意。', questionZh: '问：他们下午最可能做什么？', options: o3('打篮球|dǎ lánqiú', '看电影|kàn diànyǐng', '在家睡觉|zài jiā shuìjiào'), answer: 'B', explanationVi: 'Có thể mưa nên đổi sang xem phim, cô gái đồng ý 好主意.' }),
          ],
        },
      ],
    },
    {
      skill: 'reading',
      parts: [
        {
          id: 'r1', title: 'Phần 1', instructionVi: R1,
          questions: [
            choice('h2e2-36', 'reading', { stemZh: '公共汽车来了，快上车吧。', stemPinyin: 'Gōnggòng qìchē lái le, kuài shàng chē ba.', options: e2r1, answer: 'A', explanationVi: '公共汽车 là "xe buýt".' }),
            choice('h2e2-37', 'reading', { stemZh: '我每天早上都喝一杯牛奶。', stemPinyin: 'Wǒ měi tiān zǎoshang dōu hē yì bēi niúnǎi.', options: e2r1, answer: 'B', explanationVi: '牛奶 là "sữa bò".' }),
            choice('h2e2-38', 'reading', { stemZh: '外面下雨了，你出门要小心。', stemPinyin: 'Wàimiàn xià yǔ le, nǐ chū mén yào xiǎoxīn.', options: e2r1, answer: 'C', explanationVi: '下雨 là "mưa".' }),
            choice('h2e2-39', 'reading', { stemZh: '我很累，想早点儿睡觉。', stemPinyin: 'Wǒ hěn lèi, xiǎng zǎo diǎnr shuìjiào.', options: e2r1, answer: 'F', explanationVi: '睡觉 là "ngủ".' }),
            choice('h2e2-40', 'reading', { stemZh: '这本书很有意思，你也看看吧。', stemPinyin: 'Zhè běn shū hěn yǒu yìsi, nǐ yě kànkan ba.', options: e2r1, answer: 'E', explanationVi: '书 là "sách". Hình túi mua sắm là hình thừa.' }),
          ],
        },
        {
          id: 'r2', title: 'Phần 2', instructionVi: R2,
          questions: [
            choice('h2e2-41', 'reading', { stemZh: '这是我（　　）次来中国。', stemPinyin: 'Zhè shì wǒ (　) cì lái Zhōngguó.', options: e2r2, answer: 'E', explanationVi: '第一次 "lần đầu tiên".' }),
            choice('h2e2-42', 'reading', { stemZh: '我来（　　）一下，这是我的朋友小李。', stemPinyin: 'Wǒ lái (　) yíxià, zhè shì wǒ de péngyou Xiǎo Lǐ.', options: e2r2, answer: 'B', explanationVi: '介绍一下 "giới thiệu một chút".' }),
            choice('h2e2-43', 'reading', { stemZh: '这件衣服很漂亮，（　　）有点儿贵。', stemPinyin: 'Zhè jiàn yīfu hěn piàoliang, (　) yǒudiǎnr guì.', options: e2r2, answer: 'F', explanationVi: '但是 "nhưng" nối hai ý trái nhau: đẹp nhưng đắt.' }),
            choice('h2e2-44', 'reading', { stemZh: '天阴了，下午（　　）会下雨。', stemPinyin: 'Tiān yīn le, xiàwǔ (　) huì xià yǔ.', options: e2r2, answer: 'A', explanationVi: '可能会 "có thể sẽ".' }),
            choice('h2e2-45', 'reading', { stemZh: '我（　　）明年能去北京学习。', stemPinyin: 'Wǒ (　) míngnián néng qù Běijīng xuéxí.', options: e2r2, answer: 'D', explanationVi: '希望 "hy vọng" + mệnh đề. 便宜 là từ thừa.' }),
          ],
        },
        {
          id: 'r3', title: 'Phần 3', instructionVi: R3,
          questions: [
            judge('h2e2-46', 'reading', { stemZh: '我哥哥很喜欢运动，每天下班以后都去跑步，周末还去踢足球。', questionZh: '★ 哥哥只在周末运动。', answer: false, explanationVi: 'Anh ấy chạy bộ 每天 "mỗi ngày", không chỉ cuối tuần.' }),
            judge('h2e2-47', 'reading', { stemZh: '今天是星期六，商店里买东西的人特别多，我们明天再来吧。', questionZh: '★ 今天商店里人很多。', answer: true, explanationVi: '买东西的人特别多 "người mua hàng rất đông".' }),
            judge('h2e2-48', 'reading', { stemZh: '我的中国朋友叫王小雨，她是大学老师，教英语。', questionZh: '★ 王小雨是学生。', answer: false, explanationVi: 'Cô ấy là 大学老师 "giảng viên đại học".' }),
            judge('h2e2-49', 'reading', { stemZh: '这个西瓜看起来不大，但是很甜，也很便宜。', questionZh: '★ 这个西瓜不贵。', answer: true, explanationVi: '很便宜 "rất rẻ", tức là không đắt.' }),
            judge('h2e2-50', 'reading', { stemZh: '我昨天晚上十二点才睡，今天早上七点就起床了，现在有点儿累。', questionZh: '★ 他昨天睡得很早。', answer: false, explanationVi: '十二点才睡 "mãi 12 giờ mới ngủ", tức là ngủ muộn.' }),
          ],
        },
        {
          id: 'r4a', title: 'Phần 4 (câu 51–55)', instructionVi: R4,
          questions: [
            choice('h2e2-51', 'reading', { stemZh: '谢谢你帮我。', options: e2r4a, answer: 'F', explanationVi: 'Đáp lời cảm ơn: 不用谢 "không cần cảm ơn".' }),
            choice('h2e2-52', 'reading', { stemZh: '你们是老朋友了吧？', options: e2r4a, answer: 'E', explanationVi: 'Đáp "đúng, chúng tôi quen nhau ba năm rồi".' }),
            choice('h2e2-53', 'reading', { stemZh: '王经理这几天怎么没来公司？', options: e2r4a, answer: 'A', explanationVi: 'Hỏi vì sao vắng, đáp "anh ấy đi Thượng Hải du lịch".' }),
            choice('h2e2-54', 'reading', { stemZh: '你家就在那儿吗？', options: e2r4a, answer: 'B', explanationVi: 'Đáp "đúng, ngay cạnh trường học".' }),
            choice('h2e2-55', 'reading', { stemZh: '我的钱包找不到了。', options: e2r4a, answer: 'C', explanationVi: 'Đáp "đừng lo, tôi giúp bạn tìm". Câu D là câu thừa.' }),
          ],
        },
        {
          id: 'r4b', title: 'Phần 4 (câu 56–60)', instructionVi: R4,
          questions: [
            choice('h2e2-56', 'reading', { stemZh: '今天真冷啊！', options: e2r4b, answer: 'D', explanationVi: 'Đồng ý: 是啊，比昨天冷多了.' }),
            choice('h2e2-57', 'reading', { stemZh: '你为什么学汉语？', options: e2r4b, answer: 'E', explanationVi: 'Hỏi 为什么, đáp bằng 因为.' }),
            choice('h2e2-58', 'reading', { stemZh: '您好，您要吃点儿什么？', options: e2r4b, answer: 'A', explanationVi: 'Gọi món: 我要一碗面条 "cho tôi một bát mì".' }),
            choice('h2e2-59', 'reading', { stemZh: '电影几点开始？', options: e2r4b, answer: 'B', explanationVi: 'Hỏi giờ, đáp 六点半.' }),
            choice('h2e2-60', 'reading', { stemZh: '你爷爷怎么样了？', options: e2r4b, answer: 'C', explanationVi: 'Hỏi thăm sức khỏe, đáp "sức khỏe không tốt lắm, đang nghỉ ở nhà". Câu F là câu thừa.' }),
          ],
        },
      ],
    },
  ],
};

export const HSK2_EXAMS: HskExam[] = [exam1, exam2];

export const HSK2_WRITING_PARTS: HskPart[] = [
  {
    id: 'w-order',
    title: 'Sắp xếp câu',
    instructionVi: 'Bấm các cụm từ theo đúng thứ tự để tạo thành câu.',
    questions: [
      order('h2w-01', ['去吃饭', '我们', '吧', '一起'], ['我们一起去吃饭吧'], '一起 đứng trước động từ; 吧 ở cuối câu để rủ rê.'),
      order('h2w-02', ['昨天', '今天', '冷', '比'], ['今天比昨天冷'], 'A 比 B + tính từ: "A … hơn B".'),
      order('h2w-03', ['回家', '他', '了', '已经'], ['他已经回家了'], '已经 + động từ + 了: "đã… rồi".'),
      order('h2w-04', ['说得', '他', '很好', '汉语'], ['他汉语说得很好'], 'Bổ ngữ trạng thái: động từ + 得 + tính từ.'),
      order('h2w-05', ['所以', '因为下雨', '没去跑步', '我'], ['因为下雨所以我没去跑步'], 'Cặp 因为…所以… "vì… nên…".'),
      order('h2w-06', ['给', '我', '打电话', '妈妈'], ['我给妈妈打电话'], '给 + người + 打电话 "gọi điện cho ai".'),
      order('h2w-07', ['上课', '他们', '呢', '正在'], ['他们正在上课呢'], '正在…呢 "đang…".'),
    ],
  },
  {
    id: 'w-typing',
    title: 'Viết chữ theo pinyin',
    instructionVi: 'Gõ chữ Hán đúng với pinyin.',
    questions: [
      typing('h2w-08', 'shǒujī', ['手机'], '手机 "điện thoại di động".'),
      typing('h2w-09', 'yùndòng', ['运动'], '运动 "vận động, thể thao".'),
      typing('h2w-10', 'shēngrì', ['生日'], '生日 "sinh nhật".'),
      typing('h2w-11', 'kāfēi', ['咖啡'], '咖啡 "cà phê".'),
      typing('h2w-12', 'lǚyóu', ['旅游'], '旅游 "du lịch".'),
      typing('h2w-13', 'zhǔnbèi', ['准备'], '准备 "chuẩn bị".'),
    ],
  },
];
