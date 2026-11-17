/**
 * Đề luyện HSK 1 do nhóm 汉萌羊 HSK tự soạn theo cấu trúc đề HSK 1:
 * Nghe 20 câu (4 phần), Đọc 20 câu (4 phần), 40 phút, 200 điểm, đạt 120.
 * Không chép từ đề thi thật. Từ vựng giữ trong phạm vi HSK 1.
 */
import type { HskExam, HskPart } from '../../utils/hskExam';
import { choice, judge, order, pics, textOptions, typing } from './builders';

const L1 = 'Nghe một từ, xem hình. Hình khớp với từ thì chọn Đúng, không khớp thì chọn Sai.';
const L2 = 'Nghe một câu, chọn hình phù hợp.';
const L3 = 'Nghe đoạn hội thoại, chọn hình phù hợp. Có một hình thừa.';
const L4 = 'Nghe câu nói và câu hỏi, chọn câu trả lời đúng.';
const R1 = 'Xem hình và từ. Từ đúng với hình thì chọn Đúng, không đúng thì chọn Sai.';
const R2 = 'Đọc câu, chọn hình phù hợp. Có một hình thừa.';
const R3 = 'Đọc câu hỏi, chọn câu trả lời phù hợp. Có một câu thừa.';
const R4 = 'Chọn từ thích hợp điền vào chỗ trống. Có một từ thừa.';

// ---------------------------------------------------------------- Đề số 1
const e1p3 = pics('call', 'eat', 'shopping', 'tv', 'dog', 'cake');
const e1r2 = pics('taxi', 'read', 'rain', 'water', 'clothes', 'sleep');
const e1r3 = textOptions('A|我是中国人。|Wǒ shì Zhōngguó rén.', 'B|七月八号。|Qī yuè bā hào.', 'C|不客气。|Bú kèqi.', 'D|三点。|Sān diǎn.', 'E|在桌子上。|Zài zhuōzi shang.', 'F|好的，谢谢！|Hǎo de, xièxie!');
const e1r4 = textOptions('A|名字|míngzi', 'B|喜欢|xǐhuan', 'C|几|jǐ', 'D|认识|rènshi', 'E|在|zài', 'F|会|huì');

const exam1: HskExam = {
  id: 'hsk1-de-1',
  level: 1,
  number: 1,
  title: 'Đề số 1',
  durationMin: 40,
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
            judge('h1e1-01', 'listening', { audioZh: '飞机', picture: 'plane', answer: true, explanationVi: '飞机 (fēijī) là "máy bay", đúng với hình máy bay.' }),
            judge('h1e1-02', 'listening', { audioZh: '猫', picture: 'dog', answer: false, explanationVi: '猫 (māo) là "con mèo", nhưng hình là con chó (狗 gǒu).' }),
            judge('h1e1-03', 'listening', { audioZh: '看书', picture: 'read', answer: true, explanationVi: '看书 (kàn shū) là "đọc sách", đúng với hình quyển sách đang mở.' }),
            judge('h1e1-04', 'listening', { audioZh: '下雨', picture: 'sun', answer: false, explanationVi: '下雨 (xià yǔ) là "trời mưa", nhưng hình là trời nắng.' }),
            judge('h1e1-05', 'listening', { audioZh: '苹果', picture: 'apple', answer: true, explanationVi: '苹果 (píngguǒ) là "quả táo", đúng với hình.' }),
          ],
        },
        {
          id: 'l2', title: 'Phần 2', instructionVi: L2,
          questions: [
            choice('h1e1-06', 'listening', { audioZh: '我喜欢喝茶。', options: pics('tea', 'water', 'milk'), answer: 'A', explanationVi: '喝茶 (hē chá) là "uống trà", nên chọn hình tách trà.' }),
            choice('h1e1-07', 'listening', { audioZh: '他在医院工作。', options: pics('school', 'hospital', 'store'), answer: 'B', explanationVi: '医院 (yīyuàn) là "bệnh viện".' }),
            choice('h1e1-08', 'listening', { audioZh: '我坐出租车去机场。', options: pics('bus', 'bike', 'taxi'), answer: 'C', explanationVi: '出租车 (chūzūchē) là "xe taxi".' }),
            choice('h1e1-09', 'listening', { audioZh: '今天很热。', options: pics('snow', 'sun', 'rain'), answer: 'B', explanationVi: '热 (rè) là "nóng", hợp với hình trời nắng.' }),
            choice('h1e1-10', 'listening', { audioZh: '我女儿在睡觉。', options: pics('sleep', 'eat', 'read'), answer: 'A', explanationVi: '睡觉 (shuìjiào) là "ngủ".' }),
          ],
        },
        {
          id: 'l3', title: 'Phần 3', instructionVi: L3,
          questions: [
            choice('h1e1-11', 'listening', { audioZh: '女：你在做什么？男：我在给妈妈打电话。', options: e1p3, answer: 'A', explanationVi: '打电话 (dǎ diànhuà) là "gọi điện thoại".' }),
            choice('h1e1-12', 'listening', { audioZh: '男：这是你的狗吗？女：是的，它叫大白。', options: e1p3, answer: 'E', explanationVi: 'Hai người nói về 狗 (gǒu) "con chó".' }),
            choice('h1e1-13', 'listening', { audioZh: '女：我们去商店买东西吧。男：好，我想买一些水果。', options: e1p3, answer: 'C', explanationVi: '去商店买东西 là "đi cửa hàng mua đồ".' }),
            choice('h1e1-14', 'listening', { audioZh: '男：你喜欢看电视吗？女：喜欢，我每天晚上都看。', options: e1p3, answer: 'D', explanationVi: '看电视 (kàn diànshì) là "xem tivi".' }),
            choice('h1e1-15', 'listening', { audioZh: '女：中午了，我们去吃饭吧。男：好，去哪儿吃？', options: e1p3, answer: 'B', explanationVi: '吃饭 (chī fàn) là "ăn cơm". Hình bánh sinh nhật là hình thừa.' }),
          ],
        },
        {
          id: 'l4', title: 'Phần 4', instructionVi: L4,
          questions: [
            choice('h1e1-16', 'listening', { audioZh: '我明天上午去北京。', questionZh: '问：他什么时候去北京？', options: textOptions('A|今天|jīntiān', 'B|明天上午|míngtiān shàngwǔ', 'C|明天下午|míngtiān xiàwǔ'), answer: 'B', explanationVi: 'Câu nói có 明天上午 "sáng mai".' }),
            choice('h1e1-17', 'listening', { audioZh: '这本书八十块钱。', questionZh: '问：这本书多少钱？', options: textOptions('A|十八块|shíbā kuài', 'B|八块|bā kuài', 'C|八十块|bāshí kuài'), answer: 'C', explanationVi: '八十 (bāshí) là 80; 十八 (shíbā) là 18, dễ nghe nhầm.' }),
            choice('h1e1-18', 'listening', { audioZh: '李老师是我的汉语老师。', questionZh: '问：李老师是谁？', options: textOptions('A|他的同学|tā de tóngxué', 'B|他的汉语老师|tā de Hànyǔ lǎoshī', 'C|他的医生|tā de yīshēng'), answer: 'B', explanationVi: 'Câu nói: 李老师是我的汉语老师 "thầy Lý là thầy dạy tiếng Hán của tôi".' }),
            choice('h1e1-19', 'listening', { audioZh: '我有三个中国朋友。', questionZh: '问：他有几个中国朋友？', options: textOptions('A|两个|liǎng gè', 'B|三个|sān gè', 'C|十个|shí gè'), answer: 'B', explanationVi: '三个 (sān gè) là "ba người".' }),
            choice('h1e1-20', 'listening', { audioZh: '王先生在饭店喝茶。', questionZh: '问：王先生在哪儿？', options: textOptions('A|饭店|fàndiàn', 'B|医院|yīyuàn', 'C|学校|xuéxiào'), answer: 'A', explanationVi: '在饭店 "ở nhà hàng".' }),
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
            judge('h1e1-21', 'reading', { picture: 'cat', stemZh: '猫', stemPinyin: 'māo', answer: true, explanationVi: '猫 là "con mèo", đúng với hình.' }),
            judge('h1e1-22', 'reading', { picture: 'plane', stemZh: '电脑', stemPinyin: 'diànnǎo', answer: false, explanationVi: '电脑 là "máy tính", còn hình là máy bay (飞机).' }),
            judge('h1e1-23', 'reading', { picture: 'tv', stemZh: '电视', stemPinyin: 'diànshì', answer: true, explanationVi: '电视 là "tivi", đúng với hình.' }),
            judge('h1e1-24', 'reading', { picture: 'apple', stemZh: '米饭', stemPinyin: 'mǐfàn', answer: false, explanationVi: '米饭 là "cơm", còn hình là quả táo (苹果).' }),
            judge('h1e1-25', 'reading', { picture: 'chair', stemZh: '椅子', stemPinyin: 'yǐzi', answer: true, explanationVi: '椅子 là "cái ghế", đúng với hình.' }),
          ],
        },
        {
          id: 'r2', title: 'Phần 2', instructionVi: R2,
          questions: [
            choice('h1e1-26', 'reading', { stemZh: '外面下雨了。', stemPinyin: 'Wàimiàn xià yǔ le.', options: e1r2, answer: 'C', explanationVi: '下雨 là "trời mưa".' }),
            choice('h1e1-27', 'reading', { stemZh: '我想喝水。', stemPinyin: 'Wǒ xiǎng hē shuǐ.', options: e1r2, answer: 'D', explanationVi: '喝水 là "uống nước".' }),
            choice('h1e1-28', 'reading', { stemZh: '我每天看书。', stemPinyin: 'Wǒ měi tiān kàn shū.', options: e1r2, answer: 'B', explanationVi: '看书 là "đọc sách".' }),
            choice('h1e1-29', 'reading', { stemZh: '这件衣服很漂亮。', stemPinyin: 'Zhè jiàn yīfu hěn piàoliang.', options: e1r2, answer: 'E', explanationVi: '衣服 là "quần áo".' }),
            choice('h1e1-30', 'reading', { stemZh: '我们坐出租车去吧。', stemPinyin: 'Wǒmen zuò chūzūchē qù ba.', options: e1r2, answer: 'A', explanationVi: '出租车 là "taxi". Hình người đang ngủ là hình thừa.' }),
          ],
        },
        {
          id: 'r3', title: 'Phần 3', instructionVi: R3,
          questions: [
            choice('h1e1-31', 'reading', { stemZh: '你是哪国人？', stemPinyin: 'Nǐ shì nǎ guó rén?', options: e1r3, answer: 'A', explanationVi: 'Hỏi quốc tịch, trả lời 我是中国人 "tôi là người Trung Quốc".' }),
            choice('h1e1-32', 'reading', { stemZh: '现在几点？', stemPinyin: 'Xiànzài jǐ diǎn?', options: e1r3, answer: 'D', explanationVi: 'Hỏi giờ, trả lời 三点 "ba giờ".' }),
            choice('h1e1-33', 'reading', { stemZh: '谢谢你！', stemPinyin: 'Xièxie nǐ!', options: e1r3, answer: 'C', explanationVi: 'Đáp lại lời cảm ơn bằng 不客气 "không có gì".' }),
            choice('h1e1-34', 'reading', { stemZh: '你的杯子在哪儿？', stemPinyin: 'Nǐ de bēizi zài nǎr?', options: e1r3, answer: 'E', explanationVi: 'Hỏi ở đâu, trả lời 在桌子上 "ở trên bàn".' }),
            choice('h1e1-35', 'reading', { stemZh: '今天几月几号？', stemPinyin: 'Jīntiān jǐ yuè jǐ hào?', options: e1r3, answer: 'B', explanationVi: 'Hỏi ngày tháng, trả lời 七月八号 "ngày 8 tháng 7". Câu F là câu thừa.' }),
          ],
        },
        {
          id: 'r4', title: 'Phần 4', instructionVi: R4,
          questions: [
            choice('h1e1-36', 'reading', { stemZh: '我很高兴（　　）你。', stemPinyin: 'Wǒ hěn gāoxìng (　) nǐ.', options: e1r4, answer: 'D', explanationVi: '很高兴认识你 "rất vui được quen bạn" là câu chào cố định.' }),
            choice('h1e1-37', 'reading', { stemZh: '你叫什么（　　）？', stemPinyin: 'Nǐ jiào shénme (　)?', options: e1r4, answer: 'A', explanationVi: '你叫什么名字 "bạn tên là gì".' }),
            choice('h1e1-38', 'reading', { stemZh: '我（　　）说一点儿汉语。', stemPinyin: 'Wǒ (　) shuō yìdiǎnr Hànyǔ.', options: e1r4, answer: 'F', explanationVi: '会 + động từ: "biết (làm gì)". 我会说一点儿汉语 "tôi biết nói một chút tiếng Hán".' }),
            choice('h1e1-39', 'reading', { stemZh: '你家有（　　）口人？', stemPinyin: 'Nǐ jiā yǒu (　) kǒu rén?', options: e1r4, answer: 'C', explanationVi: '几 hỏi số lượng nhỏ; 口 là lượng từ đếm người trong nhà.' }),
            choice('h1e1-40', 'reading', { stemZh: '我（　　）吃中国菜。', stemPinyin: 'Wǒ (　) chī Zhōngguó cài.', options: e1r4, answer: 'B', explanationVi: '喜欢 + động từ: "thích làm gì". 在 là từ thừa.' }),
          ],
        },
      ],
    },
  ],
};

// ---------------------------------------------------------------- Đề số 2
const e2p3 = pics('tv', 'read', 'call', 'shopping', 'home', 'tea');
const e2r2 = pics('eat', 'call', 'plane', 'sun', 'home', 'apple');
const e2r3 = textOptions('A|我二十岁。|Wǒ èrshí suì.', 'B|他是我的同学。|Tā shì wǒ de tóngxué.', 'C|我住在北京。|Wǒ zhù zài Běijīng.', 'D|是的，很好吃。|Shì de, hěn hǎochī.', 'E|不，我是老师。|Bù, wǒ shì lǎoshī.', 'F|明天见！|Míngtiān jiàn!');
const e2r4 = textOptions('A|哪儿|nǎr', 'B|都|dōu', 'C|想|xiǎng', 'D|太|tài', 'E|去|qù', 'F|些|xiē');

const exam2: HskExam = {
  id: 'hsk1-de-2',
  level: 1,
  number: 2,
  title: 'Đề số 2',
  durationMin: 40,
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
            judge('h1e2-01', 'listening', { audioZh: '电话', picture: 'phone', answer: true, explanationVi: '电话 (diànhuà) là "điện thoại".' }),
            judge('h1e2-02', 'listening', { audioZh: '米饭', picture: 'fish', answer: false, explanationVi: '米饭 (mǐfàn) là "cơm", còn hình là con cá.' }),
            judge('h1e2-03', 'listening', { audioZh: '出租车', picture: 'taxi', answer: true, explanationVi: '出租车 (chūzūchē) là "xe taxi".' }),
            judge('h1e2-04', 'listening', { audioZh: '睡觉', picture: 'eat', answer: false, explanationVi: '睡觉 (shuìjiào) là "ngủ", còn hình là bát đũa (ăn cơm).' }),
            judge('h1e2-05', 'listening', { audioZh: '衣服', picture: 'clothes', answer: true, explanationVi: '衣服 (yīfu) là "quần áo".' }),
          ],
        },
        {
          id: 'l2', title: 'Phần 2', instructionVi: L2,
          questions: [
            choice('h1e2-06', 'listening', { audioZh: '我在学校学习汉语。', options: pics('hospital', 'school', 'home'), answer: 'B', explanationVi: '学校 (xuéxiào) là "trường học".' }),
            choice('h1e2-07', 'listening', { audioZh: '我想买一个杯子。', options: pics('cup', 'book', 'chair'), answer: 'A', explanationVi: '杯子 (bēizi) là "cái cốc".' }),
            choice('h1e2-08', 'listening', { audioZh: '小狗在椅子下面。', options: pics('cat', 'dog', 'fish'), answer: 'B', explanationVi: '小狗 là "con chó con".' }),
            choice('h1e2-09', 'listening', { audioZh: '他每天开车去工作。', options: pics('car', 'bike', 'bus'), answer: 'A', explanationVi: '开车 (kāi chē) là "lái xe ô tô".' }),
            choice('h1e2-10', 'listening', { audioZh: '明天会下雨。', options: pics('sun', 'snow', 'rain'), answer: 'C', explanationVi: '下雨 là "mưa".' }),
          ],
        },
        {
          id: 'l3', title: 'Phần 3', instructionVi: L3,
          questions: [
            choice('h1e2-11', 'listening', { audioZh: '男：你在哪儿？女：我在家，我在看电视。', options: e2p3, answer: 'A', explanationVi: 'Câu cuối là 我在看电视 "tôi đang xem tivi". Hình ngôi nhà là hình thừa.' }),
            choice('h1e2-12', 'listening', { audioZh: '女：喂，是王老师吗？男：是我，你有什么事？', options: e2p3, answer: 'C', explanationVi: '喂 (wéi) là tiếng "alô" khi nghe điện thoại.' }),
            choice('h1e2-13', 'listening', { audioZh: '男：你喝什么？女：我喝茶，谢谢。', options: e2p3, answer: 'F', explanationVi: '喝茶 là "uống trà".' }),
            choice('h1e2-14', 'listening', { audioZh: '女：这些东西多少钱？男：一共九十块。', options: e2p3, answer: 'D', explanationVi: 'Hỏi giá 多少钱, nên là cảnh mua đồ.' }),
            choice('h1e2-15', 'listening', { audioZh: '男：你看什么书？女：一本汉语书，很好看。', options: e2p3, answer: 'B', explanationVi: '看书 là "đọc sách".' }),
          ],
        },
        {
          id: 'l4', title: 'Phần 4', instructionVi: L4,
          questions: [
            choice('h1e2-16', 'listening', { audioZh: '我昨天下午去商店了。', questionZh: '问：他昨天下午做什么了？', options: textOptions('A|去商店|qù shāngdiàn', 'B|去医院|qù yīyuàn', 'C|去学校|qù xuéxiào'), answer: 'A', explanationVi: '去商店了 "đã đi cửa hàng".' }),
            choice('h1e2-17', 'listening', { audioZh: '我儿子今年七岁。', questionZh: '问：他儿子多大了？', options: textOptions('A|六岁|liù suì', 'B|七岁|qī suì', 'C|十岁|shí suì'), answer: 'B', explanationVi: '七岁 là "bảy tuổi".' }),
            choice('h1e2-18', 'listening', { audioZh: '今天星期三，明天我去看朋友。', questionZh: '问：他星期几去看朋友？', options: textOptions('A|星期二|xīngqī\'èr', 'B|星期三|xīngqīsān', 'C|星期四|xīngqīsì'), answer: 'C', explanationVi: 'Hôm nay thứ Tư (星期三), "ngày mai" là thứ Năm (星期四).' }),
            choice('h1e2-19', 'listening', { audioZh: '天气太冷了，我不想去。', questionZh: '问：天气怎么样？', options: textOptions('A|很冷|hěn lěng', 'B|很热|hěn rè', 'C|下雨|xià yǔ'), answer: 'A', explanationVi: '太冷了 "lạnh quá".' }),
            choice('h1e2-20', 'listening', { audioZh: '我的电脑在桌子上。', questionZh: '问：电脑在哪儿？', options: textOptions('A|椅子下面|yǐzi xiàmiàn', 'B|桌子上|zhuōzi shang', 'C|杯子里|bēizi li'), answer: 'B', explanationVi: '在桌子上 "ở trên bàn".' }),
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
            judge('h1e2-21', 'reading', { picture: 'book', stemZh: '书', stemPinyin: 'shū', answer: true, explanationVi: '书 là "sách".' }),
            judge('h1e2-22', 'reading', { picture: 'taxi', stemZh: '飞机', stemPinyin: 'fēijī', answer: false, explanationVi: '飞机 là "máy bay", còn hình là taxi (出租车).' }),
            judge('h1e2-23', 'reading', { picture: 'phone', stemZh: '电话', stemPinyin: 'diànhuà', answer: true, explanationVi: '电话 là "điện thoại".' }),
            judge('h1e2-24', 'reading', { picture: 'water', stemZh: '茶', stemPinyin: 'chá', answer: false, explanationVi: '茶 là "trà", còn hình là cốc nước (水).' }),
            judge('h1e2-25', 'reading', { picture: 'dog', stemZh: '狗', stemPinyin: 'gǒu', answer: true, explanationVi: '狗 là "con chó".' }),
          ],
        },
        {
          id: 'r2', title: 'Phần 2', instructionVi: R2,
          questions: [
            choice('h1e2-26', 'reading', { stemZh: '今天天气很好。', stemPinyin: 'Jīntiān tiānqì hěn hǎo.', options: e2r2, answer: 'D', explanationVi: '天气很好 "thời tiết đẹp", hợp với hình trời nắng.' }),
            choice('h1e2-27', 'reading', { stemZh: '我们吃饭吧。', stemPinyin: 'Wǒmen chī fàn ba.', options: e2r2, answer: 'A', explanationVi: '吃饭 là "ăn cơm".' }),
            choice('h1e2-28', 'reading', { stemZh: '我坐飞机去北京。', stemPinyin: 'Wǒ zuò fēijī qù Běijīng.', options: e2r2, answer: 'C', explanationVi: '坐飞机 là "đi máy bay".' }),
            choice('h1e2-29', 'reading', { stemZh: '他在打电话。', stemPinyin: 'Tā zài dǎ diànhuà.', options: e2r2, answer: 'B', explanationVi: '打电话 là "gọi điện thoại".' }),
            choice('h1e2-30', 'reading', { stemZh: '我想吃苹果。', stemPinyin: 'Wǒ xiǎng chī píngguǒ.', options: e2r2, answer: 'F', explanationVi: '苹果 là "táo". Hình ngôi nhà là hình thừa.' }),
          ],
        },
        {
          id: 'r3', title: 'Phần 3', instructionVi: R3,
          questions: [
            choice('h1e2-31', 'reading', { stemZh: '你多大了？', stemPinyin: 'Nǐ duō dà le?', options: e2r3, answer: 'A', explanationVi: '多大 hỏi tuổi, trả lời 我二十岁.' }),
            choice('h1e2-32', 'reading', { stemZh: '那个人是谁？', stemPinyin: 'Nàge rén shì shéi?', options: e2r3, answer: 'B', explanationVi: '谁 hỏi "ai", trả lời 他是我的同学 "anh ấy là bạn học của tôi".' }),
            choice('h1e2-33', 'reading', { stemZh: '你住在哪儿？', stemPinyin: 'Nǐ zhù zài nǎr?', options: e2r3, answer: 'C', explanationVi: '住在哪儿 "sống ở đâu", trả lời 我住在北京.' }),
            choice('h1e2-34', 'reading', { stemZh: '中国菜好吃吗？', stemPinyin: 'Zhōngguó cài hǎochī ma?', options: e2r3, answer: 'D', explanationVi: 'Câu hỏi có/không với 吗, trả lời 是的，很好吃.' }),
            choice('h1e2-35', 'reading', { stemZh: '你是学生吗？', stemPinyin: 'Nǐ shì xuésheng ma?', options: e2r3, answer: 'E', explanationVi: 'Trả lời 不，我是老师 "không, tôi là giáo viên". Câu F là câu thừa.' }),
          ],
        },
        {
          id: 'r4', title: 'Phần 4', instructionVi: R4,
          questions: [
            choice('h1e2-36', 'reading', { stemZh: '你（　　）去哪儿？', stemPinyin: 'Nǐ (　) qù nǎr?', options: e2r4, answer: 'C', explanationVi: '想 + động từ: "muốn làm gì". 你想去哪儿 "bạn muốn đi đâu".' }),
            choice('h1e2-37', 'reading', { stemZh: '我们（　　）是学生。', stemPinyin: 'Wǒmen (　) shì xuésheng.', options: e2r4, answer: 'B', explanationVi: '都 "đều" đứng trước động từ: 我们都是学生.' }),
            choice('h1e2-38', 'reading', { stemZh: '今天（　　）热了！', stemPinyin: 'Jīntiān (　) rè le!', options: e2r4, answer: 'D', explanationVi: 'Cấu trúc 太…了 "quá…".' }),
            choice('h1e2-39', 'reading', { stemZh: '这（　　）水果很好吃。', stemPinyin: 'Zhè (　) shuǐguǒ hěn hǎochī.', options: e2r4, answer: 'F', explanationVi: '这些 "những… này" dùng cho số nhiều.' }),
            choice('h1e2-40', 'reading', { stemZh: '你的朋友在（　　）？', stemPinyin: 'Nǐ de péngyou zài (　)?', options: e2r4, answer: 'A', explanationVi: '在哪儿 "ở đâu". 去 là từ thừa.' }),
          ],
        },
      ],
    },
  ],
};

export const HSK1_EXAMS: HskExam[] = [exam1, exam2];

/** HSK 1 không có phần viết trong đề; đây là bài luyện viết thêm cho phần Luyện kỹ năng. */
export const HSK1_WRITING_PARTS: HskPart[] = [
  {
    id: 'w-order',
    title: 'Sắp xếp câu',
    instructionVi: 'Bấm các cụm từ theo đúng thứ tự để tạo thành câu.',
    questions: [
      order('h1w-01', ['是', '中国人', '我'], ['我是中国人'], 'Câu khẳng định: chủ ngữ 我 + 是 + danh từ.'),
      order('h1w-02', ['去', '北京', '我', '明天'], ['我明天去北京', '明天我去北京'], 'Từ chỉ thời gian 明天 đứng trước hoặc sau chủ ngữ, trước động từ.'),
      order('h1w-03', ['很', '漂亮', '这件衣服'], ['这件衣服很漂亮'], 'Chủ ngữ + 很 + tính từ.'),
      order('h1w-04', ['喜欢', '喝茶', '我们', '都'], ['我们都喜欢喝茶'], '都 đứng sau chủ ngữ, trước động từ.'),
      order('h1w-05', ['在', '学校', '他', '工作'], ['他在学校工作'], 'Chủ ngữ + 在 + nơi chốn + động từ.'),
      order('h1w-06', ['几点', '现在', '了'], ['现在几点了'], '现在 đứng đầu, 几点 hỏi giờ, 了 ở cuối câu.'),
    ],
  },
  {
    id: 'w-typing',
    title: 'Viết chữ theo pinyin',
    instructionVi: 'Gõ chữ Hán đúng với pinyin.',
    questions: [
      typing('h1w-07', 'nǐ hǎo', ['你好'], '你好 "xin chào".'),
      typing('h1w-08', 'xièxie', ['谢谢'], '谢谢 "cảm ơn".'),
      typing('h1w-09', 'péngyou', ['朋友'], '朋友 "bạn bè".'),
      typing('h1w-10', 'Zhōngguó', ['中国'], '中国 "Trung Quốc".'),
      typing('h1w-11', 'xuéxí', ['学习'], '学习 "học tập".'),
      typing('h1w-12', 'tiānqì', ['天气'], '天气 "thời tiết".'),
    ],
  },
];
