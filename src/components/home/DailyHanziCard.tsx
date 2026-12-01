import React from 'react';

/** 每日一字 — một chữ Hán và một thành ngữ mỗi ngày, xoay vòng theo ngày trong năm. */
const DAILY_CHARS = [
  { hanzi: '学', pinyin: 'xué', tone: 2, meaning: 'học', idiom: '学无止境', idiomPinyin: 'xué wú zhǐ jìng', idiomMeaning: 'Việc học không có điểm dừng' },
  { hanzi: '爱', pinyin: 'ài', tone: 4, meaning: 'yêu', idiom: '爱不释手', idiomPinyin: 'ài bù shì shǒu', idiomMeaning: 'Thích đến mức không rời tay' },
  { hanzi: '书', pinyin: 'shū', tone: 1, meaning: 'sách', idiom: '书山有路', idiomPinyin: 'shū shān yǒu lù', idiomMeaning: 'Núi sách có đường, chăm chỉ là lối' },
  { hanzi: '心', pinyin: 'xīn', tone: 1, meaning: 'tim, lòng', idiom: '一心一意', idiomPinyin: 'yì xīn yí yì', idiomMeaning: 'Một lòng một dạ' },
  { hanzi: '水', pinyin: 'shuǐ', tone: 3, meaning: 'nước', idiom: '水滴石穿', idiomPinyin: 'shuǐ dī shí chuān', idiomMeaning: 'Nước chảy đá mòn' },
  { hanzi: '山', pinyin: 'shān', tone: 1, meaning: 'núi', idiom: '人山人海', idiomPinyin: 'rén shān rén hǎi', idiomMeaning: 'Biển người đông đúc' },
  { hanzi: '月', pinyin: 'yuè', tone: 4, meaning: 'trăng, tháng', idiom: '花好月圆', idiomPinyin: 'huā hǎo yuè yuán', idiomMeaning: 'Hoa đẹp trăng tròn' },
  { hanzi: '马', pinyin: 'mǎ', tone: 3, meaning: 'ngựa', idiom: '马到成功', idiomPinyin: 'mǎ dào chéng gōng', idiomMeaning: 'Ngựa đến là thành công' },
  { hanzi: '友', pinyin: 'yǒu', tone: 3, meaning: 'bạn', idiom: '良师益友', idiomPinyin: 'liáng shī yì yǒu', idiomMeaning: 'Thầy hay bạn tốt' },
  { hanzi: '光', pinyin: 'guāng', tone: 1, meaning: 'ánh sáng', idiom: '光阴似箭', idiomPinyin: 'guāng yīn sì jiàn', idiomMeaning: 'Thời gian trôi như tên bay' },
];

export function DailyHanziCard() {
  const now = new Date();
  const day = Math.floor((now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / 86_400_000);
  const c = DAILY_CHARS[day % DAILY_CHARS.length];
  return (
    <section data-skill="write" data-testid="home-daily-hanzi" className="skill-card relative overflow-hidden rounded-3xl border border-border bg-surface p-5" aria-label="Mỗi ngày một chữ">
      <span aria-hidden="true" lang="zh-CN" className="cn-watermark -right-4 -bottom-8 text-[10rem]">{c.hanzi}</span>
      <p className="cn-eyebrow"><span lang="zh-CN">每日一字</span><span aria-hidden="true">·</span><span>Mỗi ngày một chữ</span></p>
      <div className="relative mt-3 flex items-center gap-4">
        <span lang="zh-CN" className="mizige-box grid h-20 w-20 shrink-0 place-items-center rounded-xl border-2 border-[color-mix(in_oklab,var(--skill-fg)_40%,transparent)] font-hanzi-calligraphy text-5xl text-ink">{c.hanzi}</span>
        <div className="min-w-0">
          <p className={`pinyin text-lg font-semibold tone-${c.tone}`}>{c.pinyin}</p>
          <p className="text-sm text-ink-muted">{c.meaning}</p>
        </div>
      </div>
      <div className="relative mt-4 rounded-2xl bg-surface-2 p-3">
        <p lang="zh-CN" className="font-hanzi text-lg font-bold tracking-[0.15em] skill-text">{c.idiom}</p>
        <p className="text-xs italic text-ink-subtle">{c.idiomPinyin}</p>
        <p className="mt-1 text-sm text-ink">{c.idiomMeaning}</p>
      </div>
    </section>
  );
}
