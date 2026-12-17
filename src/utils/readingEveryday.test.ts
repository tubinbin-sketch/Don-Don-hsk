import test from 'node:test';
import assert from 'node:assert/strict';
import { EVERYDAY_PASSAGES } from '../data/readingEveryday';
import { READING_PASSAGES, passagesForLevel, passagesForTier, tierForLevel } from '../data/readingLibrary';
import { foldForSearch, searchSite } from './globalSearch';
import { findLessonTranslation } from './sentenceTranslation';

test('Các bài đọc đời sống xuất hiện đúng cấp HSK và tìm được theo cả tên tiếng Trung lẫn tiếng Việt không dấu', () => {
  for (let level = 1; level <= 6; level++) {
    const passages = EVERYDAY_PASSAGES.filter(p => p.levels.includes(level));
    assert.ok(passages.length >= 2, 'HSK ' + level);
    for (const passage of passages) {
      assert.ok(passagesForLevel(level).includes(passage), passage.id);
      assert.ok(passagesForTier(tierForLevel(level)).includes(passage), passage.id);
      for (const query of [passage.title, foldForSearch(passage.titleVi)]) {
        const results = searchSite({ query, slides: [], passages: READING_PASSAGES, includeTeacher: false });
        assert.ok(results.passages.some(hit => hit.id === passage.id), query);
      }
    }
  }
});

test('Từng câu trong bài đọc đời sống có pinyin ghi thanh và tra được hai chiều từ kho bài học', () => {
  for (const passage of EVERYDAY_PASSAGES) {
    for (const { hanzi, pinyin, meaning } of passage.lines) {
      assert.match(pinyin.normalize('NFD'), /[\u0300\u0301\u0304\u030c]/u, hanzi);
      assert.equal(findLessonTranslation(hanzi, 'zh-vi', [])?.vietnamese, meaning, hanzi);
      assert.equal(findLessonTranslation(meaning, 'vi-zh', [])?.chinese, hanzi, meaning);
    }
  }
});
