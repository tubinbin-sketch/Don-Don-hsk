import { test } from 'node:test';
import assert from 'node:assert/strict';
import { missions, matchReply } from '../../data/cityMissions';
import { recordingFor, offlineRecordings } from '../../utils/recordingCatalog';
import { stops, dialogueAt, mixParts, responseHint } from './cityDialogue';

test('Tất cả 18 lượt nhập vai và sáu lượt luyện nghe ghép được thành câu đúng', () => {
  assert.equal(stops.length, missions.length);
  for (const [index, mission] of missions.entries()) {
    assert.equal(mission.turns.length, stops[index].lines.length);
    for (let turn = 0; turn <= mission.turns.length; turn++) {
      const line = dialogueAt(index, turn, turn === mission.turns.length);
      const order = mixParts(line.parts);
      assert.ok(line.promptReading && line.tip && line.parts.length > 1);
      assert.equal(matchReply(line, line.parts.join('')), true, line.sample);
      assert.ok(order.some((part, n) => part !== n));
      assert.deepEqual(order.sort((a,b) => a-b), line.parts.map((_, n) => n));
      assert.ok(!matchReply(line, '没关系'));
    }
  }
});

test('Tất cả lời thoại nhập vai và bài nghe đều có bản đọc trong gói ngoại tuyến', () => {
  const files = new Map<string, string>();
  for (const [index, mission] of missions.entries()) {
    const lessons = [...mission.turns, dialogueAt(index, 0, true)];
    for (const { prompt, sample } of lessons) {
      for (const text of [prompt, sample]) {
        for (const voice of ['xiaoxiao', 'yunxi'] as const) {
          const url = recordingFor(text, voice);
          assert.ok(url && offlineRecordings.includes(url), text);
          assert.equal(recordingFor(text.split('').join(' '), voice), url);
          assert.equal(files.get(url) ?? text, text, 'Hai câu khác nhau không thể dùng cùng bản đọc');
          files.set(url, text);
        }
      }
    }
  }
  // This line is already in the starter deck with a separate recording per voice.
  assert.match(recordingFor('请给我一杯水。', 'xiaoxiao')!, /^\/voices\/xiaoxiao\//);
  assert.match(recordingFor('请给我一杯水。', 'yunxi')!, /^\/voices\/yunxi\//);
});

test('Gợi ý đúng chỗ cho câu phủ định, lượng từ, từ hỏi và vị trí cụm từ', () => {
  assert.match(responseHint(dialogueAt(0, 0, false), '我要一面', false), /碗/);
  assert.match(responseHint(dialogueAt(0, 1, false), '请放辣椒', false), /不要/);
  assert.match(responseHint(dialogueAt(2, 1, false), '多少钱吗？', false), /bỏ 吗/);
  assert.match(responseHint(dialogueAt(4, 2, false), '请买票在这里', true), /trước hành động/);
  assert.match(responseHint(dialogueAt(3, 0, false), '我越南来自', true), /Tiếp theo là 来自/);
});
