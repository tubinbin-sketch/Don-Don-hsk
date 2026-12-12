import { INITIAL_VOCAB_SLIDES, type VocabSlide } from '../data/chineseData';
import { pictureByWord } from '../data/pictureWords';
import { getStrokeDataForChar } from './chineseEngine';

function beginnerWord(word: string, hanViet: string, radical: string, strokeCount: number, usageNote: string): VocabSlide {
  const card = pictureByWord.get(word)!;
  return {
    id: `intro-${word}`, index: 0, hanzi: word, pinyin: card.pinyin, hanViet,
    meaning: card.meaning, hskLevel: 'HSK 1', partOfSpeech: 'Danh từ', usageNote,
    exampleHanzi: card.example.hanzi, examplePinyin: card.example.pinyin, exampleMeaning: card.example.meaning,
    illustrationKey: word === '书' ? 'school' : 'daily', imageUrl: card.image,
    characters: [{ ...getStrokeDataForChar(word, card.pinyin), radical, strokeCount }],
    learned: false,
  };
}

// Only the default course is ordered by difficulty. Saved and teacher decks keep their own order.
const unique = new Map<string, VocabSlide>();
for (const slide of INITIAL_VOCAB_SLIDES) {
  if (!unique.has(slide.hanzi)) unique.set(slide.hanzi, slide);
}
export const STARTER_DECK = [
  beginnerWord('水', 'thủy', '水', 4, '一杯水 là một cốc nước. Thay 水 bằng 茶 để gọi một tách trà.'),
  beginnerWord('茶', 'trà', '艹', 9, '喝茶 nghĩa là uống trà. Thêm 请 ở đầu câu để mời người khác uống.'),
  beginnerWord('书', 'thư', '乙', 4, 'Đếm sách bằng 本. Một cuốn sách là 一本书.'),
  ...Array.from(unique.values()).sort((a, b) => a.hskLevel.localeCompare(b.hskLevel)),
].map((slide, i) => ({ ...slide, index: i + 1 }));
