// Three turns per city. Each prompt has a specific intent, short grammar tip and accepted variants.
function turn(prompt: string, translation: string, task: string, sample: string, pinyin: string, tip: string, alternatives: string[] = []) {
  return { prompt, translation, task, sample, pinyin, tip, alternatives };
}
export const missions = [
  { name: 'Gọi món', role: 'Khách ở quán ăn', turns: [
    turn('您想吃什么？','Anh chị muốn ăn gì?','Gọi một bát mì.', '我要一碗面。','Wǒ yào yì wǎn miàn.', 'Dùng 一碗 trước món ăn đựng trong bát.', ['来一碗面','我想要一碗面条','我要一碗面条','我想吃一碗面','一碗面']),
    turn('要辣的吗？','Có ăn cay không ạ?','Nhờ quán đừng cho ớt.', '请不要放辣椒。','Qǐng bú yào fàng làjiāo.', 'Đặt 不要 trước động từ 放 để dặn đừng cho thêm.', ['别放辣椒','不要辣','不辣','不要放辣椒','请别放辣椒']),
    turn('还需要什么？','Anh chị cần gì thêm?','Xin một cốc nước.', '请给我一杯水。','Qǐng gěi wǒ yì bēi shuǐ.', '给我 đi trước món bạn muốn xin.', ['我要一杯水','给我一杯水','来一杯水','一杯水']),
  ]},
  { name: 'Hỏi đường', role: 'Du khách ở ga tàu', turns: [
    turn('你要去哪儿？','Bạn muốn đi đâu?','Nói bạn muốn đến tường thành cổ.', '我想去古城墙。','Wǒ xiǎng qù gǔ chéngqiáng.', 'Đặt 想 trước 去 để nói ý định.', ['我要去古城墙','我去古城墙']),
    turn('你可以坐地铁。','Bạn có thể đi tàu điện ngầm.','Hỏi ga tàu điện ngầm ở đâu.', '地铁站在哪儿？','Dìtiězhàn zài nǎr?', 'Hỏi vị trí bằng 在 + 哪儿 hoặc 哪里.', ['地铁站在哪里','请问地铁站在哪里','请问地铁站在哪儿']),
    turn('就在前面。','Ngay phía trước.','Cảm ơn người chỉ đường.', '谢谢你！','Xièxie nǐ!', 'Thay 你 bằng 您 khi muốn lịch sự hơn.', ['谢谢您','谢谢','太谢谢了']),
  ]},
  { name: 'Mua quà', role: 'Khách mua gấu trúc bông', turns: [
    turn('您喜欢哪一个？','Bạn thích cái nào?','Nói bạn thích con gấu trúc này.', '我喜欢这只熊猫。','Wǒ xǐhuan zhè zhī xióngmāo.', 'Chỉ con vật ở gần bằng 这只.', ['我喜欢这个熊猫','我喜欢这只大熊猫']),
    turn('这个卖得很好。','Mẫu này bán chạy lắm.','Hỏi giá.', '这个多少钱？','Zhège duōshao qián?', 'Dùng 多少钱 để hỏi giá, không thêm 吗.', ['多少钱','这个怎么卖','这只熊猫多少钱']),
    turn('八十块。','Tám mươi tệ.','Hỏi xem có thể rẻ hơn một chút không.', '能便宜一点吗？','Néng piányi yìdiǎn ma?', '一点 đặt sau 便宜 để lời đề nghị nhẹ nhàng hơn.', ['可以便宜一点吗','能便宜点吗','便宜一点可以吗','能便宜一点儿吗']),
  ]},
  { name: 'Ngày đầu đi học', role: 'Sinh viên trao đổi', turns: [
    turn('你从哪里来？','Bạn đến từ đâu?','Giới thiệu bạn đến từ Việt Nam.', '我来自越南。','Wǒ láizì Yuènán.', '来自 đi trực tiếp với địa danh.', ['我从越南来','我是越南人']),
    turn('你在这里学什么？','Bạn học gì ở đây?','Nói bạn đang học tiếng Trung.', '我在学中文。','Wǒ zài xué Zhōngwén.', '在 trước động từ diễn tả hành động đang diễn ra.', ['我在学汉语','我学习中文','我学汉语','我在学习汉语']),
    turn('我们一起练习吧！','Mình cùng luyện nhé!','Đồng ý và hẹn gặp ngày mai.', '好，明天见！','Hǎo, míngtiān jiàn!', 'Đặt thời gian trước 见 khi hẹn gặp.', ['好啊明天见','好的明天见','明天见']),
  ]},
  { name: 'Đón khách ở Tây Hồ', role: 'Nhân viên bến thuyền', turns: [
    turn('我们想坐船。','Chúng tôi muốn đi thuyền.','Hỏi khách đi mấy người.', '请问几位？','Qǐngwèn jǐ wèi?', '位 là lượng từ lịch sự khi nói về khách.', ['请问您几位','你们几位','几位']),
    turn('两位，几点出发？','Hai người, mấy giờ khởi hành?','Báo thuyền khởi hành lúc ba giờ chiều.', '下午三点出发。','Xiàwǔ sān diǎn chūfā.', 'Thứ tự thường dùng là buổi, giờ rồi hành động.', ['船下午三点出发','下午三点','我们下午三点出发']),
    turn('在哪儿买票？','Mua vé ở đâu?','Mời khách mua vé ở đây.', '请在这里买票。','Qǐng zài zhèlǐ mǎi piào.', 'Cụm địa điểm 在这里 đứng trước 买票.', ['在这儿买票','请在这儿买票','在这里买票','这里可以买票']),
  ]},
  { name: 'Phỏng vấn việc làm', role: 'Ứng viên phiên dịch', turns: [
    turn('您想应聘什么职位？','Bạn ứng tuyển vị trí nào?','Nói bạn muốn làm phiên dịch.', '我想做翻译。','Wǒ xiǎng zuò fānyì.', 'Dùng 做 trước nghề nghiệp.', ['我想当翻译','我想应聘翻译','我想做一名翻译']),
    turn('你学中文多久了？','Bạn học tiếng Trung bao lâu rồi?','Trả lời đã học được ba năm.', '我学中文三年了。','Wǒ xué Zhōngwén sān nián le.', '了 cuối câu gợi việc học vẫn đang tiếp diễn.', ['我学了三年中文了','我学汉语三年了','三年了','我已经学了三年中文了']),
    turn('什么时候能上班？','Khi nào bạn có thể đi làm?','Nói thứ Hai tuần sau có thể bắt đầu.', '下周一可以上班。','Xià zhōuyī kěyǐ shàngbān.', 'Dùng 下周一 để chỉ thứ Hai tuần sau.', ['我下周一可以上班','下星期一可以上班','我下周一能上班','下周一']),
  ]},
];

export function matchReply(turn: (typeof missions)[number]['turns'][number], reply: string) {
  const clean = (s: string) => s.normalize('NFKC').replace(/[\p{P}\s]/gu, '').replaceAll('1','一').replaceAll('3','三');
  return [turn.sample, ...turn.alternatives].some(s => clean(s) === clean(reply));
}
