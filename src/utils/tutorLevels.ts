import type { TutorWord } from './tutorSession';

// The starter course has fewer than five words at several levels. Keep the
// short extra lessons here so they also work offline, without adding cards to
// the learner's collection or changing teacher-assigned decks.
type Entry = [number, string, string, string, string, string];
const extra: Entry[] = [
  [2, '计划', 'jìhuà', 'kế hoạch', '你周末有什么计划？', 'Cuối tuần bạn có kế hoạch gì?'],
  [4, '选择', 'xuǎnzé', 'lựa chọn', '我选择坐地铁去上班。', 'Tôi chọn đi làm bằng tàu điện ngầm.'],
  [4, '附近', 'fùjìn', 'gần đây, vùng lân cận', '学校附近有一家书店。', 'Gần trường có một hiệu sách.'],
  [4, '解释', 'jiěshì', 'giải thích', '请再解释一遍。', 'Xin hãy giải thích lại một lần nữa.'],
  [5, '分析', 'fēnxī', 'phân tích', '我们先分析一下原因。', 'Trước hết chúng ta hãy phân tích nguyên nhân.'],
  [5, '拒绝', 'jùjué', 'từ chối', '他礼貌地拒绝了邀请。', 'Anh ấy lịch sự từ chối lời mời.'],
  [5, '掌握', 'zhǎngwò', 'nắm vững', '她已经掌握了这个方法。', 'Cô ấy đã nắm vững phương pháp này.'],
  [5, '竞争', 'jìngzhēng', 'cạnh tranh', '这个行业的竞争很激烈。', 'Ngành này có sự cạnh tranh rất khốc liệt.'],
  [5, '客户', 'kèhù', 'khách hàng', '我明天要去见一位客户。', 'Ngày mai tôi sẽ đi gặp một khách hàng.'],
  [6, '承诺', 'chéngnuò', 'lời hứa, cam kết', '我们一定会兑现承诺。', 'Chúng tôi nhất định sẽ thực hiện lời hứa.'],
  [6, '情绪', 'qíngxù', 'tâm trạng, cảm xúc', '天气也会影响人的情绪。', 'Thời tiết cũng có thể ảnh hưởng đến tâm trạng con người.'],
  [6, '遗憾', 'yíhàn', 'tiếc nuối', '没能见到他，我感到很遗憾。', 'Tôi rất tiếc vì đã không gặp được anh ấy.'],
];

export function levelDeck(slides: TutorWord[], level: number) {
  const starter = slides.some(s => s.id === 'intro-水' || s.id === 'intro-书' || s.id === 'intro-茶');
  const available = new Set(slides.map(s => s.hanzi));
  const sameLevel = slides.filter(s => {
    const [low, high = low] = (s.hskLevel?.match(/\d+/g) ?? []).map(Number);
    return low <= level && level <= high;
  });
  if (starter) {
    for (const [n, hanzi, pinyin, meaning, exampleHanzi, exampleMeaning] of extra) {
      if (n === level && !available.has(hanzi)) {
        sameLevel.push({ hanzi, pinyin, meaning, exampleHanzi, exampleMeaning, hskLevel: 'HSK ' + n });
      }
    }
  }
  // A custom deck may have no pair of words at this level. Keep its contents
  // usable and explicitly label mixed practice instead of inventing matches.
  const mixed = new Set(sameLevel.map(s => s.hanzi)).size < 2;
  return { words: mixed ? slides : sameLevel, mixed };
}
