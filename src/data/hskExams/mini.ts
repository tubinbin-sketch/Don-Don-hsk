import type { HskExam, HskLevel } from '../../utils/hskExam';
import { choice, order, textOptions } from './builders';

// Each listening/reading item has a stem, question, three options, key and rationale.
type Item = [string, string, string, string, string, 'A' | 'B' | 'C', string];
type Writing = [string, string, string];
function mini(level: HskLevel, listen: Item[], read: Item[], write: Writing[]): HskExam {
  const id = 'hsk' + level + '-rut-gon';
  const section = (skill: 'reading' | 'listening', items: Item[]) => {
    const audio = skill === 'listening';
    return { skill, parts: [{
      id: id + skill, title: audio ? 'Nghe ý chính' : 'Đọc hiểu',
      instructionVi: audio ? 'Nghe câu rồi chọn đáp án phù hợp.' : 'Đọc đoạn văn và trả lời câu hỏi.',
      questions: items.map(([text, questionZh, a, b, c, answer, explanationVi], i) =>
        choice(id + skill + i, skill, {
          ...(audio ? { audioZh: text } : { stemZh: text }), questionZh, answer, explanationVi,
          options: textOptions('A|' + a, 'B|' + b, 'C|' + c),
        })),
    }] };
  };
  return {
    id, level, number: 1, title: 'Đề rút gọn · HSK ' + level, durationMin: level + 7,
    maxScore: 300, passScore: 180, source: 'original',
    sections: [section('listening', listen), section('reading', read), { skill: 'writing', parts: [{
      id: id + 'w', title: 'Hoàn thành câu', instructionVi: 'Chọn các cụm từ theo thứ tự để tạo câu tự nhiên.',
      questions: write.map(([tokens, answer, tip], i) => order(id + 'w' + i, tokens.split(' '), answer.split('|'), tip)),
    }] }],
  };
}

export const MINI_EXAMS = [
  mini(3, [
    ['从这里走到车站要十五分钟，坐车只要五分钟。','走路去要多久？','五分钟','十五分钟','半小时','B','走到 là đi bộ đến, mất 15 phút.'],
    ['我的手机没电了，可以借你的打个电话吗？','他想借什么？','手机','电脑','钱','A','Điện thoại hết pin nên người nói cần mượn điện thoại để gọi.'],
    ['李老师今天下午不在学校，明天上午才回来。','李老师什么时候回来？','今天上午','今天下午','明天上午','C','才 nhấn mạnh phải đến sáng mai thầy mới về.'],
  ], [
    ['天快黑了，小林打开了房间里的灯。','小林为什么开灯？','太热了','天快黑了','要出门','B','天快黑了 là trời sắp tối.'],
    ['妈妈给弟弟买了一双白鞋，可是鞋太小了。','这双鞋怎么样？','太贵','太大','太小','C','可是 chuyển ý sang vấn đề về kích cỡ đôi giày.'],
    ['小张每天骑车上班。今天下大雨，他坐了公共汽车。','小张今天怎么去上班？','坐公共汽车','骑车','走路','A','今天 yêu cầu chọn cách đi hôm nay, khác thói quen mỗi ngày.'],
  ], [
    ['了 我 作业 写完','我写完作业了|我写完了作业','完 sau 写 nói hành động đã hoàn tất.'],
    ['比我 她 跑得 快','她跑得比我快|她比我跑得快','得 nối động từ với phần đánh giá mức độ.'],
    ['一本书 桌子上 有','桌子上有一本书','Đặt địa điểm trước 有 khi nói có vật gì ở đó.'],
  ]),
  mini(4, [
    ['本来约好周六爬山，可天气预报说有暴雨，只好改到周日了。','他们最后决定哪天爬山？','周五','周六','周日','C','改到周日 là đổi sang Chủ nhật.'],
    ['这条裙子原价四百元，今天打八折。','现在多少钱？','三百二十元','八十元','二百元','A','打八折 nghĩa là trả 80% giá gốc.'],
    ['您先填好这张表，然后到三号窗口交费。','填表以后做什么？','取号','交费','拍照','B','然后 báo hiệu việc tiếp theo là đóng phí.'],
  ], [
    ['即使只有十分钟，她也要读几页书。','她有什么习惯？','经常看书','经常迟到','经常运动','A','即使…也… cho thấy dù ít thời gian cô ấy vẫn đọc.'],
    ['这份工作虽然收入不错，但经常出差，他希望多陪孩子，所以拒绝了。','他为什么拒绝？','工资太低','路太远','想多陪孩子','C','Lý do nằm ngay trước 所以.'],
    ['请在演出开始前十分钟入场。迟到的观众要等到休息时才能进去。','迟到的人什么时候能进去？','随时','休息时','第二天','B','要等到…才… nghĩa là phải chờ đến lúc nghỉ.'],
  ], [
    ['我 还给他了 把 那本书','我把那本书还给他了','把 đưa tân ngữ lên trước hành động hoàn trả.'],
    ['被 雨 我们的计划 打乱了','我们的计划被雨打乱了','Câu bị động đặt kế hoạch trước 被.'],
    ['越来越 了 天气 暖和','天气越来越暖和了','越来越 + tính từ diễn tả sự thay đổi dần.'],
  ]),
  mini(5, [
    ['我倒不是反对这个方案，只是觉得预算还得再算一遍。','说话人建议做什么？','放弃方案','增加人员','重新核算费用','C','倒不是 phủ nhận việc phản đối. 再算一遍 là tính lại.'],
    ['为了避开高峰，我们提前半小时出门，没想到路上还是堵得厉害。','结果怎么样？','仍然堵车','一路顺利','取消了行程','A','还是 cho thấy vẫn tắc đường dù đi sớm.'],
    ['这次展览原定月底结束，因参观人数较多，将延长一周。','展览为什么延期结束？','设备出了问题','观众多','天气不好','B','因 đưa ra nguyên nhân có nhiều khách tham quan.'],
  ], [
    ['不少人把忙碌当成效率的标志。其实，若没有明确的目标，忙上一天也可能一无所获。','作者强调什么？','延长时间','减少休息','明确目标','C','其实 đưa ra quan điểm thực của tác giả về mục tiêu rõ ràng.'],
    ['这家店从不在广告上花钱，顾客却越来越多，靠的是老顾客的推荐。','这家店主要靠什么吸引顾客？','低价','口碑','电视广告','B','Khách cũ giới thiệu là quảng bá qua danh tiếng truyền miệng.'],
    ['与其等所有条件都成熟了再行动，不如先从眼前能做的小事做起。','作者提倡什么？','从小事开始','耐心等待','避免尝试','A','不如 dẫn vào lựa chọn tác giả khuyến khích.'],
  ], [
    ['对 产生了 这次经历 他 深远的影响','这次经历对他产生了深远的影响','产生影响 là gây ảnh hưởng. Đối tượng đứng sau 对.'],
    ['在于 成功的关键 坚持','成功的关键在于坚持','关键在于 nêu yếu tố quyết định.'],
    ['值得 这个问题 进一步 讨论','这个问题值得进一步讨论','值得 đi với cụm động từ, 进一步 bổ nghĩa cho 讨论.'],
  ]),
  mini(6, [
    ['与其说这次失利源于技术上的欠缺，倒不如说是各部门之间缺乏协调。','说话人认为失利的主因是什么？','技术落后','配合不当','资源短缺','B','倒不如说 đưa ra cách giải thích được ưu tiên là thiếu phối hợp.'],
    ['我对他的才华从未有过怀疑，至于他能否带好团队，恐怕还得拭目以待。','说话人对他的领导能力持什么态度？','完全肯定','彻底否定','有待观察','C','拭目以待 nghĩa là chờ xem kết quả.'],
    ['这项规定的初衷固然是好的，但执行起来却给基层增添了不少负担。','说话人关注的主要问题是什么？','落实中的负担','制定的动机','公布的时间','A','固然…但… chuyển trọng tâm từ ý định sang gánh nặng thực thi.'],
  ], [
    ['一项研究若只公布符合预期的结果，而对相反的数据避而不谈，其结论再动人也难以令人信服。','作者质疑的是哪种做法？','选择性披露','重复实验','公开原始数据','A','只公布 và 避而不谈 cho thấy việc công bố có chọn lọc.'],
    ['老街的修缮若一味追求整齐划一，反倒可能抹去岁月留下的痕迹，使它失去原有的韵味。','作者担心什么？','工程延误','游客过多','特色消失','C','抹去痕迹 và 失去韵味 đều gợi sự mất bản sắc.'],
    ['所谓倾听，并非一言不发地等待对方说完，而是暂时搁置自己的成见，试图理解对方的处境。','真正的倾听需要什么？','保持沉默','放下偏见','立即反驳','B','搁置成见 tương đương với tạm gác định kiến.'],
  ], [
    ['绝非 习惯的养成 一朝一夕之功','习惯的养成绝非一朝一夕之功','绝非 nhấn mạnh hình thành thói quen cần thời gian.'],
    ['未必 表面的平静 意味着 矛盾的消失','表面的平静未必意味着矛盾的消失','未必 đứng trước động từ để biểu thị điều chưa chắc chắn.'],
    ['在很大程度上 取决于 改革的成效 执行力度','改革的成效在很大程度上取决于执行力度','在很大程度上 bổ nghĩa cho 取决于, nghĩa là phụ thuộc phần lớn vào.'],
  ]),
];
