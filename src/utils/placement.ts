import type { Plan } from './journey';

export const focusLabels = { reading: 'Đọc hiểu', listening: 'Nghe hiểu', writing: 'Viết câu' };
type Question = { kind: Plan['focus']; text: string; choices: string[]; correct: number; tip: string };

export const placement: Question[] = [
  { kind:'reading', text:'她是我的老师。', choices:['Cô ấy là bạn tôi.', 'Cô ấy là giáo viên của tôi.', 'Tôi là học sinh.'], correct:1, tip:'老师 là giáo viên. 我的 mang nghĩa “của tôi”.' },
  { kind:'listening', text:'今天星期三。', choices:['Hôm nay là thứ Tư.', 'Hôm nay là thứ Ba.', 'Ngày mai là thứ Tư.'], correct:0, tip:'星期一 là thứ Hai, nên 星期三 là thứ Tư.' },
  { kind:'writing', text:'我每天早上七点 ___ 床。', choices:['上','坐','起'], correct:2, tip:'起床 có nghĩa là thức dậy.' },
  { kind:'listening', text:'他比我大两岁。', choices:['Anh ấy hai tuổi.', 'Anh ấy hơn tôi hai tuổi.', 'Anh ấy kém tôi hai tuổi.'], correct:1, tip:'A 比 B 大 nói A lớn tuổi hơn B.' },
  { kind:'reading', text:'除了星期天，图书馆每天都开门。', choices:['Thư viện nghỉ Chủ nhật.', 'Thư viện chỉ mở Chủ nhật.', 'Thư viện mở cả tuần.'], correct:0, tip:'除了…都… loại trừ ngày Chủ nhật.' },
  { kind:'writing', text:'请把门关 ___ ，外面很冷。', choices:['着','过','上'], correct:2, tip:'关上 nói tới kết quả đóng kín cửa.' },
  { kind:'listening', text:'要不是你提醒，我就忘了开会。', choices:['Tôi quên nhắc bạn.', 'Suýt nữa tôi quên họp.', 'Bạn đã quên họp.'], correct:1, tip:'要不是…就… diễn tả nếu không nhờ một điều thì đã xảy ra việc khác.' },
  { kind:'writing', text:'___ 遇到什么困难，他都不放弃。', choices:['无论','尽管','既然'], correct:0, tip:'无论…都… nghĩa là bất kể điều gì xảy ra.' },
  { kind:'reading', text:'这项提议尚未得到一致认可。', choices:['Đề xuất đã bị bác bỏ.', 'Đề xuất đang thực hiện.', 'Đề xuất chưa được nhất trí thông qua.'], correct:2, tip:'尚未 nghĩa là vẫn chưa. 一致 là nhất trí.' },
  { kind:'writing', text:'与其抱怨环境，___ 主动改变自己。', choices:['以至于','不如','何况'], correct:1, tip:'与其…不如… nêu phương án đáng chọn hơn.' },
  { kind:'listening', text:'这并非权宜之计，而是深思熟虑后的选择。', choices:['Đây là quyết định đã cân nhắc kỹ.', 'Đây là giải pháp tạm thời.', 'Chúng ta chưa quyết định.'], correct:0, tip:'权宜之计 chỉ kế tạm thời. 并非 phủ định nhận định ấy.' },
  { kind:'reading', text:'若一味追求速度，难免会顾此失彼。', choices:['Càng nhanh càng tốt.', 'Tốc độ giúp giảm sai sót.', 'Chỉ lo tốc độ thì dễ bỏ sót mặt khác.'], correct:2, tip:'顾此失彼 nghĩa là lo việc này mà bỏ quên việc kia.' },
];

export function evaluatePlacement(picks: number[], at = Date.now()): Plan {
  const errors = { reading: 0, writing: 0, listening: 0 };
  let score = 0;
  placement.forEach((q, i) => {
    if (picks[i] === q.correct) score++;
    else errors[q.kind]++;
  });
  const skills = Object.keys(errors) as Plan['focus'][];
  const focus = skills.sort((a, b) => errors[b] - errors[a])[0];
  return { level: Math.min(6, Math.floor(score / 2) + 1), score, focus, at };
}

export function dailyAction(plan: Plan, due: number, now = Date.now()) {
  const day = (time: number) => Math.floor((time + 7 * 3600_000) / 86400000);
  const index = Math.max(0, day(now) - day(plan.at)) % 7;
  const writeCharacters = plan.focus === 'writing' && plan.level <= 2;
  const practice = { title: focusLabels[plan.focus], path: writeCharacters ? '/viet-chu' : '/luyen-tap/sach/' + plan.level + '/' + plan.focus };
  const task = due ? { title: 'Ôn ' + due + ' từ đến hạn', path: '/flashcard' } : [
    practice, { title:'Nghe và nhắc lại', path:'/shadowing' },
    { title:'Luyện một từ', path:'/hoc?luyen=5' }, practice, { title:'Đọc truyện ngắn', path:'/doc' },
    { title:'Viết chữ Hán', path:'/viet-chu' }, { title:'Làm đề thử', path:'/luyen-tap/sach/' + plan.level },
  ][index];
  return { ...task, day: index + 1 };
}
